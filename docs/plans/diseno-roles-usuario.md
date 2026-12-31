# Propuesta: unificar Comprador y Vendedor en «Usuario»

Fecha: 2026-12-08 · **Estado: PENDIENTE DE APROBACIÓN. No se ha cambiado ningún rol, código de permisos ni la base de datos.**

## 1. Objetivo

Tres roles: **Usuario**, **Asesor inmobiliario** y **Administrador**. Comprar, vender y rentar son acciones de cualquier usuario, no tipos de cuenta.

## 2. Estado actual (comprobado)

### Base de datos (Supabase, consulta de solo lectura)
- Enum `UserRole`: `buyer` (por defecto), `seller`, `agent`, `admin`. Columna `Profile.role`.
- Cuentas hoy: 1 `admin`, 1 `agent`, 1 `buyer`, 0 `seller`.
- Altas de asesor: 1 `pending` (la de prueba). Ninguna aprobada: **la cuenta `agent` no tiene alta aprobada** (rol puesto a mano). Hay que decidir qué hacer con ella.
- RLS activo en todas las tablas de `public`, sin políticas: la llave pública no puede leer ni escribir. El api se conecta como dueño de las tablas. No hay políticas propias en Storage ni triggers en `auth.users`.
- `anon` y `authenticated` conservan permisos de tabla (incluido `TRUNCATE`, al que RLS no aplica). La API REST de Supabase no expone `TRUNCATE`; aun así conviene revocar esos permisos en una migración aparte.

### Backend
- El rol se lee de la base de datos en cada petición (`middleware/auth.ts`), no del token. El cliente no puede elegirlo.
- Registro: el perfil se crea en el primer acceso autenticado, con el rol por defecto. `PATCH /me` solo acepta nombre, teléfono y ciudad.
- **La única restricción por rol es `admin`** (`routes/admin.ts`, `requireRole("admin")`). `buyer`, `seller` y `agent` pueden hacer lo mismo: unificar no quita ni añade permisos.
- El admin cambia roles con `PATCH /admin/users/:id/role` (no puede cambiar el suyo). Permite poner o quitar `agent` sin tocar el alta de asesor, lo que causa incoherencias.
- Asesores (`lib/professionals.ts`): aprobar → rol `agent`; suspender → estado `rejected` y rol `seller`; reactivar → «Aprobar» de nuevo. Todo en una transacción con bitácora y aviso.
- No existe la suspensión de una cuenta completa.

### Frontend
- `/admin/*` exige `admin` (el api lo vuelve a comprobar).
- Rutas con sesión: perfil, favoritos, comparador, `vender`, `quiero-vender`, alta de asesor. No dependen de `buyer`/`seller`.
- Textos de rol: cabecera, `admin/usuarios`, `admin/reportes`, `admin/asesores` («pasará a vendedor»).
- Usuarios ficticios de demostración con inicio de sesión propio (`lib/demo-credentials.ts`, incluye un «admin» ficticio) usan `buyer`/`seller`/`agent`. No acceden a datos reales, pero conviene retirarlos.

### Datos que dependen de la cuenta
Propiedades, favoritos, comparador, búsquedas guardadas, consultas, solicitudes, avisos y alta de asesor se enlazan por el **id del perfil**, no por el rol. Cambiar el rol no los mueve ni borra. La bitácora conserva los valores antiguos (`buyer`, `seller`) como historial y no se reescribe.

## 3. Propuesta

| Rol interno | Nombre en pantalla | Qué agrega |
|---|---|---|
| `user` | Usuario | Todo lo de una cuenta normal |
| `agent` | Asesor inmobiliario | Lo de Usuario + perfil en el directorio |
| `admin` | Administrador | Lo de Usuario + panel de administración |

Reglas:
1. `agent` solo se obtiene o se pierde mediante la revisión del alta de asesor. El selector de `admin/usuarios` deja de ofrecerlo.
2. Al suspender a un asesor vuelve a `user` y conserva todo lo suyo.
3. Un `admin` conserva `admin` aunque además sea asesor.
4. Estado `suspended` propio en el alta de asesor, para distinguirlo de «rechazado».

Alternativa descartada por ahora: quitar también el rol `agent` y deducirlo del alta aprobada. Es más coherente a largo plazo, pero cambia más código y no coincide con la estructura pedida.

### Fuera de esta unificación (funciones que hoy no existen)
Cada una necesita su propio diseño: solicitudes asignadas a un asesor, publicar propiedades de clientes con su autorización, cartera del asesor y **suspensión de cuentas completas**. La base ya tiene `Property.agentId` y `SellerRequest.agentId`, sin uso funcional comprobado en la web.

## 4. Pasos de implementación

Orden pensado para que el código nunca encuentre un valor que no entiende. El entorno local usa la base real: **cada migración se aplica solo con autorización y con respaldo comprobado**.

1. **Respaldo** de `Profile` y `Professional`, y conteo por rol.
2. **Migración 1:** añadir `user` al enum (y `suspended` a `ProfessionalStatus`). En Postgres un valor nuevo debe confirmarse antes de usarse, por eso va sola.
3. **Código:** `shared`, api y web aceptan `user`; `buyer`/`seller` se tratan igual y se muestran como «Usuario». Registro crea `user`; suspender pasa a `user`; se retira `agent` del cambio manual.
4. **Migración 2:** `buyer` y `seller` → `user`; el valor por defecto pasa a `user`.
5. **Revisar** conteos y probar con las tres cuentas.
6. **Después (opcional), Migración 3:** recrear el enum sin `buyer` ni `seller` y limpiar el código de compatibilidad.

Reversa: antes de la Migración 3 se puede volver atrás restaurando los roles del respaldo.

## 5. Archivos a modificar

| Área | Archivos |
|---|---|
| Compartido | `packages/shared/src/index.ts` (roles, estados, etiquetas de bitácora) |
| Base | `apps/api/prisma/schema.prisma`, migraciones nuevas, `docs/DATABASE.md` |
| Api | `lib/professionals.ts`, `lib/professional-notifications.ts`, `routes/admin.ts`, `scripts/seed.ts`, `scripts/make-admin.ts` (revisar), `docs/API.md` |
| Web | `components/site-header.tsx`, `app/admin/usuarios`, `app/admin/reportes`, `app/admin/asesores`, `lib/mock-users.ts` y los usuarios de demostración |
| Pruebas | `middleware/auth.test.ts`, `routes/professionals.test.ts`, pruebas de solicitudes |

## 6. Pruebas

- Registro nuevo → `user`, aunque la petición intente enviar otro rol.
- `user` y `agent` reciben 403 en todas las rutas `/admin/*`; sin sesión, 401.
- `PATCH /me` rechaza `role`.
- El cambio manual no permite poner ni quitar `agent`; solo un admin cambia roles y nunca el propio.
- Aprobar → `agent`; suspender → `user`; reactivar → `agent`; un admin sigue siendo admin.
- Un asesor suspendido o pendiente no aparece en el directorio ni por id.
- Antes y después de la migración: mismos conteos de propiedades, favoritos, comparaciones, solicitudes y avisos por cuenta.
- Las migraciones se ensayan primero en la base local de pruebas.

## 7. Beneficios y riesgos

**Beneficios:** una cuenta sirve para comprar y vender; menos textos y casos que mantener; permisos más claros; el rol de asesor siempre coincide con su alta.

**Riesgos:** migrar la base real (mitigado con pasos separados y respaldo); código antiguo en ejecución que no conozca `user` (por eso el paso 3 va antes del 4); la cuenta `agent` sin alta; reportes históricos con nombres antiguos.

## 8. Decisiones

| # | Pregunta | Recomendación | Situación (8-dic-2026) |
|---|---|---|---|
| 1 | ¿Qué hacer con la cuenta «Asesor» sin alta aprobada? | (sustituida) | Decidido: eliminar «Anunciante Demo»; sus propiedades ya se transfirieron |
| 2 | Al suspender a un asesor, ¿sus propiedades siguen publicadas? | Sí; son de su dueño | Confirmado: las propias siguen publicadas si cumplen las reglas; pierde permisos profesionales y sale del directorio |
| 3 | ¿La suspensión de cuentas completas va en esta etapa? | Después, con diseño propio | Decidido: se planifica por separado |
| 4 | ¿Se retiran los usuarios de demostración? | Desactivarlos en producción | Hecho: solo desarrollo y con activación explícita |

Confirmado por el usuario: tres roles (Usuario, Asesor, Administrador) y, al suspender a un asesor, vuelve a Usuario conservando sus datos. **La implementación y las migraciones siguen sin aprobarse.**

## 9. Origen de la cuenta «Asesor» sin alta

- Es **«Anunciante Demo»**, creada por el script de datos de ejemplo (`apps/api/scripts/seed.ts`) el 10-oct-2026. Correo `.local`, **sin cuenta de acceso**: nadie puede iniciar sesión con ella.
- Es dueña de **14 de las 17 propiedades publicadas** (datos de ejemplo).
- El script la crea como `seller`. Pasó a `agent` antes de que existiera la bitácora (25-oct); su perfil se modificó por última vez el 14-oct. Probablemente fue un cambio manual, pero **no se puede comprobar**.

**Actualización:** el usuario decidió eliminarla. El 8-dic sus 14 propiedades pasaron a la cuenta de administrador (`plan-2026-12-08-c.md`); la eliminación del perfil está pendiente de confirmación.

Nota para la unificación: hoy hay nombres distintos para el mismo rol (la cabecera dice «Propietario» y «Asesor de ventas»; el panel, «Vendedor» y «Asesor»). Deben unificarse.
