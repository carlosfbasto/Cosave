import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { Prisma } from "@prisma/client";
import { SignJWT } from "jose";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { COMPARISON_MAX, comparisonItemSchema } from "@cosave/shared";
import { comparisonLockKey } from "../lib/comparison.js";
import type { ComparisonFakeDb } from "../lib/comparison.fixtures.js";

// Comparador (D1): rutas con Express real y base en memoria (sin red ni Supabase). NO prueba concurrencia.
vi.mock("../lib/prisma.js", async () => {
  const { createComparisonFakeDb } = await import("../lib/comparison.fixtures.js");
  return { prisma: createComparisonFakeDb() };
});

const { app } = await import("../app.js");
const { prisma } = await import("../lib/prisma.js");
const db = prisma as unknown as ComparisonFakeDb;

const ALICE = "00000000-0000-4000-8000-0000000000a1";
const BOB = "00000000-0000-4000-8000-0000000000b2";

let server: Server;
let base: string;
beforeAll(async () => {
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", () => resolve()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));
beforeEach(() => {
  db.properties.length = 0;
  db.items.length = 0;
  db.roles.clear();
  db.state.calls.length = 0;
  db.state.txOptions.length = 0;
  db.state.failNextTransaction = undefined;
});

const token = (sub: string) =>
  new SignJWT({ email: `${sub}@example.com` }).setProtectedHeader({ alg: "HS256" }).setSubject(sub).setExpirationTime("1h").sign(new TextEncoder().encode("secreto-solo-para-pruebas"));

async function call(path: string, as: string | null, method = "GET") {
  const headers: Record<string, string> = {};
  if (as) headers["Authorization"] = `Bearer ${await token(as)}`;
  const res = await fetch(`${base}/api/v1/comparison${path}`, { method, headers });
  const text = await res.text();
  return { status: res.status, json: text ? (JSON.parse(text) as any) : null };
}
const put = (code: string, as: string | null = ALICE) => call(`/${code}`, as, "PUT");
const codes = (r: { json: any }) => r.json.data.map((i: any) => i.code);

describe("sin sesión", () => {
  it("401 en las cuatro rutas", async () => {
    db.seedProperty({ publicCode: "COS-1" });
    expect((await call("", null)).status).toBe(401);
    expect((await put("COS-1", null)).status).toBe(401);
    expect((await call("/COS-1", null, "DELETE")).status).toBe(401);
    expect((await call("", null, "DELETE")).status).toBe(401);
  });
});

describe("GET /comparison", () => {
  it("lista vacía al inicio", async () => {
    const r = await call("", ALICE);
    expect(r.status).toBe(200);
    expect(r.json).toEqual({ data: [] });
  });

  it("devuelve los campos que se comparan, con el esquema compartido y sin ids internos", async () => {
    const p = db.seedProperty({ publicCode: "COS-1", maintenanceFee: 900 });
    db.seedItem(ALICE, p);
    const [item] = (await call("", ALICE)).json.data;
    expect(comparisonItemSchema.parse(item)).toEqual(item);
    expect(item).toMatchObject({ code: "COS-1", price: 1_500_000, maintenanceFee: 900, city: "Mérida", state: "Yucatán", bedrooms: 3, builtAreaM2: 150, amenities: ["pool"] });
    expect(item.coverImage).toContain("p/portada.jpg");
    expect(Object.keys(item)).not.toContain("id");
    expect(Object.keys(item)).not.toContain("propertyId");
    expect(Object.keys(item)).not.toContain("userId");
  });

  it("ordena de la más antigua a la más nueva", async () => {
    for (const c of ["COS-1", "COS-2", "COS-3"]) db.seedItem(ALICE, db.seedProperty({ publicCode: c }));
    expect(codes(await call("", ALICE))).toEqual(["COS-1", "COS-2", "COS-3"]);
  });

  it("cada persona ve solo la suya", async () => {
    db.seedItem(ALICE, db.seedProperty({ publicCode: "COS-A" }));
    db.seedItem(BOB, db.seedProperty({ publicCode: "COS-B" }));
    expect(codes(await call("", ALICE))).toEqual(["COS-A"]);
    expect(codes(await call("", BOB))).toEqual(["COS-B"]);
  });

  it("conserva una propiedad que se retiró y la marca con su estado", async () => {
    db.seedItem(ALICE, db.seedProperty({ publicCode: "COS-1", status: "archived" }));
    const [item] = (await call("", ALICE)).json.data;
    expect(item).toMatchObject({ code: "COS-1", status: "archived" });
  });

  it("no acepta elegir otra persona por parámetros", async () => {
    db.seedItem(BOB, db.seedProperty({ publicCode: "COS-B" }));
    const res = await fetch(`${base}/api/v1/comparison?userId=${BOB}`, { headers: { Authorization: `Bearer ${await token(ALICE)}` } });
    expect(((await res.json()) as any).data).toEqual([]);
  });
});

describe("PUT /comparison/:code", () => {
  it("agrega y responde con el código", async () => {
    db.seedProperty({ publicCode: "COS-1" });
    const r = await put("COS-1");
    expect(r.status).toBe(200);
    expect(r.json).toEqual({ data: { code: "COS-1", inComparison: true } });
    expect(codes(await call("", ALICE))).toEqual(["COS-1"]);
  });

  it("es idempotente: agregar dos veces no duplica", async () => {
    db.seedProperty({ publicCode: "COS-1" });
    await put("COS-1");
    expect((await put("COS-1")).status).toBe(200);
    expect(db.items).toHaveLength(1);
  });

  it("404 si no existe", async () => {
    const r = await put("COS-NO");
    expect(r.status).toBe(404);
    expect(r.json.error.code).toBe("not_found");
  });

  it("409 unavailable si no está publicada, y no se guarda", async () => {
    for (const status of ["draft", "pending", "paused", "sold", "rented", "rejected", "archived"]) {
      db.seedProperty({ publicCode: `COS-${status}`, status });
      const r = await put(`COS-${status}`);
      expect(r.status, status).toBe(409);
      expect(r.json.error.code).toBe("unavailable");
    }
    expect(db.items).toHaveLength(0);
  });

  it("422 con un código vacío o demasiado largo", async () => {
    expect((await put("%20")).status).toBe(422);
    expect((await put("X".repeat(41))).status).toBe(422);
  });

  it(`permite hasta ${COMPARISON_MAX} y la siguiente da 409 comparison_full`, async () => {
    for (let i = 1; i <= COMPARISON_MAX + 1; i++) db.seedProperty({ publicCode: `COS-${i}` });
    for (let i = 1; i <= COMPARISON_MAX; i++) expect((await put(`COS-${i}`)).status).toBe(200);
    const full = await put(`COS-${COMPARISON_MAX + 1}`);
    expect(full.status).toBe(409);
    expect(full.json.error.code).toBe("comparison_full");
    expect(db.items).toHaveLength(COMPARISON_MAX);
  });

  it("con la lista llena, agregar una que ya está sigue siendo 200", async () => {
    for (let i = 1; i <= COMPARISON_MAX; i++) db.seedItem(ALICE, db.seedProperty({ publicCode: `COS-${i}` }));
    expect((await put("COS-1")).status).toBe(200);
    expect(db.items).toHaveLength(COMPARISON_MAX);
  });

  it("al quitar una se libera el espacio", async () => {
    for (let i = 1; i <= COMPARISON_MAX + 1; i++) db.seedProperty({ publicCode: `COS-${i}` });
    for (let i = 1; i <= COMPARISON_MAX; i++) await put(`COS-${i}`);
    await call("/COS-1", ALICE, "DELETE");
    expect((await put(`COS-${COMPARISON_MAX + 1}`)).status).toBe(200);
  });

  it("el tope es por persona: otra puede tener su propia lista llena", async () => {
    for (let i = 1; i <= COMPARISON_MAX; i++) db.seedItem(ALICE, db.seedProperty({ publicCode: `COS-${i}` }));
    db.seedProperty({ publicCode: "COS-X" });
    expect((await put("COS-X", BOB)).status).toBe(200);
    expect(codes(await call("", BOB))).toEqual(["COS-X"]);
  });

  it("toma el candado de la persona ANTES de contar y de insertar", async () => {
    db.seedProperty({ publicCode: "COS-1" });
    await put("COS-1");
    const calls = db.state.calls;
    const lock = calls.indexOf(`lock:${comparisonLockKey(ALICE)}`);
    expect(lock).toBeGreaterThanOrEqual(0);
    expect(lock).toBeLessThan(calls.indexOf("count"));
    expect(lock).toBeLessThan(calls.indexOf("create"));
    expect(calls.indexOf("lock_timeout")).toBeLessThan(lock);
  });

  it("el candado es distinto para cada persona", () => {
    expect(comparisonLockKey(ALICE)).not.toBe(comparisonLockKey(BOB));
  });

  it("un timeout de la transacción responde 503 busy, no 409 ni 500", async () => {
    db.seedProperty({ publicCode: "COS-1" });
    db.state.failNextTransaction = new Prisma.PrismaClientKnownRequestError("timeout", { code: "P2028", clientVersion: "6" });
    const r = await put("COS-1");
    expect(r.status).toBe(503);
    expect(r.json.error.code).toBe("busy");
    expect(db.items).toHaveLength(0);
  });

  it("usa una transacción corta con nivel ReadCommitted", async () => {
    db.seedProperty({ publicCode: "COS-1" });
    await put("COS-1");
    expect(db.state.txOptions[0]).toMatchObject({ isolationLevel: "ReadCommitted", maxWait: 5000, timeout: 10000 });
  });
});

describe("DELETE", () => {
  it("quita una propiedad (204) y deja las demás", async () => {
    db.seedItem(ALICE, db.seedProperty({ publicCode: "COS-1" }));
    db.seedItem(ALICE, db.seedProperty({ publicCode: "COS-2" }));
    const r = await call("/COS-1", ALICE, "DELETE");
    expect(r.status).toBe(204);
    expect(codes(await call("", ALICE))).toEqual(["COS-2"]);
  });

  it("quitar una que no estaba no es error", async () => {
    expect((await call("/COS-NO", ALICE, "DELETE")).status).toBe(204);
  });

  it("se permite quitar una que ya no está publicada", async () => {
    db.seedItem(ALICE, db.seedProperty({ publicCode: "COS-1", status: "archived" }));
    expect((await call("/COS-1", ALICE, "DELETE")).status).toBe(204);
    expect(db.items).toHaveLength(0);
  });

  it("no toca la lista de otra persona", async () => {
    const p = db.seedProperty({ publicCode: "COS-1" });
    db.seedItem(ALICE, p);
    db.seedItem(BOB, p);
    await call("/COS-1", ALICE, "DELETE");
    expect(codes(await call("", BOB))).toEqual(["COS-1"]);
  });

  it("vaciar borra toda mi lista y solo la mía", async () => {
    db.seedItem(ALICE, db.seedProperty({ publicCode: "COS-1" }));
    db.seedItem(ALICE, db.seedProperty({ publicCode: "COS-2" }));
    db.seedItem(BOB, db.seedProperty({ publicCode: "COS-3" }));
    expect((await call("", ALICE, "DELETE")).status).toBe(204);
    expect(db.items.map((i) => i.userId)).toEqual([BOB]);
  });
});
