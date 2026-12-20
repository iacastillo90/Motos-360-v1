# Mayoristas y factura: modelos compartidos (tarea 3.7)

Decisión del dueño (20-dic-2026): los clientes normales compran sin cuenta; los mayoristas tendrán
cuenta en la Fase 8B. Por ahora solo existen los modelos en `packages/shared`, para que el checkout de
la Fase 3 no tenga que cambiarse después. No hay colección, rutas ni pantallas de mayoristas.

## Qué existe ya

| Archivo | Contenido |
|---|---|
| `packages/shared/src/rut.ts` | `rutValido`, `problemaRut` (mensaje en español), `normalizarRut` (`12345678-5`), `formatearRut` (`12.345.678-5`), `digitoVerificadorRut` y `rutSchema` (valida y entrega el RUT normalizado). Acepta con o sin puntos y guion, y K mayúscula o minúscula. Cuerpo de 7 u 8 dígitos. |
| `packages/shared/src/factura.ts` | `datosFacturaSchema` (RUT, razón social, giro, dirección, comuna y región, con los mismos largos que la dirección de despacho del pedido). Documento tributario: `TIPOS_DOCUMENTO_TRIBUTARIO` (boleta, factura, nota de crédito), `registroDocumentoSchema` (tipo, folio, fecha, PDF opcional y, solo en la nota de crédito, el documento que anula), la interfaz `DocumentoTributario` (agrega `registradoPor` y `registradoEn`, que pone la API) y `documentoEsperado()`. |
| `packages/shared/src/mayoristas.ts` | `clienteMayoristaSchema`: datos de factura + contacto, correo, teléfono, estado (`pendiente`, `aprobado`, `suspendido`) y condiciones (`reglaPrecio`: porcentaje de descuento sobre el precio normal o lista propia; `compraMinima` en pesos, 0 = sin mínimo; `formasPago`: Mercado Pago, transferencia o crédito, con `diasCredito` solo si hay crédito). Interfaz `ClienteMayorista` (id, fechas, quién lo aprobó) y `datosFacturaDeMayorista()`. |
| `apps/api/tests/shared-factura.test.ts` | Pruebas de los tres modelos. |

`rutValido` se movió de `pedidos.ts` a `rut.ts` (se sigue exportando con el mismo nombre). Ahora exige
que los puntos, si vienen, estén bien puestos (`12.345.678-5`), y ya no acepta guiones en cualquier lugar.

## Qué falta

- ~~**3.5A:**~~ hecho: `factura?: datosFacturaSchema` en `nuevoPedidoSchema` y en el modelo del pedido,
  `documentos` (boleta, factura y nota de crédito) en el pedido, subida del PDF (`/v1/documentos/<id>.pdf`),
  "Necesito factura" en el checkout y registro en el panel (ver `docs/PANEL.md`).
- **8B.1:** colección de mayoristas con índice único por RUT normalizado y por correo; aprobar una
  solicitud crea el mayorista. La solicitud pública (`mayoristaSchema` en `validacion.ts`) hoy solo revisa
  el formato del RUT, no su dígito verificador: conviene que use `rutSchema`.
- **8B.2:** ingreso con enlace mágico al correo del mayorista, con sesión separada del panel.
- **8B.3:** listas de precios propias (o la del sistema del local, 2.5) y el cálculo del precio según la regla.
- **8B.4:** checkout mayorista con factura obligatoria (`datosFacturaDeMayorista`), compra mínima y forma de pago.
- **Pendiente del dueño:** regla de precio, compra mínima, formas de pago y si compran solos o con un vendedor.

## Regla de privacidad de precios (8B.5)

Los precios y condiciones de los mayoristas (regla de precio, listas propias, compra mínima, forma de
pago) **nunca** se exponen en las rutas públicas de la API, en el prerender de la tienda ni en el MCP.
Solo los ven el propio mayorista con su sesión y el panel. Ningún tipo público (`Producto`,
`CatalogoPublico`, `PedidoPublico`, ...) debe llevar esos campos, y la 8B.5 lo verifica con pruebas en
cada canal.
