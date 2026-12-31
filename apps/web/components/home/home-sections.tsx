import Link from "next/link";
import { AuthLink } from "@/components/auth-link";
import { steps } from "@/lib/mock-data";
import { SaveSearchButton } from "./hero-search";

const svg = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

const buildingIcon = <path key="i" d="M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6" />;
const bellIcon = <path key="i" d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0" />;

/** Funciones que la plataforma ofrece hoy. No añadir cifras ni promesas sin dato real. */
const features = [
  { title: "Alertas de búsqueda", detail: "Aviso dentro de COSAVE cuando algo coincide", icon: bellIcon },
  { title: "Revisión antes de publicar", detail: "El equipo de COSAVE revisa cada publicación nueva", icon: <path key="i" d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3zM9 12l2 2 4-4" /> },
  { title: "Mapa de propiedades", detail: "Ubica las opciones y sus precios", icon: <path key="i" d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14" /> },
  { title: "Comparador", detail: "Hasta 4 propiedades lado a lado", icon: <path key="i" d="M8 4v16M8 4L4 8m4-4l4 4M16 20V4m0 16l-4-4m4 4l4-4" /> },
];

/** Funciones principales montadas sobre el borde inferior del hero. */
export function FeatureBar() {
  return (
    <section aria-label="Qué puedes hacer en COSAVE" className="relative z-10 mx-auto -mt-12 max-w-[1440px] px-4 md:px-8">
      <ul className="grid gap-6 rounded-2xl border border-slate-200 bg-white px-6 py-7 shadow-glow sm:grid-cols-2 md:px-10 lg:grid-cols-4">
        {features.map((f) => (
          <li key={f.title} className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-azure ring-1 ring-sky-200">
              <svg {...svg} className="h-5 w-5">{f.icon}</svg>
            </span>
            <span>
              <strong className="block text-sm font-semibold text-ink">{f.title}</strong>
              <span className="mt-0.5 block text-[0.8rem] leading-relaxed text-slate-500">{f.detail}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** "¿No encontraste lo que buscas?": abre el modal de búsqueda guardada con lo elegido en la consola. */
export function SaveSearchBand() {
  return (
    <section className="mx-auto max-w-[1440px] px-4 md:px-8">
      <div className="flex flex-col gap-5 rounded-2xl border border-sky-200 bg-sky-50 p-6 md:flex-row md:items-center md:justify-between md:p-8">
        <div className="flex items-start gap-4">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white text-azure ring-1 ring-sky-200">
            <svg {...svg} className="h-6 w-6">{bellIcon}</svg>
          </span>
          <div>
            <h2 className="headline-sm text-ink">¿No encontraste lo que buscas?</h2>
            <p className="mt-1 max-w-xl text-[0.95rem] text-slate-600">
              Guarda tu búsqueda y COSAVE te avisará en cuanto se publique una propiedad que coincida.
            </p>
          </div>
        </div>
        <SaveSearchButton className="btn btn-accent shrink-0 px-6 py-3">Guardar mi búsqueda</SaveSearchButton>
      </div>
    </section>
  );
}

const stepIcons = [
  <g key="i"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></g>,
  <path key="i" d="M6 3h12a1 1 0 011 1v17l-7-4-7 4V4a1 1 0 011-1z" />,
  bellIcon,
  <path key="i" d="M21 12a8 8 0 01-11.8 7L4 20.5 5.5 16A8 8 0 1121 12z" />,
];

const linkCls = "inline-flex items-center gap-1 text-sm font-semibold text-azure transition-colors hover:text-azure-hover";
const arrow = <svg {...svg} className="h-4 w-4"><path d="M5 12h14M13 6l6 6-6 6" /></svg>;

/** Pie de cada paso de "¿Cómo funciona?": dato breve y, si aplica, la acción. */
const stepFooters: { note: string; action?: React.ReactNode }[] = [
  { note: "Filtros por ubicación, tipo y precio", action: <Link href="/properties" className={linkCls}>Ver propiedades {arrow}</Link> },
  { note: "Tus criterios, guardados", action: <SaveSearchButton className={`${linkCls} cursor-pointer disabled:opacity-60`}>Guardar mi búsqueda {arrow}</SaveSearchButton> },
  { note: "Avisos en la campana" },
  { note: "Directo con el anunciante", action: <Link href="/properties" className={linkCls}>Explorar propiedades {arrow}</Link> },
];

/** Pasos de "¿Cómo funciona?" como tarjetas con ícono. */
export function StepCards() {
  return (
    <ol className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
      {steps.map((s, i) => (
        <li key={s.title} className="flex flex-col rounded-2xl bg-slate-50 p-6 ring-1 ring-inset ring-slate-200/70 transition-colors hover:bg-slate-100/70">
          <span className="mb-5 grid h-12 w-12 place-items-center rounded-xl bg-white text-azure ring-1 ring-slate-200">
            <svg {...svg} className="h-6 w-6">{stepIcons[i]}</svg>
          </span>
          <h3 className="headline-sm mb-2 text-ink">{s.title}</h3>
          <p className="mb-6 flex-1 text-[0.95rem] leading-relaxed text-slate-600">{s.text}</p>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
            <span className="text-xs font-semibold text-ink">{stepFooters[i]?.note}</span>
            {stepFooters[i]?.action}
          </div>
        </li>
      ))}
    </ol>
  );
}

const check = <svg {...svg} className="h-5 w-5 shrink-0 text-sky-400"><circle cx="12" cy="12" r="9" /><path d="M8.5 12.5l2.5 2.5 4.5-5" /></svg>;

const audienceCta = "btn btn-outline mt-auto w-full px-4 py-2.5 text-sm";

/** Lo que COSAVE hace hoy por cada tipo de persona. */
const audiences: { title: string; items: string[]; action: React.ReactNode }[] = [
  {
    title: "Si buscas",
    items: ["Filtra por ubicación, tipo y precio", "Guarda favoritos y compara hasta 4", "Pide aviso cuando haya una coincidencia", "Envía tu interés desde la ficha"],
    action: <Link href="/properties" className={audienceCta}>Explorar propiedades</Link>,
  },
  {
    title: "Si vendes o rentas",
    items: ["Publica con fotos y ubicación en mapa", "COSAVE revisa antes de publicar", "Sigue el estado de cada publicación", "Recibe las consultas en tu perfil"],
    action: <AuthLink href="/vender" className={audienceCta}>Publicar propiedad</AuthLink>,
  },
  {
    title: "Si eres asesor",
    items: ["Solicita tu alta como asesor", "COSAVE revisa tus datos", "Apareces en el directorio al ser aprobado", "Tú decides si se muestra tu teléfono"],
    action: <Link href="/asesores/alta" className={audienceCta}>Solicitar ser asesor</Link>,
  },
];

export function AudienceCards() {
  return (
    <div className="grid gap-6 md:grid-cols-3">
      {audiences.map((a) => (
        <article key={a.title} className="card-surface card-hover flex flex-col gap-5 rounded-2xl p-6">
          <h3 className="headline-sm text-ink">{a.title}</h3>
          <ul className="flex flex-col gap-3 text-[0.95rem] text-slate-600">
            {a.items.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <svg {...svg} className="mt-0.5 h-5 w-5 shrink-0 text-azure"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                {item}
              </li>
            ))}
          </ul>
          {a.action}
        </article>
      ))}
    </div>
  );
}

/** Banner de captación para propietarios y asesores. */
export function OwnerBanner() {
  return (
    <section className="mx-auto max-w-[1440px] px-4 md:px-8">
      <div className="relative isolate overflow-hidden rounded-2xl bg-ink p-8 text-white md:p-12">
        <div aria-hidden className="pointer-events-none absolute -bottom-24 -right-24 -z-10 h-96 w-96 rounded-full bg-azure/30 blur-3xl" />
        <div className="flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
          <div className="flex max-w-2xl flex-col gap-3">
            <span className="label-sm inline-flex w-fit items-center gap-2 rounded-md bg-white/10 px-2.5 py-1 text-sky-200">
              <svg {...svg} className="h-4 w-4">{buildingIcon}</svg>
              Propietarios y asesores
            </span>
            <h2 className="font-display text-3xl font-bold tracking-tight">¿Quieres vender o rentar tu propiedad?</h2>
            <p className="text-base leading-relaxed text-slate-300 md:text-lg">
              Publícala con tus fotos y recibe las consultas de personas interesadas. Si lo prefieres, solicita la atención
              de un asesor inmobiliario o pregunta por servicios para tu propiedad.
            </p>
            <ul className="mt-1 flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium text-slate-200">
              <li className="flex items-center gap-2">{check}Contacto directo con interesados</li>
              <li className="flex items-center gap-2">{check}Solicitudes de asesor y de servicios</li>
            </ul>
          </div>
          <div className="flex w-full shrink-0 flex-col gap-3 sm:w-auto sm:flex-row lg:flex-col">
            <AuthLink href="/vender" className="btn bg-white px-6 py-3 text-ink hover:bg-slate-100">
              Publicar propiedad
            </AuthLink>
            <Link href="/asesores" className="btn bg-white/10 px-6 py-3 text-white hover:bg-white/20">
              Buscar un asesor
              <svg {...svg} className="h-4 w-4"><path d="M9 6l6 6-6 6" /></svg>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
