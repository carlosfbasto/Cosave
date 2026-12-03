import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * Ejecuta el SQL REAL de la migración de asesores en PGlite (PostgreSQL en WASM), partiendo de la tabla `Professional`
 * tal como era antes (con `verified`). Comprueba que no se pierde ningún dato: verificado → aprobado.
 */
const sql = readFileSync(new URL("../../prisma/migrations/20261203010000_asesores/migration.sql", import.meta.url), "utf8");
const P = (n: number) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
let db: PGlite;

beforeAll(async () => {
  db = await PGlite.create();
  await db.exec(`
    CREATE TABLE "Professional" (
      "id" UUID PRIMARY KEY, "profileId" UUID NOT NULL UNIQUE, "companyName" TEXT, "bio" TEXT, "licenseNo" TEXT,
      "verified" BOOLEAN NOT NULL DEFAULT false, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    ALTER TABLE "Professional" ENABLE ROW LEVEL SECURITY;
    INSERT INTO "Professional" ("id","profileId","companyName","bio","licenseNo","verified","createdAt") VALUES
      ('${P(1)}','${P(11)}','Casas Sur','Bio 1','LIC-1', true,  '2026-05-01 10:00:00'),
      ('${P(2)}','${P(12)}', NULL,       NULL,   NULL,   false, '2026-06-01 10:00:00');
  `);
  await db.exec(sql);
});
afterAll(async () => {
  await db.close();
});

const rows = async () => (await db.query<Record<string, any>>(`SELECT * FROM "Professional" ORDER BY "id"`)).rows;

describe("migración de asesores en PostgreSQL real", () => {
  it("lo verificado pasa a aprobado (con fecha de revisión) y lo demás a pendiente", async () => {
    const [a, b] = await rows();
    expect(a).toMatchObject({ status: "approved", companyName: "Casas Sur", bio: "Bio 1", licenseNo: "LIC-1" });
    expect(a!["reviewedAt"]).toEqual(a!["createdAt"]);
    expect(b).toMatchObject({ status: "pending", reviewedAt: null, companyName: null });
  });

  it("quita `verified` y agrega los campos nuevos con sus valores por defecto", async () => {
    const [a] = await rows();
    expect(a).not.toHaveProperty("verified");
    expect(a).toMatchObject({ reviewNote: null, showPhone: false });
    expect(a!["serviceAreas"]).toEqual([]);
  });

  it("el enum solo acepta los tres estados", async () => {
    await expect(db.exec(`UPDATE "Professional" SET "status" = 'verified' WHERE "id" = '${P(1)}'`)).rejects.toThrow(/invalid input value/i);
  });

  it("una fila nueva queda pendiente, sin teléfono público y con municipios vacíos", async () => {
    await db.exec(`INSERT INTO "Professional" ("id","profileId") VALUES ('${P(3)}','${P(13)}')`);
    const r = (await db.query<Record<string, any>>(`SELECT * FROM "Professional" WHERE "id" = '${P(3)}'`)).rows[0]!;
    expect(r).toMatchObject({ status: "pending", showPhone: false });
    expect(r["serviceAreas"]).toEqual([]);
  });

  it("crea el índice de estado y fecha, y conserva RLS", async () => {
    const idx = await db.query(`SELECT 1 FROM pg_indexes WHERE indexname = 'Professional_status_reviewedAt_idx'`);
    expect(idx.rows).toHaveLength(1);
    const rls = await db.query<{ relrowsecurity: boolean }>(`SELECT relrowsecurity FROM pg_class WHERE relname = 'Professional'`);
    expect(rls.rows[0]!.relrowsecurity).toBe(true);
  });

  it("el filtro por municipio de la ruta (arreglo que contiene un valor) funciona en PostgreSQL", async () => {
    await db.exec(`UPDATE "Professional" SET "serviceAreas" = ARRAY['Mérida','Valladolid'] WHERE "id" = '${P(1)}'`);
    const hit = await db.query(`SELECT "id" FROM "Professional" WHERE "serviceAreas" @> ARRAY['Mérida']::text[]`);
    expect(hit.rows).toHaveLength(1);
  });
});
