# Motos 360 Importadora: sitio web unificado (v1 estática)

Prototipo completo de **Motos 360 Importadora**, armado sobre el **demo 3 (TodoMoto3)**, que es el que eligió el dueño. Suma lo mejor de los demos 1 y 2:

| Origen | Qué aporta |
|---|---|
| **Demo 3** (base) | Estética oscura con naranja neón, tipografía Barlow Condensed, **hero con video**, catálogo con sidebar de filtros, tarjetas con specs técnicas y testimonios |
| **Demo 1** | Barra de anuncio y barra de contacto, menú con submenús, buscador por moto (marca → modelo → año → pieza), franja de beneficios, marcas, bloque "¿tienes el repuesto en mano?", medios de pago en el footer y fotos del local |
| **Demo 2** | Cinta de categorías, categorías en bento, showroom de motos con ficha, ofertas de la semana con cuenta regresiva, cómo comprar, local con mapa, botón flotante de WhatsApp, datos de catálogo y compatibilidad, **panel administrativo completo** |
| **Nuevo** | Marca y logo Motos 360, página y sección **Mayoristas** con formulario, carrito compartido entre páginas (se guarda en el navegador), página 404 |

## Cómo ejecutar

```bash
npm install
npm run dev       # http://localhost:3000
npm run build     # genera dist/ (sitio estático)
npm run preview
```

> Sitio estático: no tiene backend. Los formularios muestran confirmación, pero no envían datos. El panel admin usa datos de prueba guardados en el navegador (`VITE_DATA_SERVICE=mock`).
> Al publicarlo, el hosting debe redirigir todas las rutas a `index.html` (SPA).

## Páginas

- `/`: Inicio (video, buscador por moto, beneficios, categorías, motos, más vendidos, ofertas, calidad, mayoristas, marcas, cómo comprar, testimonios, local)
- `/motos` y `/motos/:id`: showroom con filtros por tipo, marca y orden, más ficha técnica
- `/repuestos`, `/lubricantes`, `/accesorios` y sus subcategorías (ej. `/repuestos/frenos`), con el filtro `?moto=` que viene del buscador
- `/producto/:id`: ficha de producto destacado
- `/mayoristas`: programa mayorista y solicitud de lista de precios
- `/nosotros`, `/contacto`, `/login`, `/cuenta`
- `/admin`: panel (dashboard, inventario, productos, ventas/POS, clientes, campañas, configuración)
  - Demo: `admin@motos360.cl` (dueño) / `vendedor@motos360.cl` (vendedor)

## Marca

Los logos vectoriales están en `public/brand/`:

- `motos360-logo-dark.svg` / `-light.svg`: horizontal, para el header
- `motos360-emblema-dark.svg` / `-light.svg`: con el lema "Pasión que te mueve", para el footer y la página Nosotros
- `motos360-icono.svg`: icono o favicon "M360" (también en PNG de 32, 180 y 192 px)

**Colores:** naranja `#F05212`, naranja claro `#FF6A2B`, negro `#0A0A0C` / `#0F0F0F`, superficie `#140B06`, texto `#F4F4F6`, gris `#8A8AA3`.
**Tipografías:** Barlow Black Italic (logo), Barlow Condensed (títulos), Plus Jakarta Sans (texto) y JetBrains Mono (datos). Van incluidas en el proyecto con `@fontsource`.

## Datos por confirmar con el dueño

Todo está centralizado en `src/config/site.ts`, marcado con `CONFIRMAR`:

- WhatsApp, teléfono y correo (los números son los de los demos de Todo Moto)
- Dominio, Instagram y monto mínimo para envío gratis
- Precios y stock: son datos de demostración

## Estructura

```
src/
├── config/site.ts           # marca, contacto y helpers (WhatsApp, CLP)
├── data/                    # catálogo, motos y marcas/modelos (demo 2)
├── core/                    # modelos y estado compartido de carrito (demo 3)
├── ui/components/
│   ├── atoms/ molecules/ organisms/ templates/   # base del demo 3
│   └── home/                # secciones nuevas (TopBars, MotoFinder, HomeSections)
├── ui/pages/                # páginas públicas
└── admin/                   # panel administrativo (demo 2)
```
