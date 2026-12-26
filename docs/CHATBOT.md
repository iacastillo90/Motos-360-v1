# Asistente de atención sin IA: diseño (tarea 5.1)

> Documento para aprobación del equipo. No incluye código. Fecha: 20-dic-2026.
> Reemplaza la versión del 19-dic-2026, que proponía un modelo de IA (Claude Haiku). El dueño decidió el 20-dic-2026 **no usar IA por ahora** para no gastar en tokens.
> Base: `docs/PLAN.md` (Fase 5, rama `docs/plan-decisiones`), `apps/api/src/modules/agentes/mcp.service.ts`, `apps/api/src/modules/catalogo/`, `apps/api/src/modules/sitio/`, `apps/api/src/modules/solicitudes/`, `packages/shared/src/sitio.ts` y `packages/shared/src/permisos.ts`.

## Resumen

- **Qué es:** un asistente guiado con botones dentro de la tienda. Atiende cinco temas fijos (buscar repuesto por moto, ver motos, despacho y retiro, horarios y ubicación, hablar con un vendedor) y entiende texto libre usando el **mismo buscador del catálogo** que ya usan la tienda y el servidor MCP, con tolerancia a errores de tipeo y sinónimos editables en el panel.
- **Con qué responde:** tarjetas de producto con **precio y stock reales** (los mismos de la ficha) y respuestas a preguntas frecuentes armadas con el **contenido del sitio** (`GET /v1/sitio`). No hay textos de respuesta escritos en el código.
- **Intención de compra:** cada acción del cliente suma puntos (preguntar stock o despacho, ver una ficha, agregar al carro, pedir cotización, dejar nombre y teléfono). Con 40 puntos o más, el asistente ofrece seguir por WhatsApp con un mensaje ya armado y pide nombre y teléfono con consentimiento. Pesos y umbral se cambian en el panel.
- **Qué queda en el panel:** cada conversación se guarda como solicitud de tipo `chat`, con puntaje y etiqueta "consulta" o "lista para comprar", visible para el dueño y el vendedor (`solicitudes.gestionar`). Más un listado de preguntas sin respuesta para mejorar sinónimos y preguntas frecuentes.
- **Costo:** **cero por uso** y sin claves de terceros. Corre en nuestra API y en nuestra MongoDB. El widget se carga solo al abrirlo y suma menos de 30 kB.
- **Lo que falta del dueño:** el **horario de atención humana** y el **número de WhatsApp** al que se deriva (sección 11).

---

## 1. Alcance

### Qué responde

| Tema | De dónde sale el dato | Cómo responde |
|---|---|---|
| Repuestos, lubricantes y accesorios | Catálogo publicado (misma lógica que `buscar_productos` del MCP) | Hasta 4 tarjetas: foto, nombre, marca, precio (oferta y normal), stock y enlace a la ficha. Botón "Ver todos en el catálogo" si hay más. |
| Repuesto para una moto | Buscador por moto del sitio (`sitio.buscador`: marcas, modelos y años) + compatibilidad de cada producto | Pide marca, modelo y año con botones (o los detecta en el texto) y muestra solo productos compatibles. Si la compatibilidad no está cargada (hoy está vacía en los 162 productos), lo dice y ofrece al vendedor, igual que hace la página del catálogo con `?moto=`. |
| Motos 0 km | `listarMotos()` (misma lógica que `listar_motos`) | Tarjetas con marca, modelo, año, cilindrada y precio. Precio 0 = "precio a consultar" y botón para reservar visita o hablar con un vendedor. |
| Despacho y retiro | `sitio.tienda`, `sitio.comercial`, `sitio.cifras` | Desde la 3.4 explica que el despacho se cotiza según la dirección antes de pagar (en el checkout, o por WhatsApp si la venta en línea está apagada), que llega a todo Chile y que el retiro en el local es gratis. Plazos y regiones. |
| Horarios, dirección, contacto | `sitio.contacto` | Horario, dirección con enlace a Maps, WhatsApp, teléfono, correo e Instagram. |
| Pagos, cuotas, garantía, cambios, mayoristas, quiénes somos | `sitio.mediosPago`, `comercial`, `cifras`, `legales.cambios`, `inicio.mayoristas`, `nosotros` | Resumen corto y enlace a la página completa (sección 4). |
| Hablar con un vendedor | `sitio.contacto.whatsapps` + campos nuevos de la sección 4.3 | Botón de WhatsApp con el mensaje armado; avisa si está fuera del horario de atención humana. |

### Qué no hace

- **No conversa libremente ni "inventa":** si no reconoce la pregunta, lo dice, muestra los botones y guarda la pregunta en "sin respuesta".
- **No negocia precios ni cotiza por cantidad:** reconoce la intención ("¿me hace precio?", "por mayor", "10 unidades"), suma puntaje y deriva al vendedor o al formulario de mayoristas.
- **No diagnostica fallas** ("hace un ruido", "no parte"): ofrece buscar el repuesto si el cliente sabe cuál es, o un vendedor.
- **No afirma compatibilidad sin dato cargado.**
- **No consulta el estado de un pedido:** indica que use el enlace privado del correo de compra y ofrece WhatsApp (el token `?t=` no pasa por el asistente).
- **No vende, no reserva stock, no crea pedidos ni cambia nada del catálogo.** Para comprar envía a la ficha o al carro.
- **No pide RUT, correo, dirección ni datos de pago.** Solo nombre y teléfono, y solo con consentimiento.
- **Temas ajenos al negocio:** una línea que dice que solo ayuda con Motos 360 y los botones.

---

## 2. Flujo de botones

Al abrir el widget, primero se muestra el aviso de privacidad (sección 8) y luego el menú. Cada respuesta termina con botones de seguimiento y el botón fijo **Menú** y **Hablar con un vendedor**. Los textos de saludo y de cada paso vienen de la configuración del asistente (sección 4.3), no del código.

```
[Abrir asistente]
   │  aviso corto de privacidad + saludo
   ▼
MENÚ ─┬─ 1. Buscar repuesto por moto
      │     Marca (botones con sitio.buscador[].marca) → Modelo → Año
      │     → "¿Qué pieza buscas?" (botones con las subcategorías más pedidas + texto libre)
      │     → tarjetas compatibles  ─┬─ Ver ficha / Agregar al carro (desde la ficha)
      │                              ├─ Buscar otra pieza para la misma moto
      │                              └─ Sin compatibilidad cargada → "Preguntar a un vendedor"
      │
      ├─ 2. Ver motos
      │     Tipo (sitio/motos: tipos presentes) o "Ver todas"
      │     → tarjetas de motos ─┬─ Ver ficha
      │                          ├─ Reservar visita (formulario de reserva existente)
      │                          └─ Precio a consultar → Hablar con un vendedor
      │
      ├─ 3. Despacho y retiro
      │     ├─ ¿Cuánto cuesta el envío?  (RM / Regiones)
      │     ├─ ¿En cuánto llega?
      │     ├─ Retiro en el local
      │     └─ Formas de pago y cuotas
      │
      ├─ 4. Horarios y ubicación
      │     → horario + dirección + botón "Abrir en Maps" + teléfono
      │
      └─ 5. Hablar con un vendedor
            → (opcional) nombre y teléfono con consentimiento
            → botón WhatsApp con mensaje armado
            → si está fuera de horario: "Te respondemos <horario humano>"

En cualquier punto: texto libre → motor de respuestas (sección 3).
Al superar el umbral de intención: oferta única de seguir por WhatsApp (sección 5).
Dos "no entendí" seguidos → ofrece al vendedor y el menú.
```

---

## 3. Motor de respuestas para texto libre

### 3.1 Qué se reutiliza

| Pieza existente | Dónde | Cómo la usa el asistente |
|---|---|---|
| Búsqueda por texto del MCP: normaliza (minúsculas, sin tildes) y exige que **todas** las palabras estén en nombre, marca, subcategoría, descripción o SKU | `ejecutar('buscar_productos')` en `mcp.service.ts` | Se saca a una función `buscarProductos({ texto, familia, moto, limite })` en `catalogo.service.ts`. El MCP y el asistente la llaman igual: una sola lógica. |
| Resumen de producto (`resumen()`): precio final (oferta o normal), disponible, enlace | `mcp.service.ts` | Base de la tarjeta. El asistente agrega `stock`, `precioNormal`, `imagen` y familia, como la ficha. |
| Ficha (`ver_producto`) y motos (`listar_motos`) | `mcp.service.ts` | Misma lectura para "ver detalle" y "ver motos". |
| `listarProductos()`, `listarMotos()`, `listarFamilias()` (solo visibles: ni ocultos ni borrados) | `catalogo.service.ts` | Fuente única. Lo que el dueño oculta o cambia en el panel se ve al tiro en el asistente. |
| Buscador por moto: marcas, modelos y años | `sitio.buscador` (`GET /v1/sitio`) | Botones de marca, modelo y año, y diccionario para detectar la moto en el texto. |
| Regla de compatibilidad (`compatibleCon`, `compatibilidadSegura`) | `packages/shared/src/compatibilidad.ts` | La usan la tienda, la API (filtro `?moto=`), el asistente y el MCP |
| `datosSitio()` (contacto, enlaces de WhatsApp, URL de imágenes) | `mcp.service.ts` | Se exporta y se reutiliza para armar enlaces y tarjetas. |
| `obtenerSitio()` | `sitio.service.ts` | Fuente de todas las preguntas frecuentes. |

Hallazgo M10 de `docs/AUDITORIA-SEGURIDAD.md`: estas funciones leen el catálogo completo en cada llamada. Con el asistente sube la frecuencia, así que el motor usa la caché en memoria de 30–60 s que ya propone M10 (catálogo + sitio), invalidada con `ultimoCambio()`. Con 162 productos, todo cabe en memoria sin problema.

### 3.2 Orden de interpretación

El texto pasa por estos pasos y se queda con el primero que responde:

1. **Limpieza:** recorta a 300 caracteres, pasa a minúsculas, quita tildes y signos, junta letras repetidas ("holaaa" → "hola") y borra datos personales que el cliente haya escrito (RUT, correo, teléfono, número de tarjeta) antes de seguir y antes de guardar.
2. **Botón o frase de menú** ("menú", "volver", "inicio").
3. **Pedir persona:** "vendedor", "persona", "humano", "whatsapp", "hablar con alguien", "llamar" → paso 5 del menú.
4. **Pregunta frecuente:** palabras clave de cada pregunta (sección 4), con tolerancia de tipeo. Si además trae un producto ("cuánto sale el envío de un casco"), responde la pregunta y ofrece la búsqueda.
5. **Moto:** detecta marca, modelo y año comparando con `sitio.buscador` (por ejemplo "cb190" → Honda CB 190R; un número entre 1950 y el año actual + 1 = año).
6. **Producto:** quita palabras de relleno ("tienen", "busco", "hay", "para", "pa", "la", "el"…), aplica sinónimos y busca en el catálogo (sección 3.3). Si hay moto, filtra por compatibilidad.
7. **Motos 0 km:** "moto nueva", "0 km", "cero kilómetro", "scooter", "cuánto sale la moto", cilindrada con "moto" ("moto 250").
8. **Fuera de alcance conocido:** diagnóstico ("ruido", "no parte", "falla", "se apaga"), estado de pedido ("mi pedido", "número de seguimiento"), reclamos. Respuesta de derivación correspondiente.
9. **No entendido:** "No te entendí bien" + botones; se guarda en "preguntas sin respuesta". Si pasa dos veces seguidas, ofrece al vendedor.

Toda la lista de palabras clave, sinónimos y palabras de relleno vive en la configuración del asistente en MongoDB (se carga con valores iniciales en el seed) y se edita en el panel.

### 3.3 Tolerancia a errores de tipeo y sinónimos

**Sin librerías nuevas.** El vocabulario se arma en memoria con las palabras de nombres, marcas, subcategorías y SKU del catálogo, las marcas y modelos de `sitio.buscador`, los sinónimos y las palabras clave de las preguntas frecuentes. Se rehace cuando cambia el catálogo o la configuración.

- **Plegado fonético** aplicado igual al texto y al vocabulario: `ll`→`y`, `v`→`b`, `z` y `ce/ci`→`s`, `h` inicial muda, `k`→`c`. Así "pastiyas", "baterya" o "zilindro" ya calzan.
- **Distancia de edición (Damerau-Levenshtein)** contra el vocabulario: palabras de 1–3 letras solo exactas; de 4–6 letras, hasta 1 error; de 7 o más, hasta 2. Si hay varias candidatas, gana la de menor distancia y, a igualdad, la más frecuente en el catálogo.
- **Búsqueda en tres pasadas:** (a) todas las palabras corregidas deben estar, como hoy en el MCP; (b) si no hay resultados, basta con la mayoría, ordenando por cuántas palabras calzan; (c) si aún no hay nada, "no encontré" + sugerencia de familia + guardado en "sin respuesta".
- **Aviso de corrección:** si se corrigió una palabra, la respuesta lo muestra ("Busqué *pastillas de freno*"), con un botón para buscar lo que escribió tal cual.
- **Sinónimos** como grupos "término del catálogo ← variantes", editables en el panel. Valores iniciales propuestos (a confirmar con el vendedor):

| Término del catálogo | Variantes que escriben los clientes |
|---|---|
| neumático | llanta, goma, cubierta, rueda |
| pastillas de freno | balatas, pastillas, frenos |
| kit de arrastre | kit de transmisión, cadena piñón corona, kit de cadena |
| batería | acumulador |
| aceite | lubricante, aceite de motor |
| faro | foco, luz delantera, óptico |
| espejo | retrovisor |
| manilla | maneta, palanca de freno, palanca de embrague |
| chaqueta | casaca, parka, campera |
| guantes | guantes de moto |
| bujía | chispa |
| filtro de aire | filtro aire |

La tolerancia se prueba con casos donde un error podría cambiar el sentido (por ejemplo "caso" no debe convertirse en "casco" si existe otra palabra más cercana, y los SKU nunca se corrigen). Estas pruebas van en la 5.2.

### 3.4 Tarjeta de producto

Mismo dato que la tarjeta y la ficha de la tienda (`ProductoCard.tsx`, `ProductDetailPage.tsx`):

- Foto pequeña (versión `-480` ya existente), nombre, marca.
- Precio: oferta en grande y normal tachado si hay oferta; precio 0 = "Precio a consultar".
- Stock: "Stock: N" (la tienda ya muestra la cantidad), "Últimas unidades" en color de alerta si es 3 o menos, "Agotado" si es 0. Cuando exista la sincronización 2.5, se muestra `stock − margen de seguridad`, igual que la tienda.
- Botones: "Ver ficha" (cuenta para el puntaje) y, si el producto lo permite, "Cotizar con un vendedor".
- Compatibilidad: si se buscó por moto y el producto la tiene cargada, sello "Compatible con Honda CB 190R 2022".

---

## 4. Preguntas frecuentes con el contenido del sitio

Ninguna respuesta se escribe en el código. Cada pregunta frecuente es una **plantilla** guardada en la configuración del asistente (editable en el panel) que usa las variables que ya existen en `VARIABLES_TEXTO` y `aplicarVariables()` de `packages/shared/src/sitio.ts` (`{{horario}}`, `{{envioGratis}}`, `{{direccion}}`…), más algunas variables nuevas. Así, si el dueño cambia el horario en "Sitio", el asistente lo dice al tiro.

### 4.1 Qué tiene hoy el contenido del sitio

`sitioSchema` tiene: `marca` (nombre, lema, url), `contacto` (whatsapps, teléfono, correo, dirección, región, horario de semana y sábado, Instagram, Maps), `comercial` (envío gratis desde, cuotas, garantía, despacho, anuncio), `cifras` (repuestos en stock, despacho, meses de garantía, años en el rubro, regiones con despacho, cuotas sin interés, respuesta mayorista), `inicio` (beneficios, pasos, calidad, mayoristas), `nosotros` (misión, visión, valores), `testimonios`, `marcas`, `mediosPago`, `tienda` (venta en línea, retiro en local, costo RM, costo regiones, regiones por pagar, horas para pagar), `buscador` (marcas, modelos, años) y `legales` (aviso, términos, privacidad, cambios).

### 4.2 Mapeo de cada pregunta frecuente

| Pregunta frecuente | Palabras clave iniciales | Campos que usa | Estado |
|---|---|---|---|
| ¿Cuál es el horario? | horario, abren, cierran, atienden, domingo, sábado, feriado | `contacto.horarioSemana`, `contacto.horarioSabado` (variable `{{horario}}`) | Alcanza. Falta saber feriados y domingo (ver 4.3). |
| ¿Dónde están? | dirección, dónde, ubicación, local, tienda física, mapa | `contacto.direccion`, `contacto.region`, `contacto.mapsLink` | Alcanza. |
| ¿Cómo los contacto? | teléfono, correo, mail, instagram, contacto | `contacto.whatsapps`, `telefonoTexto`, `email`, `instagram` | Alcanza. |
| ¿Cuánto cuesta el envío? | envío, despacho, flete, cuánto cobran, llega a | `tienda.ventaEnLinea`, `tienda.retiroEnLocal`, `contacto.direccion`, `{{whatsapp}}` | Desde la 3.4 no hay tarifa fija: responde que se cotiza antes de pagar y que el retiro en el local es gratis (corregido en la 5.5). `tienda.costoRM` y `costoRegiones` quedan solo para pedidos antiguos. |
| ¿En cuánto llega? ¿Llegan a mi región? | demora, plazo, cuándo llega, regiones, (nombre de región o ciudad) | `comercial.despacho`, `cifras.despacho`, `cifras.regionesDespacho` | Parcial: no hay plazos por zona, empresa de envío ni lista de regiones o comunas. |
| ¿Puedo retirar en el local? | retiro, retirar, buscar al local, pasar a buscar | `tienda.retiroEnLocal`, `contacto.direccion`, `{{horario}}` | Parcial: falta en cuánto tiempo queda listo un pedido para retiro. |
| ¿Cómo puedo pagar? ¿Cuotas? | pago, pagar, tarjeta, transferencia, cuotas, débito, crédito | `mediosPago`, `comercial.cuotas`, `cifras.cuotasSinInteres` | Alcanza. |
| ¿Se puede comprar en la web? | comprar en línea, carro, pagar en la web | `tienda.ventaEnLinea`, `tienda.horasParaPagar` | Alcanza (con venta apagada, explica que se cotiza por WhatsApp). |
| ¿Tienen garantía? | garantía, falla de fábrica, viene malo | `comercial.garantia`, `cifras.garantiaMeses` + enlace a `/cambios` | Alcanza (resumen + enlace). |
| ¿Hacen cambios o devoluciones? | cambio, devolución, devolver, retracto | `legales.cambios` (títulos y primer párrafo de la sección que calce) + enlace | Alcanza. |
| ¿Venden por mayor? | mayor, mayorista, al por mayor, taller, distribuidor, factura | Texto fijo: por ahora solo al detalle (venta por mayor en pausa desde el 22-dic-2026) + enlace a contacto | Alcanza. Suma puntaje como "pedir cotización". |
| ¿Dan factura? | factura, boleta, RUT empresa | — | Falta (llega con la 3.5A). |
| ¿Quiénes son? ¿Son confiables? | quiénes son, empresa, años, confiable | `nosotros.mision`, `cifras.aniosEnRubro`, `marca.nombreCompleto` | Alcanza. |
| ¿Qué marcas trabajan? | marcas, trabajan con, originales | `marcas[].nombre` | Alcanza. |
| ¿Instalan los repuestos? ¿Tienen taller? | instalan, taller, mecánico, colocan | — | Falta. |
| ¿Financian motos? ¿Qué incluye el precio de la moto? | financiamiento, crédito, pie, inscripción, papeles, permiso | — | Falta. |
| ¿Privacidad? | datos, privacidad | `legales.privacidad` (enlace) | Alcanza. |

### 4.2b Las más de 100 preguntas iniciales (26-dic-2026)

Andres pidió ampliar las preguntas y que el asistente responda de forma natural y cercana. El contenido vive en `packages/shared/src/asistente-preguntas.ts`, por tema: la tienda, comprar y pagar, despacho, garantía y cambios, repuestos, lubricantes, accesorios, motos 0 km, y conversación y momentos personales (un accidente, un robo, la moto de alguien que falleció, un regalo).

- **Son inventadas a partir del rubro y del catálogo.** No reemplazan las preguntas reales de los vendedores, que siguen pendientes (5.6).
- **Tono:** empático y en español de Chile, sin hacerse pasar por una persona.
- **Lo que el dueño no ha confirmado** lleva `derivar: true`: lo dice y ofrece al vendedor. No se prometen cuotas, plazos de despacho ni envío gratis, y una prueba lo revisa.
- **`buscar`:** muestra los productos del tema junto al consejo ("¿qué aceite le pongo?" y los aceites 4T), con precio y stock del catálogo.
- **`prioridad`:** los momentos delicados ganan a cualquier otra lectura del mensaje.
- **Cómo elige:** gana la pregunta que cubre más palabras con sentido; las frases aceptan relleno en medio, plurales y otro orden.
- **Prueba:** `apps/api/tests/asistente/preguntas-tipicas.test.ts` corre 217 mensajes escritos por un agente que no vio las palabras clave.
- **Si ya se guardó la configuración en el panel**, la base conserva las preguntas anteriores: las nuevas solo rigen por defecto donde nadie ha guardado.

### 4.3 Campos que faltarían

Se proponen en dos lugares:

**a) Nueva sección `asistente` en `sitioSchema`** (pública, porque el widget la lee de `GET /v1/sitio`; se edita con `sitio.editar`, solo el dueño):

| Campo | Para qué |
|---|---|
| `activo` (booleano) | Interruptor del asistente. Apagado = no aparece la burbuja. |
| `whatsappDerivacion` (número, uno de `contacto.whatsapps`) | **A qué número se deriva. Lo tiene que dar el dueño.** |
| `horarioHumano` (lista por día: abre, cierra; y texto) | **Horario de atención humana. Lo tiene que dar el dueño.** Sirve para decir "te respondemos mañana desde las 09:30" fuera de horario. |
| `feriados` (texto corto) | Respuesta a "¿abren el feriado/domingo?". |
| `saludo`, `avisoPrivacidad` (texto) | Lo primero que ve el cliente. |
| `preguntasExtra` (lista de pregunta, palabras clave y respuesta, máx. 30) | Para lo que no cabe en otro campo y se descubre en "preguntas sin respuesta", sin tocar código. También puede alimentar una página de preguntas frecuentes del sitio. |

**b) Campos nuevos del negocio** (en las secciones que ya existen, porque también los usaría el resto del sitio):

| Campo propuesto | Sección | Pregunta que destraba |
|---|---|---|
| `despachoPlazos` (RM y regiones, texto) y `empresasEnvio` (lista) | `comercial` o `tienda` | ¿En cuánto llega?, ¿con qué empresa? |
| `regionesConDespacho` (lista) o "todo Chile" | `tienda` | ¿Llegan a Punta Arenas? |
| `despachoCotizadoTexto` y `horasParaCotizar` | `tienda` (con la 3.4) | ¿Cuánto cuesta el envío? cuando se cotiza |
| `noSeDespachan` (texto) | `tienda` (con la 3.4) | ¿Me mandan la batería/la moto? |
| `retiroListoEn` (texto, ej. "el mismo día hábil") | `tienda` | ¿Cuándo puedo retirar? |
| `emiteFactura` (booleano) | `comercial` (con la 3.5A) | ¿Dan factura? |
| `instalacion` (texto; vacío = no instalamos) | `comercial` | ¿Instalan? |
| `financiamientoMotos` y `incluyePrecioMoto` (textos) | `comercial` | ¿Financian? ¿El precio incluye inscripción? |

Las variables nuevas (`{{horarioHumano}}`, `{{plazoRM}}`, `{{plazoRegiones}}`, `{{costoRM}}`, `{{costoRegiones}}`…) se suman a `VARIABLES_TEXTO`. Mientras un campo no exista, esa pregunta frecuente responde con una derivación al vendedor, no con un texto inventado.

---

## 5. Puntaje de intención de compra

### 5.1 Pesos y umbral iniciales

| Acción del cliente | Puntos | Cómo se detecta | Tope |
|---|---|---|---|
| Pregunta por stock o disponibilidad ("¿tienen?", "¿hay stock?", "¿queda?") | 10 | Palabras clave sobre un producto o tras una tarjeta | 1 vez |
| Pregunta por despacho, retiro o plazo | 10 | Pregunta frecuente de despacho o retiro | 1 vez |
| Dice su moto (marca y modelo) | 5 | Detección de moto o botones del flujo 1 | 1 vez |
| Ve una ficha desde el asistente (o la abre con el chat abierto) | 10 | Botón "Ver ficha" o evento de la tienda | 2 fichas (20) |
| Agrega al carro con el chat abierto | 25 | Evento de la tienda | 1 vez |
| Pide cotización, precio por cantidad o mayorista | 25 | Palabras clave ("cotizar", "precio por", "por mayor", "x unidades") | 1 vez |
| Deja nombre y teléfono con consentimiento | 40 | Formulario del asistente | 1 vez |

- **Umbral: 40 puntos.** Bajo el umbral, etiqueta **"consulta"**; desde 40, **"lista para comprar"**.
- Cada acción suma una sola vez (salvo fichas, hasta 2), así repetir una pregunta no infla el puntaje. Tope total: 100.
- Se cuentan solo acciones **dentro de una conversación abierta**: la tienda no envía nada al asistente si el cliente nunca abrió el chat.
- El puntaje se calcula **en el servidor** con las acciones registradas; el navegador no manda un número.
- Pesos, umbral y palabras clave de cada acción se editan en el panel (sección 7.4). Un cambio de pesos vale para las conversaciones nuevas; las guardadas conservan su puntaje.

### 5.2 Ejemplos

- **Ana:** busca "pastillas de freno" (0) → dice "para una CB 190R" (+5) → pregunta "¿hay stock?" (+10) → ve una ficha (+10) → pregunta "¿llega a Rancagua?" (+10) = 35, **consulta**. Agrega al carro (+25) = **60, lista para comprar**: el asistente ofrece WhatsApp.
- **Pedro:** pregunta el horario (0) → ve motos (0) → abre la ficha de una moto (+10) = **10, consulta**. No se le ofrece nada; el botón "Hablar con un vendedor" sigue a mano.
- **Taller Los Andes:** "¿cuánto me sale si llevo 10 cascos?" (+25) → "¿tienen en talla L?" (+10) → ve una ficha (+10) = **45, lista para comprar**.

### 5.3 Qué pasa al superar el umbral

1. El asistente ofrece **una sola vez** por conversación: "¿Quieres que un vendedor te atienda por WhatsApp? Le paso lo que estás buscando." con botones **Sí, por WhatsApp** y **No, sigo mirando**. Si dice que no, no insiste.
2. Si acepta, muestra un formulario opcional con **nombre** y **teléfono** y una casilla **sin marcar**: "Acepto que Motos 360 use mi nombre y teléfono para responder esta consulta. [Ver privacidad]". Puede saltarlo y abrir WhatsApp igual.
3. El servidor arma el enlace `https://wa.me/<whatsappDerivacion>?text=<mensaje>` con una plantilla editable en el panel. Ejemplo:

```
Hola Motos 360, vengo del asistente de la web (consulta A-2612-0042).
Busco: pastillas de freno.
Mi moto: Honda CB 190R 2022.
Vi: Pastillas de freno X ($12.990) motos360.cl/producto/frenos-pastillas-01
    Disco de freno Y ($29.990) motos360.cl/producto/frenos-discos-03
Me llamo Ana.
```

- Máximo 3 productos y unos 500 caracteres, para que el enlace no se corte.
- El número de la conversación permite al vendedor abrirla en el panel.
- El teléfono no va en el texto (WhatsApp ya lo muestra) y nunca va RUT, correo ni dirección.
- Fuera del horario de atención humana, antes del botón avisa cuándo responden.

---

## 6. Conversaciones de ejemplo

Los textos de respuesta de estos ejemplos salen de las plantillas de configuración y del contenido del sitio de demostración; con los datos reales (2.1) cambian solos.

**Ejemplo 1. Botones: repuesto por moto**
> **Cliente:** *(toca "Buscar repuesto por moto" → Honda → CB 190R → 2022)*
> **Asistente:** ¿Qué pieza buscas para tu Honda CB 190R 2022? *(botones: Frenos · Filtros · Kit de arrastre · Baterías · Escribir otra)*
> **Cliente:** *(toca "Filtros")*
> **Asistente:** Encontré 2 compatibles: *(tarjetas: Filtro de aceite X — $6.990 — Stock: 8 · Filtro de aire Y — $9.990 — Últimas unidades)*
> Puntaje: 5 (moto). Etiqueta: consulta.

**Ejemplo 2. Error de tipeo y sinónimo**
> **Cliente:** tienen balatas pa la cb190
> **Asistente:** Busqué *pastillas de freno* para *Honda CB 190R*. Todavía no tenemos la compatibilidad cargada para esa moto, así que te muestro todas y un vendedor te confirma cuál calza: *(tarjetas)* *(botón Preguntar a un vendedor)*
> Qué pasó: "balatas" → sinónimo de "pastillas de freno"; "pa" es palabra de relleno; "cb190" → modelo de `sitio.buscador`. Puntaje: 10 (stock por "tienen") + 5 (moto) = 15.

**Ejemplo 3. Error de tipeo en una pregunta frecuente**
> **Cliente:** asta q ora atienden el sabado
> **Asistente:** Atendemos Lunes a Viernes 09:30–18:30 · Sábado 10:00–14:00. Estamos en *(dirección)*. *(botón Abrir en Maps)*
> Qué pasó: "ora" → "hora" (h muda), "sabado" sin tilde; respuesta = plantilla con `{{horario}}` y `{{direccion}}`.

**Ejemplo 4. Despacho**
> **Cliente:** cuanto sale el envio a concepcion
> **Asistente:** Despachamos a todo Chile y el costo depende de tu dirección y de tu pedido. Al comprar eliges despacho, te cotizamos el envío y pagas recién cuando lo apruebas, sin compromiso. Si prefieres, retiras gratis en el local: (dirección). *(botones: ¿En cuánto llega? · Retiro en el local)*
> Datos: `tienda.ventaEnLinea`, `tienda.retiroEnLocal`, `contacto.direccion`. Puntaje: +10 (despacho). (Texto corregido en la 5.5: desde la 3.4 el despacho se cotiza antes de pagar.)

**Ejemplo 5. Fuera de alcance**
> **Cliente:** mi moto hace un ruido raro al frenar, que tiene?
> **Asistente:** No puedo diagnosticar fallas por acá. Si ya sabes qué pieza necesitas, te ayudo a buscarla; si no, un vendedor te orienta. *(botones: Buscar pastillas de freno · Buscar discos de freno · Hablar con un vendedor)*
> **Cliente:** y quien gano el partido ayer?
> **Asistente:** Solo te puedo ayudar con repuestos, accesorios y motos de Motos 360. *(menú)*
> Qué pasó: el primero es un fuera de alcance reconocido (no va a "sin respuesta"); el segundo no calza con nada y queda en "sin respuesta" para revisión.

**Ejemplo 6. Moto con precio a consultar**
> **Cliente:** cuanto vale la moto 250
> **Asistente:** Tenemos la *Marca Modelo 250 (2026)*, 249 cc. Su precio es a consultar. *(tarjeta + botones: Reservar visita · Hablar con un vendedor)*

**Ejemplo 7. Supera el umbral y deriva a WhatsApp**
> **Cliente:** busco casco abatible
> **Asistente:** *(3 tarjetas de cascos con precio y stock)*
> **Cliente:** *(toca "Ver ficha" del Casco Z; vuelve al chat)* hay en talla M? (+10 ficha, +10 stock = 20)
> **Asistente:** El Casco Z tiene Stock: 4. La talla no está cargada en la ficha. *(botón Preguntar a un vendedor)*
> **Cliente:** *(agrega el casco al carro desde la ficha)* (+25 = 45 ≥ 40)
> **Asistente:** ¿Quieres que un vendedor te atienda por WhatsApp? Le paso lo que estás buscando. *(Sí, por WhatsApp · No, sigo mirando)*
> **Cliente:** *(Sí; escribe "Carla" y "+56 9 1234 5678"; marca la casilla de consentimiento)* (+40 = 85)
> **Asistente:** Listo, Carla. *(botón Abrir WhatsApp con: "Hola Motos 360, vengo del asistente de la web (consulta A-2612-0057). Busco: casco abatible, talla M. Vi: Casco Z ($89.990) motos360.cl/producto/… Me llamo Carla.")*
> En el panel: solicitud A-2612-0057, tipo chat, puntaje 85, **lista para comprar**, con nombre y teléfono.

**Ejemplo 8. Pedido y datos personales**
> **Cliente:** quiero saber de mi pedido 1045, mi rut es 12.345.678-5
> **Asistente:** Puedes ver el estado de tu pedido en el enlace privado que te llegó al correo al comprar. Si no lo encuentras, un vendedor te ayuda. *(botón Hablar con un vendedor)*
> Qué pasó: el RUT se reemplaza por `[rut]` antes de procesar y de guardar; el asistente no consulta pedidos.

---

## 7. Arquitectura

### 7.1 Dónde vive cada cosa

```
Navegador
  burbuja (en el bundle inicial, < 2 kB)
    └─ al tocarla: import() del widget (chunk aparte, < 28 kB gzip)
         │  GET  /v1/sitio                 (ya existe; trae sitio.asistente)
         │  POST /v1/asistente/mensajes    (botón o texto)
         │  POST /v1/asistente/eventos     (ver ficha / agregar al carro, solo con chat abierto)
         │  POST /v1/asistente/contacto    (nombre + teléfono + consentimiento)
         ▼
API Express: apps/api/src/modules/asistente/
  ├─ asistente.routes.ts    rutas públicas y del panel, límites, validación con zod
  ├─ motor.ts               orden de interpretación (3.2) → bloques de respuesta
  ├─ texto.ts               limpieza, datos personales, plegado fonético, distancia de edición
  ├─ puntaje.ts             pesos, umbral, etiqueta
  ├─ whatsapp.ts            plantilla del mensaje y enlace wa.me
  ├─ asistente.model.ts     configuración y preguntas sin respuesta
  └─ usa: catalogo.service (buscarProductos, listarMotos), sitio.service (obtenerSitio),
          solicitudes.service (crear y actualizar la solicitud "chat"),
          y la regla de compatibilidad de packages/shared
MongoDB: solicitudes (tipo "chat"), asistente_config, asistente_sin_respuesta
```

Todo es código propio. No hay llamadas a servicios externos ni claves nuevas.

### 7.2 Endpoints públicos

| Método y ruta | Entrada | Salida |
|---|---|---|
| `POST /v1/asistente/mensajes` | `{ conversacion?: { id, token }, accion: { tipo: 'boton', id } \| { tipo: 'texto', texto }, pagina? }` | `{ conversacion, bloques[], botones[], oferta? }`. Los bloques son `texto`, `productos`, `motos`, `enlace` y `whatsapp`. Sin `conversacion`, crea una y devuelve `id` + `token`. |
| `POST /v1/asistente/eventos` | `{ conversacion, evento: 'ver_ficha' \| 'agregar_carro', productoId }` | `{ oferta? }` (por si el evento cruza el umbral) |
| `POST /v1/asistente/contacto` | `{ conversacion, nombre, telefono, consentimiento: true, sitioWeb }` (`sitioWeb` = campo trampa, como los formularios) | `{ enlaceWhatsapp }` |

- El `token` es aleatorio, se guarda solo como hash y vive en `sessionStorage` del navegador: impide que alguien escriba en la conversación de otro.
- Respuestas en JSON, sin streaming; el motor responde en milisegundos.
- La tienda llama a `/eventos` solo si hay una conversación en `sessionStorage`.
- La configuración pública (saludo, aviso, botones, si está activo, si hay atención humana ahora) sale de `GET /v1/sitio`; el widget no necesita otro endpoint para arrancar.

### 7.3 Qué se guarda

**Solicitud de tipo `chat`** (colección `solicitudes`, se crea con la primera interacción, no al abrir el widget):

| Campo | Contenido |
|---|---|
| `numero` | Correlativo con prefijo `A` (asistente): `A-2612-0042`. Los prefijos K, C, R y N ya están en uso. |
| `tipo`, `estado` | `chat`; `nueva`, `en-proceso`, `cerrada` (los estados de hoy). |
| `titulo` | "Chat · pastillas de freno · Honda CB 190R". |
| `nombre`, `telefono` | Solo si el cliente los dejó con consentimiento. `email` vacío. |
| `datos` (etiqueta → valor, como hoy) | Busca, Moto, Productos vistos, Puntaje, Etiqueta, Derivó a WhatsApp, Página de inicio. Así el panel actual ya los muestra sin cambios. |
| `chat` (subdocumento nuevo) | `puntaje`, `etiqueta` (`consulta` / `lista-para-comprar`), `acciones` (tipo, fecha, producto), `mensajes` (quién, texto ya limpio, fecha; máx. 60), `consentimiento` (fecha y versión del aviso), `tokenHash`, `expiraEn`. |
| `ipHash` | Como hoy (`hashIp`). Con el hallazgo B6 pasa a HMAC con secreto. |

Cambios que implica (van primero y solos, por tocar `packages/shared` y un modelo):
- `TIPOS_SOLICITUD` suma `chat`; `PREFIJO` y `NOMBRE_TIPO` en `solicitudes.service.ts` suman `A` y "Chat del asistente".
- `ISolicitud` suma el subdocumento `chat` opcional e índices `{ tipo: 1, 'chat.etiqueta': 1, creadaEn: -1 }` y TTL sobre `chat.expiraEn` (solo afecta a los chats; las demás solicitudes no tienen ese campo).
- `listar()` acepta filtro por etiqueta. El contador `nuevas` cuenta los chats solo si están "lista para comprar", para no llenar el aviso de solicitudes con consultas simples.
- Aviso por correo al dueño (`avisar`) solo cuando un chat queda "lista para comprar" **y** el cliente dejó nombre y teléfono. Se puede apagar en el panel.

**Configuración del asistente** (`asistente_config`, un solo documento, se edita con `sitio.editar`): pesos y umbral, palabras clave de cada acción, sinónimos, palabras de relleno, plantillas de cada pregunta frecuente y frases del asistente, plantilla del mensaje de WhatsApp, límites. Se carga con valores iniciales en el seed. Los cambios quedan en el registro de auditoría (`registrarCambio`).

**Preguntas sin respuesta** (`asistente_sin_respuesta`): texto ya limpio y normalizado (agrupa las iguales), veces, primera y última vez, número de la última conversación, estado (`pendiente`, `resuelta`, `ignorada`). Sin nombre, teléfono ni IP.

### 7.4 Panel

Hecho en la 5.5 (detalle de la API en `docs/PANEL.md`, sección "Asistente de la tienda").

| Pantalla | Quién | Qué hace |
|---|---|---|
| Solicitudes → "Chats del asistente" y Asistente → Conversaciones | Dueño y vendedor (`solicitudes.gestionar`) | Lista con puntaje y etiqueta, filtro por etiqueta ("consulta" o "lista para comprar") y estado, la conversación completa y cambio de estado (como las demás solicitudes). |
| Asistente → Preguntas sin respuesta | Ver y marcar: dueño y vendedor (`solicitudes.gestionar`). Convertir: dueño (`asistente.configurar`) | Lista ordenada por veces. Acciones: "Convertir" (en sinónimo, en palabra clave de una pregunta frecuente o en pregunta frecuente nueva), "Marcar resuelta", "Ignorar", "Volver a pendiente". |
| Asistente → Configuración | Dueño (`asistente.configurar`) | Interruptor, WhatsApp de derivación, horario humano, feriados, saludo, aviso de privacidad y su versión, textos de nombre, teléfono y consentimiento, retención, pesos y umbral, sinónimos y preguntas frecuentes. |
| Asistente → Probar | Dueño (`asistente.configurar`) | Corre un texto contra el motor con la configuración guardada, sin guardar nada (funciona apagado). |
| Borrar conversación | Dueño (`asistente.configurar`) | Borrado real con confirmación, para atender una solicitud de supresión (Ley 21.719). Queda en el registro de cambios. |
| Dashboard (4.1) | Dueño | Chats "listos para comprar" del día y la semana. Pendiente de la 4.1: hoy `GET /v1/admin/asistente` entrega el total (`resumen.listasParaComprar`). |

Permisos: se sumó `asistente.configurar` (solo dueño) en `PERMISOS_POR_ROL`, en vez de usar `sitio.editar`, para poder dárselo al vendedor más adelante sin darle el resto del sitio. Ver y atender sigue con `solicitudes.gestionar`.

### 7.5 Widget

Construido en la 5.4 (rama `feat/asistente-widget`). Archivos: `apps/web/src/ui/components/asistente/BurbujaAsistente.tsx` (botón), `WidgetAsistente.tsx` (diálogo) y `apps/web/src/lib/asistente.ts` (sesión y eventos).

- **Cuándo aparece:** solo si `sitio.asistente.activo` es `true` (`GET /v1/sitio`), nunca en `/admin` y recién después de que la página arranca: el HTML dibujado en el build no trae el botón, así apagar o prender el asistente en el panel no deja un botón muerto en las páginas ya publicadas. Va montado fuera de las rutas, así la conversación sigue abierta al pasar de una página a otra.
- **Carga diferida:** en el JS inicial va solo el botón (ícono SVG en línea) y `lib/asistente.ts`; el diálogo se descarga con `import()` al pulsarlo. Sin dependencias nuevas. Las tarjetas son un componente propio, no `ProductoCard`.
- **Presupuesto:** el chunk que baja al abrirlo pesa **4,7 kB gzip** (límite 30 kB). El botón y los eventos suman ~1,2 kB gzip al JS inicial de cada página. `npm run tamano-js -w @motos360/web` falla si el chunk del widget entra al JS inicial de alguna página o si pasa de 30 kB.
- **Arranque sin llamadas:** al abrir muestra el aviso de privacidad (con enlace a `/privacidad`), el saludo (`sitio.asistente.saludo`) y los cinco botones de inicio, sin llamar a la API. La conversación (solicitud `chat`) se crea con el primer botón o texto. Los textos de esos cinco botones son los valores por defecto de la configuración del motor (no son públicos); si el dueño los cambia en el panel, el menú de inicio sigue con los textos por defecto hasta la primera respuesta.
- **Respuestas:** texto, tarjetas de producto (foto, nombre, marca, precio con oferta tachada, stock: "Stock: N", "Últimas N unidades" o "Agotado", enlace a la ficha y "Cotizar por WhatsApp" si la venta en línea está apagada), tarjetas de motos, enlaces, botones de seguimiento y la oferta de seguir por WhatsApp. Solo la última respuesta deja sus botones activos.
- **WhatsApp y contacto:** el enlace de WhatsApp lo arma la API con el número de derivación y el mensaje; va con `data-wa-directo` para no pasar por el selector de números. El formulario de nombre y teléfono lleva la casilla de consentimiento sin marcar (sin ella no se envía), el aviso con enlace a la política y el campo trampa `sitioWeb`.
- **Peticiones:** `POST /v1/asistente/mensajes`, `/eventos` y `/contacto` van **sin cookies** (`credentials: 'omit'`, no leen la sesión del panel) y con `X-Motos360: 1`, que la API exige en todo POST (`middlewares/origen.ts`). Si la conversación venció (404), se empieza una nueva con el mismo mensaje.
- **Eventos de la tienda:** ver una ficha (`ProductDetailPage`) y agregar al carro (`agregarAlCarro`) llaman a `/eventos` **solo si hay una conversación en `sessionStorage`** de esa pestaña. Si el evento cruza el umbral, la oferta queda en el historial y el botón muestra un punto de aviso.
- **Accesible:** `role="dialog"` con `aria-modal`, título y descripción (el aviso), foco al campo de texto al abrir, Tab atrapado, `Escape` cierra y el foco vuelve al botón (`useDialogo`); historial en `role="log"` con `aria-live="polite"`; al elegir un botón, el foco pasa a la respuesta nueva; botones y campos de 44 px; errores del formulario enlazados con `aria-describedby` y el foco va al primer campo con error.
- **Historial** en `sessionStorage` (`motos360:asistente`, últimas 40 líneas): se pierde al cerrar la pestaña.
- **Texto plano:** nada de HTML desde la API; los enlaces solo se arman hacia la tienda (se abren con el router y cierran el diálogo), `wa.me` y el mapa del local. Cualquier otro destino se muestra como texto.
- **Ubicación:** el botón va sobre el de WhatsApp flotante (no lo tapa); en celular el diálogo ocupa el ancho de la pantalla desde abajo.
- **Pruebas:** `apps/web/tests/demo/asistente.mjs` (apagado no aparece, encendido abre con teclado, sin llamadas al abrir, tarjetas con precio y stock de la API real, consentimiento, Escape, eventos solo con conversación).
- **Pendiente de revisar en un navegador real:** lector de pantalla (NVDA/VoiceOver), contraste y vista en 375 px.

---

## 8. Privacidad (Ley 21.719)

La política de privacidad del sitio ya cita la Ley 21.719, que rige desde el 15 de octubre de 2027 (la Ley 21.855 la postergó; hoy rige la Ley 19.628). El abogado confirma las obligaciones en la 7.1; el diseño apunta a:

- **Aviso antes del primer mensaje** (texto `sitio.asistente.avisoPrivacidad`, editable): es un asistente automático, no una persona; guardamos la conversación para atenderte y mejorar el servicio durante el plazo indicado; no escribas RUT, dirección ni datos de pago; enlace a `/privacidad`. Si eliges seguir por WhatsApp, la conversación sigue en esa aplicación.
- **Consentimiento** para nombre y teléfono: casilla sin marcar, separada, con finalidad específica (responder esta consulta). Se guarda fecha y versión del aviso. Sin consentimiento, no se guardan nombre ni teléfono.
- **Minimización:** no se piden correo, RUT ni dirección; los datos personales que el cliente escriba en el texto se reemplazan por marcas (`[rut]`, `[correo]`, `[teléfono]`, `[tarjeta]`) antes de guardar; la IP solo como hash; no se mandan datos a terceros (no hay proveedor de IA ni de chat).
- **Retención propuesta** (índice TTL en `chat.expiraEn`, plazos editables en el panel):
  - Chat sin nombre ni teléfono: **90 días** desde la última actividad.
  - Chat con nombre y teléfono: **12 meses** desde la última actividad, o 90 días después de cerrada si se cierra antes.
  - Preguntas sin respuesta: no tienen datos personales; se conservan mientras sirvan, con limpieza anual de las `ignoradas`.
- **Derechos de los titulares** (acceso, rectificación, supresión, oposición): el dueño encuentra la conversación por teléfono o número y la borra desde el panel.
- **Política de privacidad:** sumar el asistente como finalidad, los plazos de retención y el uso de WhatsApp como canal (dentro de la 7.1, editable en `legales.privacidad`).

---

## 9. Límites contra abuso

| Límite | Valor inicial | Al superarlo |
|---|---|---|
| Mensajes por IP | 30 cada 10 minutos y 200 al día | 429 con "Escríbenos por WhatsApp" y el botón |
| Conversaciones nuevas por IP | 10 por hora | 429, igual que arriba |
| Mensajes por conversación | 60 | Sugiere seguir por WhatsApp o empezar de nuevo |
| Largo del mensaje | 300 caracteres (el widget no deja escribir más; la API rechaza con 400) | 400 |
| Eventos (ficha, carro) por conversación | 30 | Se ignoran sin error |
| Envío de nombre y teléfono | Límite `formularios` que ya existe (20 por hora por IP) + campo trampa `sitioWeb` | Igual que los formularios |
| Tarjetas por respuesta | 4 | "Ver todos en el catálogo" |
| Botones generados de marca o modelo | 12 por pantalla, con "Ver más" | — |
| Tiempo de respuesta | Máx. 2 s; si no, respuesta de derivación | — |

- Los límites se crean en `crearLimites()` (`apps/api/src/middlewares/limites.ts`), junto a `formularios` y `mcp`, con el mismo `factor` para pruebas.
- Detrás del proxy de Hostinger dependen de `TRUST_PROXY` bien configurado (tarea 6.1).
- Como no hay costo por uso, el abuso solo puede cargar la API y la base: la caché del catálogo (M10) y el tope por IP lo contienen.
- El texto del cliente nunca se usa como expresión regular ni como consulta a MongoDB; se compara en memoria.

---

## 10. Métricas

Se calculan desde las solicitudes `chat` y la colección de preguntas sin respuesta (sin datos personales), y se muestran en el panel; los eventos de embudo van además a la analítica (7.3, evento `abrir_chat`).

| Métrica | Meta inicial |
|---|---|
| Resueltas sin derivar en la evaluación de 30 preguntas (5.6) | **≥ 80 %**, y el resto deriva bien |
| Resueltas sin derivar en producción (conversaciones sin "no entendí" ni derivación) | ≥ 70 % el primer mes |
| Preguntas sin respuesta por semana | Bajando semana a semana; revisión semanal |
| Chats "lista para comprar" por semana y cuántos derivan a WhatsApp | Referencia para el vendedor |
| Clics en tarjetas y "agregar al carro" desde el chat | Referencia; comparar con el embudo general |
| Correcciones de tipeo aceptadas vs. "buscar lo que escribí" | > 80 % aceptadas (si no, ajustar distancias) |
| Tiempo de respuesta de la API (p95) | < 300 ms |
| Peso del widget | < 30 kB (falla el build si se pasa) |

---

## 11. Riesgos y pendientes

### Riesgos

| Riesgo | Mitigación |
|---|---|
| Compatibilidad vacía (162 productos) | El asistente lo dice y deriva; mejora sola con la 2.3. Publicar de preferencia después de cargar la compatibilidad de las motos más vendidas. |
| Datos de demostración (horario, WhatsApp, costos) | Depende de la 2.1: no se enciende con datos `CONFIRMAR`. |
| Stock desalineado con el local | Lee el mismo stock que la tienda; con la 2.5 aplica el mismo margen de seguridad. |
| Corrección de tipeo equivocada | Distancias conservadoras, aviso "Busqué…" con opción de buscar lo escrito, pruebas en la 5.2. |
| Sinónimos mal cargados que ensucian resultados | Botón "Probar" en el panel y registro de cambios. |
| El cliente espera una conversación "inteligente" | Saludo que deja claro que es un asistente automático con opciones; botón de vendedor siempre visible. |
| Panel lleno de chats sin valor | Solo los "lista para comprar" cuentan como nuevos y avisan; retención corta para consultas. |
| Abuso o bots | Límites por IP y conversación, campo trampa, caché del catálogo. |
| Cumplimiento legal | Aviso, consentimiento, minimización, retención y borrado; revisión del abogado (7.1). |
| Peso en la tienda | Carga diferida y verificación de tamaño en el build. |

### Lo que el dueño tiene que dar

1. **Horario de atención humana** por WhatsApp (¿igual al del local o distinto? ¿feriados?).
2. **Número de WhatsApp** al que se deriva (el sitio admite hasta 4; ¿ventas o repuestos?).

Además, para cerrar el diseño (pueden ir con los datos de la 2.1):

3. ¿Le parecen bien el umbral de 40 y los pesos de la sección 5.1?
4. ¿Retención de 90 días para consultas y 12 meses con datos de contacto?
5. Plazos de despacho, empresas de envío, regiones, retiro, factura, instalación y financiamiento de motos (campos de la sección 4.3).
6. ¿Quién revisa cada semana las preguntas sin respuesta? ¿El vendedor puede editar sinónimos?
7. Nombre del asistente (o simplemente "Asistente Motos 360").

---

## 12. Desglose de tareas (Fase 5 de `docs/PLAN.md`)

**Antes, y solo (cambios a `packages/shared` y modelos):** tipo de solicitud `chat` y subdocumento `chat`; sección `asistente` y campos nuevos de `sitioSchema` con sus variables; regla de compatibilidad movida a `packages/shared`. Puede ir como primer commit de `feat/asistente-api` si nada más toca esos archivos en paralelo.

**5.2 Motor de respuestas en la API (`feat/asistente-api`)**
- `buscarProductos()` en `catalogo.service.ts` usada por el MCP y el asistente (sin cambiar lo que responde el MCP); caché de catálogo y sitio (M10).
- Módulo `asistente/`: menú y flujo de botones, orden de interpretación, limpieza de datos personales, plegado fonético y distancia de edición, sinónimos y palabras de relleno, detección de moto, preguntas frecuentes con plantillas y variables del sitio, tarjetas con precio y stock.
- Configuración `asistente_config` con valores iniciales en el seed y rutas del panel.
- `POST /v1/asistente/mensajes`, límites de la sección 9.
- Pruebas: tipeos ("pastiyas", "baterya", "sabado"), sinónimos ("balatas", "llanta"), SKU sin corrección, moto detectada, compatibilidad vacía, pregunta frecuente que cambia al cambiar el sitio, fuera de alcance, límites.

**5.3 Puntaje (`feat/asistente-api`)**
- Acciones, pesos, umbral y etiqueta; `POST /v1/asistente/eventos` y `POST /v1/asistente/contacto` con consentimiento y campo trampa.
- Solicitud `chat` (crear, actualizar, TTL), aviso por correo opcional, mensaje y enlace de WhatsApp con plantilla.
- Pruebas: los tres ejemplos de la sección 5.2, topes por acción, oferta una sola vez, sin consentimiento no se guardan nombre ni teléfono, largo del mensaje de WhatsApp.

**5.4 Widget (`feat/asistente-widget`)**
- Burbuja + `import()` diferido, aviso de privacidad, botones, texto libre, tarjetas, oferta y formulario de contacto, eventos de ficha y carro solo con chat abierto, `sessionStorage`.
- Verificación de tamaño (< 30 kB) en el build; revisión con teclado y lector de pantalla; celular de 375 px y escritorio.

**5.5 Panel (`feat/asistente-panel`)** (hecho)
- Filtro "Chats del asistente" en Solicitudes con puntaje, etiqueta, filtro por etiqueta y conversación; visible para dueño y vendedor.
- Pantalla Asistente: preguntas sin respuesta con sus acciones; configuración del asistente con botón "Probar"; borrado de conversación; texto del aviso de privacidad y del consentimiento editables (Ley 21.719).
- Permiso `asistente.configurar` (solo dueño) y tabla de permisos ruta por ruta (dueño, vendedor, sin sesión).
- Respuesta de despacho corregida al despacho cotizado (3.4).
- Total de chats "listos para comprar" en `GET /v1/admin/asistente`; la cifra por día y semana queda para el dashboard (4.1).

**5.6 Evaluación (`test/asistente-evaluacion`)**
- 30 preguntas reales de clientes (pedidas al vendedor: WhatsApp e Instagram de las últimas semanas, sin datos personales), con la respuesta esperada: tipo de respuesta (tarjetas, pregunta frecuente, derivación) y productos o campos esperados. Incluye tipeos, sinónimos, fuera de alcance y preguntas de despacho.
- Prueba automática que las corre contra el motor con un catálogo y un sitio de prueba. Como no gasta nada, **corre en cada PR**.
- Meta: **≥ 80 % resueltas sin derivar** y el resto derivado correctamente. Lo que falle se corrige con sinónimos, palabras clave o campos del sitio, no con casos especiales en el código.

**Relacionadas fuera de la Fase 5:** 2.1 (datos reales), 2.3 (compatibilidad), 2.5 (margen de stock), 3.4 (texto de despacho cotizado), 3.5A (factura), 4.1 (dashboard), 6.1 (M10, B6, `TRUST_PROXY`), 7.1 (privacidad), 7.3 (evento `abrir_chat`).

---

## 13. Mejora futura (Fase 9): IA solo para lo que el asistente no entiende

Solo documentada; **no se construye ahora**.

- **Cuándo se usa:** únicamente cuando el motor llega al paso 9 ("no entendido") y el dueño activó la mejora. Todo lo demás sigue igual y sin costo.
- **Qué hace la IA:** no conversa ni responde con texto propio. Recibe la pregunta ya limpia de datos personales y la lista de intenciones del asistente, y devuelve **una intención** (por ejemplo "pregunta frecuente: despacho" o "buscar: kit de arrastre para Yamaha FZ") que el motor ejecuta con sus datos reales. Si la IA no sabe, se deriva al vendedor como hoy.
- **Tope de gasto:** diario y mensual, configurable en el panel, más el límite del proveedor como segunda barrera. Al llegar al tope se vuelve al comportamiento sin IA.
- **Privacidad:** implica un proveedor externo (encargado del tratamiento, posible transferencia internacional): actualizar el aviso y la política, y revisarlo con el abogado.
- **Cuándo evaluarla:** si después de 2–3 meses las preguntas sin respuesta siguen sobre el 20 % aunque se carguen sinónimos y preguntas frecuentes.
- **Costo de referencia:** si el 20 % de unas 3.000 conversaciones al mes llega a la IA con una sola llamada corta (~2.000 tokens de entrada y ~100 de salida), con un modelo económico son centavos de dólar al mes; el riesgo real es el abuso, que lo cubren el tope y los límites.

### Anexo: proveedores y precios de referencia

Tomado del documento anterior. **Precios consultados el 19-dic-2026**, en USD por millón de tokens, nivel estándar, sin impuestos. Hay que volver a revisarlos antes de la Fase 9.

| Opción | Entrada | Lectura de caché | Salida | Notas |
|---|---|---|---|---|
| Anthropic Claude Haiku 5.5 (`claude-haiku-5-5`) | 0,10 | 0,01 | 0,50 | Sube ×5 sobre 100.000 tokens de entrada por solicitud. Fuente: [precios de Claude](https://platform.claude.com/docs/en/about-claude/pricing). |
| Anthropic Claude Sonnet 5.5 (`claude-sonnet-5-5`) | 2,00 | 0,10 | 10,00 | ~19 veces Haiku. |
| OpenAI `gpt-6-luna` | 0,10 | 0,01 | 0,50 | No se verificó uso de herramientas ni calidad en español. Fuente: [precios de OpenAI](https://developers.openai.com/api/docs/pricing). |
| Google Gemini 3.5 Flash-Lite (`gemini-3.5-flash-lite`) | 0,30 | 0,03 | 2,50 | Página leída con fecha 28-oct-2026; otros Flash suben de precio el 1-ene-2027. Fuente: [precios de Gemini API](https://ai.google.dev/gemini-api/docs/pricing). |

Para el uso de la Fase 9 (clasificar una pregunta en una intención), cualquiera de los tres económicos alcanza; conviene medir con el conjunto de la 5.6 antes de elegir.
