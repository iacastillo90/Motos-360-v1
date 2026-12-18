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
npm test          # pruebas de la demo (tienda, panel y compra)
```

> Sitio estático: no tiene backend. Los formularios, la cuenta y los pedidos se guardan solo en el navegador. Lo que el dueño edita en el panel admin se ve en la tienda de ese mismo navegador. Qué está simulado y qué falta para la versión real: [docs/DEMO-FASES-5-A-7.md](docs/DEMO-FASES-5-A-7.md).
> Vercel y Netlify ya quedan configurados para que todas las rutas lleguen a `index.html` (`vercel.json`, `public/_redirects`).

## Páginas

- `/`: inicio en 9 secciones (hero con buscador por moto, beneficios, familias, ofertas, motos, mayoristas, por qué Motos 360, testimonios, local)
- `/motos` y `/motos/:id`: showroom con filtros por tipo y marca, ficha con galería, cotización por WhatsApp y reserva
- `/repuestos`, `/lubricantes`, `/accesorios` y sus subcategorías (ej. `/repuestos/baterias`), con el filtro `?moto=` del buscador
- `/producto/:id`: ficha de producto
- `/mayoristas`, `/nosotros`, `/contacto`, `/login`, `/cuenta`, `/checkout` (pago simulado con Webpay Plus, Mercado Pago o transferencia)
- `/terminos`, `/privacidad`, `/cambios-y-devoluciones`: borradores para revisión legal
- `/admin`: panel del dueño (inventario, productos con fotos y precios, ventas web y del local, clientes, campañas, configuración)

## Dónde se editan los datos

| Qué | Archivo |
|---|---|
| Contacto, dirección, horarios, redes, dominio | `src/config/site.ts` |
| Cifras comerciales (stock, despacho, garantía, años) y testimonios | `src/data/contenido.ts` |
| Motos 0 km (fichas, precios, fotos) | `src/data/motos-data.ts` (el formato de cada campo está explicado al inicio del archivo) |
| Catálogo de productos | `src/data/catalogo.json` (precio, descripción y foto también se editan en `/admin`, ver abajo) |
| Familias y subcategorías | `src/data/categorias.ts` (la tienda y el panel usan la misma lista) |
| Tarifas de despacho por región | `src/config/envios.ts` |
| Colores de marca | `src/index.css`, bloque «COLORES DE MARCA» (9 colores; el resto del sitio los toma de ahí) |
| Logo e íconos | `src/config/marca.ts` (rutas) y `public/brand/` (archivos) |

Lo que falta confirmar con el dueño está marcado con `CONFIRMAR` en el código y reunido en [docs/DATOS-POR-CONFIRMAR.md](docs/DATOS-POR-CONFIRMAR.md).

## Panel del dueño (/admin) en Hostinger

El dueño entra a `https://motos360.cl/admin` con una clave y puede cambiar, de lo que ya está publicado:
**precio, precio de oferta, descripción, foto principal y "ocultar del sitio"** (productos y motos).

Cómo funciona:

- `public/api/*.php` es una API pequeña en PHP (Hostinger la ejecuta; no hace falta Node). Requiere PHP 8.1 o más nuevo, con la extensión GD (viene activa en Hostinger).
- Los cambios y las fotos subidas se guardan en la carpeta **`motos360-privado/`, al lado de `public_html`** (no dentro). Así no se ven desde la web y **no se pierden al volver a publicar el sitio**.
- Solo se guarda lo que cambió. El resto sigue saliendo de `src/data/catalogo.json` y `src/data/motos-data.ts`.
- La tienda descarga `/api/cambios.php` al abrir. Si la API no responde (por ejemplo con `npm run dev`), muestra el catálogo del repo tal cual.
- La clave nunca está en el repo: el servidor guarda solo su *hash* en `motos360-privado/config.php`. Después de 5 intentos fallidos, la entrada se bloquea 15 minutos.

Instalación (una sola vez, después de subir el sitio):

1. En el Administrador de archivos de Hostinger, crea la carpeta `motos360-privado` al lado de `public_html`
   (normalmente `domains/motos360.cl/motos360-privado`).
2. Dentro, crea el archivo `codigo-instalacion.txt` y escribe un código cualquiera.
3. Abre `https://motos360.cl/api/instalar.php`, escribe ese código y la clave del panel (mínimo 10 caracteres).
4. Entra en `https://motos360.cl/admin`.

Para cambiar la clave, borra `motos360-privado/config.php` y repite los pasos 2 y 3.
**Al volver a publicar, reemplaza solo `public_html`. No borres `motos360-privado`.**

Probarlo en local, con el sitio compilado:

```bash
npm run build
mkdir -p /tmp/m360 && echo prueba > /tmp/m360/codigo-instalacion.txt
MOTOS360_PRIVADO=/tmp/m360 php -S 127.0.0.1:8090 -t dist
# luego abre http://127.0.0.1:8090/api/instalar.php y después http://127.0.0.1:8090/admin
```

(El servidor de `php -S` no aplica `.htaccess`. Para que `/admin` cargue directo, entra primero a `/` y navega desde ahí, o usa un router como el de Apache.)

## Componentes compartidos

`src/ui/components/atoms/`: `Button` (primary, secondary, ghost, whatsapp), `Price` (incluye "Precio a consultar"), `ProductImage` (marco único de fotos 1:1 y 4:3), `Badge` y `Logo`. Los encabezados de sección usan `SectionHeader` (`src/ui/components/home/shared.tsx`).

## Marca

Logo del piloto en `public/brand/`: `motos360-logo.webp` (horizontal, para el menú), `motos360-emblema-fondo-oscuro.webp` y `motos360-emblema-fondo-claro.webp` (ilustración sin fondo) y `motos360-icono.webp`. Favicons en `public/favicon.ico`, `public/favicon.svg` y `public/brand/` (16, 32, 48, 180, 192 y 512). Para cambiar el logo basta reemplazar esos archivos con el mismo nombre, o cambiar la ruta en `src/config/marca.ts`.
**Colores (paleta A):** naranja `#FF5A1F`, cian de detalle `#2DE2E6`, fondo `#0B0B12`, tarjeta `#1C1C28`, texto `#F3F1EC`, gris `#A3A6BC`.
**Tipografías:** Barlow Condensed (títulos), Plus Jakarta Sans (texto) y JetBrains Mono (datos), incluidas con `@fontsource`.
