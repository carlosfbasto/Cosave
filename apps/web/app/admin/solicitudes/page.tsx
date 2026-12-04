"use client";

import { useEffect, useState } from "react";
import { SELLER_REQUEST_KIND_ADMIN_LABEL, SELLER_REQUEST_STATUS_LABEL, SELLER_REQUEST_STATUSES, type SellerRequestKind, type SellerRequestStatus } from "@cosave/shared";
import { PageHeader } from "@/components/admin/admin-shell";
import { ErrorNote, Loading, panel, td, th } from "@/components/admin/ui";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Pagination } from "@/components/properties/pagination";
import { api, apiRaw, ApiError } from "@/lib/api";
import { formatDate } from "@/lib/mock-users";
import { showToast } from "@/lib/toast";

interface Row { id: string; kind: SellerRequestKind; status: SellerRequestStatus; notes: string | null; createdAt: string; seller: { fullName: string; email: string } }

const PAGE_SIZE = 20;
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Mismos nombres de estado que ve el cliente (Pendiente · En proceso · Cerrada). */
const STATUS_STYLE: Record<SellerRequestStatus, string> = {
  open: "bg-sky-50 text-azure",
  assigned: "bg-slate-100 text-ink",
  closed: "bg-slate-200 text-slate-500",
};
const FILTERS: [SellerRequestStatus | null, string][] = [[null, "Todas"], ...SELLER_REQUEST_STATUSES.map((s): [SellerRequestStatus, string] => [s, SELLER_REQUEST_STATUS_LABEL[s]])];
/** Qué le pasa al cliente con cada cambio (todos le llegan como aviso en la campana). */
const STATUS_EFFECT: Record<SellerRequestStatus, string> = {
  open: "Volverá a figurar como pendiente.",
  assigned: "Sabrá que un administrador de COSAVE ya la está atendiendo.",
  closed: "Se cerrará; podrá enviar otra solicitud de ese tipo.",
};

/** Solicitudes de atención: publicar por su cuenta, asesor o información de servicios. Cada cambio de estado avisa al solicitante. */
export default function AdminRequestsPage() {
  const [filter, setFilter] = useState<SellerRequestStatus | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ filter: SellerRequestStatus | null; page: number; rows: Row[]; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<{ row: Row; status: SellerRequestStatus } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    apiRaw<{ data: Row[]; meta: { total: number } }>(`/admin/seller-requests?page=${page}&pageSize=${PAGE_SIZE}${filter ? `&status=${filter}` : ""}`)
      .then((r) => {
        if (!alive) return;
        // Si la página pedida ya no existe (p. ej. se cerraron varias), se vuelve a la última.
        if (r.data.length === 0 && page > 1) return setPage(Math.max(1, Math.ceil(r.meta.total / PAGE_SIZE)));
        setData({ filter, page, rows: r.data, total: r.meta.total });
        setError(null);
      })
      .catch((err) => alive && setError(err instanceof ApiError ? err.message : "No se pudieron cargar las solicitudes. Revisa tu conexión e inténtalo de nuevo."));
    return () => {
      alive = false;
    };
  }, [filter, page, attempt]);

  async function confirmChange() {
    if (!pending) return;
    const { row, status } = pending;
    setSaving(true);
    try {
      await api(`/admin/seller-requests/${row.id}`, { method: "PATCH", body: JSON.stringify({ status }) });
      // Se vuelve a leer la página: con un filtro activo la fila sale y el total y las páginas cambian.
      setAttempt((n) => n + 1);
      showToast("Solicitud actualizada y solicitante avisado");
    } catch (err) {
      // 409 `request_already_open`: al reabrir, esa persona ya tiene otra abierta del mismo tipo.
      showToast(err instanceof ApiError ? err.message : "No se pudo actualizar. Revisa tu conexión e inténtalo de nuevo.", "info");
    } finally {
      setSaving(false);
      setPending(null);
    }
  }

  const current = data && data.filter === filter && data.page === page ? data : null;
  return (
    <>
      <PageHeader title="Solicitudes" subtitle="Personas que piden publicar por su cuenta, un asesor o información de servicios." />
      <div role="group" aria-label="Filtrar por estado" className="flex flex-wrap gap-2">
        {FILTERS.map(([s, label]) => (
          <button key={label} type="button" aria-pressed={filter === s} onClick={() => { setFilter(s); setPage(1); }} className={`cursor-pointer rounded-full px-3 py-2.5 text-xs font-semibold transition-colors sm:py-1.5 ${filter === s ? "bg-ink text-white" : "border border-slate-300 bg-white text-slate-700 hover:border-slate-400"}`}>
            {label}
          </button>
        ))}
      </div>
      {error ? (
        <div className="space-y-3">
          <ErrorNote message={error} />
          <button type="button" onClick={() => { setError(null); setAttempt((n) => n + 1); }} className="btn btn-outline px-4 py-2 text-sm">Reintentar</button>
        </div>
      ) : !current ? (
        <Loading />
      ) : current.rows.length === 0 ? (
        <p className={`${panel} p-6 text-center text-sm text-slate-500`}>{filter ? `No hay solicitudes con el estado «${SELLER_REQUEST_STATUS_LABEL[filter]}».` : "Aún no hay solicitudes. Aparecerán aquí cuando las personas las envíen."}</p>
      ) : (
        <div className={`${panel} overflow-x-auto`}>
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200"><tr><th className={th}>Solicitante</th><th className={th}>Pidió</th><th className={th}>Notas</th><th className={th}>Fecha</th><th className={th}>Estado</th></tr></thead>
            <tbody className="divide-y divide-slate-200">
              {current.rows.map((r) => (
                <tr key={r.id}>
                  <td className={td}><p className="font-medium text-ink">{r.seller.fullName}</p><p className="text-xs text-slate-500">{r.seller.email}</p></td>
                  <td className={td}>{capitalize(SELLER_REQUEST_KIND_ADMIN_LABEL[r.kind])}</td>
                  <td className={`${td} max-w-xs whitespace-pre-line text-slate-500`}>{r.notes ?? "—"}</td>
                  <td className={`${td} whitespace-nowrap text-slate-500`}>{formatDate(r.createdAt)}</td>
                  <td className={td}>
                    <select value={r.status} onChange={(e) => setPending({ row: r, status: e.target.value as SellerRequestStatus })} aria-label={`Estado de la solicitud de ${r.seller.fullName}`} className={`cursor-pointer rounded-full border-0 px-3 py-2.5 text-xs font-semibold sm:py-1 ${STATUS_STYLE[r.status]}`}>
                      {SELLER_REQUEST_STATUSES.map((s) => <option key={s} value={s}>{SELLER_REQUEST_STATUS_LABEL[s]}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {current && current.rows.length > 0 && <Pagination page={page} total={current.total} pageSize={PAGE_SIZE} noun={["solicitud", "solicitudes"]} onChange={setPage} />}
      <ConfirmDialog
        open={!!pending}
        title={pending ? `¿Cambiar a «${SELLER_REQUEST_STATUS_LABEL[pending.status]}»?` : ""}
        confirmLabel="Cambiar estado"
        busy={saving}
        onConfirm={() => void confirmChange()}
        onClose={() => !saving && setPending(null)}
      >
        {pending && (
          <>
            <p>
              Solicitud de <span className="font-semibold text-ink">{pending.row.seller.fullName}</span>: {SELLER_REQUEST_KIND_ADMIN_LABEL[pending.row.kind]}.
            </p>
            <p>{STATUS_EFFECT[pending.status]} Le llegará un aviso en la campana.</p>
          </>
        )}
      </ConfirmDialog>
    </>
  );
}
