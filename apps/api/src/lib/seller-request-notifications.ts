import type { Prisma } from "@prisma/client";
import { SELLER_REQUEST_KIND_ADMIN_LABEL, SELLER_REQUEST_KIND_LABEL, type SellerRequestKind, type SellerRequestStatus } from "@cosave/shared";

/**
 * Avisos `in_app` de las solicitudes de atención (M1, etapa 2). Solo campana: sin correo ni enlaces
 * (`matchPropertyId` y `matchSavedSearchId` vacíos) y sin copiar las notas del cliente.
 * Se crean ya entregados (`sent`), igual que los avisos de revisión de propiedades.
 *
 * `assigned` («En proceso») significa hoy que un administrador de COSAVE atiende la solicitud
 * (decisión del 2-dic-2026); los textos no nombran a ningún asesor.
 */

type Notice = Prisma.NotificationCreateManyInput;

export const inApp = (userId: string, subject: string, body: string, now: Date): Notice => ({
  userId,
  channel: "in_app",
  status: "sent",
  sentAt: now,
  subject,
  body,
});

/** Largo máximo del nombre en el aviso al admin; el mismo tope que acepta `PATCH /me`. */
export const NOTICE_NAME_MAX = 120;

/**
 * Nombre para el aviso al admin. Lo escribe el propio cliente (y al crear el perfil desde Supabase no tiene tope),
 * así que se colapsan los espacios y saltos de línea, se quitan caracteres de control y se recorta con «…».
 * Si no queda nada útil, uno genérico.
 */
export function displayName(fullName: string | null | undefined): string {
  const clean = (fullName ?? "").replace(/[\u0000-\u001f\u007f-\u009f]/g, " ").replace(/\s+/g, " ").trim();
  if (!clean) return "Una persona";
  const chars = [...clean]; // por puntos de código, para no partir un emoji o un carácter compuesto a la mitad
  return chars.length > NOTICE_NAME_MAX ? `${chars.slice(0, NOTICE_NAME_MAX - 1).join("").trimEnd()}…` : clean;
}

/**
 * Al crear una solicitud: un aviso a cada administrador (la lista ya debe excluir a quien la pidió)
 * y un acuse a quien la pidió.
 */
export function createdNotices(
  input: { sellerId: string; sellerName: string | null | undefined; kind: SellerRequestKind; adminIds: readonly string[] },
  now: Date = new Date(),
): Notice[] {
  const adminBody = `${displayName(input.sellerName)} pidió ${SELLER_REQUEST_KIND_ADMIN_LABEL[input.kind]}. Revísala en el panel de solicitudes.`;
  return [
    ...input.adminIds.filter((id) => id !== input.sellerId).map((id) => inApp(id, "Nueva solicitud de atención", adminBody, now)),
    inApp(
      input.sellerId,
      "Recibimos tu solicitud",
      `Tu solicitud para ${SELLER_REQUEST_KIND_LABEL[input.kind]} quedó pendiente. Un administrador de COSAVE la atenderá.`,
      now,
    ),
  ];
}

const STATUS_COPY: Record<SellerRequestStatus, { subject: string; body: (label: string) => string }> = {
  open: { subject: "Tu solicitud está pendiente", body: (l) => `Tu solicitud para ${l} volvió a quedar pendiente.` },
  assigned: { subject: "Tu solicitud está en proceso", body: (l) => `Un administrador de COSAVE ya está atendiendo tu solicitud para ${l}.` },
  closed: { subject: "Tu solicitud se cerró", body: (l) => `Tu solicitud para ${l} se cerró. Si necesitas algo más, puedes enviar una nueva.` },
};

/** Al cambiar el estado desde el admin: un aviso solo a quien la pidió. Sin cambio real de estado, ninguno. */
export function statusChangedNotices(
  input: { sellerId: string; kind: SellerRequestKind; from: SellerRequestStatus; to: SellerRequestStatus },
  now: Date = new Date(),
): Notice[] {
  if (input.from === input.to) return [];
  const { subject, body } = STATUS_COPY[input.to];
  return [inApp(input.sellerId, subject, body(SELLER_REQUEST_KIND_LABEL[input.kind]), now)];
}
