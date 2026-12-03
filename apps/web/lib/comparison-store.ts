import type { ComparisonItem } from "@cosave/shared";

/**
 * Almacén del comparador, sin React ni red (la red se inyecta), para poder ejercitarlo aparte.
 *
 * Regla anti-carrera: cada lectura y cada cambio local sube `version`. Una lectura solo se aplica si, al llegar,
 * sigue siendo la más reciente; así una respuesta lenta nunca pisa un cambio posterior ni deja marcadores sin completar.
 */
export interface ComparisonState {
  userId: string | null;
  items: ComparisonItem[];
  loaded: boolean;
  failed: boolean;
}

export interface ComparisonIo {
  list: () => Promise<ComparisonItem[]>;
  put: (code: string) => Promise<unknown>;
  del: (code: string) => Promise<unknown>;
  clear: () => Promise<unknown>;
  /** Avisa a la persona de un fallo (toast). */
  fail: (err: unknown, fallback: string) => void;
}

export const EMPTY_COMPARISON: ComparisonState = { userId: null, items: [], loaded: false, failed: false };

/** Marcador provisional para que el botón cambie al instante; la lectura que sigue lo reemplaza con los datos reales. */
export const placeholder = (code: string): ComparisonItem => ({
  code, title: "", status: "published", type: "house", operation: "sale", price: 0, currency: "MXN", maintenanceFee: null,
  state: "", city: "", zone: null, bedrooms: null, bathrooms: null, parkingSpots: null, builtAreaM2: null, landAreaM2: null,
  amenities: [], materials: [], coverImage: null, addedAt: new Date().toISOString(),
});

export function createComparisonStore(io: ComparisonIo) {
  let state: ComparisonState = EMPTY_COMPARISON;
  let version = 0;
  let initialFor: string | null = null;
  const listeners = new Set<() => void>();
  const set = (next: ComparisonState) => {
    state = next;
    listeners.forEach((l) => l());
  };

  /** Lee la lista. Sin `force`, no repite si ya está cargada o cargándose para esa persona. */
  async function load(userId: string, force = false): Promise<void> {
    if (!force && (initialFor === userId || (state.userId === userId && state.loaded && !state.failed))) return;
    if (!force) initialFor = userId;
    const mine = ++version;
    try {
      const items = await io.list();
      if (mine === version) set({ userId, items, loaded: true, failed: false });
    } catch {
      if (mine === version) set({ userId, items: [], loaded: true, failed: true });
    } finally {
      if (!force && initialFor === userId) initialFor = null;
    }
  }

  /** Cambia la lista al instante; si el api falla, deshace SOLO ese cambio y avisa. */
  async function mutate(userId: string, run: () => Promise<unknown>, optimistic: (l: ComparisonItem[]) => ComparisonItem[], undo: () => void, fallback: string, refresh: boolean): Promise<boolean> {
    version++;
    set({ ...state, userId, items: optimistic(state.items) });
    try {
      await run();
    } catch (err) {
      version++;
      undo();
      io.fail(err, fallback);
      return false;
    }
    // El api solo devuelve la lista completa con GET: se lee de nuevo para tener los datos reales de lo agregado.
    if (refresh) await load(userId, true);
    return true;
  }

  return {
    get: () => state,
    subscribe(cb: () => void) {
      listeners.add(cb);
      return () => void listeners.delete(cb);
    },
    load,
    add: (userId: string, code: string) =>
      mutate(userId, () => io.put(code), (l) => (l.some((i) => i.code === code) ? l : [...l, placeholder(code)]), () => set({ ...state, items: state.items.filter((i) => i.code !== code) }), "No se pudo agregar al comparador", true),
    remove: (userId: string, code: string) =>
      mutate(userId, () => io.del(code), (l) => l.filter((i) => i.code !== code), () => void load(userId, true), "No se pudo quitar del comparador", false),
    clear: (userId: string) => mutate(userId, () => io.clear(), () => [], () => void load(userId, true), "No se pudo vaciar el comparador", false),
  };
}
