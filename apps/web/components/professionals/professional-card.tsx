import Link from "next/link";
import type { PublicProfessional } from "@cosave/shared";

/** Iniciales para el círculo (no hay fotos en el MVP). */
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "A";

export function ProfessionalCard({ p }: { p: PublicProfessional }) {
  return (
    <li className="card-surface flex flex-col rounded-2xl p-5">
      <div className="flex items-center gap-3">
        <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-sky-50 font-display text-base font-bold text-azure">{initials(p.fullName)}</span>
        <div className="min-w-0">
          <p className="truncate font-semibold text-ink">{p.fullName}</p>
          {p.companyName && <p className="truncate text-sm text-slate-500">{p.companyName}</p>}
        </div>
      </div>
      {p.bio && <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-slate-600">{p.bio}</p>}
      {p.serviceAreas.length > 0 && (
        <p className="mt-3 text-xs text-slate-500">
          <span className="font-semibold text-slate-600">Atiende en:</span> {p.serviceAreas.join(", ")}
        </p>
      )}
      <div className="mt-auto flex items-center justify-between gap-3 pt-4">
        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">Verificado por COSAVE</span>
        <Link href={`/asesores/${p.id}`} className="btn btn-outline px-3 py-1.5 text-sm">Ver perfil</Link>
      </div>
    </li>
  );
}
