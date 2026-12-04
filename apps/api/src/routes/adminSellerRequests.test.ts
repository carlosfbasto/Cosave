import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { SignJWT } from "jose";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { FakeDb } from "../lib/seller-requests.fixtures.js";

// F4: listado del admin y avisos al cambiar el estado. Express real y base en memoria (sin red ni Supabase).
vi.mock("../lib/prisma.js", async () => {
  const { createFakeDb } = await import("../lib/seller-requests.fixtures.js");
  return { prisma: createFakeDb() };
});

const { app } = await import("../app.js");
const { prisma } = await import("../lib/prisma.js");
const db = prisma as unknown as FakeDb;

const ALICE = "00000000-0000-4000-8000-0000000000a1";
const BOB = "00000000-0000-4000-8000-0000000000b2";
const ADMIN = "00000000-0000-4000-8000-0000000000ad";

let server: Server;
let base: string;

beforeAll(async () => {
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", () => resolve()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

beforeEach(() => {
  db.rows.length = 0;
  db.notifications.length = 0;
  db.state.calls.length = 0;
  db.roles.clear();
  db.names.clear();
  db.roles.set(ADMIN, "admin");
  db.names.set(ALICE, "Alicia Pérez");
  db.names.set(BOB, "Beto Díaz");
});

const token = (sub: string) =>
  new SignJWT({ email: `${sub}@example.com` }).setProtectedHeader({ alg: "HS256" }).setSubject(sub).setExpirationTime("1h").sign(new TextEncoder().encode("secreto-solo-para-pruebas"));

async function call(path: string, as: string | null, method = "GET", body?: unknown) {
  const headers: Record<string, string> = {};
  if (as) headers["Authorization"] = `Bearer ${await token(as)}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(`${base}/api/v1${path}`, { method, headers, ...(body !== undefined && { body: JSON.stringify(body) }) });
  return { status: res.status, json: (await res.json()) as any };
}

describe("GET /admin/seller-requests", () => {
  it("el admin ve las de todas las personas, la más reciente primero, con el solicitante", async () => {
    const first = db.seed({ sellerId: ALICE, kind: "services", notes: "Fotos" });
    const second = db.seed({ sellerId: BOB, kind: "find_agent" });
    const r = await call("/admin/seller-requests", ADMIN);
    expect(r.status).toBe(200);
    expect(r.json.data.map((x: any) => x.id)).toEqual([second.id, first.id]);
    expect(r.json.data[1].seller).toEqual({ fullName: "Alicia Pérez", email: `${ALICE}@example.com` });
    expect(r.json.meta).toEqual({ page: 1, pageSize: 20, total: 2 });
  });

  it("solo expone lo que el panel necesita: sin sellerId ni agentId", async () => {
    db.seed({ sellerId: ALICE, kind: "services", notes: "Nota" });
    const [row] = (await call("/admin/seller-requests", ADMIN)).json.data;
    expect(Object.keys(row).sort()).toEqual(["createdAt", "id", "kind", "notes", "seller", "status"]);
  });

  it("filtra por estado", async () => {
    db.seed({ sellerId: ALICE, kind: "services", status: "open" });
    const closed = db.seed({ sellerId: ALICE, kind: "find_agent", status: "closed" });
    db.seed({ sellerId: BOB, kind: "services", status: "assigned" });
    const r = await call("/admin/seller-requests?status=closed", ADMIN);
    expect(r.json.data.map((x: any) => x.id)).toEqual([closed.id]);
    expect(r.json.meta.total).toBe(1);
  });

  it("pagina: página 2 de tamaño 2 con 5 solicitudes, y total completo", async () => {
    for (let i = 0; i < 5; i++) db.seed({ sellerId: i % 2 ? ALICE : BOB, kind: (["services", "find_agent", "self_publish"] as const)[i % 3]! });
    const r = await call("/admin/seller-requests?page=2&pageSize=2", ADMIN);
    expect(r.json.data).toHaveLength(2);
    expect(r.json.meta).toEqual({ page: 2, pageSize: 2, total: 5 });
    expect((await call("/admin/seller-requests?page=3&pageSize=2", ADMIN)).json.data).toHaveLength(1);
    expect((await call("/admin/seller-requests?page=4&pageSize=2", ADMIN)).json.data).toEqual([]);
  });

  it("sin solicitudes responde lista vacía y total 0", async () => {
    const r = await call("/admin/seller-requests", ADMIN);
    expect(r.json).toEqual({ data: [], meta: { page: 1, pageSize: 20, total: 0 } });
  });

  it("422 con estado desconocido, página 0 y tamaño mayor a 100", async () => {
    expect((await call("/admin/seller-requests?status=pendiente", ADMIN)).status).toBe(422);
    expect((await call("/admin/seller-requests?page=0", ADMIN)).status).toBe(422);
    expect((await call("/admin/seller-requests?pageSize=101", ADMIN)).status).toBe(422);
  });

  it("una persona sin rol admin recibe 403 y no ve las ajenas", async () => {
    db.seed({ sellerId: BOB, kind: "services" });
    const r = await call("/admin/seller-requests", ALICE);
    expect(r.status).toBe(403);
    expect(JSON.stringify(r.json)).not.toContain(BOB);
  });
});

describe("PATCH /admin/seller-requests/:id: avisos al solicitante", () => {
  const cases = [
    ["assigned", "Tu solicitud está en proceso"],
    ["closed", "Tu solicitud se cerró"],
  ] as const;

  for (const [status, subject] of cases) {
    it(`pasar a «${status}» avisa a quien la pidió, sin copiar sus notas`, async () => {
      const id = db.seed({ sellerId: ALICE, kind: "services", notes: "Dato privado del cliente" }).id;
      const r = await call(`/admin/seller-requests/${id}`, ADMIN, "PATCH", { status });
      expect(r.status).toBe(200);
      expect(db.notifications).toHaveLength(1);
      expect(db.notifications[0]).toMatchObject({ userId: ALICE, channel: "in_app", subject });
      expect(JSON.stringify(db.notifications)).not.toContain("Dato privado del cliente");
    });
  }

  it("reabrir avisa «pendiente»", async () => {
    const id = db.seed({ sellerId: ALICE, kind: "services", status: "closed" }).id;
    expect((await call(`/admin/seller-requests/${id}`, ADMIN, "PATCH", { status: "open" })).status).toBe(200);
    expect(db.notifications.map((n) => n.subject)).toEqual(["Tu solicitud está pendiente"]);
  });

  it("el mismo estado no avisa a nadie", async () => {
    const id = db.seed({ sellerId: ALICE, kind: "services", status: "assigned" }).id;
    expect((await call(`/admin/seller-requests/${id}`, ADMIN, "PATCH", { status: "assigned" })).status).toBe(200);
    expect(db.notifications).toHaveLength(0);
  });

  it("un 409 al reabrir no deja avisos ni cambia el estado", async () => {
    const closed = db.seed({ sellerId: ALICE, kind: "services", status: "closed" }).id;
    db.seed({ sellerId: ALICE, kind: "services", status: "open" });
    const r = await call(`/admin/seller-requests/${closed}`, ADMIN, "PATCH", { status: "open" });
    expect(r.status).toBe(409);
    expect(db.notifications).toHaveLength(0);
    expect(db.rows.find((x) => x.id === closed)!.status).toBe("closed");
  });

  it("el aviso va a quien pidió, no al administrador que cambia el estado", async () => {
    const id = db.seed({ sellerId: BOB, kind: "find_agent" }).id;
    await call(`/admin/seller-requests/${id}`, ADMIN, "PATCH", { status: "assigned" });
    expect(db.notifications.map((n) => n.userId)).toEqual([BOB]);
  });
});
