"use client";

import { useEffect, useSyncExternalStore } from "react";
import { fetchFacets, type FacetGroups } from "./search-api";

/**
 * Todas las opciones de filtro publicadas (sin filtros). Sirven para traducir los valores de la URL
 * (`?ciudad=merida`) a lo que entiende el api antes de buscar. Una sola carga compartida por todas las
 * pantallas, con el mismo patrón que `use-catalog` (snapshot de servidor «no listo» para no romper la hidratación).
 */
interface BaseState {
  facets: FacetGroups | null;
  ready: boolean;
  error: boolean;
}

const NOT_READY: BaseState = { facets: null, ready: false, error: false };
let snapshot: BaseState = NOT_READY;
let cache: { facets: FacetGroups; at: number } | null = null;
let inflight: Promise<void> | null = null;
const listeners = new Set<() => void>();

const publish = (next: BaseState) => {
  snapshot = next;
  listeners.forEach((l) => l());
};

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function load(): Promise<void> {
  if (cache && Date.now() - cache.at < 60_000) {
    if (!snapshot.ready) publish({ facets: cache.facets, ready: true, error: false });
    return Promise.resolve();
  }
  inflight ??= fetchFacets("", new AbortController().signal)
    .then((facets) => {
      cache = { facets, at: Date.now() };
      publish({ facets, ready: true, error: false });
    })
    .catch(() => publish({ facets: snapshot.facets, ready: snapshot.ready, error: !snapshot.ready }))
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function useBaseFacets(): BaseState & { retry: () => void } {
  const state = useSyncExternalStore(subscribe, () => snapshot, () => NOT_READY);
  useEffect(() => {
    void load();
  }, []);
  return {
    ...state,
    retry: () => {
      publish(NOT_READY);
      void load();
    },
  };
}
