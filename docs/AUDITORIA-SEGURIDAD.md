# Auditoría de seguridad de la API y la tienda (insumo de la tarea 6.1)

Revisión de solo lectura de `integracion` en el commit `92696df` (19-dic-2026). Las líneas citadas son de ese commit. No incluye vulnerabilidades de dependencias (eso lo cerró la tarea 1.6).

**Resultado:** sin hallazgos críticos; 2 altos, 10 medios, 11 bajos y 7 informativos. Cada corrección se hace como tarea aparte (ver `docs/PLAN.md`).

| # | Severidad | Hallazgo | Dónde | Corrección propuesta | Tarea |
|---|---|---|---|---|---|
| A1 | Alta | Si falta `NODE_ENV=production` (o queda `PAGO_SIMULADO=true`) la API usa la pasarela simulada en el hosting: cualquiera marca un pedido como pagado con `POST /v1/pagos/simulado/:numero` + el aviso | `config/env.ts:15`, `pedidos.routes.ts:51-55, 188-200`, `pasarela.ts:155` | Simulada solo con `NODE_ENV` `development` o `test` explícito; fallar si `PAGO_SIMULADO` y URLs no locales; exigir `?t=` en `/simulado`; registrar la pasarela activa al arrancar | 1.8 |
| A2 | Alta | Pedidos sin pagar retienen stock: 20 pedidos/hora/IP × 600 unidades, hasta 72 h; se puede dejar sin stock a la tienda | `pedidos.routes.ts:99`, `limites.ts:12`, `shared/pedidos.ts:58-59`, `pedidos.service.ts:134-155`, `shared/sitio.ts:93` | Límite propio para `POST /v1/pedidos`; máx. 2 pendientes por IP o correo; tope por línea según stock; `horasParaPagar` ≤ 24; alerta en el panel | 3.2 |
| M1 | Media | El token privado del pedido (`?t=`) queda en los logs de acceso | `app.ts:47`, `lib/logger.ts:6`, `pedidos.routes.ts:110-118` | Serializador que oculta `t`, o token en encabezado; quitar `t` de la barra de direcciones | 6.1 |
| M2 | Media | Sin `MP_WEBHOOK_SECRET` se aceptaban avisos sin firma (volumen de consultas a Mercado Pago) | `pasarela.ts:124-125`, `env.ts:57` | Clave obligatoria en producción (hecho en 1.7); límite propio para el aviso | 1.7 ✅ / 6.1 |
| M3 | Media | El bloqueo tras 5 intentos es por cuenta: cualquiera deja al dueño fuera del panel | `auth.service.ts:38-50`, `limites.ts:10` | Contar intentos por correo + IP o retraso progresivo | 6.1 |
| M4 | Media | Sin CSP, HSTS ni Permissions-Policy en la tienda; nginx no pone cabeceras en `/admin`, `/pedido` ni páginas prerenderizadas | `nginx.conf:15-50`, `public/.htaccess:91-93` | Cabeceras comunes en cada bloque; CSP (primero Report-Only); `X-Frame-Options DENY` en `/admin` | 6.2 |
| M5 | Media | Crear pedidos sirve para mandar correos de la tienda a cualquier dirección con texto parcialmente controlado | `pedidos.routes.ts:82,106`, `pedidos.service.ts:350-365` | Correo solo al pagar, o tope por destinatario; no incluir nombres con `.` o `/` | 3.3 |
| M6 | Media | `TRUST_PROXY=0` por defecto: detrás del proxy todos comparten el mismo límite | `env.ts:31`, `app.ts:44` | Avisar o fallar en producción con 0; documentar cómo verificarlo | 6.1 |
| M7 | Media | La API acepta los secretos de ejemplo de `.env.example` | `env.ts:20,36`, `.env.example` | En producción rechazar `cambia-esto`; `JWT_SECRET` de 64+ caracteres | 6.1 |
| M8 | Media | `migrar-hostinger` pisa ediciones hechas en el panel nuevo y no pide confirmación | `seed/migracion.ts:64-73`, `scripts/migrar-hostinger.ts` | Saltar productos editados después; `--confirmar` fuera de localhost; `mongodump` antes | 8.6 |
| M9 | Media | El panel PHP antiguo seguirá publicado en el mismo origen que la tienda nueva | `chore/deploy-hostinger: public/api/*.php`, `.htaccess` | Retirar o bloquear `/api/*.php` tras la migración | 8.6 |
| M10 | Media | El MCP público permite lotes de 20 que leen todo el catálogo; la ficha no tiene límite | `mcp.routes.ts:14-54`, `mcp.service.ts:118-132` | Lote máx. 5 o contar mensajes; caché de 30-60 s; límite también en `/.well-known/mcp` | 6.1 |
| B1 | Baja | Fotos de hasta 10000×10000 px: `sharp` puede usar ~800 MB por subida | `fotos.service.ts:41-53` | `limitInputPixels`, máx. 8000 px, decodificar una vez, una subida a la vez | 6.1 |
| B2 | Baja | Cerrar sesión no invalida el token | `auth.routes.ts:45-48` | Incrementar `versionSesion` al salir | 6.1 |
| B3 | Baja | Carrera en el contador de intentos fallidos | `auth.service.ts:42-49` | `$inc` atómico | 6.1 |
| B4 | Baja | Se puede saber qué correos tienen cuenta (tiempos y 429) | `auth.service.ts:8-40` | Mismo costo de bcrypt y misma respuesta | 6.1 |
| B5 | Baja | `/admin/pedidos` y `/admin/sitio` salen sin `Cache-Control: no-store` | `app.ts:104-106`, `admin.routes.ts:16-19` | Mover `no-store` a `app.ts` | 6.1 |
| B6 | Baja | El hash de IP es SHA-256 sin sal (reversible) | `solicitudes.service.ts:16` | HMAC con secreto | 6.1 |
| B7 | Baja | Sin `unhandledRejection` ni `uncaughtException`; cadenas `avisar.*` sin `.catch` | `server.ts:43-44`, `pedidos.routes.ts:82-89` | Manejadores en `server.ts` y `.catch` | 6.6 |
| B8 | Baja | `$1`, `$&` en textos del panel rompen el prerender | `scripts/prerender.mjs:386-391` | Funciones de reemplazo | 6.1 |
| B9 | Baja | El `Host` de la solicitud se refleja en la ficha MCP cacheada | `mcp.routes.ts:16,34-37` | Usar `API_PUBLIC_URL` | 6.1 |
| B10 | Baja | Reembolsos y contracargos no se reflejan en el pedido | `pedidos.service.ts:248-255` | Registrar el estado y avisar al dueño | 3.1 |
| B11 | Baja | `crear-admin` recibe la clave por argumento (queda en el historial) | `scripts/crear-admin.ts:10` | Pedirla por stdin o variable | 6.1 |
| I1 | Info | El límite de 16 kb del aviso no aplica (el JSON global ya lo leyó) | `app.ts:65,80` | Mover `/v1/pagos` antes del parser | 6.1 |
| I2 | Info | El aviso firmado se puede reenviar | `pasarela.ts:127-130` | Sin impacto: el pago se vuelve a consultar. Se decidió no limitar `ts` (reintentos de Mercado Pago) | — |
| I3 | Info | `GET /` y `/v1` listan rutas del panel; `/salud` muestra versión | `app.ts:69-95` | Dejar solo rutas públicas | 6.1 |
| I4 | Info | El iframe del mapa acepta cualquier URL https editable | `HomeSections.tsx:432`, `ContactPage.tsx:328` | Restringir a Google Maps embed y `sandbox` | 6.1 |
| I5 | Info | Fotos migradas del PHP no se recodifican | `migracion.ts:47` | Pasarlas por `sharp` | 8.6 |
| I6 | Info | `syncIndexes()` en el seed borra índices creados a mano | `seed.ts:83` | Documentarlo | 8.3 |
| I7 | Info | `deploy-hostinger.sh --limpiar` rompe `migrar-hostinger` si se corre antes | `scripts/deploy-hostinger.sh:61` | Documentar el orden | 8.6 |

**Lo que está bien:** CORS con lista cerrada; CSRF por origen + `X-Motos360`; cookie `HttpOnly`, `SameSite=lax`, `Secure` en producción; JWT con algoritmo e issuer fijos y `versionSesion`; bcrypt costo 12; zod `.strict()` en todas las entradas y sin operadores `$`; errores 500 genéricos; helmet en la API; precios y stock siempre desde la base con reserva atómica; pago verificado contra Mercado Pago (número, moneda y monto) e idempotente; token de pedido de 192 bits comparado en tiempo constante; fotos recodificadas con `sharp`; correos en texto plano sin inyección de cabeceras; sin `dangerouslySetInnerHTML`; `rel="noopener"` en enlaces externos.

## Tercera revisión: modo con IA del asistente (28-dic-2026)

Revisado después de los PR #158 y #159, con proveedores simulados. El detalle de cómo quedó está en `docs/ASISTENTE-IA.md`.

| # | Severidad | Hallazgo | Corrección |
|---|---|---|---|
| IA1 | Alta | Un teléfono escrito con el +56 pegado ("+56912345678") no se reconocía: se guardaba en la conversación y salía hacia el proveedor de IA. También pasaban RUT con espacios y correos con "arroba" | `quitarDatosPersonales` los reconoce |
| IA2 | Alta | Con la IA encendida, "me quiero morir", un accidente o un robo los contestaba la IA (o la frase "Solo te puedo ayudar con…") en vez del texto revisado con los teléfonos de ayuda | Los contesta siempre el modo guiado; la IA puede avisar de una crisis que las palabras clave no ven |
| IA3 | Media | El tope se revisaba antes de llamar y se anotaba después: muchos mensajes a la vez lo pasaban | Se aparta el costo máximo antes de llamar |
| IA4 | Media | Una espera cortada o una respuesta sin datos de uso contaba como US$ 0, aunque el proveedor pudo cobrarla | Queda contado lo apartado |
| IA5 | Media | Con un mensaje armado se podía lograr que la IA ofreciera "50% de descuento", algo gratis, un plazo o un monto en palabras: solo se revisaban los montos con cifras, y contra cualquier número de los datos | Toda cifra, porcentaje, promesa o contacto tiene que estar en los datos citados |
| IA6 | Media | Al derivar a un vendedor se mostraba el texto de la IA sin exigir de dónde lo sacó | Texto fijo de la tienda |
| IA7 | Baja | "Probar conexión" no respetaba el tope; el SDK de Claude podía escribir los mensajes en el log con `ANTHROPIC_LOG` y seguía redirecciones | Corregido |

**Los tokens estaban bien:** AES-256-GCM con llave derivada de `IA_CLAVE_CIFRADO`, atados a su proveedor, solo el dueño los cambia y ninguna ruta, registro ni error los muestra.
