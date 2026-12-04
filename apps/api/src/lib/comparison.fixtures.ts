import { randomUUID } from "node:crypto";

/**
 * Base en memoria SOLO para las pruebas de rutas del comparador. Imita lo mínimo de Prisma.
 * NO simula concurrencia ni bloqueos (las transacciones corren una detrás de otra): no prueba que el candado funcione.
 */
export interface FakeProperty {
  id: string;
  publicCode: string;
  title: string;
  status: string;
  type: string;
  operation: string;
  price: number;
  currency: string;
  maintenanceFee: number | null;
  images: string[];
  location: { state: string; city: string; zone: string | null } | null;
  features: { bedrooms: number | null; bathrooms: number | null; parkingSpots: number | null; builtAreaM2: number | null; landAreaM2: number | null; amenities: string[]; materials: string[] } | null;
}

interface Item {
  userId: string;
  propertyId: string;
  createdAt: Date;
}

export function createComparisonFakeDb() {
  const properties: FakeProperty[] = [];
  const items: Item[] = [];
  const roles = new Map<string, string>();
  let tick = 0;
  const state = {
    calls: [] as string[],
    txOptions: [] as unknown[],
    failNextTransaction: undefined as unknown,
  };

  const byId = (id: string) => properties.find((p) => p.id === id)!;
  const view = (it: Item) => {
    const p = byId(it.propertyId);
    return {
      createdAt: it.createdAt,
      property: { ...p, images: p.images.map((storagePath) => ({ storagePath })).slice(0, 1) },
    };
  };

  const comparisonItem = {
    async findMany({ where, take }: { where: { userId: string }; take?: number }) {
      state.calls.push("findMany");
      const list = items
        .filter((i) => i.userId === where.userId)
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.propertyId.localeCompare(b.propertyId));
      return list.slice(0, take).map(view);
    },
    async findUnique({ where }: { where: { userId_propertyId: { userId: string; propertyId: string } } }) {
      state.calls.push("item.findUnique");
      const { userId, propertyId } = where.userId_propertyId;
      return items.find((i) => i.userId === userId && i.propertyId === propertyId) ? { propertyId } : null;
    },
    async count({ where }: { where: { userId: string } }) {
      state.calls.push("count");
      return items.filter((i) => i.userId === where.userId).length;
    },
    async create({ data }: { data: { userId: string; propertyId: string } }) {
      state.calls.push("create");
      if (items.some((i) => i.userId === data.userId && i.propertyId === data.propertyId)) throw new Error("clave compuesta duplicada");
      items.push({ ...data, createdAt: new Date(Date.UTC(2026, 0, 1) + ++tick * 1000) });
      return data;
    },
    async deleteMany({ where }: { where: { userId: string; property?: { publicCode: string } } }) {
      state.calls.push("deleteMany");
      const before = items.length;
      const code = where.property?.publicCode;
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i]!;
        if (it.userId === where.userId && (code === undefined || byId(it.propertyId).publicCode === code)) items.splice(i, 1);
      }
      return { count: before - items.length };
    },
  };

  const property = {
    async findUnique({ where }: { where: { publicCode: string } }) {
      state.calls.push("property.findUnique");
      const p = properties.find((x) => x.publicCode === where.publicCode);
      return p ? { id: p.id, status: p.status } : null;
    },
  };

  const executeRaw = async (strings: TemplateStringsArray, ...values: unknown[]) => {
    const sql = strings.join("?");
    if (sql.includes("lock_timeout")) state.calls.push("lock_timeout");
    else if (sql.includes("pg_advisory_xact_lock")) state.calls.push(`lock:${String(values[0])}`);
    return 1;
  };
  const tx = { comparisonItem, property, $executeRaw: executeRaw };

  return {
    properties,
    items,
    roles,
    state,
    comparisonItem,
    property,
    profile: {
      async upsert({ where }: { where: { id: string } }) {
        return { id: where.id, role: roles.get(where.id) ?? "buyer" };
      },
    },
    async $transaction<T>(fn: (t: typeof tx) => Promise<T>, options?: unknown): Promise<T> {
      state.txOptions.push(options);
      if (state.failNextTransaction !== undefined) {
        const err = state.failNextTransaction;
        state.failNextTransaction = undefined;
        throw err;
      }
      return fn(tx);
    },
    /** Crea una propiedad de ejemplo (publicada por defecto). */
    seedProperty(partial: Partial<FakeProperty> & { publicCode: string }): FakeProperty {
      const p: FakeProperty = {
        id: randomUUID(),
        title: `Casa ${partial.publicCode}`,
        status: "published",
        type: "house",
        operation: "sale",
        price: 1_500_000,
        currency: "MXN",
        maintenanceFee: null,
        images: ["p/portada.jpg"],
        location: { state: "Yucatán", city: "Mérida", zone: "Centro" },
        features: { bedrooms: 3, bathrooms: 2, parkingSpots: 1, builtAreaM2: 150, landAreaM2: 200, amenities: ["pool"], materials: ["concrete"] },
        ...partial,
      };
      properties.push(p);
      return p;
    },
    /** Pone una propiedad directamente en la lista de alguien (sin pasar por la ruta). */
    seedItem(userId: string, p: FakeProperty): void {
      items.push({ userId, propertyId: p.id, createdAt: new Date(Date.UTC(2026, 0, 1) + ++tick * 1000) });
    },
  };
}

export type ComparisonFakeDb = ReturnType<typeof createComparisonFakeDb>;
