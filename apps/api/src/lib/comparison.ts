import { Prisma, type PrismaClient } from "@prisma/client";
import { COMPARISON_MAX, type ComparisonItem } from "@cosave/shared";
import { HttpError } from "./errors.js";
import { mapBusyError, TX_OPTIONS } from "./seller-requests.js";
import { imageUrl } from "./storage.js";

/**
 * Comparador guardado en la cuenta (`ComparisonItem`). Diseño: docs/plans/diseno-d1-comparador.md.
 *
 * Regla: una lista por persona con hasta COMPARISON_MAX propiedades. La base solo impide duplicados (clave compuesta); el
 * tope lo garantiza un candado de aviso de PostgreSQL por persona (`pg_advisory_xact_lock`) que se toma antes de contar.
 *
 * LÍMITE IMPORTANTE: el candado solo protege si TODAS las altas lo toman (hoy: `addToComparison`). Una escritura directa
 * en la tabla lo esquiva; no equivale a una restricción de la base de datos.
 */

type Db = Pick<PrismaClient, "$transaction" | "comparisonItem" | "property">;

/** Clave del candado de la lista de una persona. */
export const comparisonLockKey = (userId: string): string => `comparison:${userId}`;

async function lockComparison(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  await tx.$executeRaw`SET LOCAL lock_timeout = '3s'`;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${comparisonLockKey(userId)}::text, 0))`;
}

const ITEM_SELECT = {
  createdAt: true,
  property: {
    select: {
      publicCode: true,
      title: true,
      status: true,
      type: true,
      operation: true,
      price: true,
      currency: true,
      maintenanceFee: true,
      location: { select: { state: true, city: true, zone: true } },
      features: { select: { bedrooms: true, bathrooms: true, parkingSpots: true, builtAreaM2: true, landAreaM2: true, amenities: true, materials: true } },
      images: { orderBy: { position: "asc" }, take: 1, select: { storagePath: true } },
    },
  },
} satisfies Prisma.ComparisonItemSelect;

type ItemRow = Prisma.ComparisonItemGetPayload<{ select: typeof ITEM_SELECT }>;

/** Fila de la base → lo que ve el cliente. Sin ids internos; el precio por m² lo calcula el cliente. */
export function toComparisonItem(row: ItemRow): ComparisonItem {
  const p = row.property;
  const f = p.features;
  return {
    code: p.publicCode,
    title: p.title,
    status: p.status,
    type: p.type,
    operation: p.operation,
    price: Number(p.price),
    currency: p.currency,
    maintenanceFee: p.maintenanceFee === null ? null : Number(p.maintenanceFee),
    state: p.location?.state ?? "",
    city: p.location?.city ?? "",
    zone: p.location?.zone ?? null,
    bedrooms: f?.bedrooms ?? null,
    bathrooms: f?.bathrooms ?? null,
    parkingSpots: f?.parkingSpots ?? null,
    builtAreaM2: f?.builtAreaM2 ?? null,
    landAreaM2: f?.landAreaM2 ?? null,
    amenities: f?.amenities ?? [],
    materials: f?.materials ?? [],
    coverImage: p.images[0] ? imageUrl(p.images[0].storagePath) : null,
    addedAt: row.createdAt.toISOString(),
  };
}

/** La lista de la persona, de la más antigua a la más nueva (ese es el orden de las columnas). Nunca más de COMPARISON_MAX. */
export async function listComparison(db: Db, userId: string): Promise<ComparisonItem[]> {
  const rows = await db.comparisonItem.findMany({
    where: { userId },
    orderBy: [{ createdAt: "asc" }, { propertyId: "asc" }],
    take: COMPARISON_MAX,
    select: ITEM_SELECT,
  });
  return rows.map(toComparisonItem);
}

/**
 * Agrega una propiedad por su código. Idempotente: si ya está, no hace nada (aunque ya no esté publicada ni haya espacio).
 * 404 si no existe; 409 `unavailable` si no está publicada; 409 `comparison_full` si ya hay COMPARISON_MAX; 503 `busy` si el
 * candado tarda más de 3 s.
 */
export async function addToComparison(db: Db, userId: string, code: string): Promise<void> {
  try {
    await db.$transaction(async (tx) => {
      await lockComparison(tx, userId);
      const property = await tx.property.findUnique({ where: { publicCode: code }, select: { id: true, status: true } });
      if (!property) throw new HttpError(404, "not_found", "Propiedad no encontrada");
      const existing = await tx.comparisonItem.findUnique({ where: { userId_propertyId: { userId, propertyId: property.id } }, select: { propertyId: true } });
      if (existing) return;
      if (property.status !== "published") throw new HttpError(409, "unavailable", "Esta propiedad ya no está disponible");
      const count = await tx.comparisonItem.count({ where: { userId } });
      if (count >= COMPARISON_MAX) throw new HttpError(409, "comparison_full", `Tu comparador ya tiene ${COMPARISON_MAX} propiedades. Quita una para agregar otra.`);
      await tx.comparisonItem.create({ data: { userId, propertyId: property.id } });
    }, TX_OPTIONS);
  } catch (err) {
    mapBusyError(err);
  }
}

/** Quita una propiedad de la lista. Permitido aunque ya no esté publicada; si no estaba, no es error. */
export async function removeFromComparison(db: Db, userId: string, code: string): Promise<void> {
  await db.comparisonItem.deleteMany({ where: { userId, property: { publicCode: code } } });
}

/** Vacía la lista de la persona. */
export async function clearComparison(db: Db, userId: string): Promise<void> {
  await db.comparisonItem.deleteMany({ where: { userId } });
}
