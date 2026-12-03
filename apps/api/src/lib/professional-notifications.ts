import type { Prisma } from "@prisma/client";
import { displayName, inApp } from "./seller-request-notifications.js";

/**
 * Avisos `in_app` del alta de asesores (D2). Solo campana, sin correo ni enlaces, ya entregados.
 * No incluyen licencia ni teléfono. El motivo del rechazo SÍ va a quien se rechaza (es para que corrija).
 */
type Notice = Prisma.NotificationCreateManyInput;

/** Al pedir el alta (o reenviar tras un rechazo): acuse a la persona y aviso a cada admin (sin ella misma). */
export function appliedNotices(
  input: { profileId: string; name: string | null | undefined; adminIds: readonly string[]; resubmitted?: boolean },
  now: Date = new Date(),
): Notice[] {
  const adminBody = `${displayName(input.name)} ${input.resubmitted ? "corrigió y reenvió" : "pidió"} su alta como asesor. Revísala en el panel de asesores.`;
  return [
    ...input.adminIds.filter((id) => id !== input.profileId).map((id) => inApp(id, "Nueva solicitud de asesor", adminBody, now)),
    inApp(input.profileId, "Recibimos tu solicitud de asesor", "Un administrador de COSAVE la revisará y te avisaremos aquí.", now),
  ];
}

/** Al resolver: aprobado, o rechazado/suspendido con el motivo. */
export function reviewedNotice(input: { profileId: string; status: "approved" | "rejected"; note: string | null }, now: Date = new Date()): Notice {
  return input.status === "approved"
    ? inApp(input.profileId, "Ya eres asesor de COSAVE", "Tu solicitud fue aprobada. Tu perfil ya aparece en el directorio de asesores.", now)
    : inApp(input.profileId, "Tu solicitud de asesor necesita cambios", `${input.note ?? "Revisa tus datos."} Puedes corregirlos y volver a enviarla desde tu perfil.`, now);
}
