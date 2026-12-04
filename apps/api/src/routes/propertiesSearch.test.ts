import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// F1: capa HTTP de la búsqueda pública (`/properties/search`, `/search/facets`, `/search/map`). Los ejecutores de SQL se
// sustituyen: el SQL en sí lo prueban property-search.test.ts y property-search.db.test.ts (PGlite). Aquí se comprueba que
// la ruta valide la entrada, pase los filtros ya interpretados, no pida sesión y arme bien la respuesta.
vi.mock("../lib/prisma.js", () => ({ prisma: { $queryRaw: vi.fn(), property: { findMany: vi.fn() } } }));
vi.mock("../lib/property-search.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/property-search.js")>()),
  runPropertySearch: vi.fn(),
  runFacets: vi.fn(),
  runMapSearch: vi.fn(),
}));

const { app } = await import("../app.js");
const { prisma } = await import("../lib/prisma.js");
const search = await import("../lib/property-search.js");
const runPropertySearch = vi.mocked(search.runPropertySearch);
const runFacets = vi.mocked(search.runFacets);
const runMapSearch = vi.mocked(search.runMapSearch);
const findMany = vi.mocked(prisma.property.findMany);

let server: Server;
let base: string;
beforeAll(async () => {
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", () => resolve()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));
beforeEach(() => vi.clearAllMocks());

async function get(path: string) {
  const res = await fetch(`${base}/api/v1/properties${path}`);
  return { status: res.status, cache: res.headers.get("cache-control"), json: (await res.json()) as any };
}

/** Fila mínima con la forma que lee `publicView`. */
const row = (id: string, code: string, price: number) => ({
  id,
  publicCode: code,
  type: "house",
  operation: "sale",
  status: "published",
  title: `Casa ${code}`,
  description: null,
  price,
  currency: "MXN",
  maintenanceFee: null,
  publishedAt: new Date("2026-11-01T00:00:00Z"),
  createdAt: new Date("2026-10-01T00:00:00Z"),
  location: { state: "Yucatán", city: "Mérida", zone: "Centro", address: "Calle 1 #2", postalCode: "97000", latitude: 20.9, longitude: -89.6 },
  features: { bedrooms: 3, bathrooms: 2, parkingSpots: 1, landAreaM2: 200, builtAreaM2: 150, amenities: [], materials: [] },
  images: [{ id: "i1", storagePath: "p/1.jpg", position: 0 }],
});

describe("GET /properties/search", () => {
  it("es público: responde 200 sin sesión", async () => {
    runPropertySearch.mockResolvedValue({ ids: [], total: 0, totalPages: 0 });
    expect((await get("/search")).status).toBe(200);
  });

  it("pasa los filtros ya interpretados (listas repetidas, números y orden)", async () => {
    runPropertySearch.mockResolvedValue({ ids: [], total: 0, totalPages: 0 });
    await get("/search?operation=sale&type=house&type=apartment&city=M%C3%A9rida&minPrice=1000000&maxPrice=3000000&minBedrooms=2&q=casa&page=2&pageSize=5&sort=price_asc");
    expect(runPropertySearch).toHaveBeenCalledTimes(1);
    expect(runPropertySearch.mock.calls[0]![1]).toMatchObject({
      operation: "sale",
      type: ["house", "apartment"],
      city: ["Mérida"],
      minPrice: 1_000_000,
      maxPrice: 3_000_000,
      minBedrooms: 2,
      q: "casa",
      page: 2,
      pageSize: 5,
      sort: "price_asc",
    });
  });

  it("sin parámetros usa página 1, 12 por página y «más recientes»", async () => {
    runPropertySearch.mockResolvedValue({ ids: [], total: 0, totalPages: 0 });
    await get("/search");
    expect(runPropertySearch.mock.calls[0]![1]).toMatchObject({ page: 1, pageSize: 12, sort: "recent" });
  });

  it("conserva el orden del SQL aunque la base devuelva las filas desordenadas", async () => {
    runPropertySearch.mockResolvedValue({ ids: ["b", "a", "c"], total: 3, totalPages: 1 });
    findMany.mockResolvedValue([row("a", "COS-000001", 100), row("c", "COS-000003", 300), row("b", "COS-000002", 200)] as never);
    const r = await get("/search");
    expect(r.json.data.map((p: any) => p.code)).toEqual(["COS-000002", "COS-000001", "COS-000003"]);
    expect(r.json.meta).toEqual({ page: 1, pageSize: 12, total: 3, totalPages: 1 });
  });

  it("solo pide a la base las publicadas con esos ids", async () => {
    runPropertySearch.mockResolvedValue({ ids: ["a"], total: 1, totalPages: 1 });
    findMany.mockResolvedValue([row("a", "COS-000001", 100)] as never);
    await get("/search");
    expect(findMany.mock.calls[0]![0]).toMatchObject({ where: { id: { in: ["a"] }, status: "published" } });
  });

  it("no consulta propiedades cuando no hay resultados", async () => {
    runPropertySearch.mockResolvedValue({ ids: [], total: 0, totalPages: 0 });
    const r = await get("/search");
    expect(findMany).not.toHaveBeenCalled();
    expect(r.json).toEqual({ data: [], meta: { page: 1, pageSize: 12, total: 0, totalPages: 0 } });
  });

  it("vista pública: sin dirección exacta ni datos internos", async () => {
    runPropertySearch.mockResolvedValue({ ids: ["a"], total: 1, totalPages: 1 });
    findMany.mockResolvedValue([row("a", "COS-000001", 100)] as never);
    const [p] = (await get("/search")).json.data;
    expect(p).not.toHaveProperty("address");
    expect(p).not.toHaveProperty("id");
    expect(p).not.toHaveProperty("ownerId");
    expect(p.code).toBe("COS-000001");
    expect(p.price).toBe(100);
  });

  it("permite cachear 15 segundos", async () => {
    runPropertySearch.mockResolvedValue({ ids: [], total: 0, totalPages: 0 });
    expect((await get("/search")).cache).toBe("public, max-age=15");
  });

  const invalid: [string, string][] = [
    ["tamaño mayor a 50", "pageSize=51"],
    ["página 0", "page=0"],
    ["orden desconocido", "sort=relevancia"],
    ["precio mínimo mayor al máximo", "minPrice=5&maxPrice=1"],
    ["tipo inexistente", "type=castillo"],
    ["operación inexistente", "operation=trueque"],
    ["parámetro desconocido", "ownerId=x"],
  ];
  for (const [name, qs] of invalid) {
    it(`422 por ${name}, sin tocar la base`, async () => {
      const r = await get(`/search?${qs}`);
      expect(r.status).toBe(422);
      expect(r.json.error.code).toBe("validation");
      expect(runPropertySearch).not.toHaveBeenCalled();
    });
  }
});

describe("GET /properties/search/facets", () => {
  it("devuelve los grupos y el total que arma el ejecutor, sin sesión", async () => {
    runFacets.mockResolvedValue({ data: { state: [], city: [], zone: [], type: [] }, meta: { total: 7 } } as never);
    const r = await get("/search/facets?operation=rent&city=M%C3%A9rida");
    expect(r.status).toBe(200);
    expect(r.json).toEqual({ data: { state: [], city: [], zone: [], type: [] }, meta: { total: 7 } });
    expect(runFacets.mock.calls[0]![1]).toMatchObject({ operation: "rent", city: ["Mérida"] });
    expect(r.cache).toBe("public, max-age=15");
  });

  it("422 si se manda page, pageSize o sort (no aplican a las opciones)", async () => {
    for (const qs of ["page=1", "pageSize=10", "sort=recent"]) expect((await get(`/search/facets?${qs}`)).status).toBe(422);
    expect(runFacets).not.toHaveBeenCalled();
  });

  it("422 si el precio mínimo supera al máximo", async () => {
    expect((await get("/search/facets?minPrice=9&maxPrice=1")).status).toBe(422);
  });
});

describe("GET /properties/search/map", () => {
  const point = { id: "x", code: "COS-000001", title: "Casa", type: "house", operation: "sale", price: 1, city: "Mérida", state: "Yucatán", zone: null, bedrooms: 1, bathrooms: 1, builtAreaM2: 1, latitude: 20.9, longitude: -89.6 };
  const meta = { total: 2, withCoordinates: 2, inViewport: 2, returned: 2, truncated: false, withoutCoordinates: 0, limit: 2000 };

  it("arma los puntos: quita el id interno y convierte la ruta de la foto en URL", async () => {
    runMapSearch.mockResolvedValue({
      rows: [
        { ...point, imagePath: "p/1.jpg" },
        { ...point, code: "COS-000002", imagePath: null },
      ],
      meta,
    } as never);
    const r = await get("/search/map");
    expect(r.status).toBe(200);
    expect(r.json.data[0]).not.toHaveProperty("id");
    expect(r.json.data[0]).not.toHaveProperty("imagePath");
    expect(r.json.data[0].image).toContain("p/1.jpg");
    expect(r.json.data[1].image).toBeNull();
    expect(r.json.meta).toEqual(meta);
  });

  it("interpreta bbox como sur,oeste,norte,este y los filtros comunes", async () => {
    runMapSearch.mockResolvedValue({ rows: [], meta } as never);
    await get("/search/map?operation=sale&type=house&bbox=20.5,-90,21.5,-89");
    expect(runMapSearch.mock.calls[0]![1]).toMatchObject({ operation: "sale", type: ["house"], bbox: { south: 20.5, west: -90, north: 21.5, east: -89 } });
  });

  const badBbox: [string, string][] = [
    ["con 3 números", "1,2,3"],
    ["no numérico", "a,b,c,d"],
    ["sur mayor que norte", "22,-90,21,-89"],
    ["oeste mayor que este", "20,-88,21,-89"],
    ["fuera de rango", "-91,-90,21,-89"],
    ["con un valor vacío", "20,,21,-89"],
  ];
  for (const [name, bbox] of badBbox) {
    it(`422 con bbox ${name}`, async () => {
      expect((await get(`/search/map?bbox=${bbox}`)).status).toBe(422);
      expect(runMapSearch).not.toHaveBeenCalled();
    });
  }

  it("422 si se manda page o sort", async () => {
    expect((await get("/search/map?page=2")).status).toBe(422);
    expect((await get("/search/map?sort=recent")).status).toBe(422);
  });
});
