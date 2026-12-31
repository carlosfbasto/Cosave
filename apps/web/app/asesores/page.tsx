"use client";

import Link from "next/link";
import { useState } from "react";
import { ProfessionalCard } from "@/components/professionals/professional-card";
import { Pagination } from "@/components/properties/pagination";
import { fetchProfessionalsPage } from "@/lib/professionals";
import { useApiResource } from "@/lib/use-api-resource";
import { useBaseFacets } from "@/lib/use-base-facets";
import { useDebounced } from "@/lib/use-debounced";

const PAGE_SIZE = 12;

/** Directorio público de asesores aprobados por COSAVE. */
export default function AdvisorsPage() {
  const [page, setPage] = useState(1);
  const [city, setCity] = useState("");
  const [text, setText] = useState("");
  const q = useDebounced(text.trim(), 350);
  const facets = useBaseFacets();
  const res = useApiResource(`${page}|${city}|${q}`, (signal) => fetchProfessionalsPage({ page, pageSize: PAGE_SIZE, ...(city && { city }), ...(q && { q }) }, signal));
  const total = res.data?.total ?? 0;
  const filtered = !!city || !!q;

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-8 sm:px-8 sm:py-10">
      <header>
        <h1 className="headline-md text-ink">Asesores inmobiliarios</h1>
        <p className="mt-1 text-sm text-slate-500">Profesionales revisados por COSAVE. Elige uno por municipio o búscalo por nombre.</p>
      </header>

      <section className="flex flex-col gap-3 rounded-2xl bg-sky-50 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-semibold text-ink">¿Eres asesor inmobiliario?</h2>
          <p className="mt-0.5 text-sm text-slate-600">Pide tu alta y, cuando COSAVE revise tus datos, aparecerás en este directorio.</p>
        </div>
        <Link href="/asesores/alta" className="btn btn-primary shrink-0 px-5 py-2.5 text-sm">Solicitar ser asesor</Link>
      </section>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="flex-1">
          <label htmlFor="as-q" className="sr-only">Buscar por nombre o empresa</label>
          <input id="as-q" value={text} onChange={(e) => { setText(e.target.value); setPage(1); }} maxLength={80} placeholder="Buscar por nombre o empresa" className="field px-3 py-2.5" />
        </div>
        <div className="sm:w-64">
          <label htmlFor="as-city" className="sr-only">Municipio</label>
          <select id="as-city" value={city} onChange={(e) => { setCity(e.target.value); setPage(1); }} className="field cursor-pointer px-3 py-2.5">
            <option value="">Todos los municipios</option>
            {facets.facets?.city.map((c) => <option key={c.key} value={c.value}>{c.label}</option>)}
          </select>
        </div>
      </div>

      {res.error ? (
        <div className="card-surface rounded-xl p-6 text-center text-sm text-slate-600" role="alert">
          No se pudo cargar el directorio.{" "}
          <button type="button" onClick={res.reload} className="font-semibold text-azure hover:underline">Reintentar</button>
        </div>
      ) : !res.data ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Cargando asesores">
          {[0, 1, 2].map((i) => <li key={i} className="h-44 animate-pulse rounded-2xl bg-slate-100" />)}
        </ul>
      ) : total === 0 ? (
        <div className="card-surface rounded-xl p-8 text-center">
          <p className="font-semibold text-ink">{filtered ? "Ningún asesor coincide con tu búsqueda" : "Aún no hay asesores en el directorio"}</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
            {filtered ? "Prueba con otro municipio o quita el texto de búsqueda." : "Cuando COSAVE apruebe las primeras solicitudes, aparecerán aquí."}
          </p>
        </div>
      ) : (
        <>
          <ul className={`grid gap-4 transition-opacity sm:grid-cols-2 lg:grid-cols-3 ${res.loading ? "opacity-60" : ""}`} aria-busy={res.loading}>
            {res.data.items.map((p) => <ProfessionalCard key={p.id} p={p} />)}
          </ul>
          <Pagination page={page} total={total} pageSize={PAGE_SIZE} noun={["asesor", "asesores"]} onChange={setPage} />
        </>
      )}
    </main>
  );
}
