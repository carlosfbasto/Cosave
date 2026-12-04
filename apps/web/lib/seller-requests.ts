"use client";

import { useCallback, useEffect, useState } from "react";
import { isOpenSellerRequestStatus, type SellerRequestKind, type SellerRequestStatus } from "@cosave/shared";
import { api, apiRaw, ApiError } from "./api";

/** Solicitud general de atención (`/seller-requests`). Solo existe con cuenta real: las demo no la usan. */
export interface SellerRequestItem {
  id: string;
  kind: SellerRequestKind;
  status: SellerRequestStatus;
  notes: string | null;
  createdAt: string;
}

/** Crea una solicitud. Lanza `ApiError` (409 `request_already_open`, 503 `busy`, 422…). */
export async function createSellerRequest(kind: SellerRequestKind, notes: string): Promise<SellerRequestItem> {
  const text = notes.trim();
  return api<SellerRequestItem>("/seller-requests", {
    method: "POST",
    body: JSON.stringify(text ? { kind, notes: text } : { kind }),
  });
}

/** Mensaje para la persona según lo que respondió el api. */
export function sellerRequestErrorMessage(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.code === "request_already_open") return "Ya tienes una solicitud abierta de este tipo. Actualizamos su estado.";
    if (e.code === "busy") return "El sistema está ocupado. Inténtalo de nuevo en unos segundos.";
    if (e.status === 422) return "Revisa la nota: no puede pasar de 500 caracteres.";
    if (e.status === 401) return "Tu sesión terminó. Inicia sesión de nuevo.";
  }
  return "No se pudo enviar la solicitud. Revisa tu conexión e inténtalo de nuevo.";
}

/** Una página de mis solicitudes (`GET /seller-requests?page&pageSize`): solo las de la sesión, más recientes primero. */
export async function fetchMySellerRequestsPage(page: number, pageSize: number, signal: AbortSignal): Promise<{ items: SellerRequestItem[]; total: number }> {
  const body = await apiRaw<{ data: SellerRequestItem[]; meta: { total: number } }>(`/seller-requests?page=${page}&pageSize=${pageSize}`, { signal });
  return { items: body.data, total: body.meta.total };
}

/** Mis solicitudes (más recientes primero) y cómo recargarlas. */
export function useMySellerRequests() {
  const [items, setItems] = useState<SellerRequestItem[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    api<SellerRequestItem[]>("/seller-requests?pageSize=50", { signal: controller.signal }).then(
      (rows) => {
        if (!alive) return;
        setItems(rows);
        setError(false);
        setReady(true);
      },
      () => {
        if (!alive) return;
        setError(true);
        setReady(true);
      },
    );
    return () => {
      alive = false;
      controller.abort();
    };
  }, [attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  /** La solicitud abierta (pendiente o en proceso) de ese tipo, si hay. */
  const openOf = useCallback((kind: SellerRequestKind) => items.find((r) => r.kind === kind && isOpenSellerRequestStatus(r.status)), [items]);

  return { items, ready, error, reload, openOf };
}
