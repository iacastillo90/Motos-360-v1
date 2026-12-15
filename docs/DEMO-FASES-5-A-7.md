# Demo de las fases 5 a 7

La demo funciona completa sin backend: todo se guarda en el navegador de quien la usa.
Este documento dice qué está simulado y qué hace falta para la versión real.

## Panel del dueño (`/admin`)

Para entrar en la demo, usa el botón de acceso rápido **Administrador** en `/admin/login`.

| Qué puede hacer el dueño | Dónde | Se ve en la tienda |
|---|---|---|
| Cambiar nombre, precio, precio de oferta, unidades y descripción | Productos → editar | Sí, al guardar |
| Subir, quitar y elegir la foto principal | Productos → editar → Galería | Sí |
| Crear un producto o una moto nueva | Productos → Nuevo producto | Sí, si queda Publicado |
| Ocultar un producto sin borrarlo | Editar → Estado: Borrador o Archivado | Deja de verse |
| Borrar un producto | Productos → papelera | Deja de verse |
| Ajustar stock con motivo (entrada, merma) | Inventario → ajuste rápido | Sí |
| Ver los pedidos web y cambiar su estado | Ventas | El cliente lo ve en Mis pedidos |

El botón **Ver en la tienda** del editor abre la ficha del producto en otra pestaña.
**Configuración → Reiniciar datos demo** vuelve al catálogo original.

Cómo funciona: el panel guarda el inventario en `localStorage` y la tienda lo combina con el catálogo
del repo (`src/data/inventario-admin.ts`). Si el panel nunca se abrió, la tienda muestra el catálogo del repo.

## Fase 5: datos y stock

| Simulado en la demo | Para la versión real |
|---|---|
| Inventario en el navegador | Base de datos (Supabase): tabla de productos, fotos en Storage |
| Stock que baja con cada pedido web | El mismo descuento, hecho en el servidor al confirmar el pago |
| Cotizaciones y reservas guardadas en Mi cuenta | Envío a correo o CRM del dueño |

El panel ya tiene un `SupabaseDataService` de partida (`src/admin/services`), que se activa con `VITE_DATA_SERVICE=supabase`.

## Fase 6: pagos, correos, estados y despacho

| Simulado en la demo | Para la versión real |
|---|---|
| Pasarela Webpay Plus o Mercado Pago (pantalla de espera, sin cobro) | Integración con Transbank o Mercado Pago desde el servidor |
| Vista previa del correo de confirmación | Envío real con Resend, SendGrid o similar |
| Estados: esperando pago, pagado, despachado, entregado, anulado | Los mismos estados, con aviso por correo en cada cambio |
| Tarifa de despacho por región (`src/config/envios.ts`) | Tarifas del courier o tabla confirmada por el dueño |

## Fase 7: salida a producción

| Listo en la demo | Falta para producción |
|---|---|
| Términos, privacidad y cambios y devoluciones (borradores) | Razón social, RUT y revisión legal |
| Punto único de analítica sin envío (`src/lib/analytics.ts`) | Conectar GA4 o Plausible, con aviso de cookies |
| Pruebas automáticas: `npm test` | Correrlas en cada cambio (GitHub Actions) |
| Configuración para Vercel y Netlify | Dominio propio y correo del dominio |

## Pruebas

`npm test` monta la tienda en un navegador simulado y recorre:

- **recorridos:** menú, catálogo, fichas, carrito y enlaces sin 404
- **sin-precio:** motos con precio a consultar
- **seo:** título y descripción de cada página
- **panel:** editar, crear, ocultar y borrar en el panel, y verlo en la tienda
- **compra:** compra con despacho y pago simulado, venta en el panel, stock, estados y páginas legales
