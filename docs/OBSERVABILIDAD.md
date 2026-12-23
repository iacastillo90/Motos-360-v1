# Observabilidad (tarea 6.6)

Qué deja registrado la API, cómo encontrar un error, cómo activar la alerta de `/salud` y cómo se conectará Sentry, la herramienta de errores elegida.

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

Hostinger guarda poco historial de logs: si hace falta revisar algo, hazlo pronto o descárgalo. Una herramienta de errores (sección 4) resuelve esto.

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

## 4. Conectar Sentry

**Decidido el 22-dic-2026:** Sentry, con el plan gratis, sin datos personales y solo en producción y staging (en desarrollo y pruebas no se envía nada). Falta conectarlo. Todo el reporte pasa por **un solo punto**, `apps/api/src/lib/reportar-error.ts` (`reportarError`), así que conectarla no cambia a quienes reportan:

1. Agregar la dependencia (por ejemplo `@sentry/node`) en `apps/api/package.json` (zona compartida: aviso previo).
2. Agregar `ERRORES_DSN` (opcional, vacía por defecto) en `apps/api/src/config/env.ts` y en `.env.example`, y cargarla en hPanel.
3. En `apps/api/src/server.ts`, si hay `ERRORES_DSN`: inicializar la herramienta y llamar a `usarDestinoExterno((err, ctx) => …)`. El contexto trae `origen` (`api`, `tienda`, `proceso`), `idSolicitud` y `extra` (ruta, versión de la tienda…), sin datos personales.

Los errores de la tienda ya llegan a la API, así que **la tienda no necesita el SDK del navegador** (no sube el JS inicial). Si más adelante se quiere el SDK en la tienda, se cambia solo `apps/web/src/lib/errores.ts` y se agrega el dominio de la herramienta a `connect-src` de la CSP (`apps/web/public/.htaccess` y `apps/web/nginx.conf`).

## 5. Pruebas

- API: `apps/api/tests/observabilidad.test.ts` (id por solicitud en la cabecera y en el 500, `reportarError` desde el manejador de errores, `POST /v1/errores-cliente` con validación y límite, manejadores del proceso).
- Tienda: `apps/web/tests/demo/errores.mjs` (captura y envío contra la API real).
