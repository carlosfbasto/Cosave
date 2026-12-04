"use client";

import Link from "next/link";
import { COMPARISON_MAX } from "@cosave/shared";
import { ComparisonTable } from "@/components/comparison/comparison-table";
import { SellerGate } from "@/components/publish/seller-gate";
import { useComparison } from "@/lib/comparison";

/** Comparador: de 2 a 4 propiedades lado a lado. Guardado en la cuenta (cuentas demo no). */
export default function ComparadorPage() {
  return (
    <SellerGate title="Comparador" text="Para comparar propiedades necesitas una cuenta registrada. Las cuentas de demostración solo pueden explorar.">
      {(userId) => <Content userId={userId} />}
    </SellerGate>
  );
}

function Content({ userId }: { userId: string }) {
  const cmp = useComparison(userId);
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-5 px-4 py-8 sm:px-8 sm:py-10">
      <header>
        <h1 className="headline-md text-ink">Comparador</h1>
        <p className="mt-1 text-sm text-slate-500">Hasta {COMPARISON_MAX} propiedades lado a lado. Se guarda en tu cuenta.</p>
      </header>
      {!cmp.ready ? (
        <div className="h-64 animate-pulse rounded-xl bg-slate-100" aria-busy="true" aria-label="Cargando comparador" />
      ) : cmp.failed ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600" role="alert">
          No se pudo cargar tu comparador.{" "}
          <button type="button" onClick={cmp.reload} className="font-semibold text-azure hover:underline">Reintentar</button>
        </div>
      ) : cmp.items.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
          <p className="font-semibold text-ink">Tu comparador está vacío</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">Elige «Comparar» en la tarjeta o en la ficha de una propiedad para verla aquí junto a otras.</p>
          <Link href="/properties" className="btn btn-primary mt-4 inline-flex px-5 py-2.5 text-sm">Ver propiedades</Link>
        </div>
      ) : (
        <ComparisonTable items={cmp.items} onRemove={(c) => void cmp.remove(c)} onClear={cmp.clear} />
      )}
    </main>
  );
}
