# Estudio de marca — Motos 360 Importadora (base heredada del demo 3)

**Proyecto:** E-commerce de repuestos, motos, accesorios, lubricantes y fluidos  
**Fecha:** 2026-11-01  
**Ubicación assets:** `public/assets/`

## 1. Posicionamiento
Marca técnica, cercana al taller y al piloto. Venta de repuestos y consumibles para motos con enfoque en calidad, compatibilidad y asesoría. Lenguaje directo, visual de taller moderno con estética oscura y acento naranja.

**Palabras guía:** Precisión · Confianza · Velocidad · Taller

## 2. Identidad visual base
- **Logo principal:** `public/assets/Logo_Blanco2.png`
  - Versión blanca sobre fondo oscuro. Usar en header, footer y hero.
  - Altura recomendada header: 36-48px.
  - Mantener padding mínimo 12px alrededor.
- **Tipografías**
  - Display / Títulos: `Barlow Condensed`, 600-900. Letra condensada, racing.
  - Cuerpo / UI: `Plus Jakarta Sans`, 400-700.
  - Mono / SKU, métricas: `ui-monospace` / `JetBrains Mono` fallback.
- **Estilo de imagen de producto**
  - Fondo neutro oscuro, iluminación lateral.
  - Tarjetas con borde sutil y glow naranja al hover.

## 3. Paleta de color
Centralizada en `src/styles/tokens.ts` y `src/index.css`.

```css
--color-primary: #f05212;          /* Naranja principal */
--color-primary-accent: #ff6900;   /* Naranja calado */
--color-dark-bg: #0f0f0f;
--color-dark-surface: #140b06;
--color-dark-card: #1d1d22;
--color-text-main: #ffffff;
--color-text-muted: #8a8aa3;
--color-success: #10b981;
--color-warning: #f59e0b;
--neon-glow: 0 0 20px rgba(240,82,18,0.6);
```

Uso:
- Primario para CTAs, iconos activos y líneas de acento.
- Fondo oscuro para contraste y foco en producto.
- Superficies `#140B06` para cards y modales.
- Texto muted para metadatos.

## 4. Componentes y patrones
- **Navbar:** logo a izquierda, navegación central, carrito a derecha. Sticky con blur.
- **Hero:** video/imagen de fondo + overlay oscuro 40-60%. CTA primario neon.
- **Catálogo:** grid 1-2-4 columnas. Filtro por categoría y búsqueda por modelo.
- **Card producto:** imagen grande, badges de categoría, precio, botón Añadir y Ficha.
- **Modales:** ficha técnica, compatibilidad, carrito drawer lateral.
- **Estado vacío:** icono + texto + botón reset.

## 5. Estructura de datos de catálogo
Assets organizados por carpeta:
- `Motos/` → motos completas
- `Repuestos/` → Focos Delanteros, Focos Traseros, Frenos, Neumaticos, Reloj Velocimetro
- `Motor/` → Baterias, Bujia, Cerchas de Partida, Empaquetaduras
- `Accesorios/` → Cascos, Maletas + varios
- `Lubricantes y Fluidos/` → aceites, fluidos
- `Logo_Blanco2.png`, `Hero.jpeg`

Cada categoría puede tener subcarpetas. El catálogo dinámico mapeará:
`categoría → subcategoría → imágenes[]` con slug url.

## 6. Centralización de parámetros
- Tokens en `src/styles/tokens.ts` y variables CSS en `src/index.css`.
- Cada vista puede tener CSS propio, pero hereda tokens.
- Futuro: crear `src/styles/design-tokens.css` con `:root` único.

## 7. Guías de uso
- No usar colores planos brillantes. Preferir gradientes oscuros + glow naranja.
- Títulos en mayúsculas, tracking amplio.
- Mantener 16px gutter lateral mínimo.
- Imágenes responsivas `object-cover` 16:9 para hero, 4:5 para cards.

## 8. Próximos pasos
1. Cambiar logo a `Logo_Blanco2.png` en Navbar y Footer.
2. Crear vista de catálogo con filtros por las 5 familias.
3. Generar cards dinámicas leyendo carpetas de assets.
4. Extraer CSS a tokens centralizados.
