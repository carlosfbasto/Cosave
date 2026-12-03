"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { COMPARISON_MAX, type ComparisonItem } from "@cosave/shared";
import { api, ApiError } from "./api";
import { createComparisonStore, EMPTY_COMPARISON } from "./comparison-store";
import { showToast } from "./toast";

/**
 * Comparador guardado en la cuenta (api `/comparison`). Solo cuentas reales: las demo no lo usan.
 * Un almacén compartido hace UNA lectura para todos los botones y cambia al instante (ver comparison-store.ts).
 */
const store = createComparisonStore({
  list: () => api<ComparisonItem[]>("/comparison"),
  put: (code) => api(`/comparison/${encodeURIComponent(code)}`, { method: "PUT" }),
  del: (code) => api(`/comparison/${encodeURIComponent(code)}`, { method: "DELETE" }),
  clear: () => api("/comparison", { method: "DELETE" }),
  fail: (err, fallback) => showToast(err instanceof ApiError && err.status !== 500 && err.status !== 503 ? err.message : fallback, "info"),
});

/** Comparador de `userId` (null = sin cuenta real). `ready` es false mientras se carga. */
export function useComparison(userId: string | null) {
  const snap = useSyncExternalStore(store.subscribe, store.get, () => EMPTY_COMPARISON);
  useEffect(() => {
    if (userId) void store.load(userId);
  }, [userId]);

  const mine = !!userId && snap.userId === userId;
  const items = mine ? snap.items : [];
  const ready = !userId || (mine && snap.loaded);
  const failed = mine && snap.failed;
  const full = items.length >= COMPARISON_MAX;

  const add = useCallback(async (code: string) => (userId ? store.add(userId, code) : false), [userId]);
  const remove = useCallback(async (code: string) => (userId ? store.remove(userId, code) : false), [userId]);
  const clear = useCallback(async () => (userId ? store.clear(userId) : false), [userId]);
  const reload = useCallback(() => {
    if (userId) void store.load(userId, true);
  }, [userId]);

  return { items, ready, failed, full, has: (code: string) => items.some((i) => i.code === code), add, remove, clear, reload };
}
