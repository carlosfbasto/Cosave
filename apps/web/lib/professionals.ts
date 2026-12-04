"use client";

import type { MyProfessional, ProfessionalInput, ProfessionalPatch, ProfessionalStatus, PublicProfessional } from "@cosave/shared";
import { api, apiRaw, ApiError } from "./api";

/** Directorio y alta de asesores (api `/professionals`). El alta solo existe con cuenta real. */

export async function fetchProfessionalsPage(q: { page: number; pageSize: number; city?: string; q?: string }, signal: AbortSignal) {
  const sp = new URLSearchParams({ page: String(q.page), pageSize: String(q.pageSize) });
  if (q.city) sp.set("city", q.city);
  if (q.q) sp.set("q", q.q);
  const body = await apiRaw<{ data: PublicProfessional[]; meta: { total: number } }>(`/professionals?${sp}`, { signal });
  return { items: body.data, total: body.meta.total };
}

/** `null` si no existe o no está aprobado (el api no distingue). */
export async function fetchProfessional(id: string, signal: AbortSignal): Promise<PublicProfessional | null> {
  try {
    return (await apiRaw<{ data: PublicProfessional }>(`/professionals/${encodeURIComponent(id)}`, { signal })).data;
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 422)) return null;
    throw err;
  }
}

/** Mi solicitud o perfil; `null` si aún no pedí el alta. */
export async function fetchMyProfessional(signal: AbortSignal): Promise<MyProfessional | null> {
  try {
    return (await apiRaw<{ data: MyProfessional }>("/professionals/me", { signal })).data;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

export const applyAsProfessional = (input: ProfessionalInput) => api<MyProfessional>("/professionals/me", { method: "POST", body: JSON.stringify(input) });
export const updateMyProfessional = (patch: ProfessionalPatch) => api<MyProfessional>("/professionals/me", { method: "PATCH", body: JSON.stringify(patch) });

/** Mensaje para la persona según lo que respondió el api. */
export function professionalErrorMessage(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.code === "already_applied") return "Ya pediste el alta como asesor. Recarga la página para ver su estado.";
    if (e.code === "license_locked") return e.message;
    if (e.code === "conflict") return e.message;
    if (e.code === "busy") return "El sistema está ocupado. Inténtalo de nuevo en unos segundos.";
    if (e.status === 422) return e.message && e.message !== "Datos inválidos" ? e.message : "Revisa los datos: hay un campo que no es válido.";
    if (e.status === 401) return "Tu sesión terminó. Inicia sesión de nuevo.";
  }
  return "No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.";
}

/** Fila del panel admin (incluye correo y licencia, que nunca son públicos). */
export interface AdminProfessionalRow {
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
  profile: { fullName: string; email: string; phone: string | null; role: string };
}
