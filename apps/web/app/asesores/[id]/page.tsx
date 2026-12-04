"use client";

import Link from "next/link";
import { use } from "react";
import { BackButton } from "@/components/back-button";
import { fetchProfessional } from "@/lib/professionals";
import { useApiResource } from "@/lib/use-api-resource";

/** Perfil público de un asesor aprobado. Si no existe o no está aprobado, el api responde igual (404). */
export default function AdvisorPage({ params }: PageProps<"/asesores/[id]">) {
  const { id } = use(params);
  const res = useApiResource(id, (signal) => fetchProfessional(id, signal));
  const p = res.data;

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-5 px-4 py-8 sm:px-8 sm:py-10">
      <BackButton />
      {res.error ? (
        <div className="card-surface rounded-xl p-6 text-center text-sm text-slate-600" role="alert">
          No se pudo cargar el perfil.{" "}
          <button type="button" onClick={res.reload} className="font-semibold text-azure hover:underline">Reintentar</button>
        </div>
      ) : res.dataKey !== id ? (
        <div className="h-56 animate-pulse rounded-2xl bg-slate-100" aria-busy="true" aria-label="Cargando perfil" />
      ) : !p ? (
        <div className="card-surface rounded-xl p-8 text-center">
          <p className="font-semibold text-ink">Este asesor no está disponible</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">Puede que ya no esté en el directorio o que el enlace sea incorrecto.</p>
          <Link href="/asesores" className="btn btn-primary mt-4 inline-flex px-5 py-2.5 text-sm">Ver asesores</Link>
        </div>
      ) : (
        <article className="card-surface space-y-5 rounded-2xl p-6 sm:p-8">
          <header>
            <h1 className="headline-md text-ink">{p.fullName}</h1>
            {p.companyName && <p className="mt-1 text-slate-600">{p.companyName}</p>}
            <span className="mt-3 inline-block rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">Verificado por COSAVE</span>
          </header>
          {p.bio && <p className="whitespace-pre-line leading-relaxed text-slate-700">{p.bio}</p>}
          {p.serviceAreas.length > 0 && (
            <section>
              <h2 className="label-sm text-slate-500">Atiende en</h2>
              <ul className="mt-2 flex flex-wrap gap-2">
                {p.serviceAreas.map((a) => <li key={a} className="rounded-full bg-slate-100 px-3 py-1 text-sm text-ink">{a}</li>)}
              </ul>
            </section>
          )}
          {p.phone ? (
            <section>
              <h2 className="label-sm text-slate-500">Teléfono</h2>
              <a href={`tel:${p.phone.replace(/[^\d+]/g, "")}`} className="mt-1 inline-block font-semibold text-azure hover:underline">{p.phone}</a>
            </section>
          ) : (
            <p className="text-sm text-slate-500">Este asesor no publica un teléfono. Por ahora no hay otra forma de contactarlo desde COSAVE.</p>
          )}
        </article>
      )}
    </main>
  );
}
