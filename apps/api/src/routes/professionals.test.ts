import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { SignJWT } from "jose";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProfessionalFakeDb } from "../lib/professionals.fixtures.js";

// D2: alta y directorio de asesores. Express real y base en memoria (sin red ni Supabase). NO prueba concurrencia.
vi.mock("../lib/prisma.js", async () => {
  const { createProfessionalFakeDb } = await import("../lib/professionals.fixtures.js");
  return { prisma: createProfessionalFakeDb() };
});

const { app } = await import("../app.js");
const { prisma } = await import("../lib/prisma.js");
const db = prisma as unknown as ProfessionalFakeDb;

const ALICE = "00000000-0000-4000-8000-0000000000a1";
const BOB = "00000000-0000-4000-8000-0000000000b2";
const ADMIN = "00000000-0000-4000-8000-0000000000ad";
const ADMIN2 = "00000000-0000-4000-8000-0000000000ae";

let server: Server;
let base: string;
beforeAll(async () => {
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", () => resolve()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));
beforeEach(() => {
  db.profiles.clear();
  db.professionals.length = 0;
  db.notifications.length = 0;
  db.audit.length = 0;
  db.cities.length = 0;
  db.cities.push("Mérida", "Valladolid");
  db.state.failNextTransaction = undefined;
  db.state.failOnAudit = false;
  db.addProfile({ id: ALICE, fullName: "Alicia Pérez", role: "buyer" });
  db.addProfile({ id: BOB, fullName: "Beto Díaz", role: "seller", phone: null });
  db.addProfile({ id: ADMIN, fullName: "Ana Admin", role: "admin" });
  db.addProfile({ id: ADMIN2, fullName: "Ale Admin", role: "admin" });
});

const token = (sub: string) =>
  new SignJWT({ email: `${sub}@example.com` }).setProtectedHeader({ alg: "HS256" }).setSubject(sub).setExpirationTime("1h").sign(new TextEncoder().encode("secreto-solo-para-pruebas"));

async function call(path: string, as: string | null, method = "GET", body?: unknown) {
  const headers: Record<string, string> = {};
  if (as) headers["Authorization"] = `Bearer ${await token(as)}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(`${base}/api/v1${path}`, { method, headers, ...(body !== undefined && { body: JSON.stringify(body) }) });
  const text = await res.text();
  return { status: res.status, json: text ? (JSON.parse(text) as any) : null };
}
const role = (id: string) => db.profiles.get(id)!.role;
const approved = (profileId: string, extra: Record<string, unknown> = {}) =>
  db.seed({ profileId, status: "approved", reviewedAt: new Date(Date.UTC(2026, 5, 1)), ...extra });

describe("directorio público", () => {
  it("es público y lista solo aprobados, sin correo, licencia, motivo ni id de la cuenta", async () => {
    const a = approved(ALICE, { companyName: "Casas Mérida", bio: "Hola", licenseNo: "LIC-123", serviceAreas: ["Mérida"], reviewNote: "interno" });
    db.seed({ profileId: BOB, status: "pending" });
    const r = await call("/professionals", null);
    expect(r.status).toBe(200);
    expect(r.json.data).toHaveLength(1);
    const p = r.json.data[0];
    expect(p).toEqual({ id: a.id, fullName: "Alicia Pérez", companyName: "Casas Mérida", bio: "Hola", serviceAreas: ["Mérida"], phone: null, approvedAt: "2026-06-01T00:00:00.000Z" });
    const raw = JSON.stringify(r.json);
    for (const secret of ["LIC-123", "interno", `${ALICE}@example.com`, ALICE]) expect(raw).not.toContain(secret);
  });

  it("no lista pendientes ni rechazados", async () => {
    db.seed({ profileId: ALICE, status: "pending" });
    db.seed({ profileId: BOB, status: "rejected", reviewNote: "x" });
    expect((await call("/professionals", null)).json).toMatchObject({ data: [], meta: { total: 0 } });
  });

  it("el teléfono solo sale si la persona lo permitió y tiene uno", async () => {
    approved(ALICE, { showPhone: true });
    approved(BOB, { showPhone: true }); // BOB no tiene teléfono
    const phones = (await call("/professionals", null)).json.data.map((p: any) => p.phone);
    expect(phones.sort()).toEqual(["+52 999 111 2222", null].sort());
    db.professionals[0]!.showPhone = false;
    expect((await call("/professionals", null)).json.data.every((p: any) => p.phone === null)).toBe(true);
  });

  it("filtra por municipio (sin importar acentos o mayúsculas) y busca por nombre o empresa", async () => {
    approved(ALICE, { companyName: "Casas del Sur", serviceAreas: ["Mérida"] });
    approved(BOB, { companyName: "Norte", serviceAreas: ["Valladolid"] });
    const names = async (qs: string) => (await call(`/professionals?${qs}`, null)).json.data.map((p: any) => p.fullName);
    expect(await names("city=merida")).toEqual(["Alicia Pérez"]);
    expect(await names("city=Valladolid")).toEqual(["Beto Díaz"]);
    expect(await names("city=Tizimín")).toEqual([]); // fuera del catálogo: vacío, sin error
    expect(await names("q=casas")).toEqual(["Alicia Pérez"]);
    expect(await names("q=beto")).toEqual(["Beto Díaz"]);
  });

  it("pagina y ordena por la aprobación más reciente primero", async () => {
    for (let i = 0; i < 5; i++) {
      db.addProfile({ id: `00000000-0000-4000-8000-00000000010${i}`, fullName: `Asesor ${i}` });
      approved(`00000000-0000-4000-8000-00000000010${i}`, { reviewedAt: new Date(Date.UTC(2026, 0, 1 + i)) });
    }
    const p1 = await call("/professionals?page=1&pageSize=2", null);
    expect(p1.json.data.map((p: any) => p.fullName)).toEqual(["Asesor 4", "Asesor 3"]);
    expect(p1.json.meta).toEqual({ page: 1, pageSize: 2, total: 5, totalPages: 3 });
    expect((await call("/professionals?page=3&pageSize=2", null)).json.data.map((p: any) => p.fullName)).toEqual(["Asesor 0"]);
  });

  it("422 con tamaño mayor a 50 o página 0", async () => {
    expect((await call("/professionals?pageSize=51", null)).status).toBe(422);
    expect((await call("/professionals?page=0", null)).status).toBe(422);
  });

  it("GET /:id devuelve un aprobado; pendiente, rechazado e inexistente dan el mismo 404", async () => {
    const ok = approved(ALICE);
    const pend = db.seed({ profileId: BOB, status: "pending" });
    expect((await call(`/professionals/${ok.id}`, null)).status).toBe(200);
    const a = await call(`/professionals/${pend.id}`, null);
    const b = await call("/professionals/00000000-0000-4000-8000-0000000000ff", null);
    expect([a.status, b.status]).toEqual([404, 404]);
    expect(a.json).toEqual(b.json); // no revela que existe
    expect((await call("/professionals/no-es-uuid", null)).status).toBe(422);
  });

  it("«me» no se toma como un id: sin sesión es 401, no 422", async () => {
    expect((await call("/professionals/me", null)).status).toBe(401);
  });
});

describe("mi alta", () => {
  const body = { companyName: " Casas Mérida ", bio: "Asesora local", licenseNo: "LIC-1", serviceAreas: ["merida"], showPhone: true };

  it("pedir el alta crea una solicitud pendiente (201) y no cambia el rol", async () => {
    const r = await call("/professionals/me", ALICE, "POST", body);
    expect(r.status).toBe(201);
    expect(r.json.data).toMatchObject({ status: "pending", companyName: "Casas Mérida", licenseNo: "LIC-1", serviceAreas: ["Mérida"], showPhone: true, reviewNote: null });
    expect(role(ALICE)).toBe("buyer");
    expect(db.professionals).toHaveLength(1);
  });

  it("avisa a la persona y a cada admin (sin duplicar a quien pide si es admin)", async () => {
    await call("/professionals/me", ALICE, "POST", {});
    expect(db.notifications.map((n) => [n.userId, n.subject]).sort()).toEqual(
      [[ADMIN, "Nueva solicitud de asesor"], [ADMIN2, "Nueva solicitud de asesor"], [ALICE, "Recibimos tu solicitud de asesor"]].sort(),
    );
    db.notifications.length = 0;
    await call("/professionals/me", ADMIN, "POST", {});
    expect(db.notifications.filter((n) => n.userId === ADMIN)).toHaveLength(1);
    expect(db.notifications.filter((n) => n.userId === ADMIN2)).toHaveLength(1);
  });

  it("cuerpo vacío es válido (todo opcional)", async () => {
    expect((await call("/professionals/me", ALICE, "POST", {})).status).toBe(201);
  });

  it("pedirla otra vez da 409 already_applied y no crea otra", async () => {
    await call("/professionals/me", ALICE, "POST", {});
    const r = await call("/professionals/me", ALICE, "POST", {});
    expect(r.status).toBe(409);
    expect(r.json.error.code).toBe("already_applied");
    expect(db.professionals).toHaveLength(1);
  });

  it("422 con campos no permitidos (status, profileId, id de otra persona, verified)", async () => {
    for (const extra of [{ status: "approved" }, { profileId: BOB }, { id: BOB }, { verified: true }, { role: "admin" }]) {
      const r = await call("/professionals/me", ALICE, "POST", extra);
      expect(r.status, JSON.stringify(extra)).toBe(422);
    }
    expect(db.professionals).toHaveLength(0);
  });

  it("422 con bio de más de 600 caracteres, más de 10 municipios o tipos incorrectos", async () => {
    expect((await call("/professionals/me", ALICE, "POST", { bio: "x".repeat(601) })).status).toBe(422);
    expect((await call("/professionals/me", ALICE, "POST", { serviceAreas: Array(11).fill("Mérida") })).status).toBe(422);
    expect((await call("/professionals/me", ALICE, "POST", { showPhone: "si" })).status).toBe(422);
    expect((await call("/professionals/me", ALICE, "POST", { serviceAreas: "Mérida" })).status).toBe(422);
  });

  it("422 si un municipio no está en el catálogo de publicados; sin catálogo no se acepta ninguno", async () => {
    const r = await call("/professionals/me", ALICE, "POST", { serviceAreas: ["Tizimín"] });
    expect(r.status).toBe(422);
    expect(r.json.error.message).toContain("Tizimín");
    db.cities.length = 0;
    expect((await call("/professionals/me", ALICE, "POST", { serviceAreas: ["Mérida"] })).status).toBe(422);
    expect((await call("/professionals/me", ALICE, "POST", { serviceAreas: [] })).status).toBe(201);
  });

  it("los municipios se guardan con la forma del catálogo y sin duplicados", async () => {
    const r = await call("/professionals/me", ALICE, "POST", { serviceAreas: ["merida", "MÉRIDA", "valladolid"] });
    expect(r.json.data.serviceAreas).toEqual(["Mérida", "Valladolid"]);
  });

  it("GET /me: 404 sin solicitud; con ella devuelve estado, licencia y motivo; nunca la de otra persona", async () => {
    expect((await call("/professionals/me", ALICE)).status).toBe(404);
    db.seed({ profileId: ALICE, status: "rejected", licenseNo: "LIC-A", reviewNote: "Falta licencia" });
    db.seed({ profileId: BOB, licenseNo: "LIC-B" });
    const r = await call("/professionals/me", ALICE);
    expect(r.json.data).toMatchObject({ status: "rejected", licenseNo: "LIC-A", reviewNote: "Falta licencia" });
    expect(JSON.stringify(r.json)).not.toContain("LIC-B");
  });

  it("PATCH /me edita lo que se manda y deja lo demás", async () => {
    db.seed({ profileId: ALICE, companyName: "Vieja", bio: "Bio", licenseNo: "L1" });
    const r = await call("/professionals/me", ALICE, "PATCH", { companyName: "Nueva" });
    expect(r.json.data).toMatchObject({ companyName: "Nueva", bio: "Bio", licenseNo: "L1", status: "pending" });
    expect((await call("/professionals/me", ALICE, "PATCH", {})).status).toBe(422);
    expect((await call("/professionals/me", ALICE, "PATCH", { status: "approved" })).status).toBe(422);
  });

  it("PATCH /me sin solicitud da 404", async () => {
    expect((await call("/professionals/me", ALICE, "PATCH", { bio: "x" })).status).toBe(404);
  });

  it("una solicitud rechazada se corrige y se REENVÍA: vuelve a pendiente, sin motivo, y avisa a los admin", async () => {
    db.seed({ profileId: ALICE, status: "rejected", reviewNote: "Falta licencia", reviewedAt: new Date() });
    const r = await call("/professionals/me", ALICE, "PATCH", { licenseNo: "LIC-NUEVA" });
    expect(r.json.data).toMatchObject({ status: "pending", reviewNote: null, reviewedAt: null, licenseNo: "LIC-NUEVA" });
    expect(db.notifications.filter((n) => n.subject === "Nueva solicitud de asesor")).toHaveLength(2);
  });

  it("aprobada: edita empresa, bio, municipios y teléfono sin nueva revisión; la licencia no se cambia (409)", async () => {
    approved(ALICE, { licenseNo: "LIC-1", companyName: "A" });
    const ok = await call("/professionals/me", ALICE, "PATCH", { companyName: "B", showPhone: true, serviceAreas: ["Mérida"], licenseNo: "LIC-1" });
    expect(ok.status).toBe(200);
    expect(ok.json.data).toMatchObject({ status: "approved", companyName: "B", showPhone: true });
    expect(db.notifications).toHaveLength(0);
    const locked = await call("/professionals/me", ALICE, "PATCH", { licenseNo: "OTRA" });
    expect(locked.status).toBe(409);
    expect(locked.json.error.code).toBe("license_locked");
    expect(db.professionals[0]!.licenseNo).toBe("LIC-1");
  });

  it("un municipio que ya tenía se conserva aunque el catálogo ya no lo tenga; solo los nuevos se validan", async () => {
    approved(ALICE, { serviceAreas: ["Mérida"], bio: "Vieja" });
    db.cities.length = 0; // se vendieron todas las propiedades publicadas
    const edit = await call("/professionals/me", ALICE, "PATCH", { bio: "Nueva", serviceAreas: ["merida"] });
    expect(edit.status).toBe(200);
    expect(edit.json.data).toMatchObject({ bio: "Nueva", serviceAreas: ["Mérida"] });
    expect((await call("/professionals/me", ALICE, "PATCH", { serviceAreas: ["Mérida", "Valladolid"] })).status).toBe(422); // uno nuevo sin catálogo
    expect((await call("/professionals/me", ALICE, "PATCH", { serviceAreas: [] })).json.data.serviceAreas).toEqual([]); // quitarlos siempre se puede
    db.cities.push("Valladolid");
    expect((await call("/professionals/me", ALICE, "PATCH", { serviceAreas: ["valladolid"] })).json.data.serviceAreas).toEqual(["Valladolid"]);
  });

  it("ningún endpoint de «mi alta» acepta el id de otra persona", async () => {
    db.seed({ profileId: BOB, bio: "de Beto" });
    const r = await call(`/professionals/me?profileId=${BOB}&id=${BOB}`, ALICE);
    expect(r.status).toBe(404);
    expect((await call("/professionals/me", ALICE, "PATCH", { bio: "x" })).status).toBe(404);
    expect(db.professionals[0]!.bio).toBe("de Beto");
  });
});

describe("admin: solicitudes de asesor", () => {
  it("lista con nombre, correo y licencia solo para admin; 403 para los demás y 401 sin sesión", async () => {
    db.seed({ profileId: ALICE, licenseNo: "LIC-1" });
    const r = await call("/admin/professionals", ADMIN);
    expect(r.status).toBe(200);
    expect(r.json.data[0]).toMatchObject({ licenseNo: "LIC-1", profile: { fullName: "Alicia Pérez", email: `${ALICE}@example.com` } });
    expect((await call("/admin/professionals", ALICE)).status).toBe(403);
    expect((await call("/admin/professionals", null)).status).toBe(401);
  });

  it("filtra por estado, pagina y valida", async () => {
    db.seed({ profileId: ALICE, status: "pending" });
    db.seed({ profileId: BOB, status: "approved" });
    expect((await call("/admin/professionals?status=approved", ADMIN)).json.meta.total).toBe(1);
    expect((await call("/admin/professionals?page=2&pageSize=1", ADMIN)).json.data).toHaveLength(1);
    expect((await call("/admin/professionals?status=otro", ADMIN)).status).toBe(422);
    expect((await call("/admin/professionals?pageSize=101", ADMIN)).status).toBe(422);
  });

  it("aprobar: estado, rol agent, bitácora y aviso, todo junto", async () => {
    const p = db.seed({ profileId: ALICE });
    const r = await call(`/admin/professionals/${p.id}`, ADMIN, "PATCH", { status: "approved" });
    expect(r.status).toBe(200);
    expect(db.professionals[0]).toMatchObject({ status: "approved", reviewNote: null });
    expect(db.professionals[0]!.reviewedAt).toBeInstanceOf(Date);
    expect(role(ALICE)).toBe("agent");
    expect(db.audit).toHaveLength(1);
    expect(db.audit[0]).toMatchObject({ actorId: ADMIN, action: "professional.reviewed", entityType: "profile", entityId: ALICE, before: { status: "pending", role: "buyer" }, after: { status: "approved", role: "agent" } });
    expect(db.notifications).toEqual([expect.objectContaining({ userId: ALICE, subject: "Ya eres asesor de COSAVE" })]);
  });

  it("aprobado aparece en el directorio; sin aprobar, no", async () => {
    const p = db.seed({ profileId: ALICE });
    expect((await call("/professionals", null)).json.data).toHaveLength(0);
    await call(`/admin/professionals/${p.id}`, ADMIN, "PATCH", { status: "approved" });
    expect((await call("/professionals", null)).json.data).toHaveLength(1);
  });

  it("si la bitácora falla, no queda ni el estado ni el rol cambiados a medias", async () => {
    const p = db.seed({ profileId: ALICE });
    db.state.failOnAudit = true;
    const r = await call(`/admin/professionals/${p.id}`, ADMIN, "PATCH", { status: "approved" });
    expect(r.status).toBe(500);
    expect(db.professionals[0]!.status).toBe("pending");
    expect(role(ALICE)).toBe("buyer");
    expect(db.notifications).toHaveLength(0);
  });

  it("un admin aprobado conserva su rol de admin", async () => {
    const p = db.seed({ profileId: ADMIN2 });
    await call(`/admin/professionals/${p.id}`, ADMIN, "PATCH", { status: "approved" });
    expect(db.professionals[0]!.status).toBe("approved");
    expect(role(ADMIN2)).toBe("admin");
  });

  it("rechazar exige motivo (422); con motivo el rol no cambia y el aviso lo incluye", async () => {
    const p = db.seed({ profileId: ALICE });
    expect((await call(`/admin/professionals/${p.id}`, ADMIN, "PATCH", { status: "rejected" })).status).toBe(422);
    expect((await call(`/admin/professionals/${p.id}`, ADMIN, "PATCH", { status: "rejected", note: "   " })).status).toBe(422);
    expect(db.professionals[0]!.status).toBe("pending");
    const r = await call(`/admin/professionals/${p.id}`, ADMIN, "PATCH", { status: "rejected", note: "Falta tu licencia" });
    expect(r.status).toBe(200);
    expect(db.professionals[0]).toMatchObject({ status: "rejected", reviewNote: "Falta tu licencia" });
    expect(role(ALICE)).toBe("buyer");
    expect(db.audit[0]).toMatchObject({ action: "professional.reviewed" });
    expect(db.notifications[0]).toMatchObject({ userId: ALICE, subject: "Tu solicitud de asesor necesita cambios" });
    expect(db.notifications[0]!["body"]).toContain("Falta tu licencia");
  });

  it("suspender un aprobado: sale del directorio, rol agent → seller y se registra como suspensión", async () => {
    db.profiles.get(ALICE)!.role = "agent";
    const p = approved(ALICE);
    const r = await call(`/admin/professionals/${p.id}`, ADMIN, "PATCH", { status: "rejected", note: "Licencia vencida" });
    expect(r.status).toBe(200);
    expect(role(ALICE)).toBe("seller");
    expect(db.audit[0]).toMatchObject({ action: "professional.suspended", before: { status: "approved", role: "agent" }, after: { status: "rejected", role: "seller" } });
    expect((await call("/professionals", null)).json.data).toHaveLength(0);
    expect((await call(`/professionals/${p.id}`, null)).status).toBe(404);
  });

  it("suspender a un admin no le quita el rol", async () => {
    const p = approved(ADMIN2);
    await call(`/admin/professionals/${p.id}`, ADMIN, "PATCH", { status: "rejected", note: "x" });
    expect(role(ADMIN2)).toBe("admin");
  });

  it("repetir el mismo estado no hace nada (sin bitácora ni avisos)", async () => {
    const p = approved(ALICE);
    expect((await call(`/admin/professionals/${p.id}`, ADMIN, "PATCH", { status: "approved" })).status).toBe(200);
    expect(db.audit).toHaveLength(0);
    expect(db.notifications).toHaveLength(0);
  });

  it("un rechazado reenviado y luego aprobado funciona de punta a punta", async () => {
    db.seed({ profileId: ALICE, status: "rejected", reviewNote: "x", reviewedAt: new Date() });
    await call("/professionals/me", ALICE, "PATCH", { bio: "Corregido" });
    const id = db.professionals[0]!.id;
    expect((await call(`/admin/professionals/${id}`, ADMIN, "PATCH", { status: "approved" })).status).toBe(200);
    expect(role(ALICE)).toBe("agent");
    expect((await call("/professionals/me", ALICE)).json.data).toMatchObject({ status: "approved", reviewNote: null });
  });

  it("si otra persona resolvió la solicitud entre la lectura y la escritura: 409 conflict y no se aplica nada", async () => {
    const p = db.seed({ profileId: ALICE });
    db.state.beforeNextUpdate = () => {
      db.professionals[0]!.status = "rejected";
    };
    const r = await call(`/admin/professionals/${p.id}`, ADMIN, "PATCH", { status: "approved" });
    expect(r.status).toBe(409);
    expect(r.json.error.code).toBe("conflict");
    expect(db.professionals[0]!.status).not.toBe("approved"); // nuestra aprobación no se aplicó
    expect(role(ALICE)).toBe("buyer");
    expect(db.audit).toHaveLength(0);
    expect(db.notifications).toHaveLength(0);
  });

  it("lo mismo al editar mi solicitud: si una revisión llegó en medio, 409 y no se pisa", async () => {
    db.seed({ profileId: ALICE, status: "rejected", reviewNote: "x" });
    db.state.beforeNextUpdate = () => {
      db.professionals[0]!.status = "approved";
    };
    const r = await call("/professionals/me", ALICE, "PATCH", { bio: "nueva" });
    expect(r.status).toBe(409);
    expect(db.professionals[0]!.bio).toBeNull();
  });

  it("404 si no existe, 422 con cuerpo inválido o campos extra, 403 sin rol admin", async () => {
    expect((await call("/admin/professionals/00000000-0000-4000-8000-0000000000ff", ADMIN, "PATCH", { status: "approved" })).status).toBe(404);
    const p = db.seed({ profileId: ALICE });
    expect((await call(`/admin/professionals/${p.id}`, ADMIN, "PATCH", { status: "pending" })).status).toBe(422);
    expect((await call(`/admin/professionals/${p.id}`, ADMIN, "PATCH", { status: "approved", role: "admin" })).status).toBe(422);
    expect((await call(`/admin/professionals/${p.id}`, ALICE, "PATCH", { status: "approved" })).status).toBe(403);
    expect(role(ALICE)).toBe("buyer");
  });
});
