import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * Ejecuta el SQL REAL de la migración del comparador en PGlite (PostgreSQL en WASM). Solo se crean las dos tablas que
 * referencia (`Profile` y `Property`, mínimas). Comprueba clave compuesta, cascadas y RLS. No prueba concurrencia.
 */
const sql = readFileSync(new URL("../../prisma/migrations/20261203000000_comparador/migration.sql", import.meta.url), "utf8");
const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const P1 = "00000000-0000-4000-8000-000000000001";
const P2 = "00000000-0000-4000-8000-000000000002";
let db: PGlite;

beforeAll(async () => {
  db = await PGlite.create();
  await db.exec(`CREATE TABLE "Profile" ("id" UUID PRIMARY KEY); CREATE TABLE "Property" ("id" UUID PRIMARY KEY);`);
  await db.exec(sql);
  await db.exec(`INSERT INTO "Profile" VALUES ('${A}'), ('${B}'); INSERT INTO "Property" VALUES ('${P1}'), ('${P2}');`);
});
afterAll(async () => {
  await db.close();
});

const count = async (where = "TRUE") => Number((await db.query<{ n: string }>(`SELECT count(*) AS n FROM "ComparisonItem" WHERE ${where}`)).rows[0]!.n);

describe("migración del comparador en PostgreSQL real", () => {
  it("crea la tabla con RLS activo", async () => {
    const r = await db.query<{ relrowsecurity: boolean }>(`SELECT relrowsecurity FROM pg_class WHERE relname = 'ComparisonItem'`);
    expect(r.rows[0]!.relrowsecurity).toBe(true);
  });

  it("la clave compuesta impide duplicar la misma propiedad para la misma persona", async () => {
    await db.exec(`INSERT INTO "ComparisonItem" ("userId","propertyId") VALUES ('${A}','${P1}')`);
    await expect(db.exec(`INSERT INTO "ComparisonItem" ("userId","propertyId") VALUES ('${A}','${P1}')`)).rejects.toThrow(/duplicate key|unique/i);
    await db.exec(`INSERT INTO "ComparisonItem" ("userId","propertyId") VALUES ('${B}','${P1}')`);
    expect(await count()).toBe(2);
  });

  it("rechaza personas o propiedades inexistentes (llaves foráneas)", async () => {
    await expect(db.exec(`INSERT INTO "ComparisonItem" ("userId","propertyId") VALUES ('${A}','00000000-0000-4000-8000-0000000000ff')`)).rejects.toThrow(/foreign key/i);
    await expect(db.exec(`INSERT INTO "ComparisonItem" ("userId","propertyId") VALUES ('00000000-0000-4000-8000-0000000000ff','${P2}')`)).rejects.toThrow(/foreign key/i);
  });

  it("borrar una propiedad vacía sus filas y borrar una persona vacía las suyas", async () => {
    await db.exec(`INSERT INTO "ComparisonItem" ("userId","propertyId") VALUES ('${A}','${P2}')`);
    await db.exec(`DELETE FROM "Property" WHERE "id" = '${P2}'`);
    expect(await count(`"propertyId" = '${P2}'`)).toBe(0);
    await db.exec(`DELETE FROM "Profile" WHERE "id" = '${B}'`);
    expect(await count(`"userId" = '${B}'`)).toBe(0);
    expect(await count(`"userId" = '${A}'`)).toBe(1);
  });
});
