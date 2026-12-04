"use client";

import { useState } from "react";
import { AUDIT_ACTIONS, AUDIT_ACTION_LABEL, type AuditAction } from "@cosave/shared";
import { PageHeader } from "@/components/admin/admin-shell";
import { ErrorNote, Loading, panel, td, th } from "@/components/admin/ui";
import { Pagination } from "@/components/properties/pagination";
import { apiRaw } from "@/lib/api";
import { useApiResource } from "@/lib/use-api-resource";

const PAGE_SIZE = 20;
type EntityType = "profile" | "property";
const ENTITY_LABEL: Record<EntityType, string> = { profile: "Persona", property: "Propiedad" };

interface Entry {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  createdAt: string;
  actor: { fullName: string; email: string } | null;
}

const when = (iso: string) => new Date(iso).toLocaleString("es-MX", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Mexico_City" });
const show = (v: unknown) => (v === null || v === undefined ? "—" : typeof v === "string" ? v : JSON.stringify(v));

/** Qué cambió: un renglón por campo, «antes → después». Solo con los campos que cambiaron (el api no guarda más). */
function Changes({ before, after }: { before: Entry["before"]; after: Entry["after"] }) {
  const keys = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])];
  if (keys.length === 0) return <span className="text-slate-400">—</span>;
  return (
    <details className="text-xs text-slate-600">
      <summary className="cursor-pointer select-none font-semibold text-azure">{keys.length === 1 ? "1 campo" : `${keys.length} campos`}</summary>
      <ul className="mt-2 space-y-1">
        {keys.map((k) => (
          <li key={k} className="break-words">
            <span className="font-semibold text-ink">{k}:</span> <span className="text-slate-500">{show(before?.[k])}</span> → <span className="text-ink">{show(after?.[k])}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Bitácora de acciones importantes (solo lectura): quién hizo qué y cuándo. */
export default function AdminAuditPage() {
  const [action, setAction] = useState<AuditAction | "">("");
  const [entityType, setEntityType] = useState<EntityType | "">("");
  const [page, setPage] = useState(1);

  const qs = `page=${page}&pageSize=${PAGE_SIZE}${action ? `&action=${action}` : ""}${entityType ? `&entityType=${entityType}` : ""}`;
  const res = useApiResource(qs, (signal) => apiRaw<{ data: Entry[]; meta: { total: number } }>(`/admin/audit?${qs}`, { signal }));
  const total = res.data?.meta.total ?? 0;
  const rows = res.data?.data ?? [];
  // Si la página pedida ya no existe (cambió el filtro), se vuelve a la última.
  if (res.data && res.dataKey === qs && rows.length === 0 && page > 1) setPage(Math.max(1, Math.ceil(total / PAGE_SIZE)));

  return (
    <>
      <PageHeader title="Bitácora" subtitle="Registro de acciones importantes: quién hizo qué y cuándo. Solo lectura." />
      <div className="flex flex-wrap gap-3">
        <select value={action} onChange={(e) => { setAction(e.target.value as AuditAction | ""); setPage(1); }} aria-label="Filtrar por acción" className="field w-auto cursor-pointer px-3 py-2 text-sm">
          <option value="">Todas las acciones</option>
          {AUDIT_ACTIONS.map((a) => <option key={a} value={a}>{AUDIT_ACTION_LABEL[a]}</option>)}
        </select>
        <select value={entityType} onChange={(e) => { setEntityType(e.target.value as EntityType | ""); setPage(1); }} aria-label="Filtrar por tipo de registro" className="field w-auto cursor-pointer px-3 py-2 text-sm">
          <option value="">Personas y propiedades</option>
          {(Object.keys(ENTITY_LABEL) as EntityType[]).map((t) => <option key={t} value={t}>{ENTITY_LABEL[t]}</option>)}
        </select>
      </div>
      {res.error ? (
        <div className="space-y-3">
          <ErrorNote message="No se pudo cargar la bitácora. Revisa tu conexión e inténtalo de nuevo." />
          <button type="button" onClick={res.reload} className="btn btn-outline px-4 py-2 text-sm">Reintentar</button>
        </div>
      ) : !res.data ? (
        <Loading />
      ) : total === 0 ? (
        <p className={`${panel} p-6 text-center text-sm text-slate-500`}>{action || entityType ? "No hay registros con esos filtros." : "Aún no hay acciones registradas."}</p>
      ) : (
        <>
          <div className={`${panel} overflow-x-auto transition-opacity ${res.loading ? "opacity-60" : ""}`} aria-busy={res.loading}>
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200"><tr><th className={th}>Cuándo</th><th className={th}>Quién</th><th className={th}>Acción</th><th className={th}>Sobre</th><th className={th}>Qué cambió</th></tr></thead>
              <tbody className="divide-y divide-slate-200">
                {rows.map((r) => (
                  <tr key={r.id} className="align-top">
                    <td className={`${td} whitespace-nowrap text-slate-500`}>{when(r.createdAt)}</td>
                    <td className={td}>
                      {r.actor ? (<><p className="font-medium text-ink">{r.actor.fullName}</p><p className="text-xs text-slate-500">{r.actor.email}</p></>) : <span className="text-slate-400">Cuenta eliminada</span>}
                    </td>
                    <td className={`${td} font-medium text-ink`}>{AUDIT_ACTION_LABEL[r.action as AuditAction] ?? r.action}</td>
                    <td className={td}>
                      <p>{ENTITY_LABEL[r.entityType as EntityType] ?? r.entityType}</p>
                      <p className="font-mono text-xs text-slate-400" title={r.entityId}>{r.entityId.slice(0, 8)}</p>
                    </td>
                    <td className={`${td} max-w-xs`}><Changes before={r.before} after={r.after} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} total={total} pageSize={PAGE_SIZE} noun={["registro", "registros"]} onChange={setPage} />
        </>
      )}
    </>
  );
}
