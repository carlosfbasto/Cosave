import { Prisma, type PrismaClient } from "@prisma/client";
import { locationKey, type MyProfessional, type ProfessionalInput, type ProfessionalPatch, type ProfessionalReview, type PublicProfessional } from "@cosave/shared";
import { HttpError } from "./errors.js";
import { appliedNotices, reviewedNotice } from "./professional-notifications.js";
import { mapBusyError, TX_OPTIONS } from "./seller-requests.js";

/**
 * Alta y directorio de asesores (`Professional`). Diseño: docs/plans/diseno-d2-asesores.md.
 *
 * - Una solicitud por persona (`profileId` único). Aprobar cambia el rol a `agent` EN LA MISMA transacción; suspender lo
 *   regresa a `seller`. Un admin nunca pierde su rol.
 * - Las revisiones se protegen con un cambio condicionado al estado leído (`updateMany` con `status`): si otra revisión
 *   llegó antes, 409 `conflict` y no se aplica nada.
 */
type Db = Pick<PrismaClient, "$transaction" | "professional" | "profile" | "propertyLocation">;

export const ROW_FOR_ME = {
  id: true, status: true, companyName: true, bio: true, licenseNo: true, serviceAreas: true, showPhone: true, reviewNote: true, reviewedAt: true, createdAt: true,
} as const;

type MeRow = Prisma.ProfessionalGetPayload<{ select: typeof ROW_FOR_ME }>;

export const toMine = (r: MeRow): MyProfessional => ({
  id: r.id, status: r.status, companyName: r.companyName, bio: r.bio, licenseNo: r.licenseNo, serviceAreas: r.serviceAreas, showPhone: r.showPhone,
  reviewNote: r.reviewNote, reviewedAt: r.reviewedAt?.toISOString() ?? null, createdAt: r.createdAt.toISOString(),
});

const PUBLIC_SELECT = {
  id: true, companyName: true, bio: true, serviceAreas: true, showPhone: true, reviewedAt: true, profile: { select: { fullName: true, phone: true } },
} satisfies Prisma.ProfessionalSelect;

/** Vista pública: sin correo, licencia, motivo ni id de la cuenta. El teléfono solo si la persona lo permitió. */
export const toPublic = (r: Prisma.ProfessionalGetPayload<{ select: typeof PUBLIC_SELECT }>): PublicProfessional => ({
  id: r.id,
  fullName: r.profile.fullName,
  companyName: r.companyName,
  bio: r.bio,
  serviceAreas: r.serviceAreas,
  phone: r.showPhone ? r.profile.phone : null,
  approvedAt: r.reviewedAt?.toISOString() ?? null,
});

/** Municipios con propiedades publicadas (el catálogo del buscador), tal como están escritos. */
async function catalogCities(db: Pick<Db, "propertyLocation">): Promise<Map<string, string>> {
  const rows = await db.propertyLocation.findMany({ where: { property: { status: "published" } }, distinct: ["city"], select: { city: true } });
  return new Map(rows.map((r) => [locationKey(r.city), r.city]));
}

/**
 * Convierte lo escrito a la forma del catálogo (sin duplicados). 422 si un municipio NUEVO no existe en el catálogo.
 * `stored` son los municipios que la persona ya tenía: se conservan tal cual aunque el catálogo ya no los tenga
 * (p. ej. se vendieron todas las propiedades de ese municipio), para que nunca le impidan editar el resto de su perfil.
 */
export async function canonicalAreas(db: Pick<Db, "propertyLocation">, names: readonly string[], stored: readonly string[] = []): Promise<string[]> {
  if (names.length === 0) return [];
  const kept = new Map(stored.map((s) => [locationKey(s), s]));
  const needsCatalog = names.some((n) => !kept.has(locationKey(n)));
  const catalog = needsCatalog ? await catalogCities(db) : new Map<string, string>();
  const known = (n: string) => kept.get(locationKey(n)) ?? catalog.get(locationKey(n));
  const unknown = names.filter((n) => known(n) === undefined);
  if (unknown.length > 0) throw new HttpError(422, "validation", `Municipios que aún no están en el catálogo: ${unknown.join(", ")}`);
  return [...new Set(names.map((n) => known(n)!))];
}

/* ---------- Directorio público ---------- */

export async function listPublic(db: Db, q: { page: number; pageSize: number; city?: string | undefined; q?: string | undefined }) {
  let areaFilter: Prisma.ProfessionalWhereInput = {};
  if (q.city) {
    const canonical = (await catalogCities(db)).get(locationKey(q.city));
    // Un municipio fuera del catálogo no puede tener asesores: lista vacía, sin error.
    if (!canonical) return { data: [] as PublicProfessional[], total: 0 };
    areaFilter = { serviceAreas: { has: canonical } };
  }
  const text = q.q?.trim();
  const where: Prisma.ProfessionalWhereInput = {
    status: "approved",
    ...areaFilter,
    ...(text && { OR: [{ companyName: { contains: text, mode: "insensitive" } }, { profile: { fullName: { contains: text, mode: "insensitive" } } }] }),
  };
  const [rows, total] = await Promise.all([
    db.professional.findMany({ where, orderBy: [{ reviewedAt: "desc" }, { id: "asc" }], skip: (q.page - 1) * q.pageSize, take: q.pageSize, select: PUBLIC_SELECT }),
    db.professional.count({ where }),
  ]);
  return { data: rows.map(toPublic), total };
}

/** 404 si no existe o no está aprobado: no revela que existe. */
export async function getPublic(db: Db, id: string): Promise<PublicProfessional> {
  const row = await db.professional.findFirst({ where: { id, status: "approved" }, select: PUBLIC_SELECT });
  if (!row) throw new HttpError(404, "not_found", "Asesor no encontrado");
  return toPublic(row);
}

/* ---------- Mi alta ---------- */

export async function getMine(db: Db, profileId: string): Promise<MyProfessional> {
  const row = await db.professional.findUnique({ where: { profileId }, select: ROW_FOR_ME });
  if (!row) throw new HttpError(404, "not_found", "Aún no has pedido el alta como asesor");
  return toMine(row);
}

export async function applyAsProfessional(db: Db, profileId: string, input: ProfessionalInput): Promise<MyProfessional> {
  const serviceAreas = await canonicalAreas(db, input.serviceAreas);
  try {
    return await db.$transaction(async (tx) => {
      const exists = await tx.professional.findUnique({ where: { profileId }, select: { id: true } });
      if (exists) throw new HttpError(409, "already_applied", "Ya pediste el alta como asesor. Revisa su estado en tu perfil.");
      const row = await tx.professional.create({
        data: { profileId, companyName: input.companyName, bio: input.bio, licenseNo: input.licenseNo, serviceAreas, showPhone: input.showPhone },
        select: ROW_FOR_ME,
      });
      const [admins, me] = await Promise.all([tx.profile.findMany({ where: { role: "admin" }, select: { id: true } }), tx.profile.findUnique({ where: { id: profileId }, select: { fullName: true } })]);
      await tx.notification.createMany({ data: appliedNotices({ profileId, name: me?.fullName, adminIds: admins.map((a) => a.id) }) });
      return toMine(row);
    }, TX_OPTIONS);
  } catch (err) {
    // Dos solicitudes simultáneas: la restricción única de `profileId` deja pasar solo una.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") throw new HttpError(409, "already_applied", "Ya pediste el alta como asesor. Revisa su estado en tu perfil.");
    return mapBusyError(err);
  }
}

/**
 * Edita mi solicitud o perfil. Pendiente: libre. Rechazada: se corrige y se REENVÍA (vuelve a pendiente).
 * Aprobada: cambia empresa, bio, municipios y teléfono público sin nueva revisión; la licencia no se edita (409 `license_locked`).
 */
export async function updateMine(db: Db, profileId: string, patch: ProfessionalPatch): Promise<MyProfessional> {
  // Los municipios que ya tenía se aceptan aunque el catálogo ya no los tenga; solo los nuevos se validan.
  const stored = patch.serviceAreas === undefined ? [] : ((await db.professional.findUnique({ where: { profileId }, select: { serviceAreas: true } }))?.serviceAreas ?? []);
  const serviceAreas = patch.serviceAreas === undefined ? undefined : await canonicalAreas(db, patch.serviceAreas, stored);
  try {
    return await db.$transaction(async (tx) => {
      const current = await tx.professional.findUnique({ where: { profileId }, select: ROW_FOR_ME });
      if (!current) throw new HttpError(404, "not_found", "Aún no has pedido el alta como asesor");
      if (current.status === "approved" && patch.licenseNo !== undefined && patch.licenseNo !== current.licenseNo) {
        throw new HttpError(409, "license_locked", "El número de licencia ya fue revisado y no se puede cambiar. Escribe a COSAVE si necesitas corregirlo.");
      }
      const resubmit = current.status === "rejected";
      const data: Prisma.ProfessionalUpdateManyMutationInput = {
        ...(patch.companyName !== undefined && { companyName: patch.companyName }),
        ...(patch.bio !== undefined && { bio: patch.bio }),
        ...(patch.licenseNo !== undefined && { licenseNo: patch.licenseNo }),
        ...(serviceAreas !== undefined && { serviceAreas }),
        ...(patch.showPhone !== undefined && { showPhone: patch.showPhone }),
        ...(resubmit && { status: "pending", reviewNote: null, reviewedAt: null }),
      };
      // Condicionado al estado leído: si una revisión llegó entre la lectura y la escritura, no se pisa.
      const { count } = await tx.professional.updateMany({ where: { id: current.id, status: current.status }, data });
      if (count !== 1) throw new HttpError(409, "conflict", "Tu solicitud cambió mientras la editabas. Vuelve a abrirla e inténtalo de nuevo.");
      if (resubmit) {
        const [admins, me] = await Promise.all([tx.profile.findMany({ where: { role: "admin" }, select: { id: true } }), tx.profile.findUnique({ where: { id: profileId }, select: { fullName: true } })]);
        await tx.notification.createMany({ data: appliedNotices({ profileId, name: me?.fullName, adminIds: admins.map((a) => a.id), resubmitted: true }) });
      }
      return toMine((await tx.professional.findUnique({ where: { id: current.id }, select: ROW_FOR_ME }))!);
    }, TX_OPTIONS);
  } catch (err) {
    return mapBusyError(err);
  }
}

/* ---------- Revisión del admin ---------- */

/**
 * Aprueba, rechaza o suspende. Todo en una transacción: estado, rol, bitácora y aviso. Mismo estado = sin efectos.
 * Aprobar: rol → `agent` (un admin conserva `admin`). Rechazar una pendiente: el rol no cambia. Suspender una aprobada:
 * rol `agent` → `seller` (si tenía otro rol, no se toca).
 */
export async function reviewProfessional(db: Db, actorId: string, id: string, review: ProfessionalReview) {
  try {
    return await db.$transaction(async (tx) => {
      const found = await tx.professional.findUnique({ where: { id }, select: { id: true, profileId: true, status: true, profile: { select: { role: true } } } });
      if (!found) throw new HttpError(404, "not_found", "Solicitud no encontrada");
      if (found.status === review.status) return { id, status: found.status };
      const note = review.status === "rejected" ? (review.note ?? null) : null;
      const { count } = await tx.professional.updateMany({
        where: { id, status: found.status },
        data: { status: review.status, reviewNote: note, reviewedAt: new Date() },
      });
      if (count !== 1) throw new HttpError(409, "conflict", "Otra persona ya resolvió esta solicitud. Recarga la lista.");

      const suspended = found.status === "approved" && review.status === "rejected";
      const role = found.profile.role;
      const nextRole = review.status === "approved" ? (role === "admin" ? role : "agent") : suspended && role === "agent" ? "seller" : role;
      if (nextRole !== role) await tx.profile.update({ where: { id: found.profileId }, data: { role: nextRole } });

      await tx.auditLog.create({
        data: {
          actorId,
          action: suspended ? "professional.suspended" : "professional.reviewed",
          entityType: "profile",
          entityId: found.profileId,
          before: { status: found.status, role },
          after: { status: review.status, role: nextRole, ...(note && { note }) },
        },
      });
      await tx.notification.createMany({ data: [reviewedNotice({ profileId: found.profileId, status: review.status, note })] });
      return { id, status: review.status };
    }, TX_OPTIONS);
  } catch (err) {
    return mapBusyError(err);
  }
}
