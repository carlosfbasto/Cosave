"use client";

import Link from "next/link";
import { use, useState } from "react";
import { SELLER_REQUEST_KIND_LABEL, SELLER_REQUEST_STATUS_LABEL, type SellerRequestStatus } from "@cosave/shared";
import { NoticeCard } from "@/components/notice-card";
import { Pagination } from "@/components/properties/pagination";
import { ProfileIcon } from "@/components/user/profile-icons";
import { EmptyState, ErrorNote, Loading, ProfileSection, RowIcon } from "@/components/user/profile-section";
import { loginUrl } from "@/lib/auth";
import { useCurrentUser } from "@/lib/current-user";
import { fetchMySellerRequestsPage, type SellerRequestItem } from "@/lib/seller-requests";
import { useApiResource } from "@/lib/use-api-resource";

const PAGE_SIZE = 10;
const date = (iso: string) => new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" });
const badge = "rounded-full px-2.5 py-0.5 text-xs font-semibold";
const STATUS_TONE: Record<SellerRequestStatus, string> = {
  open: "bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200",
  assigned: "bg-emerald-100 text-emerald-800",
  closed: "bg-slate-200 text-slate-600",
};
const STATUS_HINT: Record<SellerRequestStatus, string> = {
  open: "Esperando a que el equipo de COSAVE la revise.",
  assigned: "Un administrador de COSAVE ya la está atendiendo.",
  closed: "Cerrada. Si aún lo necesitas, puedes enviar otra solicitud.",
};
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function RequestRow({ r }: { r: SellerRequestItem }) {
  return (
    <li className="card-surface flex gap-4 rounded-2xl p-5">
      <RowIcon name={r.kind === "find_agent" ? "user" : r.kind === "self_publish" ? "home" : "chat"} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-semibold text-ink">{capitalize(SELLER_REQUEST_KIND_LABEL[r.kind])}</p>
            <p className="mt-0.5 text-xs text-slate-500">Enviada el {date(r.createdAt)}</p>
          </div>
          <span className={`${badge} ${STATUS_TONE[r.status]}`}>{SELLER_REQUEST_STATUS_LABEL[r.status]}</span>
        </div>
        {r.notes && <p className="mt-3 whitespace-pre-line rounded-xl bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-700">{r.notes}</p>}
        <p className="mt-2 text-xs text-slate-500">{STATUS_HINT[r.status]}</p>
      </div>
    </li>
  );
}

/** Solicitudes de atención del usuario («Quiero vender»). Solo el dueño de la sesión las ve y solo con cuenta real. */
export default function MyRequestsPage({ params }: PageProps<"/profile/[id]/solicitudes">) {
  const { id } = use(params);
  const me = useCurrentUser();
  const isOwner = me.id === id;
  const [page, setPage] = useState(1);
  const res = useApiResource(isOwner && me.remote ? String(page) : null, (signal) => fetchMySellerRequestsPage(page, PAGE_SIZE, signal));

  if (me.loading) return <p className="p-8 text-sm text-slate-600">Cargando…</p>;
  if (!me.id) return <NoticeCard title="Mis solicitudes" text="Inicia sesión para ver tus solicitudes." href={loginUrl(`/profile/${id}/solicitudes`, "login")} cta="Iniciar sesión" />;
  if (!isOwner) {
    return <NoticeCard title="Sin acceso" text="Solo puedes ver tus propias solicitudes." href={`/profile/${me.id}/solicitudes`} cta="Ir a mis solicitudes" />;
  }
  if (!me.remote) {
    return <NoticeCard title="Mis solicitudes" text="Las solicitudes requieren una cuenta registrada. Las cuentas de demostración solo pueden explorar." href="/registro" cta="Crear una cuenta" />;
  }

  const total = res.data?.total ?? 0;
  const last = Math.max(1, Math.ceil(total / PAGE_SIZE));
  // Si la página pedida ya no existe (p. ej. se cerraron varias), se vuelve a la última.
  if (res.data && res.dataKey === String(page) && page > last) setPage(last);

  return (
    <ProfileSection
      title="Mis solicitudes"
      description="Seguimiento de lo que has pedido a COSAVE: asesor e información de servicios. Te avisamos en la campana cuando cambie su estado."
      action={
        res.data && total > 0 ? (
          <Link href="/quiero-vender" className="btn btn-primary px-4 py-2 text-sm">
            <ProfileIcon name="plus" className="h-4 w-4" />
            Nueva solicitud
          </Link>
        ) : undefined
      }
    >
      {res.error ? (
        <div className="space-y-3">
          <ErrorNote>No se pudieron cargar tus solicitudes. Revisa tu conexión e inténtalo de nuevo.</ErrorNote>
          <button type="button" onClick={res.reload} className="btn btn-outline px-4 py-2 text-sm">
            Reintentar
          </button>
        </div>
      ) : !res.data ? (
        <Loading />
      ) : total === 0 ? (
        <EmptyState icon="mail" title="Aún no has enviado solicitudes" text="Pide que te atienda un asesor o información de servicios y aquí verás su estado." href="/quiero-vender" cta="Quiero vender o rentar" />
      ) : (
        <>
          <ul className={`space-y-3 transition-opacity ${res.loading ? "opacity-60" : ""}`} aria-busy={res.loading}>
            {res.data.items.map((r) => (
              <RequestRow key={r.id} r={r} />
            ))}
          </ul>
          <Pagination page={page} total={total} pageSize={PAGE_SIZE} noun={["solicitud", "solicitudes"]} onChange={setPage} />
        </>
      )}
    </ProfileSection>
  );
}
