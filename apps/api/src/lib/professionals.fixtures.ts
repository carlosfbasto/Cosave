import { randomUUID } from "node:crypto";

/**
 * Base en memoria SOLO para las pruebas de rutas de asesores. Imita lo mínimo de Prisma que usan lib/professionals.ts.
 * Las transacciones no son atómicas: si una función lanza, NO se deshace nada (`$transaction` guarda una copia y la
 * restaura, para poder comprobar que un fallo no deja cambios a medias). No simula concurrencia.
 */
export interface FakeProfile {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: string;
}
export interface FakeProfessional {
  id: string;
  profileId: string;
  status: string;
  companyName: string | null;
  bio: string | null;
  licenseNo: string | null;
  serviceAreas: string[];
  showPhone: boolean;
  reviewNote: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
}
type Row = Record<string, any>;

export function createProfessionalFakeDb() {
  const profiles = new Map<string, FakeProfile>();
  const professionals: FakeProfessional[] = [];
  const notifications: Row[] = [];
  const audit: Row[] = [];
  const cities: string[] = [];
  let tick = 0;
  const state = {
    failNextTransaction: undefined as unknown,
    failOnAudit: false,
    txCount: 0,
    /** Se ejecuta una vez justo antes de la siguiente `updateMany`: simula que OTRA persona cambió la fila entre la lectura y la escritura. */
    beforeNextUpdate: undefined as (() => void) | undefined,
  };

  const match = (r: FakeProfessional, w: Row = {}): boolean => {
    if (w["id"] !== undefined && r.id !== w["id"]) return false;
    if (w["profileId"] !== undefined && r.profileId !== w["profileId"]) return false;
    if (w["status"] !== undefined && r.status !== w["status"]) return false;
    if (w["serviceAreas"]?.has !== undefined && !r.serviceAreas.includes(w["serviceAreas"].has)) return false;
    if (w["OR"]) {
      const ok = (w["OR"] as Row[]).some((c) => {
        if (c["companyName"]) return (r.companyName ?? "").toLowerCase().includes(String(c["companyName"].contains).toLowerCase());
        if (c["profile"]) return (profiles.get(r.profileId)?.fullName ?? "").toLowerCase().includes(String(c["profile"].fullName.contains).toLowerCase());
        return false;
      });
      if (!ok) return false;
    }
    return true;
  };
  const view = (r: FakeProfessional, select?: Row): Row => {
    if (!select) return { ...r };
    const out: Row = {};
    for (const k of Object.keys(select)) {
      if (!select[k]) continue;
      if (k === "profile") {
        const p = profiles.get(r.profileId)!;
        const sel = select[k].select as Row;
        out[k] = Object.fromEntries(Object.keys(sel).filter((x) => sel[x]).map((x) => [x, p[x as keyof FakeProfile]]));
      } else out[k] = r[k as keyof FakeProfessional];
    }
    return out;
  };

  const professional = {
    async findMany({ where, orderBy, skip = 0, take, select }: Row) {
      let list = professionals.filter((r) => match(r, where));
      const order = ([] as Row[]).concat(orderBy ?? []);
      if (order[0]?.["reviewedAt"] === "desc") list = [...list].sort((a, b) => (b.reviewedAt?.getTime() ?? 0) - (a.reviewedAt?.getTime() ?? 0));
      else if (order[0]?.["createdAt"] === "desc") list = [...list].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      return list.slice(skip, take === undefined ? undefined : skip + take).map((r) => view(r, select));
    },
    async count({ where }: Row) {
      return professionals.filter((r) => match(r, where)).length;
    },
    async findFirst({ where, select }: Row) {
      const r = professionals.find((x) => match(x, where));
      return r ? view(r, select) : null;
    },
    async findUnique({ where, select }: Row) {
      const r = professionals.find((x) => (where.id ? x.id === where.id : x.profileId === where.profileId));
      return r ? view(r, select) : null;
    },
    async create({ data, select }: Row) {
      if (professionals.some((x) => x.profileId === data.profileId)) throw Object.assign(new Error("Unique"), { code: "P2002" });
      const r: FakeProfessional = {
        id: randomUUID(), status: "pending", companyName: null, bio: null, licenseNo: null, serviceAreas: [], showPhone: false,
        reviewNote: null, reviewedAt: null, createdAt: new Date(Date.UTC(2026, 0, 1) + ++tick * 1000), ...data,
      };
      professionals.push(r);
      return view(r, select);
    },
    async updateMany({ where, data }: Row) {
      const hook = state.beforeNextUpdate;
      state.beforeNextUpdate = undefined;
      hook?.();
      const hits = professionals.filter((r) => match(r, where));
      for (const r of hits) Object.assign(r, data);
      return { count: hits.length };
    },
  };

  const profile = {
    async findMany({ where }: Row) {
      return [...profiles.values()].filter((p) => where?.role === undefined || p.role === where.role).map((p) => ({ id: p.id }));
    },
    async findUnique({ where }: Row) {
      return profiles.get(where.id) ?? null;
    },
    async update({ where, data }: Row) {
      Object.assign(profiles.get(where.id)!, data);
      return profiles.get(where.id);
    },
    async upsert({ where }: Row) {
      return { id: where.id, role: profiles.get(where.id)?.role ?? "buyer" };
    },
  };
  const notification = {
    async createMany({ data }: Row) {
      notifications.push(...(data as Row[]));
      return { count: (data as Row[]).length };
    },
  };
  const auditLog = {
    async create({ data }: Row) {
      if (state.failOnAudit) throw new Error("fallo en la bitácora");
      audit.push(data);
      return data;
    },
  };
  const propertyLocation = {
    async findMany() {
      return cities.map((city) => ({ city }));
    },
  };
  const tx = { professional, profile, notification, auditLog, propertyLocation };

  return {
    profiles, professionals, notifications, audit, cities, state,
    professional, profile, notification, auditLog, propertyLocation,
    async $transaction<T>(fn: (t: typeof tx) => Promise<T>): Promise<T> {
      state.txCount++;
      if (state.failNextTransaction !== undefined) {
        const err = state.failNextTransaction;
        state.failNextTransaction = undefined;
        throw err;
      }
      // Copia para deshacer si la función lanza (como una transacción real).
      const snap = { profs: professionals.map((p) => ({ ...p })), people: [...profiles].map(([k, v]) => [k, { ...v }] as const), n: notifications.length, a: audit.length };
      try {
        return await fn(tx);
      } catch (err) {
        professionals.splice(0, professionals.length, ...snap.profs);
        profiles.clear();
        snap.people.forEach(([k, v]) => profiles.set(k, v));
        notifications.length = snap.n;
        audit.length = snap.a;
        throw err;
      }
    },
    addProfile(p: Partial<FakeProfile> & { id: string }): FakeProfile {
      const full: FakeProfile = { fullName: `Persona ${p.id.slice(-2)}`, email: `${p.id}@example.com`, phone: "+52 999 111 2222", role: "buyer", ...p };
      profiles.set(full.id, full);
      return full;
    },
    seed(partial: Partial<FakeProfessional> & { profileId: string }): FakeProfessional {
      const r: FakeProfessional = {
        id: randomUUID(), status: "pending", companyName: null, bio: null, licenseNo: null, serviceAreas: [], showPhone: false,
        reviewNote: null, reviewedAt: null, createdAt: new Date(Date.UTC(2026, 0, 1) + ++tick * 1000), ...partial,
      };
      professionals.push(r);
      return r;
    },
  };
}
export type ProfessionalFakeDb = ReturnType<typeof createProfessionalFakeDb>;
