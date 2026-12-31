"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { AMENITIES, COMPARISON_MIN_TO_COMPARE, MATERIALS, PROPERTY_TYPE_LABEL, type ComparisonItem } from "@cosave/shared";
import { ConfirmDialog } from "@/components/confirm-dialog";

const AMENITY_LABEL: Record<string, string> = Object.fromEntries(AMENITIES.map((a) => [a.key, a.label]));
const MATERIAL_LABEL: Record<string, string> = Object.fromEntries(MATERIALS.map((m) => [m.key, m.label]));

const money = (n: number, currency: string) => n.toLocaleString("es-MX", { style: "currency", currency, maximumFractionDigits: 0 });
const num = (n: number | null, unit = "") => (n === null ? "—" : `${n.toLocaleString("es-MX")}${unit}`);
const available = (i: ComparisonItem) => i.status === "published";
const perM2 = (i: ComparisonItem) => (i.builtAreaM2 && i.builtAreaM2 > 0 ? i.price / i.builtAreaM2 : null);

const STATUS_NOTE: Record<string, string> = {
  sold: "Vendida",
  rented: "Rentada",
  paused: "En pausa",
  archived: "Retirada",
  rejected: "Retirada",
  draft: "No disponible",
  pending: "No disponible",
};

/** Índices con el menor valor entre las propiedades disponibles que se pueden comparar (misma operación y moneda). */
function lowest(items: ComparisonItem[], value: (i: ComparisonItem) => number | null): Set<string> {
  const ok = items.filter((i) => available(i) && value(i) !== null);
  const groups = new Map<string, ComparisonItem[]>();
  for (const i of ok) groups.set(`${i.operation}:${i.currency}`, [...(groups.get(`${i.operation}:${i.currency}`) ?? []), i]);
  const out = new Set<string>();
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    const min = Math.min(...g.map((i) => value(i)!));
    for (const i of g) if (value(i) === min) out.add(i.code);
  }
  return out;
}

function Row({ items, label, cell }: { items: ComparisonItem[]; label: string; cell: (i: ComparisonItem) => React.ReactNode }) {
  return (
    <tr className="border-t border-slate-100">
      <th scope="row" className="sticky left-0 z-10 min-w-[7.5rem] bg-white px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 sm:min-w-[10rem]">{label}</th>
      {items.map((i) => (
        <td key={i.code} className={`min-w-[11rem] px-3 py-3 align-top text-sm ${available(i) ? "text-ink" : "text-slate-400"}`}>{cell(i)}</td>
      ))}
    </tr>
  );
}

export function ComparisonTable({ items, onRemove, onClear }: { items: ComparisonItem[]; onRemove: (code: string) => void; onClear: () => Promise<boolean> }) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [busy, setBusy] = useState(false);
  const usable = items.filter(available);
  const mixed = new Set(usable.map((i) => i.operation)).size > 1;
  const cheapest = lowest(items, (i) => i.price);
  const cheapestM2 = lowest(items, perM2);
  const amenityKeys = [...new Set(usable.flatMap((i) => i.amenities))];
  const materialKeys = [...new Set(usable.flatMap((i) => i.materials))];

  const best = (set: Set<string>, i: ComparisonItem, text: string) =>
    set.has(i.code) ? <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-800">{text}<span className="ml-1 text-xs font-normal">menor</span></span> : text;

  return (
    <div className="space-y-4">
      {usable.length < COMPARISON_MIN_TO_COMPARE && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Para comparar necesitas al menos {COMPARISON_MIN_TO_COMPARE} propiedades disponibles. Quita las que ya no lo están o agrega otras.</p>
      )}
      {mixed && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Precios no comparables: hay propiedades en venta y en renta. Los «menor» se marcan solo entre propiedades de la misma operación.</p>}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 bg-white" />
              {items.map((i) => (
                <th key={i.code} className="min-w-[11rem] px-3 py-3 text-left align-top font-normal">
                  <div className="relative mb-2 aspect-[16/10] w-44 overflow-hidden rounded-lg bg-slate-100">
                    {i.coverImage && <Image src={i.coverImage} alt={i.title} fill sizes="220px" className={`object-cover ${available(i) ? "" : "opacity-50 grayscale"}`} />}
                  </div>
                  {!available(i) && <span className="mb-1 inline-block rounded bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-700">{STATUS_NOTE[i.status] ?? "No disponible"}</span>}
                  <p className="line-clamp-2 text-sm font-semibold text-ink">{i.title}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {available(i) && <Link href={`/properties/${i.code}`} className="btn btn-outline px-3 py-1.5 text-xs">Ver ficha</Link>}
                    <button type="button" onClick={() => onRemove(i.code)} className="btn btn-outline px-3 py-1.5 text-xs">Quitar</button>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <Row items={items} label="Operación" cell={(i) => (i.operation === "rent" ? "Renta" : "Venta")} />
            <Row items={items} label="Precio" cell={(i) => best(cheapest, i, money(i.price, i.currency))} />
            <Row items={items} label="Precio por m²" cell={(i) => { const v = perM2(i); return v === null ? "—" : best(cheapestM2, i, money(v, i.currency)); }} />
            <Row items={items} label="Mantenimiento" cell={(i) => (i.maintenanceFee === null ? "—" : money(i.maintenanceFee, i.currency))} />
            <Row items={items} label="Tipo" cell={(i) => PROPERTY_TYPE_LABEL[i.type]} />
            <Row items={items} label="Ubicación" cell={(i) => [i.zone, i.city, i.state].filter(Boolean).join(", ") || "—"} />
            <Row items={items} label="Recámaras" cell={(i) => num(i.bedrooms)} />
            <Row items={items} label="Baños" cell={(i) => num(i.bathrooms)} />
            <Row items={items} label="Estacionamientos" cell={(i) => num(i.parkingSpots)} />
            <Row items={items} label="Construcción" cell={(i) => num(i.builtAreaM2, " m²")} />
            <Row items={items} label="Terreno" cell={(i) => num(i.landAreaM2, " m²")} />
            {amenityKeys.map((k) => (
              <Row items={items} key={k} label={AMENITY_LABEL[k] ?? k} cell={(i) => (i.amenities.includes(k) ? <span aria-label="Sí">✓</span> : <span aria-label="No">—</span>)} />
            ))}
            {materialKeys.map((k) => (
              <Row items={items} key={k} label={MATERIAL_LABEL[k] ?? k} cell={(i) => (i.materials.includes(k) ? <span aria-label="Sí">✓</span> : <span aria-label="No">—</span>)} />
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex justify-end">
        <button type="button" onClick={() => setConfirmClear(true)} className="btn btn-outline px-4 py-2 text-sm">Vaciar comparador</button>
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
          await onClear();
          setBusy(false);
          setConfirmClear(false);
        }}
      >
        {items.length === 1 ? "Se quitará la propiedad" : `Se quitarán las ${items.length} propiedades`} de tu comparador. Las propiedades no se borran.
      </ConfirmDialog>
    </div>
  );
}
