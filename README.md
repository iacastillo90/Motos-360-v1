# Motos 360 Importadora: sitio web

Sitio de **Motos 360 Importadora** (Lira 683, Santiago): motos 0 km, repuestos, lubricantes y accesorios, con venta al detalle y por mayor.

Versión unificada a partir de los prototipos del equipo.

## Cómo ejecutar

```bash
npm install
npm run dev       # http://localhost:3000
npm run lint      # revisión de tipos
npm run build     # genera dist/ (sitio estático)
npm run preview
```

> Sitio estático: no tiene backend. Los formularios, la cuenta y los pedidos se guardan solo en el navegador. El panel admin usa datos de prueba (`VITE_DATA_SERVICE=mock`).
> Al publicarlo, el hosting debe redirigir todas las rutas a `index.html` (SPA).

## Páginas

- `/`: inicio en 9 secciones (hero con buscador por moto, beneficios, familias, ofertas, motos, mayoristas, por qué Motos 360, testimonios, local)
- `/motos` y `/motos/:id`: showroom con filtros por tipo y marca, ficha con galería, cotización por WhatsApp y reserva
- `/repuestos`, `/lubricantes`, `/accesorios` y sus subcategorías (ej. `/repuestos/baterias`), con el filtro `?moto=` del buscador
- `/producto/:id`: ficha de producto
- `/mayoristas`, `/nosotros`, `/contacto`, `/login`, `/cuenta`, `/checkout`
- `/admin`: panel de demostración (dashboard, inventario, productos, ventas, clientes, campañas, configuración)

## Dónde se editan los datos

| Qué | Archivo |
|---|---|
| Contacto, dirección, horarios, redes, dominio | `src/config/site.ts` |
| Cifras comerciales (stock, despacho, garantía, años) y testimonios | `src/data/contenido.ts` |
| Motos 0 km (fichas, precios, fotos) | `src/data/motos-data.ts` (el formato de cada campo está explicado al inicio del archivo) |
| Catálogo de productos | `src/data/catalogo.json` |
| Familias y subcategorías | `src/data/categorias.ts` |
| Colores de marca | `src/index.css`, bloque «COLORES DE MARCA» (7 colores; el resto del sitio los toma de ahí) |
| Logo e íconos | `public/brand/` (mismos nombres de archivo) y `src/ui/components/atoms/Logo.tsx` |

Lo que falta confirmar con el dueño está marcado con `CONFIRMAR` en el código y reunido en [docs/DATOS-POR-CONFIRMAR.md](docs/DATOS-POR-CONFIRMAR.md).

## Componentes compartidos

`src/ui/components/atoms/`: `Button` (primary, secondary, ghost, whatsapp), `Price` (incluye "Precio a consultar"), `ProductImage` (marco único de fotos 1:1 y 4:3), `Badge` y `Logo`. Los encabezados de sección usan `SectionHeader` (`src/ui/components/home/shared.tsx`).

## Marca

Logos vectoriales en `public/brand/` (`motos360-logo-*`, `motos360-emblema-*`, `motos360-icono*`).
**Colores:** naranja `#F05212`, naranja claro `#FF6A2B`, negro `#0F0F0F`, superficie `#140B06`, texto `#F4F4F6`, gris `#8A8AA3`.
**Tipografías:** Barlow Condensed (títulos), Plus Jakarta Sans (texto) y JetBrains Mono (datos), incluidas con `@fontsource`.
