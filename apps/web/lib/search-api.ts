import type { FacetsResult, MapMeta, OperationType, PropertySearchMeta, PropertyType as DbType } from "@cosave/shared";
import { API, toListed, type ApiProperty } from "./catalog";
import type { ListedProperty } from "./mock-data";

/**
 * Búsqueda en el servidor: `GET /properties/search`, `/search/facets` y `/search/map` (públicos, solo lectura).
 * Los tres reciben los mismos filtros; la lista además pagina y ordena, y el mapa puede acotarse a un recuadro.
 */

interface Bounds {
  min?: number | undefined;
  max?: number | undefined;
}

/** Filtros ya listos para el api: precios en MXN y listas con los `value` de cada opción (no sus etiquetas). */
export interface SearchInput {
  operation?: OperationType | undefined;
  q: string;
  types: string[];
  states: string[];
  cities: string[];
  zones: string[];
  price: Bounds;
  beds: Bounds;
  baths: Bounds;
  build: Bounds;
  land: Bounds;
}

/** Sin ningún filtro: punto de partida para quien solo necesita uno o dos. */
export const emptySearchInput: SearchInput = { q: "", types: [], states: [], cities: [], zones: [], price: {}, beds: {}, baths: {}, build: {}, land: {} };

export type ApiSort = "recent" | "price_asc" | "price_desc";

/** Punto del mapa (`GET /properties/search/map`): lo justo para el pin y su vista previa. */
export interface MapPoint {
  code: string;
  title: string;
  type: DbType;
  operation: OperationType;
  price: number;
  city: string;
  state: string;
  zone: string | null;
  bedrooms: number | null;
  bathrooms: number | null;
  builtAreaM2: number | null;
  latitude: number;
  longitude: number;
  image: string | null;
}

export interface SearchPage {
  items: ListedProperty[];
  meta: PropertySearchMeta;
}
export interface MapResult {
  points: MapPoint[];
  meta: MapMeta;
}
export type FacetGroups = FacetsResult["data"];

/** Filtros → texto de consulta, siempre en el mismo orden (también sirve de clave para detectar cambios). */
export function filtersQuery(f: SearchInput): string {
  const sp = new URLSearchParams();
  if (f.operation) sp.set("operation", f.operation);
  if (f.q) sp.set("q", f.q);
  for (const [name, values] of [["type", f.types], ["state", f.states], ["city", f.cities], ["zone", f.zones]] as const)
    for (const v of values) sp.append(name, v);
  for (const [name, b] of [["Price", f.price], ["Bedrooms", f.beds], ["Bathrooms", f.baths], ["Built", f.build], ["Land", f.land]] as const) {
    if (b.min !== undefined) sp.set(`min${name}`, String(b.min));
    if (b.max !== undefined) sp.set(`max${name}`, String(b.max));
  }
  return sp.toString();
}

async function getJson<T>(path: string, query: string, signal: AbortSignal): Promise<T> {
  const res = await fetch(`${API()}/properties${path}${query ? `?${query}` : ""}`, { signal });
  if (!res.ok) throw new Error(`search ${res.status}`);
  return (await res.json()) as T;
}

/** Una página de resultados. `query` viene de `filtersQuery`. */
export async function fetchSearch(query: string, page: { sort: ApiSort; page: number; pageSize: number }, signal: AbortSignal): Promise<SearchPage> {
  const sp = new URLSearchParams(query);
  sp.set("sort", page.sort);
  sp.set("page", String(page.page));
  sp.set("pageSize", String(page.pageSize));
  const body = await getJson<{ data: ApiProperty[]; meta: PropertySearchMeta }>("/search", sp.toString(), signal);
  return { items: body.data.map(toListed), meta: body.meta };
}

/** Opciones de estado, municipio, zona y tipo con lo que daría marcar cada una. Sin filtros: todas las publicadas. */
export async function fetchFacets(query: string, signal: AbortSignal): Promise<FacetGroups> {
  return (await getJson<FacetsResult>("/search/facets", query, signal)).data;
}

/** Puntos del mapa con los mismos filtros. `bbox` = «sur,oeste,norte,este» (solo si hay más puntos de los que caben). */
export async function fetchMap(query: string, bbox: string | null, signal: AbortSignal): Promise<MapResult> {
  const sp = new URLSearchParams(query);
  if (bbox) sp.set("bbox", bbox);
  const body = await getJson<{ data: MapPoint[]; meta: MapMeta }>("/search/map", sp.toString(), signal);
  return { points: body.data, meta: body.meta };
}
