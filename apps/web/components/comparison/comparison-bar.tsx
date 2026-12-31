"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { COMPARISON_MAX } from "@cosave/shared";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useComparison } from "@/lib/comparison";
import { useCurrentUser } from "@/lib/current-user";

/** Barra flotante «Comparar (n)» mientras haya propiedades en la lista (solo cuentas reales). */
export function ComparisonBar() {
  const pathname = usePathname();
  const me = useCurrentUser();
  const cmp = useComparison(me.remote ? me.id : null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!me.remote || !cmp.ready || cmp.items.length === 0 || pathname === "/comparador" || pathname.startsWith("/admin")) return null;
  return (
    <>
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[900] flex justify-center px-4">
      <div className="pointer-events-auto flex items-center gap-2 whitespace-nowrap rounded-full border border-slate-200 bg-white py-2 pl-4 pr-2 shadow-lg sm:gap-3 sm:pl-5">
        <span className="text-sm font-semibold text-ink">Comparar ({cmp.items.length}/{COMPARISON_MAX})</span>
        <button type="button" onClick={() => setConfirmClear(true)} className="px-2 py-2 text-sm text-slate-600 hover:text-ink">Vaciar</button>
        <Link href="/comparador" aria-label="Ver comparación" className="btn btn-primary px-4 py-2 text-sm">
          Ver<span className="hidden sm:inline"> comparación</span>
        </Link>
      </div>
    </div>
    <ConfirmDialog
      open={confirmClear}
      title="Vaciar el comparador"
      confirmLabel="Vaciar"
      danger
      busy={busy}
      onClose={() => setConfirmClear(false)}
      onConfirm={async () => {
        setBusy(true);
        await cmp.clear();
        setBusy(false);
        setConfirmClear(false);
      }}
    >
      {cmp.items.length === 1 ? "Se quitará la propiedad" : `Se quitarán las ${cmp.items.length} propiedades`} de tu comparador. Las propiedades no se borran.
    </ConfirmDialog>
    </>
  );
}
