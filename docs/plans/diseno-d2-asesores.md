# D2 — Diseño del alta y el directorio de asesores

**Fecha:** 2026-12-03 · **Estado:** aprobado por el usuario el 2026-12-03 con las recomendaciones (decisiones 1 a 6). La decisión 7 no tenía recomendación explícita: se registra como **solo PostgreSQL local; probar con datos reales requiere autorización específica y una cuenta de prueba**. La implementación sigue sin autorizar hasta que se pida explícitamente; aplicar la migración en Supabase requiere autorización aparte. · **Plan:** `plan-2026-12-02-b.md`, tarea D2
**Alcance de este documento:** solo diseño. No se escribió código, migración ni dato alguno.
**Alcance del producto (decidido por el usuario):** solo **alta** y **directorio**. Sin *leads*, sin asignar asesores a propiedades o solicitudes, sin planes de pago.

## 1. Qué problema resuelve

El flujo 4 del README («Asesor inmobiliario: conseguir clientes») empieza con «Creo perfil profesional». Hoy existen el rol `agent`, la tabla `Professional` y el texto «Buscar un asesor» en la pantalla `/quiero-vender`, pero **ningún endpoint ni pantalla de asesores**. Una persona no puede darse de alta y quien busca un asesor no tiene dónde verlos.

Este diseño cubre dos cosas:
1. **Alta:** una persona con cuenta pide ser asesor; un administrador la revisa y la aprueba o rechaza.
2. **Directorio:** lista pública de asesores aprobados y su perfil.

## 2. Qué existe hoy (comprobado)

- `Professional`: `profileId` (único), `companyName?`, `bio?`, `licenseNo?`, `verified` (boolean), `createdAt`. Relaciones con `Property.agentId` y `SellerRequest.agentId`, que **hoy ningún código llena**.
- `Profile`: `fullName`, `email`, `phone?`, `city?`, `role` (`buyer`/`seller`/`agent`/`admin`). Sin foto.
- Cambiar el rol a `agent` hoy solo se hace desde Admin → Usuarios, y no crea ningún perfil profesional.
- `Professional` ya tiene RLS activado (la migración de 2026-10-25 lo activó en todas las tablas de `public`).
- Decisión vigente (`PROJECT_STATUS.md`, punto 9): `assigned` en `SellerRequest` sigue significando «un administrador la atiende». Pasar a «asesor asignado» necesita **otro plan y otra autorización**; este diseño no lo toca.

## 3. Cómo se guarda

Se **extiende** `Professional`; no hay tabla nueva (por eso no hace falta una migración de RLS nueva).

| Campo | Cambio | Para qué |
|---|---|---|
| `status` | **Nuevo.** Enum `ProfessionalStatus`: `pending` · `approved` · `rejected`. Por defecto `pending`. | Estado de la solicitud de alta. |
| `verified` | **Se elimina**, sustituido por `status = approved`. | Evita dos campos que significan lo mismo. |
| `reviewNote` | **Nuevo**, texto opcional. | Motivo del rechazo, visible para la persona. |
| `reviewedAt` | **Nuevo**, fecha opcional. | Cuándo se resolvió. |
| `serviceAreas` | **Nuevo**, `String[]` (municipios). | Dónde atiende; filtro del directorio. |
| `showPhone` | **Nuevo**, boolean, falso por defecto. | La persona decide si el directorio muestra su teléfono. |
| `companyName`, `bio`, `licenseNo` | Se mantienen. `bio` máximo 600 caracteres. | Perfil. |

**Antes de la migración** se comprueba con una consulta de solo lectura que `Professional` esté vacía o que se pueda migrar `verified = true` a `approved` sin perder nada. La migración se crea en el repositorio y se prueba en PostgreSQL local; **aplicarla en Supabase requiere autorización aparte.**

**Qué es público y qué no**

| Dato | Directorio público | Solo la persona y el admin |
|---|---|---|
| Nombre (`fullName`), empresa, bio, municipios de atención | ✅ | |
| Teléfono | Solo si `showPhone` es verdadero | |
| Correo, número de licencia, `reviewNote` | ❌ | ✅ |
| `profileId` / `id` del perfil | ❌ (el directorio usa el `id` de `Professional`) | |

## 4. Reglas de negocio

| Regla | Decisión |
|---|---|
| Quién puede pedir el alta | Cualquier cuenta real con sesión (comprador o vendedor). Las demo no. |
| Una solicitud por persona | `profileId` ya es único. Pedir de nuevo con una existente: 409 `already_applied`. Si fue rechazada, puede **editar y reenviar** (vuelve a `pending`). |
| Cuándo cambia el rol | **Solo al aprobar**: `Profile.role` pasa a `agent` en la misma transacción que `status = approved`, con registro en la bitácora. Mientras está `pending` o `rejected`, el rol no cambia. |
| Admin y rol | Si quien se aprueba ya es `admin`, el rol **no se baja**; solo se aprueba el perfil profesional. |
| Rechazar o suspender una aprobada | Vuelve a `rejected` con motivo, sale del directorio y el rol pasa a `seller`. Requiere confirmación en pantalla. |
| Editar el perfil aprobado | Se permite cambiar empresa, bio, municipios y teléfono público sin nueva revisión. **El número de licencia no se edita** una vez aprobada. |
| Cambiar el rol a `agent` desde Usuarios | Sigue permitido, pero **sin perfil profesional aprobado la persona no sale en el directorio.** Se avisa en el diálogo de cambio de rol. |
| Verificación de licencia | **Manual por el admin.** No hay consulta automática a ningún registro. El directorio muestra «Verificado por COSAVE» solo para aprobados y no inventa más garantías. |

## 5. Endpoints

**Directorio (públicos, solo lectura, sin sesión)**

| Método | Ruta | Qué hace |
|---|---|---|
| `GET` | `/professionals?page&pageSize&city&q` | Solo `approved`. `pageSize` máximo 50. Orden por fecha de aprobación, la más reciente primero. `city` filtra por `serviceAreas`; `q` busca en nombre y empresa. |
| `GET` | `/professionals/:id` | Perfil público de un aprobado; 404 si no existe o no está aprobado (no revela que existe). |

**Mi alta (con sesión; el dueño siempre sale del token)**

| Método | Ruta | Qué hace |
|---|---|---|
| `GET` | `/professionals/me` | Mi solicitud o perfil, con estado y motivo; 404 si no he pedido el alta. |
| `POST` | `/professionals/me` | Pide el alta. Cuerpo estricto: `companyName?`, `bio?`, `licenseNo?`, `serviceAreas`, `showPhone`. 201; 409 `already_applied`; 422 si hay campos no permitidos. |
| `PATCH` | `/professionals/me` | Edita mis datos. Si estaba `rejected`, reenvía (vuelve a `pending`). 409 si intento cambiar la licencia ya aprobada. |

**Administración (solo `admin`)**

| Método | Ruta | Qué hace |
|---|---|---|
| `GET` | `/admin/professionals?status&page&pageSize` | Todas las solicitudes con nombre y correo, y la licencia. |
| `PATCH` | `/admin/professionals/:id` | Cuerpo `{ status, note? }`. `note` obligatorio al rechazar. Cambia el rol según la sección 4, escribe la bitácora y crea el aviso, todo en una transacción. |

Toda entrada se valida con zod en el borde (esquemas en `packages/shared`, sin duplicar). `serviceAreas` solo acepta municipios que existan entre los publicados en el catálogo de opciones del buscador, para que el filtro del directorio siempre coincida.

**Bitácora:** se añaden las acciones `professional.reviewed` y `professional.suspended` a `AUDIT_ACTIONS` y a sus etiquetas en español. **Avisos in_app** (sin correo, mismo patrón de M1): «Recibimos tu solicitud de asesor» a quien la envía, «Ya eres asesor de COSAVE» o «Tu solicitud de asesor necesita cambios» (con el motivo) a quien se resuelve, y «Nueva solicitud de asesor» a cada admin.

## 6. Pantallas

| Ruta | Quién | Contenido |
|---|---|---|
| `/asesores` | Pública | Tarjetas de asesores aprobados, filtro por municipio y búsqueda, paginado. Si no hay ninguno: estado vacío con invitación a darse de alta. |
| `/asesores/[id]` | Pública | Perfil: nombre, empresa, bio, municipios y, si lo permitió, teléfono. |
| `/profile/[id]/asesor` | Dueño con cuenta real | «Mi perfil de asesor»: el formulario de alta si no existe; si existe, el estado (Pendiente / Aprobado / Rechazado con motivo) y la edición. Enlace nuevo en la barra lateral. |
| `/admin/asesores` | Admin | Panel igual al de solicitudes (filtro por estado, paginado, confirmación al aprobar o rechazar y aviso de lo que le llegará a la persona). |

**Entradas:** «Buscar un asesor» del pie de página (hoy lleva a `/quiero-vender#asesor`) y un enlace en esa tarjeta a «Ver asesores»; para asesores, «Soy asesor» en el pie. **Sin datos reales se omiten:** reseñas, calificaciones, número de operaciones, años de experiencia, foto, idiomas, especialidades.

Sigue `docs/DESIGN.md` y las mismas piezas de F2, F3 y F4 (`ConfirmDialog`, `Pagination`, `EmptyState`, `btn btn-*`).

## 7. Archivos previstos (en la implementación, no ahora)

- `apps/api`: `schema.prisma` + migración; `routes/professionals.ts` y `lib/professionals.ts` (reglas y transacción de aprobación); rutas admin en `routes/admin.ts`; avisos en `lib/professional-notifications.ts`; pruebas.
- `packages/shared`: `PROFESSIONAL_STATUSES`, etiquetas, esquemas de entrada y de respuesta, acciones de bitácora.
- `apps/web`: `lib/professionals.ts`, `app/asesores/*`, `app/profile/[id]/asesor/page.tsx`, `app/admin/asesores/page.tsx`, enlaces en barra lateral, pie de página y menú del admin.
- Docs: `DATABASE.md`, `API.md`, `DESIGN.md`.

## 8. Pruebas previstas

- **Api, contra PostgreSQL local (nunca Supabase):** alta única (409 al repetir); rechazado puede reenviar; aprobar cambia el rol en la misma transacción y deja bitácora y aviso; si algo falla, no queda rol cambiado a medias; el admin no pierde su rol; el directorio no devuelve correo, licencia ni `profileId`; un `pending` o `rejected` no aparece ni por `GET /professionals/:id`; ningún endpoint de «mi alta» acepta el id de otra persona.
- **Web:** typecheck, lint, build y navegador con la cuenta real (alta, aprobación como admin en una cuenta de prueba, directorio, perfil, rechazo con motivo, fallo de red).

## 9. Riesgos y límites

- **Datos reales en Supabase:** probar el alta y la aprobación en el navegador crea filas y cambia el rol de una cuenta. Hacerlo requiere autorización específica y una cuenta de prueba, no la del propio admin.
- **Verificación manual:** el sello «verificado» depende de que el admin revise la licencia; no hay comprobación automática.
- **Directorio público:** expone nombres y bio. Sin límite de peticiones hasta la Etapa 6 (rate limiting); el tope práctico es `pageSize` 50.
- **Asesores sin propiedades:** hoy `Property.agentId` no se llena en ningún flujo. El perfil no mostrará propiedades del asesor hasta que otro plan lo defina.
- **`SellerRequest`:** `find_agent` seguirá atendida por un administrador. Que un asesor reciba esas solicitudes (*leads*) queda fuera y necesita su propio plan.

## 10. Decisiones que necesito del usuario

1. **¿El alta pasa por aprobación del admin?** (recomendado) o se aprueba sola.
2. **¿Se elimina `verified` y se usa `status`?** (recomendado) o se conserva `verified` y se añade un estado aparte.
3. **¿El teléfono público es opcional con interruptor** (recomendado) **o siempre visible, o nunca?** Sin teléfono ni correo públicos el directorio no ofrece cómo contactar al asesor hasta que existan los *leads*.
4. **¿Sin foto en el MVP?** (recomendado; `Profile` no tiene foto y subirla añade almacenamiento y moderación.)
5. **¿Municipios de atención como lista de los publicados** (recomendado) **o texto libre?**
6. **¿La licencia es opcional y solo la ve el admin?** (recomendado) **o obligatoria?**
7. **¿Quién prueba el alta con datos reales?** Una cuenta de prueba que me indiques, o solo se prueba en PostgreSQL local.

**Respuestas (2026-12-03):** 1 = con aprobación del admin; 2 = eliminar `verified`; 3 = teléfono público opcional; 4 = sin foto; 5 = municipios de los publicados; 6 = licencia opcional y solo para admin; 7 = solo PostgreSQL local salvo autorización posterior.
