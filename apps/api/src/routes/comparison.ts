import { Router } from "express";
import { z } from "zod";
import { handler } from "../lib/errors.js";
import { addToComparison, clearComparison, listComparison, removeFromComparison } from "../lib/comparison.js";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";

/**
 * Comparador de la persona con sesión (hasta 4 propiedades, ver lib/comparison.ts). El dueño sale del token: ningún
 * endpoint acepta `userId`.
 */
export const comparisonRouter = Router();
comparisonRouter.use(requireAuth);

const codeParam = z.object({ code: z.string().trim().min(1).max(40) });

comparisonRouter.get(
  "/",
  handler(async (req, res) => {
    res.json({ data: await listComparison(prisma, req.user!.id) });
  }),
);

/** Idempotente. 404, 409 `unavailable` o `comparison_full`, 503 `busy`. */
comparisonRouter.put(
  "/:code",
  handler(async (req, res) => {
    const { code } = codeParam.parse(req.params);
    await addToComparison(prisma, req.user!.id, code);
    res.json({ data: { code, inComparison: true } });
  }),
);

/** Vaciar la lista. Se declara antes que `/:code` por claridad; no hay conflicto porque no lleva parámetro. */
comparisonRouter.delete(
  "/",
  handler(async (req, res) => {
    await clearComparison(prisma, req.user!.id);
    res.status(204).end();
  }),
);

comparisonRouter.delete(
  "/:code",
  handler(async (req, res) => {
    const { code } = codeParam.parse(req.params);
    await removeFromComparison(prisma, req.user!.id, code);
    res.status(204).end();
  }),
);
