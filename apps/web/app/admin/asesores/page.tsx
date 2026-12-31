"use client";

import { useEffect, useState } from "react";
import { PROFESSIONAL_LIMITS, PROFESSIONAL_STATUS_LABEL, PROFESSIONAL_STATUSES, type ProfessionalStatus } from "@cosave/shared";
import { PageHeader } from "@/components/admin/admin-shell";
import { ErrorNote, Loading, panel, td, th } from "@/components/admin/ui";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Pagination } from "@/components/properties/pagination";
import { api, apiRaw, ApiError } from "@/lib/api";
import { formatDate } from "@/lib/mock-users";
import type { AdminProfessionalRow as Row } from "@/lib/professionals";
import { showToast } from "@/lib/toast";

const PAGE_SIZE = 20;
const STYLE: Record<ProfessionalStatus, string> = { pending: "bg-sky-50 text-azure", approved: "bg-emerald-100 text-emerald-800", rejected: "bg-amber-100 text-amber-900" };
const FILTERS: [ProfessionalStatus | null, string][] = [[null, "Todas"], ...PROFESSIONAL_STATUSES.map((s): [ProfessionalStatus, string] => [s, PROFESSIONAL_STATUS_LABEL[s]])];
type Action = { row: Row; status: "approved" | "rejected" };

/** Solicitudes de alta de asesores: aprobar, rechazar con motivo o suspender. Cada decisión avisa a la persona. */
export default function AdminAdvisorsPage() {
  const [filter, setFilter] = useState<ProfessionalStatus | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ filter: ProfessionalStatus | null; page: number; rows: Row[]; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    apiRaw<{ data: Row[]; meta: { total: number } }>(`/admin/professionals?page=${page}&pageSize=${PAGE_SIZE}${filter ? `&status=${filter}` : ""}`)
      .then((r) => {
        if (!alive) return;
        if (r.data.length === 0 && page > 1) return setPage(Math.max(1, Math.ceil(r.meta.total / PAGE_SIZE)));
        setData({ filter, page, rows: r.data, total: r.meta.total });
        setError(null);
      })
      .catch((err) => alive && setError(err instanceof ApiError ? err.message : "No se pudieron cargar las solicitudes. Revisa tu conexión e inténtalo de nuevo."));
    return () => {
      alive = false;
    };
  }, [filter, page, attempt]);

  const open = (a: Action) => {
    setAction(a);
    setNote("");
    setTried(false);
  };
  const needsNote = action?.status === "rejected";
  const suspending = needsNote && action?.row.status === "approved";

  async function confirm() {
    if (!action) return;
    if (needsNote && !note.trim()) return setTried(true);
    setSaving(true);
    try {
      await api(`/admin/professionals/${action.row.id}`, { method: "PATCH", body: JSON.stringify({ status: action.status, ...(needsNote && { note: note.trim() }) }) });
      setAttempt((n) => n + 1);
      showToast(action.status === "approved" ? "Asesor aprobado y avisado" : suspending ? "Asesor suspendido y avisado" : "Solicitud rechazada y persona avisada");
    } catch (err) {
      // 409 `conflict`: otra persona ya resolvió esta solicitud; se recarga para ver su estado actual.
      showToast(err instanceof ApiError ? err.message : "No se pudo actualizar. Revisa tu conexión e inténtalo de nuevo.", "info");
      if (err instanceof ApiError && err.status === 409) setAttempt((n) => n + 1);
    } finally {
      setSaving(false);
      setAction(null);
    }
  }

  const current = data && data.filter === filter && data.page === page ? data : null;
  const btn = "cursor-pointer rounded-lg border px-3 py-2 text-xs font-semibold transition-colors";
  return (
    <>
      <PageHeader title="Asesores" subtitle="Personas que piden aparecer en el directorio de asesores. Revisa su licencia antes de aprobar." />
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
        <p className={`${panel} p-6 text-center text-sm text-slate-500`}>{filter ? `No hay solicitudes con el estado «${PROFESSIONAL_STATUS_LABEL[filter]}».` : "Aún no hay solicitudes de asesores."}</p>
      ) : (
        <div className={`${panel} overflow-x-auto`}>
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200"><tr><th className={th}>Persona</th><th className={th}>Perfil</th><th className={th}>Licencia</th><th className={th}>Fecha</th><th className={th}>Estado</th><th className={th}>Acciones</th></tr></thead>
            <tbody className="divide-y divide-slate-200">
              {current.rows.map((r) => (
                <tr key={r.id}>
                  <td className={td}><p className="font-medium text-ink">{r.profile.fullName}</p><p className="text-xs text-slate-500">{r.profile.email}</p></td>
                  <td className={`${td} max-w-xs text-slate-600`}>
                    {r.companyName && <p className="font-medium text-ink">{r.companyName}</p>}
                    {r.bio && <p className="line-clamp-2 text-xs">{r.bio}</p>}
                    <p className="mt-1 text-xs text-slate-500">{r.serviceAreas.length > 0 ? `Atiende en: ${r.serviceAreas.join(", ")}` : "Sin municipios"}{r.showPhone ? " · Teléfono público" : ""}</p>
                  </td>
                  <td className={`${td} whitespace-nowrap`}>{r.licenseNo ?? <span className="text-slate-400">No indicó</span>}</td>
                  <td className={`${td} whitespace-nowrap text-slate-500`}>{formatDate(r.createdAt)}</td>
                  <td className={td}>
                    <span className={`rounded-full px-3 py-1 text-xs font-semibold ${STYLE[r.status]}`}>{PROFESSIONAL_STATUS_LABEL[r.status]}</span>
                    {r.status === "rejected" && r.reviewNote && <p className="mt-1 max-w-[14rem] text-xs text-slate-500">{r.reviewNote}</p>}
                  </td>
                  <td className={td}>
                    <div className="flex flex-wrap gap-2">
                      {r.status !== "approved" && <button type="button" onClick={() => open({ row: r, status: "approved" })} className={`${btn} border-emerald-600 text-emerald-800 hover:bg-emerald-50`}>Aprobar</button>}
                      {r.status === "pending" && <button type="button" onClick={() => open({ row: r, status: "rejected" })} className={`${btn} border-slate-300 text-slate-700 hover:bg-slate-50`}>Rechazar</button>}
                      {r.status === "approved" && <button type="button" onClick={() => open({ row: r, status: "rejected" })} className={`${btn} border-red-300 text-red-700 hover:bg-red-50`}>Suspender</button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {current && current.rows.length > 0 && <Pagination page={page} total={current.total} pageSize={PAGE_SIZE} noun={["solicitud", "solicitudes"]} onChange={setPage} />}
      <ConfirmDialog
        open={!!action}
        title={!action ? "" : action.status === "approved" ? "¿Aprobar como asesor?" : suspending ? "¿Suspender a este asesor?" : "¿Rechazar la solicitud?"}
        confirmLabel={!action ? "" : action.status === "approved" ? "Aprobar" : suspending ? "Suspender" : "Rechazar"}
        danger={suspending}
        busy={saving}
        onConfirm={() => void confirm()}
        onClose={() => !saving && setAction(null)}
      >
        {action && (
          <>
            <p><span className="font-semibold text-ink">{action.row.profile.fullName}</span> · licencia: {action.row.licenseNo ?? "no indicó"}</p>
            {action.status === "approved" ? (
              <p>Su rol pasará a «asesor» (si es administrador, lo conserva), aparecerá en el directorio y le llegará un aviso en la campana.</p>
            ) : (
              <>
                <p>{suspending ? "Saldrá del directorio y su rol pasará a «vendedor». " : ""}Le llegará un aviso con este motivo para que pueda corregirlo.</p>
                <label htmlFor="pf-note" className="block text-[0.9rem] font-medium text-ink">Motivo</label>
                <textarea id="pf-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={PROFESSIONAL_LIMITS.noteMax} rows={3} aria-invalid={tried && !note.trim()} className={`field resize-y px-3 py-2.5 ${tried && !note.trim() ? "border-red-500" : ""}`} />
                {tried && !note.trim() && <p role="alert" className="text-xs text-red-600">Escribe el motivo para que la persona sepa qué corregir.</p>}
              </>
            )}
          </>
        )}
      </ConfirmDialog>
    </>
  );
}
