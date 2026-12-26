# Modo con IA del asistente (tarea 9.3)

El asistente de la tienda tiene dos modos y el dueño elige cuál usar en Panel → Asistente → **Inteligencia artificial**:

| | Modo guiado (el de siempre) | Modo con IA |
|---|---|---|
| Quién responde lo que escribe el cliente | El motor de `docs/CHATBOT.md` | Una IA, solo con datos de la tienda |
| Botones, tarjetas, precio, stock, puntaje y WhatsApp | El motor | El mismo motor |
| Costo por uso | Ninguno | El que cobre el proveedor, con tope diario y mensual |
| Datos hacia terceros | Ninguno | El texto del cliente, sin datos personales, y datos públicos de la tienda |

Parte en modo guiado. Si la IA falla, llega al tope o responde algo que no pasa la revisión, ese mensaje lo contesta el modo guiado y el cliente no ve ningún error.

## Cómo se enciende

1. **Llave maestra en la API.** Generar una con `openssl rand -hex 32` y ponerla en `IA_CLAVE_CIFRADO` (en local en `.env`; en Hostinger, en las variables de la aplicación). Sin ella no se pueden guardar tokens. Si se cambia, hay que volver a pegarlos.
2. **Token del proveedor.** Se crea en la página del proveedor (el panel enlaza a cada una) y se pega en el panel. No va en el repo, en el chat ni en un correo.
3. **Tope de gasto** en el panel. Conviene poner además un límite en la cuenta del proveedor.
4. Elegir **Modo con IA**, guardar y usar **Probar conexión** y la pestaña **Probar**.
5. **Búsqueda por significado (Atlas).** No es obligatoria: sin ella se busca por palabras. Con `MONGODB_URI` apuntando a MongoDB Atlas, la API crea sola el índice al encender la IA y el panel dice cuándo está listo. **Atlas pide un medio de pago registrado en la organización:** sin él limita la función a 3 consultas por minuto, y al pasarse se busca por palabras. El usuario de la base necesita permiso para crear índices de búsqueda.

Antes de usarlo con clientes: actualizar la política de privacidad con el abogado (ver "Privacidad").

## Cómo responde

Cada texto del cliente hace una sola llamada a la IA:

1. Se quitan los datos personales (RUT, correo, teléfono y tarjeta), igual que en el modo guiado.
2. El motor guiado calcula su respuesta. De ahí salen la moto detectada, el puntaje y la respuesta de reserva. Saludos, menú, despedidas y "quiero un vendedor" terminan aquí, sin gastar.
3. Se buscan los datos útiles: por significado (Atlas), por palabras (con SKU, sinónimos y tipeo) y lo que mostraría el modo guiado. Van como máximo 6 productos, 4 motos y 4 textos.
4. Precio, disponibilidad y compatibilidad se leen del catálogo en ese momento.
5. La IA recibe esos datos, la pregunta y los últimos 6 mensajes, y devuelve un JSON con el texto, de qué datos lo sacó y qué recomienda.
6. El servidor lo revisa (abajo) y arma las tarjetas.

### Por qué no inventa ni se sale de la empresa

La IA no tiene acceso a la base ni a internet: solo ve lo que va en el mensaje. Además de las instrucciones, el servidor comprueba:

- **Cita:** si no nombra un dato que recibió, cuenta como "no tengo ese dato", se ofrece un vendedor y la pregunta queda en "Preguntas sin respuesta".
- **Precios:** un monto en pesos que no está en los datos descarta la respuesta y contesta el modo guiado.
- **Productos y motos:** solo se muestran los que recibió, con tarjetas hechas por la API.
- **Compatibilidad:** si el cliente dijo su moto y un repuesto mostrado no la tiene confirmada, la API agrega el aviso (`iaCompatibilidad`).
- **Fuera de tema:** se contesta una frase fija de la tienda (`iaFueraDeTema`), no lo que escriba la IA.
- **Enlaces y formato:** se borran.

Lo que esto **no** garantiza: la IA puede redactar mal un dato correcto (por ejemplo, resumir mal un plazo). Hay que probarla con preguntas reales antes de encenderla para clientes. Tampoco puede asegurar cuál es "el más barato" del catálogo, porque ve solo una parte: tiene la instrucción de no afirmarlo.

## Base de conocimiento

Colección `asistente_conocimiento`, un documento por producto visible, moto visible, pregunta frecuente, texto de cambios y garantía, y datos de la empresa. **No entran** clientes, pedidos, conversaciones, usuarios, productos ocultos ni datos internos. Precio y stock tampoco se guardan ahí, porque cambian.

Se actualiza sola cuando cambia el catálogo o el sitio, y escribe solo lo que cambió. Los vectores los genera Atlas (índice `asistente_vectorial`, `autoEmbed` con el modelo `voyage-4`), así que cambiar de proveedor de IA no obliga a rehacer nada.

## Proveedores

Precios en USD por millón de tokens, revisados el **26-dic-2026** en las páginas oficiales. Están en `FICHAS_IA` (`packages/shared/src/asistente-ia.ts`) y con ellos se calcula el gasto: si un proveedor los cambia, hay que actualizarlos ahí. Donde el precio varía según la hora o el servicio, se usa el más alto o uno conservador.

| Proveedor | Modelo | Entrada | Salida |
|---|---|---|---|
| Claude (Anthropic) | `claude-haiku-5-5` | 0,10 | 0,50 |
| | `claude-sonnet-5-6` | 2,00 | 10,00 |
| ChatGPT (OpenAI) | `gpt-6-luna` | 0,10 | 0,50 |
| Gemini (Google) | `gemini-3.1-flash-lite` | 0,25 | 1,50 |
| | `gemini-3.5-flash-lite` | 0,30 | 2,50 |
| DeepSeek | `deepseek-flash` | 0,30 | 1,20 |
| | `deepseek-v4-pro` | 1,32 | 3,96 |
| Llama 3.3 70B (vía OpenRouter) | `meta-llama/llama-3.3-70b-instruct` | 0,40 | 0,70 |

Fuentes: [Claude](https://platform.claude.com/docs/en/about-claude/pricing), [OpenAI](https://developers.openai.com/api/docs/pricing), [Gemini](https://ai.google.dev/gemini-api/docs/pricing), [DeepSeek](https://api-docs.deepseek.com/quick_start/pricing), [OpenRouter](https://openrouter.ai/meta-llama/llama-3.3-70b-instruct).

- **Gemini:** usar una cuenta con facturación. En el plan gratis, Google puede usar los mensajes para mejorar sus productos.
- **DeepSeek:** declara que guarda los datos en China.
- **Llama:** OpenRouter reparte los mensajes entre varios servicios. La API le pide solo los que no guardan los mensajes.

El gasto del panel es una estimación con estos precios. El monto real es el de la cuenta del proveedor. El tope se revisa antes de cada llamada, así que se puede pasar por las respuestas que ya iban en camino (fracciones de centavo de dólar con los modelos económicos).

## Seguridad

- El token se guarda cifrado (AES-256-GCM) y atado a su proveedor. La API devuelve solo los últimos 4 caracteres, y no aparece en los registros ni en el registro de cambios.
- Solo el dueño (`asistente.configurar`) ve y cambia esta pantalla. Cada cambio queda en el registro (`asistente.ia-editada`, `asistente.ia-token-guardado`, `asistente.ia-token-borrado`).
- Las direcciones de los proveedores son fijas en el código (`ia/proveedores.ts`).
- Los límites de mensajes por IP del asistente (`docs/CHATBOT.md`, sección 9) valen igual.

## Privacidad

- La tienda avisa en el chat que un proveedor externo recibe lo que se escribe y marca cada respuesta con "Respuesta redactada con IA".
- No se manda nombre, teléfono, IP ni número de conversación. El filtro reconoce RUT, correo, teléfono y tarjeta: un nombre o una dirección escritos en el texto sí pasarían.
- **Pendiente con el abogado:** sumar al proveedor elegido en la política de privacidad como encargado del tratamiento, con transferencia internacional.

## API

Todas en `/v1/admin/asistente/ia`, con `asistente.configurar`:

- `GET /`: configuración, tokens (últimos 4 caracteres), gasto, estado de la base de conocimiento y última falla.
- `PUT /`: `{ modo, proveedor, modelo, topeDiarioUsd, topeMensualUsd }`. Encender sin token responde 400.
- `PUT /token`: `{ proveedor, token }`. Sin `IA_CLAVE_CIFRADO` responde 409.
- `DELETE /token/:proveedor`: si era el que estaba en uso, vuelve al modo guiado.
- `POST /probar`: llamada mínima al proveedor, `{ ok, mensaje }`.

`POST /v1/asistente/mensajes` agrega `ia: true` cuando respondió la IA, y `GET /v1/sitio` trae `contenido.asistente.conIa`.

## Probar sin token

`IA_SIMULADA=true` en el `.env` local reemplaza al proveedor por respuestas de prueba. Sirve para ver las pantallas, no para medir calidad. En producción no tiene efecto.

## Qué está probado y qué no

- **Probado en local**, con proveedores falsos: `apps/api/tests/asistente/ia.test.ts` y `apps/web/tests/demo/panel-ia.mjs`.
- **Sin probar:** ningún proveedor real (falta un token) ni la búsqueda por significado (falta un Atlas). Van en staging, junto con las preguntas de `apps/api/tests/asistente/`.
