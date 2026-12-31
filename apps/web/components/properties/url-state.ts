import type { Facet } from "@cosave/shared";
import { slugify } from "@/lib/mock-data";
import { emptyFilters, type Filters } from "./filters-sidebar";
import type { Range } from "./range-filter";

export type Sort = "recent" | "asc" | "desc";
/** `split`: lista y mapa lado a lado (predeterminada); `grid`: solo tarjetas; `map`: solo mapa. */
export type View = "split" | "grid" | "map";

export interface SearchState {
  filters: Filters;
  sort: Sort;
  q: string;
  view: View;
  page: number;
}

/** Vista → valor del parámetro `vista` (la predeterminada no se escribe). */
const viewParam: Record<View, string | null> = { split: null, grid: "cuadricula", map: "mapa" };

/** Opciones de cada filtro de lista, tal como las entrega el api (`/properties/search/facets`). */
export interface Facets {
  cities: Facet[];
  types: Facet[];
  states: Facet[];
  zones: Facet[];
}

export const emptyFacets: Facets = { cities: [], types: [], states: [], zones: [] };

/** Filtros de lista (varios valores) → nombre del parámetro. */
const lists = [
  ["cities", "ciudad"],
  ["types", "tipo"],
  ["states", "estado"],
  ["zones", "zona"],
] as const;

/** Rangos → prefijo del parámetro (`precio_min`, `precio_max`…). */
const ranges = [
  ["price", "precio"],
  ["beds", "recamaras"],
  ["baths", "banos"],
  ["build", "construccion"],
  ["land", "terreno"],
] as const;

const num = (v: string | null) => {
  if (v === null || v.trim() === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};

/**
 * Lee filtros, orden y búsqueda de la URL. Valores desconocidos se ignoran.
 * Cada valor de la URL es el `slug` único de una opción; también se acepta el `legacySlug` (enlaces anteriores).
 * Los filtros de lista guardan el `value` de la opción: es lo que entiende el api.
 */
export function parseSearch(sp: URLSearchParams, facets: Facets): SearchState {
  const filters: Filters = { ...emptyFilters };
  for (const [key, param] of lists) {
    const wanted = sp.getAll(param);
    filters[key] = facets[key].filter((o) => wanted.includes(o.slug) || wanted.includes(o.legacySlug)).map((o) => o.value);
  }
  for (const [key, param] of ranges) {
    const r: Range = { min: num(sp.get(`${param}_min`)), max: num(sp.get(`${param}_max`)) };
    filters[key] = r;
  }
  // Enlaces antiguos en dólares: se descarta el rango para no leer esas cifras como pesos.
  if (sp.get("moneda") === "USD") filters.price = {};
  const orden = sp.get("orden");
  const vista = sp.get("vista");
  const view = (Object.keys(viewParam) as View[]).find((v) => viewParam[v] === vista) ?? "split";
  const page = Math.max(1, Math.floor(num(sp.get("pagina")) ?? 1));
  return { filters, sort: orden === "asc" || orden === "desc" ? orden : "recent", q: (sp.get("q") ?? "").trim().slice(0, 100), view, page };
}

/** Estado → query string ("" si no hay nada que guardar, o "?a=b&…"). `facets` traduce cada valor a su slug. */
export function toQuery({ filters, sort, q, view, page }: SearchState, facets: Facets): string {
  const sp = new URLSearchParams();
  if (q) sp.set("q", q);
  for (const [key, param] of lists)
    for (const v of filters[key]) sp.append(param, facets[key].find((o) => o.value === v)?.slug ?? slugify(v));
  for (const [key, param] of ranges) {
    const r = filters[key];
    if (r.min !== undefined) sp.set(`${param}_min`, String(r.min));
    if (r.max !== undefined) sp.set(`${param}_max`, String(r.max));
  }
  if (sort !== "recent") sp.set("orden", sort);
  if (viewParam[view]) sp.set("vista", viewParam[view]);
  if (page > 1) sp.set("pagina", String(page));
  const s = sp.toString();
  return s ? `?${s}` : "";
}
