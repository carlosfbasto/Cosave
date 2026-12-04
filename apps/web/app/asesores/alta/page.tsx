"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { loginUrl } from "@/lib/auth";
import { useCurrentUser } from "@/lib/current-user";

/** Entrada pública «Soy asesor»: lleva al perfil de asesor de quien tiene sesión, o al acceso. */
export default function AdvisorSignupRedirect() {
  const me = useCurrentUser();
  const router = useRouter();
  useEffect(() => {
    if (me.loading) return;
    router.replace(me.id ? `/profile/${me.id}/asesor` : loginUrl("/asesores/alta", "registro"));
  }, [me.loading, me.id, router]);
  return <p className="p-8 text-sm text-slate-600">Un momento…</p>;
}
