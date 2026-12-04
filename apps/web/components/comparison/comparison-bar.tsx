"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { COMPARISON_MAX } from "@cosave/shared";
import { useComparison } from "@/lib/comparison";
import { useCurrentUser } from "@/lib/current-user";

/** Barra flotante «Comparar (n)» mientras haya propiedades en la lista (solo cuentas reales). */
export function ComparisonBar() {
  const pathname = usePathname();
  const me = useCurrentUser();
  const cmp = useComparison(me.remote ? me.id : null);
  if (!me.remote || !cmp.ready || cmp.items.length === 0 || pathname === "/comparador" || pathname.startsWith("/admin")) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[900] flex justify-center px-4">
      <div className="pointer-events-auto flex items-center gap-3 rounded-full border border-slate-200 bg-white py-2 pl-5 pr-2 shadow-lg">
        <span className="text-sm font-semibold text-ink">Comparar ({cmp.items.length}/{COMPARISON_MAX})</span>
        <button type="button" onClick={() => void cmp.clear()} className="px-2 py-2 text-sm text-slate-600 hover:text-ink">Vaciar</button>
        <Link href="/comparador" className="btn btn-primary px-4 py-2 text-sm">Ver comparación</Link>
      </div>
    </div>
  );
}
