"use client";

import Link from "next/link";
import { use } from "react";
import { PROFESSIONAL_STATUS_LABEL, type ProfessionalStatus } from "@cosave/shared";
import { NoticeCard } from "@/components/notice-card";
import { ProfessionalForm } from "@/components/professionals/professional-form";
import { ErrorNote, Loading, ProfileSection } from "@/components/user/profile-section";
import { loginUrl } from "@/lib/auth";
import { useCurrentUser } from "@/lib/current-user";
import { fetchMyProfessional } from "@/lib/professionals";
import { useApiResource } from "@/lib/use-api-resource";

const TONE: Record<ProfessionalStatus, string> = {
  pending: "bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200",
  approved: "bg-emerald-100 text-emerald-800",
  rejected: "bg-amber-100 text-amber-900",
};
const HINT: Record<ProfessionalStatus, string> = {
  pending: "Esperando a que el equipo de COSAVE la revise. Puedes corregir tus datos mientras tanto.",
  approved: "Tu perfil ya aparece en el directorio de asesores.",
  rejected: "Necesita cambios. Corrígelos y vuelve a enviarla.",
};

/** «Mi perfil de asesor»: alta, estado de la solicitud y edición. Solo el dueño y solo con cuenta real. */
export default function MyAdvisorPage({ params }: PageProps<"/profile/[id]/asesor">) {
  const { id } = use(params);
  const me = useCurrentUser();
  const isOwner = me.id === id;
  const res = useApiResource(isOwner && me.remote ? "me" : null, (signal) => fetchMyProfessional(signal));

  if (me.loading) return <p className="p-8 text-sm text-slate-600">Cargando…</p>;
  if (!me.id) return <NoticeCard title="Mi perfil de asesor" text="Inicia sesión para pedir tu alta como asesor." href={loginUrl(`/profile/${id}/asesor`, "login")} cta="Iniciar sesión" />;
  if (!isOwner) return <NoticeCard title="Sin acceso" text="Solo puedes ver tu propio perfil de asesor." href={`/profile/${me.id}/asesor`} cta="Ir a mi perfil de asesor" />;
  if (!me.remote) return <NoticeCard title="Mi perfil de asesor" text="El alta requiere una cuenta registrada. Las cuentas de demostración solo pueden explorar." href="/registro" cta="Crear una cuenta" />;

  const p = res.data;
  const loaded = res.dataKey === "me";
  return (
    <ProfileSection title="Mi perfil de asesor" description="Pide tu alta para aparecer en el directorio público de asesores. Un administrador de COSAVE revisa cada solicitud.">
      {res.error ? (
        <div className="space-y-3">
          <ErrorNote>No se pudo cargar tu perfil de asesor. Revisa tu conexión e inténtalo de nuevo.</ErrorNote>
          <button type="button" onClick={res.reload} className="btn btn-outline px-4 py-2 text-sm">Reintentar</button>
        </div>
      ) : !loaded ? (
        <Loading />
      ) : (
        <div className="space-y-5">
          {p && (
            <div className="card-surface rounded-2xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-ink">Estado de tu solicitud</p>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONE[p.status]}`}>{PROFESSIONAL_STATUS_LABEL[p.status]}</span>
              </div>
              <p className="mt-1 text-sm text-slate-500">{HINT[p.status]}</p>
              {p.status === "rejected" && p.reviewNote && <p className="mt-3 whitespace-pre-line rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">{p.reviewNote}</p>}
              {p.status === "approved" && <Link href={`/asesores/${p.id}`} className="mt-3 inline-block text-sm font-semibold text-azure hover:underline">Ver cómo se ve mi perfil público</Link>}
            </div>
          )}
          <div className="card-surface rounded-2xl p-5 sm:p-6">
            {/* `key`: al guardar llega un perfil nuevo y el formulario se reinicia con sus datos. */}
            <ProfessionalForm key={p ? `${p.status}:${p.reviewedAt ?? p.createdAt}` : "nuevo"} current={p} onSaved={() => res.reload()} />
          </div>
        </div>
      )}
    </ProfileSection>
  );
}
