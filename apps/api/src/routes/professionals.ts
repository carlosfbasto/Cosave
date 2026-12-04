import { Router } from "express";
import { z } from "zod";
import { professionalInputSchema, professionalPatchSchema } from "@cosave/shared";
import { applyAsProfessional, getMine, getPublic, listPublic, updateMine } from "../lib/professionals.js";
import { handler } from "../lib/errors.js";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";

/**
 * Directorio público de asesores aprobados y «mi alta». El dueño de /me sale del token: ninguna ruta acepta un id de persona.
 * `/me` se declara ANTES de `/:id` para que no se tome «me» como un id.
 */
export const professionalsRouter = Router();

const listQuery = z.object({
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(12),
  city: z.string().trim().min(1).max(80).optional(),
  q: z.string().trim().min(1).max(80).optional(),
});

professionalsRouter.get(
  "/",
  handler(async (req, res) => {
    const q = listQuery.parse(req.query);
    const { data, total } = await listPublic(prisma, q);
    res.json({ data, meta: { page: q.page, pageSize: q.pageSize, total, totalPages: Math.ceil(total / q.pageSize) } });
  }),
);

professionalsRouter.get(
  "/me",
  requireAuth,
  handler(async (req, res) => {
    res.json({ data: await getMine(prisma, req.user!.id) });
  }),
);

/** 201; 409 `already_applied`; 422 con campos no permitidos o municipios fuera del catálogo. */
professionalsRouter.post(
  "/me",
  requireAuth,
  handler(async (req, res) => {
    const input = professionalInputSchema.parse(req.body ?? {});
    const row = await applyAsProfessional(prisma, req.user!.id, input);
    res.status(201).json({ data: row });
  }),
);

professionalsRouter.patch(
  "/me",
  requireAuth,
  handler(async (req, res) => {
    const patch = professionalPatchSchema.parse(req.body ?? {});
    res.json({ data: await updateMine(prisma, req.user!.id, patch) });
  }),
);

/** 404 si no existe o no está aprobado. */
professionalsRouter.get(
  "/:id",
  handler(async (req, res) => {
    const id = z.string().uuid().parse(req.params["id"]);
    res.json({ data: await getPublic(prisma, id) });
  }),
);
