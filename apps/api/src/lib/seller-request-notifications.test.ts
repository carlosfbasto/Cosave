import type { PrismaClient } from "@prisma/client";
import { Prisma } from "@prisma/client";
import { SELLER_REQUEST_KINDS, SELLER_REQUEST_STATUSES } from "@cosave/shared";
import { describe, expect, it } from "vitest";
import { createdNotices, displayName, NOTICE_NAME_MAX, statusChangedNotices } from "./seller-request-notifications.js";
import { changeSellerRequestStatus, createSellerRequest } from "./seller-requests.js";
import { createFakeDb } from "./seller-requests.fixtures.js";

// Avisos `in_app` de solicitudes (M1, etapa 2). Base en memoria: NO prueba concurrencia.
const asDb = (db: ReturnType<typeof createFakeDb>) => db as unknown as PrismaClient;
const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const ADMIN1 = "00000000-0000-4000-8000-0000000000a1";
const ADMIN2 = "00000000-0000-4000-8000-0000000000a2";
const NOW = new Date("2026-12-02T12:00:00Z");

const fail = async (p: Promise<unknown>) => p.then(() => undefined, (e: unknown) => e);

describe("textos de los avisos", () => {
  it("al crear: un aviso por admin y un acuse al solicitante, solo in_app, entregados y sin enlaces", () => {
    const notices = createdNotices({ sellerId: A, sellerName: "Ana López", kind: "find_agent", adminIds: [ADMIN1, ADMIN2] }, NOW);
    expect(notices).toEqual([
      { userId: ADMIN1, channel: "in_app", status: "sent", sentAt: NOW, subject: "Nueva solicitud de atención", body: "Ana López pidió encontrar un asesor. Revísala en el panel de solicitudes." },
      { userId: ADMIN2, channel: "in_app", status: "sent", sentAt: NOW, subject: "Nueva solicitud de atención", body: "Ana López pidió encontrar un asesor. Revísala en el panel de solicitudes." },
      {
        userId: A,
        channel: "in_app",
        status: "sent",
        sentAt: NOW,
        subject: "Recibimos tu solicitud",
        body: "Tu solicitud para encontrar un asesor quedó pendiente. Un administrador de COSAVE la atenderá.",
      },
    ]);
  });

  it("cada tipo tiene su texto, en segunda persona para el cliente y en tercera para el admin", () => {
    const [admin, own] = createdNotices({ sellerId: A, sellerName: "Ana", kind: "self_publish", adminIds: [ADMIN1] }, NOW);
    expect(admin!.body).toBe("Ana pidió publicar por su cuenta. Revísala en el panel de solicitudes.");
    expect(own!.body).toContain("Tu solicitud para publicar por tu cuenta");
    const [, svc] = createdNotices({ sellerId: A, sellerName: "Ana", kind: "services", adminIds: [ADMIN1] }, NOW);
    expect(svc!.body).toContain("recibir información sobre servicios");
    for (const kind of SELLER_REQUEST_KINDS) {
      for (const n of createdNotices({ sellerId: A, sellerName: "Ana", kind, adminIds: [ADMIN1] }, NOW)) expect(n.body).not.toContain("undefined");
    }
  });

  it("el solicitante nunca recibe el aviso de admin, aunque sea admin", () => {
    const notices = createdNotices({ sellerId: ADMIN1, sellerName: "Admin", kind: "services", adminIds: [ADMIN1, ADMIN2] }, NOW);
    expect(notices.map((n) => [n.userId, n.subject])).toEqual([
      [ADMIN2, "Nueva solicitud de atención"],
      [ADMIN1, "Recibimos tu solicitud"],
    ]);
  });

  it("sin nombre útil usa uno genérico; sin admins solo queda el acuse", () => {
    for (const sellerName of [null, undefined, "", "   "]) {
      const [admin] = createdNotices({ sellerId: A, sellerName, kind: "services", adminIds: [ADMIN1] }, NOW);
      expect(admin!.body.startsWith("Una persona pidió")).toBe(true);
    }
    expect(createdNotices({ sellerId: A, sellerName: "Ana", kind: "services", adminIds: [] }, NOW).map((n) => n.userId)).toEqual([A]);
  });

  it("el nombre del cliente se limpia: sin saltos de línea ni caracteres de control, y recortado", () => {
    expect(displayName("  Ana\n\nLópez\t ")).toBe("Ana López");
    expect(displayName("Ana\u0000\u0007López")).toBe("Ana López");
    expect(displayName("\n\t\u0000")).toBe("Una persona");
    const long = displayName("x".repeat(500));
    expect([...long]).toHaveLength(NOTICE_NAME_MAX);
    expect(long.endsWith("…")).toBe(true);
    expect(displayName("y".repeat(NOTICE_NAME_MAX))).toBe("y".repeat(NOTICE_NAME_MAX)); // justo en el tope, intacto
    const emoji = displayName("😀".repeat(200)); // no parte un emoji a la mitad
    expect([...emoji]).toHaveLength(NOTICE_NAME_MAX);
    expect(emoji).not.toMatch(/[\ud800-\udbff](?![\udc00-\udfff])/);
    const [admin] = createdNotices({ sellerId: A, sellerName: "URGENTE\nllama al 555\n".repeat(50), kind: "services", adminIds: [ADMIN1] }, NOW);
    expect(admin!.body).not.toContain("\n");
    expect(admin!.body.length).toBeLessThan(NOTICE_NAME_MAX * 2 + 80);
  });

  it("cambio de estado: un aviso solo al solicitante con el texto de cada estado; mismo estado → ninguno", () => {
    const at = (to: "open" | "assigned" | "closed", from: "open" | "assigned" | "closed" = "open") =>
      statusChangedNotices({ sellerId: A, kind: "find_agent", from, to }, NOW);
    expect(at("assigned")).toEqual([
      { userId: A, channel: "in_app", status: "sent", sentAt: NOW, subject: "Tu solicitud está en proceso", body: "Un administrador de COSAVE ya está atendiendo tu solicitud para encontrar un asesor." },
    ]);
    expect(at("closed")[0]).toMatchObject({ subject: "Tu solicitud se cerró", body: "Tu solicitud para encontrar un asesor se cerró. Si necesitas algo más, puedes enviar una nueva." });
    expect(at("open", "closed")[0]).toMatchObject({ subject: "Tu solicitud está pendiente", body: "Tu solicitud para encontrar un asesor volvió a quedar pendiente." });
    for (const s of SELLER_REQUEST_STATUSES) expect(at(s, s)).toEqual([]);
  });

  it("ningún aviso lleva enlace ni copia las notas", () => {
    const all = [
      ...createdNotices({ sellerId: A, sellerName: "Ana", kind: "services", adminIds: [ADMIN1] }, NOW),
      ...statusChangedNotices({ sellerId: A, kind: "services", from: "open", to: "closed" }, NOW),
    ];
    for (const n of all) {
      expect(n.matchPropertyId).toBeUndefined();
      expect(n.matchSavedSearchId).toBeUndefined();
    }
  });
});

describe("avisos al crear una solicitud", () => {
  const withAdmins = () => {
    const db = createFakeDb();
    db.roles.set(ADMIN1, "admin").set(ADMIN2, "admin").set(B, "seller");
    db.names.set(A, "Ana López");
    return db;
  };

  it("avisa a cada admin y al solicitante, no a otros usuarios, y sin copiar las notas", async () => {
    const db = withAdmins();
    await createSellerRequest(asDb(db), A, { kind: "services", notes: "Mi teléfono es 555" });
    expect(db.notifications.map((n) => n.userId).sort()).toEqual([A, ADMIN1, ADMIN2].sort());
    expect(db.notifications.every((n) => n.channel === "in_app")).toBe(true);
    expect(db.notifications.some((n) => n.body.includes("555"))).toBe(false);
  });

  it("sin administradores la solicitud se crea igual, con el acuse", async () => {
    const db = createFakeDb();
    await createSellerRequest(asDb(db), A, { kind: "services" });
    expect(db.rows).toHaveLength(1);
    expect(db.notifications.map((n) => n.userId)).toEqual([A]);
  });

  it("un 409 por duplicado no deja avisos", async () => {
    const db = withAdmins();
    db.seed({ sellerId: A, kind: "services", status: "assigned" });
    expect(await fail(createSellerRequest(asDb(db), A, { kind: "services" }))).toMatchObject({ status: 409 });
    expect(db.notifications).toEqual([]);
  });

  it("un 503 (transacción que no llega a ejecutarse) no deja avisos", async () => {
    const db = withAdmins();
    db.state.failNextTransaction = new Prisma.PrismaClientKnownRequestError("timeout", { code: "P2028", clientVersion: "6" });
    expect(await fail(createSellerRequest(asDb(db), A, { kind: "services" }))).toMatchObject({ status: 503 });
    expect(db.notifications).toEqual([]);
  });
});

describe("avisos al cambiar el estado desde el admin", () => {
  it("avisa solo al dueño de la solicitud, nunca a los admins ni a otra persona", async () => {
    const db = createFakeDb();
    db.roles.set(ADMIN1, "admin");
    const mine = db.seed({ sellerId: A, kind: "find_agent" });
    db.seed({ sellerId: B, kind: "find_agent" });
    await changeSellerRequestStatus(asDb(db), mine.id, "assigned");
    await changeSellerRequestStatus(asDb(db), mine.id, "closed");
    expect(db.notifications.map((n) => [n.userId, n.subject])).toEqual([
      [A, "Tu solicitud está en proceso"],
      [A, "Tu solicitud se cerró"],
    ]);
  });

  it("sin cambio real de estado no hay aviso", async () => {
    const db = createFakeDb();
    const r = db.seed({ sellerId: A, kind: "services", status: "assigned" });
    await changeSellerRequestStatus(asDb(db), r.id, "assigned");
    expect(db.notifications).toEqual([]);
    expect(db.state.calls).not.toContain("notification.createMany");
  });

  it("una reapertura rechazada (409) no deja avisos ni cambia el estado", async () => {
    const db = createFakeDb();
    const closed = db.seed({ sellerId: A, kind: "services", status: "closed" });
    db.seed({ sellerId: A, kind: "services", status: "open" });
    expect(await fail(changeSellerRequestStatus(asDb(db), closed.id, "open"))).toMatchObject({ status: 409 });
    expect(db.notifications).toEqual([]);
    expect(closed.status).toBe("closed");
  });

  it("reabrir una cerrada avisa que volvió a estar pendiente", async () => {
    const db = createFakeDb();
    const closed = db.seed({ sellerId: A, kind: "self_publish", status: "closed" });
    await changeSellerRequestStatus(asDb(db), closed.id, "open");
    expect(db.notifications).toEqual([
      expect.objectContaining({ userId: A, subject: "Tu solicitud está pendiente", body: "Tu solicitud para publicar por tu cuenta volvió a quedar pendiente." }),
    ]);
  });
});
