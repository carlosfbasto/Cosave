import { z } from "zod";

/**
 * Alta y directorio de asesores (tabla `Professional`). Diseño: docs/plans/diseno-d2-asesores.md.
 * Sin leads, sin asignar asesores a propiedades o solicitudes y sin planes de pago.
 */
export const PROFESSIONAL_STATUSES = ["pending", "approved", "rejected"] as const;
export const professionalStatusSchema = z.enum(PROFESSIONAL_STATUSES);
export type ProfessionalStatus = z.infer<typeof professionalStatusSchema>;

export const PROFESSIONAL_STATUS_LABEL: Record<ProfessionalStatus, string> = {
  pending: "Pendiente",
  approved: "Aprobado",
  rejected: "Necesita cambios",
};

export const PROFESSIONAL_LIMITS = {
  companyMax: 120,
  bioMax: 600,
  licenseMax: 60,
  noteMax: 500,
  serviceAreasMax: 10,
  areaMax: 80,
} as const;

const NUL = /\u0000/;
/** Texto opcional: se recorta; vacío = sin valor (null). */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((v) => !NUL.test(v), { message: "Caracteres no permitidos" })
    .nullish()
    .transform((v) => (v ? v : null));

const area = z
  .string()
  .trim()
  .min(1)
  .max(PROFESSIONAL_LIMITS.areaMax)
  .refine((v) => !NUL.test(v), { message: "Caracteres no permitidos" });

const fields = {
  companyName: optionalText(PROFESSIONAL_LIMITS.companyMax),
  bio: optionalText(PROFESSIONAL_LIMITS.bioMax),
  licenseNo: optionalText(PROFESSIONAL_LIMITS.licenseMax),
  serviceAreas: z.array(area).max(PROFESSIONAL_LIMITS.serviceAreasMax).default([]),
  showPhone: z.boolean().default(false),
};

/** Cuerpo de `POST /professionals/me`. Estricto: cualquier otro campo se rechaza. */
export const professionalInputSchema = z.object(fields).strict();
export type ProfessionalInput = z.infer<typeof professionalInputSchema>;

/** Cuerpo de `PATCH /professionals/me`: solo lo que se manda cambia; al menos un campo. */
export const professionalPatchSchema = z
  .object({
    companyName: fields.companyName.optional(),
    bio: fields.bio.optional(),
    licenseNo: fields.licenseNo.optional(),
    serviceAreas: fields.serviceAreas.optional(),
    showPhone: z.boolean().optional(),
  })
  .strict()
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: "No hay nada que cambiar" });
export type ProfessionalPatch = z.infer<typeof professionalPatchSchema>;

/** Cuerpo de `PATCH /admin/professionals/:id`. El motivo es obligatorio al rechazar. */
export const professionalReviewSchema = z
  .object({ status: z.enum(["approved", "rejected"]), note: optionalText(PROFESSIONAL_LIMITS.noteMax).optional() })
  .strict()
  .superRefine((v, ctx) => {
    if (v.status === "rejected" && !v.note) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["note"], message: "Indica el motivo para que la persona pueda corregirlo" });
  });
export type ProfessionalReview = z.infer<typeof professionalReviewSchema>;

/** Perfil público del directorio: sin correo, licencia, motivo de revisión ni id de la cuenta. */
export interface PublicProfessional {
  id: string;
  fullName: string;
  companyName: string | null;
  bio: string | null;
  serviceAreas: string[];
  /** Solo si la persona lo permitió y tiene teléfono. */
  phone: string | null;
  approvedAt: string | null;
}

/** Mi solicitud o perfil: lo que ve la propia persona (incluye licencia y motivo). */
export interface MyProfessional {
  id: string;
  status: ProfessionalStatus;
  companyName: string | null;
  bio: string | null;
  licenseNo: string | null;
  serviceAreas: string[];
  showPhone: boolean;
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
}
