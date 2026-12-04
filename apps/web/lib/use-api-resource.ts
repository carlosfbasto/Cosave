"use client";

import { useEffect, useRef, useState } from "react";

export interface ApiResource<T> {
  /** Último dato recibido; se conserva mientras llega el siguiente para que la pantalla no parpadee. */
  data: T | null;
  /** Clave con la que se cargó `data` (puede ir por detrás de la clave actual mientras llega la nueva). */
  dataKey: string | null;
  /** Hay una petición en curso para la clave actual. */
  loading: boolean;
  /** La petición de la clave actual falló. */
  error: boolean;
  /** Vuelve a pedir la clave actual. */
  reload: () => void;
}

/**
 * Carga `load` cada vez que cambia `key` (`null` = no cargar todavía). Cancela la petición anterior si llega
 * una nueva, así una respuesta lenta nunca pisa a una más reciente. Empieza siempre sin datos, igual en el
 * servidor y en el cliente, para no provocar errores de hidratación.
 */
export function useApiResource<T>(key: string | null, load: (signal: AbortSignal) => Promise<T>): ApiResource<T> {
  const [attempt, setAttempt] = useState(0);
  const [done, setDone] = useState<{ data: T | null; ok: string | null; okKey: string | null; failed: string | null }>({
    data: null,
    ok: null,
    okKey: null,
    failed: null,
  });
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });

  // `attempt` forma parte de la clave: reintentar es pedir «otra» clave, sin tocar el estado dentro del efecto.
  const fullKey = key === null ? null : `${key}#${attempt}`;
  useEffect(() => {
    if (fullKey === null) return;
    const controller = new AbortController();
    loadRef.current(controller.signal).then(
      (data) => setDone({ data, ok: fullKey, okKey: key, failed: null }),
      () => {
        if (!controller.signal.aborted) setDone((d) => ({ ...d, failed: fullKey }));
      },
    );
    return () => controller.abort();
  }, [fullKey, key]);

  const error = fullKey !== null && done.failed === fullKey;
  return {
    data: done.data,
    dataKey: done.okKey,
    loading: fullKey !== null && done.ok !== fullKey && !error,
    error,
    reload: () => setAttempt((n) => n + 1),
  };
}
