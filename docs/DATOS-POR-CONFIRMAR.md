# Datos que tiene que confirmar el dueño

La demo ya funciona completa. Para pasar a producción, el dueño revisa cada punto y anota el dato real al lado. En el código, cada punto está marcado con `CONFIRMAR`.

## 1. Contacto y redes (Panel → Sitio → Contacto)
Por ahora estos datos son de la otra página del dueño.

| Dato | Valor en la demo | Dato real |
|---|---|---|
| WhatsApp | +56 9 3912 6349 | |
| Teléfono fijo | Sin teléfono fijo: solo los WhatsApp (23-dic-2026) | No aplica |
| Correo de ventas | ventas@motos360.cl | |
| Instagram | @motos360.cl | |
| Dominio | motos360.cl | |
| Horario | L-V 09:30 a 18:00 · Sáb 10:00 a 14:00 | Confirmado el 28-dic-2026 |

## 2. Condiciones comerciales (Panel → Sitio → Condiciones y Cifras)
| Dato | Valor en la demo | Dato real |
|---|---|---|
| Envío gratis desde | No se publica (antes $40.000) | |
| Plazo de despacho | No se publica: "Despacho a todo Chile: te cotizamos el envío" (antes 24 a 48 h) | |
| Regiones con despacho | 16 | |
| Garantía | Garantía legal de 6 meses (Ley 19.496) | |
| Cuotas sin interés | No se publica (antes 3) | |
| Repuestos en stock | +5.000 | |
| Años en el rubro | 20+ | |
| Plazo de respuesta a mayoristas | 24 h | |

## 3. Motos 0 km (panel `/admin`, o `apps/api/src/seed/datos/motos.json`)
Las fotos son reales. Los nombres, las descripciones, las fichas (potencia, peso, frenos) y los precios son de demostración. Para cada una de las 10 motos:
- modelo y año reales
- precio, o 0 para mostrar "Precio a consultar"
- potencia, peso y frenos
- fotos adicionales, si hay

## 4. Catálogo (panel `/admin`, o `apps/api/src/seed/datos/productos.json`)
Los nombres, las marcas y las descripciones de los 162 productos se escribieron según cada foto. Falta revisar:
- los precios y el stock reales (hoy son de demostración)
- las medidas de los neumáticos (no se leen en las fotos)
- la compatibilidad con motos de cada repuesto. Hoy está vacía, y por eso el filtro por moto no aparece en el catálogo. Se confirma en Panel → Productos → Motos compatibles, o por Excel (ver `PANEL.md`)

## 5. Contenido
- **Testimonios** (Panel → Sitio → Testimonios): hoy hay 3 de demostración. Se reemplazan por reseñas reales, con permiso de cada cliente.
- **Foto del local** de Lira 683 para la página Quiénes somos.
- **Logo y paleta de colores**: aprobados (logo del piloto y paleta A). Se cambian en `apps/web/src/config/marca.ts`, `public/brand/` y el bloque «COLORES DE MARCA» de `src/index.css`.
- **Video del inicio**: el dueño lo reemplaza en `public/video/hero.mp4`, con el mismo nombre.
