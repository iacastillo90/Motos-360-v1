# Estadísticas del panel (tarea 4.13)

Panel → **Estadísticas**, un ítem del menú con cinco páginas. Todas se ven por día (30 días), por semana (12, desde el lunes) o por mes (12), en hora de Chile, y se descargan a Excel con el mismo rango.

| Página | Qué muestra | De dónde sale |
|---|---|---|
| Visitas | En línea ahora, visitas de hoy, la semana y el mes, páginas más vistas | Medición de la tienda |
| Productos | Más vistos, más buscados (y lo que no se encontró), por los que más preguntan, agregados al carro, lo que le piden al asistente | Medición de la tienda y asistente |
| Ventas | Ventas pagadas, promedio por pedido y productos más vendidos | Pedidos |
| Asistente | Conversaciones iniciadas, listas para comprar, pasadas al vendedor y terminadas en compra | Asistente y pedidos |
| Zonas calientes | Clics y toques por parte de la página | Medición de la tienda |

Permiso `estadisticas.ver` (dueño y vendedor). **Los montos en pesos llegan solo al dueño**, también en el Excel: el vendedor recibe cantidades, la misma regla del Resumen (4.1).

## Qué significa cada número

- **Visita:** alguien que navega la tienda. Después de 30 minutos sin actividad, cuenta como otra. **En línea** es quien tuvo la tienda a la vista en los últimos 3 minutos.
- **Solo cuentan quienes aceptan el aviso de cookies**, así que las visitas, los productos vistos, las búsquedas y las zonas son menores que lo real. Las ventas y el asistente están completos.
- **El equipo no suma.** El navegador donde alguien entra al panel queda marcado (`motos360:equipo`) y la tienda deja de medirlo, también en Google Analytics, aunque después salga del panel. No se usa la IP: cambia sola, y en el local la comparten el equipo y los clientes. La marca es por navegador, así que cada persona del equipo tiene que entrar al panel una vez en su celular y en su computador. Lo que el equipo converse con el asistente o compre sí aparece.
- **Para probar la medición**, usa una ventana de incógnito o un navegador que nunca haya entrado al panel. Si uno quedó marcado por error, se desmarca borrando los datos del sitio.
- **Más preguntados:** cotizaciones por WhatsApp desde la tarjeta o la ficha del producto, más fichas abiertas mientras conversan con el asistente. El botón flotante de WhatsApp no es de ningún producto y no suma.
- **Ventas:** pedidos con el pago aprobado, sin anulados ni pagos devueltos, con el despacho cobrado y restando lo devuelto en parte. No incluye el local ni lo que se cierra por WhatsApp.
- **Terminaron en compra:** pedidos pagados en línea de alguien que había conversado con el asistente en la misma pestaña. El pedido guarda solo un sí o no (`conAsistente`), no qué conversación.
- **No hay historia anterior.** Se mide desde que esta versión está publicada. Las ventas sí muestran los pedidos ya guardados.

## Privacidad

- Sin aceptar el aviso no se manda ni se guarda nada en el navegador (la misma regla de `docs/ANALITICA.md`). Si después rechaza, se detiene y se borra el código de la visita.
- La base guarda **sumas por día** (`estadisticas_dia`: "el 26-dic la batería X se vio 14 veces"), no quién fue ni su recorrido, ni la IP. Se borran solas a los 25 meses.
- Para saber quién está en línea hay un código al azar por visita (`estadisticas_en_linea`), que se borra a los 30 minutos sin actividad.
- El número de un pedido no se guarda, y de una búsqueda se quitan correos, teléfonos, RUT y tarjetas.
- El aviso de cookies y la sección "Cookies y medición" de Privacidad nombran esta medición. El texto lo revisa el abogado (7.1).

## Diferencia con Google Analytics

Conviven. Google (7.3) sirve para saber de dónde llega la gente y medir campañas; el panel, para lo del día a día sin salir de la tienda. Los números no van a ser iguales: cada uno cuenta las visitas a su manera. Las búsquedas y el producto cotizado van solo al panel, nunca a Google.

## En el código

- Tienda: `apps/web/src/lib/medicion.ts` junta y manda a `POST /v1/medicion` cada 8 segundos, o al ocultar la página. Se conecta en `lib/analytics.ts`, junto a Google.
- **Zona nueva:** `data-zona="…"` en el bloque de la página y su nombre en `ZONAS_TIENDA` (`packages/shared/src/estadisticas.ts`). Un botón de WhatsApp de un producto necesita `data-producto` en su tarjeta.
- API: `apps/api/src/modules/estadisticas`. Los pasos del asistente se suman en `modules/asistente/conversaciones.ts` (`contarAvance`).
- La ruta es pública: tiene límite por IP y un tope de 3.000 valores distintos por tipo y día.
- Panel: `Estadisticas.tsx` y `Grafico.tsx`.
- Pruebas: `apps/api/tests/estadisticas.test.ts` y `apps/web/tests/demo/estadisticas.mjs`.

**Al publicar:** la API va antes que la tienda. Una API anterior rechaza los pedidos con `conAsistente`.
