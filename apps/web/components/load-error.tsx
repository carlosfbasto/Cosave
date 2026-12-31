"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

/**
 * Aviso cuando el servidor no responde, con opción de reintentar.
 * Sin `onRetry` vuelve a pedir la página al servidor (componentes de servidor).
 */
export function LoadError({
  title = "No pudimos cargar las propiedades",
  text = "Hubo un problema al conectar con el servidor. Revisa tu internet e inténtalo de nuevo en unos momentos.",
  onRetry,
}: {
  title?: string;
  text?: string;
  onRetry?: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div role="alert" className="mx-auto w-full max-w-xl px-4 py-12 text-center">
      <div className="rounded-2xl border border-slate-200 bg-white p-8">
        <h2 className="headline-sm text-ink">{title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">{text}</p>
        <button type="button" disabled={pending} onClick={onRetry ?? (() => startTransition(() => router.refresh()))} className="btn btn-primary mt-5 px-5 py-2.5 text-sm disabled:opacity-60">
          {pending ? "Un momento…" : "Volver a intentar"}
        </button>
      </div>
    </div>
  );
}
