# D1 — Diseño del comparador guardado en la cuenta

**Fecha:** 2026-12-03 · **Estado:** aprobado por el usuario el 2026-12-03, con las recomendaciones de la sección 9 (una lista por persona, tope de 4, venta y renta mezclables con aviso, cuentas demo excluidas, sin enlace para compartir). La implementación sigue sin autorizar hasta que se pida explícitamente; aplicar la migración en Supabase requiere autorización aparte. · **Plan:** `plan-2026-12-02-b.md`, tarea D1
**Alcance de este documento:** solo diseño. No se escribió código, migración ni dato alguno.

## 1. Qué problema resuelve

El README pone «comparador» en la Etapa 4 y es la brecha principal del MVP junto con asesores y correo. Hoy una persona guarda favoritos, pero para decidir entre varias propiedades tiene que abrir cada ficha y recordar los datos. El comparador muestra de 2 a 4 propiedades **lado a lado** con los mismos campos (precio, precio por m², recámaras, superficies, ubicación, características) para ver las diferencias de un vistazo.

Decisión ya tomada por el usuario: **se guarda en la cuenta, no en `localStorage`**, para verlo desde cualquier dispositivo.

## 2. Cómo se guarda

Una tabla nueva, hermana de `Favorite` y con el mismo estilo:

```
ComparisonItem
  userId      uuid  → Profile (ON DELETE CASCADE)
  propertyId  uuid  → Property (ON DELETE CASCADE)
  createdAt   timestamp, por defecto now()
  PK (userId, propertyId)
```

- **Una sola lista por persona.** La clave compuesta evita duplicados, igual que favoritos. El orden de las columnas es por `createdAt` (la más antigua a la izquierda).
- **Sin copias de datos de la propiedad.** Solo se guarda qué propiedades hay en la lista; precio, superficie, etc. se leen siempre de la propiedad, así que la comparación nunca queda desactualizada.
- **Cascada:** borrar una cuenta o una propiedad vacía sus filas.
- **RLS:** la migración que cree la tabla incluye `ALTER TABLE "ComparisonItem" ENABLE ROW LEVEL SECURITY;`, sin políticas. El web nunca lee tablas directo y el api se conecta como dueño, así que no cambia nada para él (regla de `AGENTS.md` y `docs/DATABASE.md`).
- **Tope de 4 propiedades** (constante `COMPARISON_MAX` en `packages/shared`, usada por el api y el web).

### Cómo se garantiza el tope
Crear una fila toma el mismo tipo de candado de PostgreSQL que `seller-requests` (`pg_advisory_xact_lock` por persona, dentro de una transacción corta), cuenta las filas y solo entonces inserta. Sin candado, dos clics simultáneos podrían dejar 5. **Límite honesto:** el candado solo protege si todas las escrituras lo respetan; no equivale a una restricción única de la base de datos.

## 3. Reglas de negocio

| Regla | Decisión |
|---|---|
| Quién puede usarlo | Solo cuentas reales con sesión. Las cuentas demo no (no hay `localStorage`); ven el aviso de «Crear una cuenta», igual que F2 y F3. |
| Qué se puede agregar | Solo propiedades `published`. Si ya no lo están: 409 `unavailable`, igual que favoritos. |
| Propiedad que se retira después | Se conserva en la lista, marcada «No disponible» con el motivo, como en favoritos. No cuenta para comparar, pero sí para el tope hasta que se quite. |
| Lista llena | Agregar la 5.ª responde 409 `comparison_full`. Agregar una que ya está es idempotente (200). |
| Mezclar venta y renta | Se permite, con un aviso sobre las columnas («Precios no comparables: venta y renta»). No se bloquea. |
| Mezclar tipos (casa vs. bodega) | Se permite. Las filas que no aplican a un tipo muestran «—». |
| Privacidad | La lista es privada. No hay enlace para compartir en el MVP. |

## 4. Endpoints (todos con `requireAuth`, bajo `/api/v1/comparison`)

El dueño siempre sale del token; ningún endpoint acepta `userId`.

| Método | Ruta | Qué hace |
|---|---|---|
| `GET` | `/comparison` | La lista completa, en una sola respuesta, con los campos a comparar. Máximo 4 elementos, sin paginación. |
| `PUT` | `/comparison/:code` | Agrega (idempotente). 404 si no existe; 409 `unavailable`; 409 `comparison_full`; 503 `busy` si el candado tarda más de 3 s. |
| `DELETE` | `/comparison/:code` | Quita una (204 aunque no estuviera). Se permite aunque ya no esté publicada. |
| `DELETE` | `/comparison` | Vacía la lista (204). |

**Forma de `GET /comparison`:** por elemento, `code`, `title`, `status`, `operation`, `type`, `price`, `currency`, `maintenanceFee`, `state`, `city`, `zone`, `bedrooms`, `bathrooms`, `parkingSpots`, `builtAreaM2`, `landAreaM2`, `amenities`, `materials`, `coverImage` y `addedAt`. Es un esquema zod en `packages/shared` (tipos y validación compartidos, sin duplicarlos). El precio por m² lo calcula el web, como ya hacen las tarjetas.

**Entrada validada con zod en el borde:** `code` recortado, 1 a 40 caracteres, como en favoritos. No hay cuerpo.

## 5. Pantallas

- **Botón «Comparar»** junto al corazón en las tarjetas del listado y en la ficha. Muestra el estado de la lista y cambia al instante (la lista vive en un caché compartido, como `useBaseFacets`), porque el api tarda alrededor de 1 s por llamada en este entorno.
- **Barra flotante** «Comparar (n)» cuando hay 1 o más, con acceso a la pantalla y «Vaciar».
- **`/comparador`:** tabla con una columna por propiedad y una fila por dato. Primera columna fija; en móvil la tabla se desplaza horizontalmente con esa columna sticky. Resalta (sin juzgar) el menor precio y el menor precio por m². Cada columna lleva «Ver ficha» y «Quitar». Con menos de 2 propiedades, estado vacío que explica cómo agregar.
- **Sin datos reales, se omiten:** puntuaciones, «mejor opción», rendimiento, plusvalía, cercanía a servicios.
- Sigue `docs/DESIGN.md`: tokens `ink`/`azure`, escala `slate`, `btn btn-*`, tarjetas `card-surface`. Se añadirá la nota correspondiente al documento al implementarlo.

## 6. Archivos previstos (en la implementación, no ahora)

- `apps/api/prisma/schema.prisma` + una migración con RLS; `docs/DATABASE.md`.
- `apps/api/src/routes/comparison.ts`, `apps/api/src/lib/comparison.ts` (candado y tope), registro en `routes/index.ts`; `docs/API.md`.
- `packages/shared`: `COMPARISON_MAX`, esquema de la respuesta.
- `apps/web`: `lib/comparison.ts` (hook y caché), `components/comparison/*`, `app/comparador/page.tsx`, y el botón en `property-card`, `property-row-card` y la ficha.

## 7. Pruebas previstas

- **Api, contra PostgreSQL local (nunca Supabase):** agregar es idempotente; el 5.º da 409 `comparison_full`; propiedad no publicada da 409 `unavailable`; cada persona solo ve y modifica la suya; borrar la propiedad vacía la fila; dos altas simultáneas con 3 ya guardadas dejan 4 y no 5.
- **Web:** typecheck, lint, build; navegador con la cuenta real: agregar, llenar hasta 4, el aviso de lista llena, quitar, vaciar, propiedad retirada, fallo de red con «Reintentar».

## 8. Riesgos y límites

- **Migración en Supabase:** crear la migración en el repositorio y probarla en PostgreSQL local entra en el plan; **aplicarla en Supabase requiere autorización aparte.**
- **Latencia:** ~1 s por llamada hoy. Mitigado con cambio inmediato en pantalla y una sola lectura para todos los botones.
- **Cuentas demo:** quedan fuera; es una decisión de producto, no una limitación técnica.
- **Condición de carrera del tope:** cubierta por el candado, con el límite descrito en la sección 2.

## 9. Decisiones que necesito del usuario

1. **¿Una sola lista por persona** (recomendado) **o varias comparaciones con nombre?** Varias añaden otra tabla, nombres, renombrar y borrar: más alcance del que cabe en 5 días.
2. **¿Tope de 4?** (recomendado; 3 se ve mejor en celular, 5 ya no cabe en pantallas normales.)
3. **¿Se permite mezclar venta y renta con aviso** (recomendado) **o se bloquea?**
4. **¿Cuentas demo excluidas?** (recomendado, coherente con F2 y F3.)
5. **¿Enlace para compartir la comparación?** Recomiendo dejarlo fuera del MVP.

**Respuestas (2026-12-03):** 1 = una lista; 2 = tope de 4; 3 = permitir con aviso; 4 = demo excluidas; 5 = fuera del MVP.
