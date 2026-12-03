"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { COMPARISON_MAX, type ComparisonItem } from "@cosave/shared";
import { api, ApiError } from "./api";
import { showToast } from "./toast";

/**
 * Comparador guardado en la cuenta (api `/comparison`). Solo cuentas reales: las demo no lo usan.
 * Un almacén compartido hace UNA lectura para todos los botones y cambia al instante; si el api falla, vuelve atrás y avisa.
 */
interface State {
  userId: string | null;
  items: ComparisonItem[];
  loaded: boolean;
  failed: boolean;
}

const EMPTY: State = { userId: null, items: [], loaded: false, failed: false };
let state: State = EMPTY;
let loadingFor: string | null = null;
const listeners = new Set<() => void>();

function set(next: State) {
  state = next;
  listeners.forEach((l) => l());
}
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => void listeners.delete(cb);
};

async function load(userId: string, force = false) {
  if (loadingFor === userId || (!force && state.userId === userId && state.loaded && !state.failed)) return;
  loadingFor = userId;
  try {
    const items = await api<ComparisonItem[]>("/comparison");
    set({ userId, items, loaded: true, failed: false });
  } catch {
    set({ userId, items: [], loaded: true, failed: true });
  } finally {
    loadingFor = null;
  }
}

const messageFor = (err: unknown, fallback: string) => (err instanceof ApiError && err.status !== 500 && err.status !== 503 ? err.message : fallback);

async function mutate(userId: string, run: () => Promise<unknown>, optimistic: (items: ComparisonItem[]) => ComparisonItem[], fallback: string): Promise<boolean> {
  const before = state;
  set({ ...state, userId, items: optimistic(state.items) });
  try {
    await run();
    return true;
  } catch (err) {
    set(before);
    showToast(messageFor(err, fallback), "info");
    return false;
  }
}

/** Marcador provisional para que el botón cambie al instante; la lectura que sigue lo reemplaza con los datos reales. */
const placeholder = (code: string): ComparisonItem => ({
  code, title: "", status: "published", type: "house", operation: "sale", price: 0, currency: "MXN", maintenanceFee: null,
  state: "", city: "", zone: null, bedrooms: null, bathrooms: null, parkingSpots: null, builtAreaM2: null, landAreaM2: null,
  amenities: [], materials: [], coverImage: null, addedAt: new Date().toISOString(),
});

/** Comparador de `userId` (null = sin cuenta real). `ready` es false mientras se carga. */
export function useComparison(userId: string | null) {
  const snap = useSyncExternalStore(subscribe, () => state, () => EMPTY);
  useEffect(() => {
    if (userId) void load(userId);
  }, [userId]);

  const mine = !!userId && snap.userId === userId;
  const items = mine ? snap.items : [];
  const ready = !userId || (mine && snap.loaded);
  const failed = mine && snap.failed;
  const full = items.length >= COMPARISON_MAX;

  const add = useCallback(
    async (code: string) => {
      if (!userId) return false;
      const ok = await mutate(userId, () => api(`/comparison/${encodeURIComponent(code)}`, { method: "PUT" }), (l) => (l.some((i) => i.code === code) ? l : [...l, placeholder(code)]), "No se pudo agregar al comparador");
      // El api solo devuelve la lista completa con GET: se vuelve a leer para tener los datos de la propiedad nueva.
      if (ok) await load(userId, true);
      return ok;
    },
    [userId],
  );
  const remove = useCallback(
    async (code: string) => (userId ? mutate(userId, () => api(`/comparison/${encodeURIComponent(code)}`, { method: "DELETE" }), (l) => l.filter((i) => i.code !== code), "No se pudo quitar del comparador") : false),
    [userId],
  );
  const clear = useCallback(async () => (userId ? mutate(userId, () => api("/comparison", { method: "DELETE" }), () => [], "No se pudo vaciar el comparador") : false), [userId]);
  const reload = useCallback(() => {
    if (userId) void load(userId, true);
  }, [userId]);

  return { items, ready, failed, full, has: (code: string) => items.some((i) => i.code === code), add, remove, clear, reload };
}
