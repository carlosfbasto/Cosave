"use client";

import type { ReactNode } from "react";
import { NoticeCard } from "@/components/notice-card";
import { RequireAuth } from "@/components/require-auth";
import { useCurrentUser } from "@/lib/current-user";

/** Publicar exige sesión (si no, va a iniciar sesión) y una cuenta registrada: las demo no publican. */
export function SellerGate({ children, title = "Publicar propiedad", text = "Para publicar necesitas una cuenta registrada. Las cuentas de demostración solo pueden explorar." }: { children: (userId: string) => ReactNode; title?: string; text?: string }) {
  return (
    <RequireAuth>
      <Inner title={title} text={text}>{children}</Inner>
    </RequireAuth>
  );
}

function Inner({ children, title, text }: { children: (userId: string) => ReactNode; title: string; text: string }) {
  const me = useCurrentUser();
  if (me.loading) return <p className="p-8 text-sm text-slate-600">Cargando…</p>;
  if (!me.id || !me.remote) {
    return <NoticeCard title={title} text={text} href="/registro" cta="Crear una cuenta" />;
  }
  return <>{children(me.id)}</>;
}
