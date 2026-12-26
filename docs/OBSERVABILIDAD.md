# Observabilidad (tarea 6.6)

Qué deja registrado la API, cómo encontrar un error, cómo activar la alerta de `/salud` y cómo activar Sentry, la herramienta de errores elegida.

## 1. Qué se registra

La API escribe **una línea JSON por evento** en la salida estándar (pino). El nivel se ajusta con `LOG_LEVEL` (`info` en producción).

| Qué | Nivel | Dónde nace |
|---|---|---|
| Cada solicitud HTTP (método, ruta, estado, tiempo), salvo `/salud` | `info` / `warn` (4xx) / `error` (5xx) | `pino-http` en `apps/api/src/app.ts` |
| Error no controlado al atender una solicitud (lo que termina en 500) | `error`, `origen: "api"` | `middlewares/errores.ts` → `reportarError` |
| Error del navegador de un cliente (`POST /v1/errores-cliente`) | `error`, `origen: "tienda"` | `modules/errores-cliente` → `reportarError` |
| Promesa rechazada sin manejar (`unhandledRejection`): la API sigue | `error`, `origen: "proceso"` | `lib/proceso.ts` → `reportarError` |
| Excepción no capturada (`uncaughtException`): cierre ordenado y salida con código 1 para que el hosting la reinicie | `error`, `origen: "proceso"` | `lib/proceso.ts` → `reportarError` |
| SIGTERM / SIGINT: cierre ordenado (tareas, servidor HTTP, MongoDB) y salida con 0 | `info` | `lib/proceso.ts` |

Lo que **no** va a los logs: cookies, cabecera `Authorization`, claves, el enlace privado de los pedidos (`?t=`, hallazgo M1) ni datos personales. Los errores de la tienda se limpian en la API (correos, series largas de números y `?t=`) y la tienda manda la ruta sin consulta.

Los errores esperados (validación 400, 401, 403, 404, 429) no se reportan como errores: son respuestas normales.

### Id por solicitud

Cada respuesta trae la cabecera **`X-Request-Id`** (un UUID; si el proxy del hosting manda uno corto y con caracteres seguros, se respeta). El mismo id aparece en todas las líneas de esa solicitud (`req.id`) y, en un 500, en el cuerpo:

```json
{ "error": "Algo falló en el servidor. Intenta de nuevo.", "id": "4b1265e6-853e-4929-aadb-faec01ad8a61" }
```

Si un cliente o el dueño reporta un error con ese id, se busca en el log y se ve la solicitud completa y el error con su pila.

### Errores del navegador

`apps/web/src/lib/errores.ts` escucha `error` y `unhandledrejection` y manda a la API solo: mensaje (hasta 300 caracteres), ruta sin consulta, versión del build (el nombre del JS, por ejemplo `index-COCDwxuI`), tipo y pila recortada. Sin cookies, como máximo 5 por página abierta y sin repetir el mismo mensaje. La API los acepta con un límite de 10 cada 10 minutos por IP y un cuerpo de hasta 4 kB, valida con zod `.strict()` y no los guarda en MongoDB.

- En producción van siempre. En desarrollo están apagados; se encienden con `VITE_REPORTAR_ERRORES=1` (y se apagan en producción con `0`). Se lee al compilar la tienda.
- La CSP ya permite el envío: va a la API, que está en `connect-src`.

## 2. Ver los logs en Hostinger (app Node.js)

1. hPanel → **Websites** → la app Node.js de la API → **Logs** (o *Runtime logs*).
2. Cada línea es un JSON. Para un error, busca `"level":50` o el id que te dieron (`Ctrl+F` con el id de `X-Request-Id`).
3. Si hPanel permite descargar el log, se puede filtrar en el computador:

   ```bash
   # todos los errores
   grep '"level":50' api.log | jq .
   # una solicitud puntual
   grep '4b1265e6-853e-4929-aadb-faec01ad8a61' api.log | jq .
   # errores del navegador agrupados por mensaje
   grep '"origen":"tienda"' api.log | jq -r .err.message | sort | uniq -c | sort -rn
   ```

Hostinger guarda poco historial de logs: si hace falta revisar algo, hazlo pronto o descárgalo. Sentry (sección 4) guarda los errores aparte.

Tras una `uncaughtException` la API sale con código 1 y Hostinger la vuelve a levantar; en el log queda el error con `"motivo":"uncaughtException"` justo antes del reinicio.

## 3. Alerta si `/salud` falla

`.github/workflows/salud.yml` corre cada 15 minutos (y a mano desde **Actions → Salud de la API → Run workflow**). Pide la URL de la variable del repositorio `URL_SALUD` y falla si no responde **HTTP 200 con `"db":"conectada"`** en 3 intentos separados por 20 s.

Para activarla:

1. GitHub → el repositorio → **Settings → Secrets and variables → Actions → pestaña Variables → New repository variable**.
2. Nombre `URL_SALUD`, valor `https://api.motos360.cl/salud` (para el ambiente de pruebas se puede usar `https://api-staging.motos360.cl/salud`).
3. Correrlo una vez a mano para confirmar que queda en verde.

Sin la variable, el workflow termina en verde con el aviso "Alerta de /salud sin activar".

**Quién recibe el aviso:** GitHub manda un correo cuando falla un workflow programado a la persona que lo activó por última vez (quien hizo el último cambio en `salud.yml` o lo corrió). Cada uno puede revisarlo en **Settings personales → Notifications → Actions** ("Send notifications for failed workflows only"). Si el dueño también quiere el aviso, necesita acceso al repositorio con esas notificaciones activas.

Notas: GitHub puede atrasar unos minutos las ejecuciones programadas y las **desactiva si el repositorio pasa 60 días sin actividad** (avisa por correo antes; se reactiva en la pestaña Actions).

## 4. Sentry

**Decidido el 22-dic-2026:** Sentry, con el plan gratis, sin datos personales y solo en producción y staging. Está conectado en el código (`apps/api/src/lib/sentry.ts`); se enciende cargando una variable en el hosting.

### Cuándo envía

| Ambiente | Variables | ¿Envía a Sentry? |
|---|---|---|
| Producción | `NODE_ENV=production`, `ERRORES_DSN` definido | Sí, con `environment: production` |
| Staging | `NODE_ENV=production`, `AMBIENTE=staging`, `ERRORES_DSN` definido | Sí, con `environment: staging` |
| Cualquiera sin `ERRORES_DSN` | — | No |
| Desarrollo y pruebas (`NODE_ENV=development` o `test`) | aunque tenga `ERRORES_DSN` | No, nunca |

Al partir, la API escribe en el log `Sentry activo (production)`, `Sentry activo (staging)` o `Sentry apagado`.

### Qué envía y qué no

- Solo lo que pasa por `reportarError`: los mismos errores que ya quedan en el log con nivel error (500 de la API, errores del proceso, errores del navegador de la tienda y la falla al partir). Cada uno lleva la etiqueta `origen` (`api`, `tienda`, `proceso`) y el `idSolicitud`, que es el mismo de la cabecera `X-Request-Id`: con ese id se encuentra la solicitud completa en el log de Hostinger.
- **Sin integraciones automáticas** (`initWithoutDefaultIntegrations`): Sentry no instrumenta HTTP, MongoDB ni el proceso, no guarda migas (*breadcrumbs*) ni trazas de rendimiento. Así no se cuela nada que la API no haya decidido reportar y el plan gratis alcanza de sobra.
- **Sin datos personales.** El SDK no recoge usuario, cookies, cabeceras, consulta de la URL ni cuerpos (`dataCollection`, lo que en el SDK 11 reemplaza a `sendDefaultPii: false`). Además, antes de enviar cada evento, `limpiarEvento` (`beforeSend`):
  - borra `user`, `request`, `breadcrumbs`, `server_name` y las variables locales de la pila;
  - reemplaza en los textos correos (`[correo]`), RUT (`[rut]`), teléfonos y series largas de dígitos (`[número]`), el enlace privado del pedido (`?t=[oculto]`), JWT, cabeceras `Authorization`, tokens de Mercado Pago y usuario y clave dentro de URI (`mongodb://[credenciales]@…`);
  - oculta el valor de cualquier clave de `extra`, `contexts` o `tags` que sea un dato de cliente, un cuerpo o un secreto (`email`, `correo`, `rut`, `telefono`, `direccion`, `nombre`, `cliente`, `pedido`, `items`, `cuerpo`, `body`, `token`, `clave`, `password`, `cookie`, `ip`…).
- La tienda **no carga el SDK del navegador**: sus errores ya llegan a la API (`POST /v1/errores-cliente`, sección 1) y desde ahí van a Sentry con `origen: tienda`. No sube el JS inicial ni hay que cambiar la CSP. Si más adelante se quiere el SDK en la tienda, se cambia solo `apps/web/src/lib/errores.ts` y se agrega el dominio de Sentry a `connect-src` (`apps/web/public/.htaccess` y `apps/web/nginx.conf`).

### Activarlo

1. **[Andres o dueño]** Crear la cuenta gratis en <https://sentry.io> (plan *Developer*) y un proyecto **Node.js** llamado `motos360-api`. En la pantalla de configuración del proyecto, desactivar cualquier opción de enviar datos personales.
2. En el proyecto: **Settings → Data Scrubbing**: dejar activos *Data Scrubber* y *Use Default Scrubbers* (una segunda capa por si algo se escapa).
3. Copiar el DSN (**Settings → Client Keys (DSN)**). Tiene la forma `https://CLAVE@oXXXX.ingest.sentry.io/123456`.
4. hPanel → la app Node.js de la API de producción → *Environment variables*: `ERRORES_DSN` con ese DSN y, opcional, `ERRORES_VERSION` con el sha corto del commit desplegado. Reiniciar la app. En staging, lo mismo en su app (el mismo DSN sirve: los separa `environment`).
5. Revisar en el log de arranque `Sentry activo (production)`.
6. **Prueba (aceptación de la 6.6):** desde el navegador, en la consola de la tienda publicada, `setTimeout(() => { throw new Error('Prueba de Sentry') })`. En un minuto tiene que aparecer en Sentry con `origen: tienda`. En **Alerts** dejar la alerta por defecto de *issue* nuevo por correo.

El DSN no es un secreto fuerte (solo sirve para enviar eventos), pero igual va solo en las variables del hosting, nunca en el repositorio ni en `.env.example`.

## 5. Pruebas

- API: `apps/api/tests/observabilidad.test.ts` (id por solicitud en la cabecera y en el 500, `reportarError` desde el manejador de errores, `POST /v1/errores-cliente` con validación y límite, manejadores del proceso).
- Sentry: `apps/api/tests/sentry.test.ts` (solo se activa con DSN en producción y staging, lo que llega por `reportarError`, la limpieza de datos personales y, con el SDK real y un transporte falso, que lo que sale ya va limpio).
- Tienda: `apps/web/tests/demo/errores.mjs` (captura y envío contra la API real).
