"use client";

import { useState } from "react";
import { PROFESSIONAL_LIMITS, type MyProfessional } from "@cosave/shared";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { applyAsProfessional, professionalErrorMessage, updateMyProfessional } from "@/lib/professionals";
import { showToast } from "@/lib/toast";
import { useBaseFacets } from "@/lib/use-base-facets";

/**
 * Formulario de alta y de edición del perfil de asesor. Sin perfil: pide el alta (con confirmación).
 * Rechazado: corrige y reenvía. Aprobado: edita sin nueva revisión; la licencia queda bloqueada.
 */
export function ProfessionalForm({ current, onSaved }: { current: MyProfessional | null; onSaved: (p: MyProfessional) => void }) {
  const facets = useBaseFacets();
  const [companyName, setCompanyName] = useState(current?.companyName ?? "");
  const [bio, setBio] = useState(current?.bio ?? "");
  const [licenseNo, setLicenseNo] = useState(current?.licenseNo ?? "");
  const [areas, setAreas] = useState<string[]>(current?.serviceAreas ?? []);
  const [showPhone, setShowPhone] = useState(current?.showPhone ?? false);
  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rejected = current?.status === "rejected";
  const approved = current?.status === "approved";
  const sends = !current || rejected; // aplicar o reenviar: pasa por revisión
  const catalog = facets.facets?.city ?? [];
  // Los municipios ya guardados se muestran aunque el catálogo ya no los tenga, para poder quitarlos.
  const extra = areas.filter((a) => !catalog.some((o) => o.value.toLowerCase() === a.toLowerCase()));
  const options = [...catalog.map((o) => ({ key: o.key, value: o.value, label: o.label })), ...extra.map((a) => ({ key: `x:${a}`, value: a, label: a }))];
  const toggle = (v: string) => setAreas((a) => (a.includes(v) ? a.filter((x) => x !== v) : a.length >= PROFESSIONAL_LIMITS.serviceAreasMax ? a : [...a, v]));

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const body = { companyName, bio, licenseNo, serviceAreas: areas, showPhone };
      const saved = current ? await updateMyProfessional(approved ? { companyName, bio, serviceAreas: areas, showPhone } : body) : await applyAsProfessional(body);
      showToast(sends ? "Solicitud enviada. Te avisaremos cuando la revisemos." : "Cambios guardados");
      onSaved(saved);
    } catch (err) {
      setError(professionalErrorMessage(err));
    } finally {
      setSaving(false);
      setConfirm(false);
    }
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (sends) setConfirm(true);
        else void save();
      }}
      className="space-y-5"
    >
      <div>
        <label htmlFor="pf-company" className="mb-1 block text-[0.9rem] font-medium text-ink">Empresa o inmobiliaria <span className="font-normal text-slate-500">(opcional)</span></label>
        <input id="pf-company" value={companyName} onChange={(e) => setCompanyName(e.target.value)} maxLength={PROFESSIONAL_LIMITS.companyMax} className="field px-3 py-2.5" />
      </div>
      <div>
        <label htmlFor="pf-bio" className="mb-1 block text-[0.9rem] font-medium text-ink">Sobre ti <span className="font-normal text-slate-500">(opcional)</span></label>
        <textarea id="pf-bio" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={PROFESSIONAL_LIMITS.bioMax} rows={4} placeholder="Cuenta tu experiencia y en qué te especializas." className="field resize-y px-3 py-2.5" />
        <p className="mt-1 text-right text-xs text-slate-500">{bio.length}/{PROFESSIONAL_LIMITS.bioMax}</p>
      </div>
      <div>
        <label htmlFor="pf-license" className="mb-1 block text-[0.9rem] font-medium text-ink">Número de licencia <span className="font-normal text-slate-500">(opcional)</span></label>
        <input id="pf-license" value={licenseNo} onChange={(e) => setLicenseNo(e.target.value)} maxLength={PROFESSIONAL_LIMITS.licenseMax} disabled={approved} aria-describedby="pf-license-hint" className="field px-3 py-2.5 disabled:bg-slate-100 disabled:text-slate-500" />
        <p id="pf-license-hint" className="mt-1 text-xs text-slate-500">
          {approved ? "Ya fue revisada y no se puede cambiar. Escribe a COSAVE si necesitas corregirla." : "Solo la ve el equipo de COSAVE para revisar tu solicitud; no se muestra en el directorio."}
        </p>
      </div>
      <fieldset>
        <legend className="mb-1 text-[0.9rem] font-medium text-ink">Municipios donde atiendes <span className="font-normal text-slate-500">(hasta {PROFESSIONAL_LIMITS.serviceAreasMax})</span></legend>
        {!facets.ready ? (
          <p className="text-sm text-slate-500">{facets.error ? "No se pudieron cargar los municipios." : "Cargando municipios…"}{facets.error && <button type="button" onClick={facets.retry} className="ml-2 font-semibold text-azure hover:underline">Reintentar</button>}</p>
        ) : options.length === 0 ? (
          <p className="text-sm text-slate-500">Aún no hay municipios con propiedades publicadas. Podrás agregarlos después, desde tu perfil.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {options.map((o) => {
              const on = areas.some((a) => a.toLowerCase() === o.value.toLowerCase());
              return (
                <button key={o.key} type="button" aria-pressed={on} onClick={() => toggle(o.value)} className={`cursor-pointer rounded-full px-3 py-2 text-sm font-medium transition-colors ${on ? "bg-ink text-white" : "border border-slate-300 bg-white text-slate-700 hover:border-slate-400"}`}>
                  {o.label}
                </button>
              );
            })}
          </div>
        )}
      </fieldset>
      <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
        {approved
          ? "Tu nombre completo, empresa, bio y municipios ya son públicos en el directorio. Los cambios que guardes se publican de inmediato, sin nueva revisión."
          : "Si te aprueban, tu nombre completo, empresa, bio y municipios serán públicos en el directorio de asesores. Tu correo y tu licencia nunca se publican."}
      </p>
      <label className="flex cursor-pointer items-start gap-3 text-sm text-slate-700">
        <input type="checkbox" checked={showPhone} onChange={(e) => setShowPhone(e.target.checked)} className="mt-1 h-4 w-4" />
        <span>Mostrar mi teléfono en el directorio. <span className="text-slate-500">Si no lo activas, nadie podrá contactarte desde COSAVE por ahora.</span></span>
      </label>

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button type="submit" disabled={saving} className="btn btn-primary px-5 py-2.5 text-sm disabled:opacity-60">
        {saving ? "Un momento…" : !current ? "Pedir mi alta" : rejected ? "Corregir y reenviar" : "Guardar cambios"}
      </button>

      <ConfirmDialog open={confirm} title={rejected ? "¿Reenviar tu solicitud?" : "¿Enviar tu solicitud de asesor?"} confirmLabel="Enviar solicitud" busy={saving} onConfirm={() => void save()} onClose={() => !saving && setConfirm(false)}>
        <p>Un administrador de COSAVE revisará tus datos. Mientras tanto no aparecerás en el directorio ni cambiará tu cuenta.</p>
        <p className="font-semibold text-ink">Si te aprueban, se publicarán tu nombre completo, empresa, bio y municipios. Tu correo y tu licencia nunca se publican.</p>
        <p>Te avisaremos en la campana cuando tengamos una respuesta.</p>
      </ConfirmDialog>
    </form>
  );
}
