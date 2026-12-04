"use client";

import { useRouter } from "next/navigation";
import { COMPARISON_MAX } from "@cosave/shared";
import { loginUrl } from "@/lib/auth";
import { useComparison } from "@/lib/comparison";
import { useCurrentUser } from "@/lib/current-user";
import { showToast } from "@/lib/toast";

const icon = (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M8 3v18M16 3v18M3 8h5M16 16h5" />
  </svg>
);

/** Lógica común: sin sesión lleva al login; cuenta demo recibe un aviso; lista llena avisa antes de llamar al api. */
function useCompareToggle(code: string) {
  const router = useRouter();
  const me = useCurrentUser();
  const cmp = useComparison(me.remote ? me.id : null);
  const inList = cmp.has(code);

  async function toggle() {
    if (me.loading) return;
    if (!me.id) return router.push(loginUrl(window.location.pathname + window.location.search, "login", "comparar"));
    if (!me.remote) return showToast("El comparador necesita una cuenta registrada", "info");
    if (!cmp.ready) return;
    if (inList) {
      if (await cmp.remove(code)) showToast("Se quitó del comparador");
    } else if (cmp.full) {
      showToast(`Tu comparador ya tiene ${COMPARISON_MAX} propiedades. Quita una para agregar otra.`, "info");
    } else if (await cmp.add(code)) {
      showToast("Se agregó al comparador");
    }
  }
  return { inList, toggle };
}

/** Botón redondo de la card, junto al corazón. */
export function CompareButton({ code }: { code: string }) {
  const { inList, toggle } = useCompareToggle(code);
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={inList}
      aria-label={inList ? "Quitar del comparador" : "Agregar al comparador"}
      title={inList ? "Quitar del comparador" : "Comparar"}
      className={`absolute right-14 top-3 grid h-9 w-9 cursor-pointer place-items-center rounded-full shadow transition-colors ${inList ? "bg-azure text-white hover:bg-azure/90" : "bg-white/90 text-slate-500 hover:bg-white hover:text-ink"}`}
    >
      {icon}
    </button>
  );
}

/** Botón con texto para la ficha. */
export function CompareAction({ code }: { code: string }) {
  const { inList, toggle } = useCompareToggle(code);
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={inList}
      className={`flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-2 text-[0.9rem] font-semibold transition-colors ${
        inList ? "border-azure text-azure hover:bg-sky-50" : "border-slate-300 text-ink hover:border-slate-400 hover:bg-slate-50"
      }`}
    >
      {icon}
      {inList ? "En el comparador" : "Comparar"}
    </button>
  );
}
