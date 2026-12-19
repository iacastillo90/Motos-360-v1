# Motos 360 Importadora: tienda y API (MERN)

Sitio de **Motos 360 Importadora** (Lira 683, Santiago): motos 0 km, repuestos, lubricantes y accesorios, con venta al detalle y por mayor, y el panel del dueño en `/admin`.

Monorepo con npm workspaces:

| Carpeta | Qué es | Producción |
|---|---|---|
| `apps/web` | Tienda y panel `/admin` (React 19 + Vite + Tailwind) | `motos360.cl` |
| `apps/api` | API REST (Express 5 + MongoDB con Mongoose) | `api.motos360.cl` |
| `packages/shared` | Tipos y reglas de validación (zod) que usan las dos | (se incluye al compilar) |

La tienda no tiene datos fijos: el catálogo, las motos, las familias, lo que edita el dueño y los formularios pasan por la API.

## Probar todo en local con Docker

```bash
cp .env.example .env        # cambia JWT_SECRET (openssl rand -hex 32) y ADMIN_PASSWORD
docker compose up --build -d
```

- Tienda: <http://localhost:8080>
- Panel: <http://localhost:8080/admin> (correo y clave = `ADMIN_EMAIL` y `ADMIN_PASSWORD` del `.env`)
- API: <http://localhost:4000/v1> y <http://localhost:4000/salud>
- MongoDB: `mongodb://localhost:27017/motos360` (por ejemplo con MongoDB Compass)

La primera vez la API carga sola el catálogo inicial y crea el usuario del panel. `docker compose down` apaga todo; los datos quedan en el volumen `mongo-datos` (`docker compose down -v` los borra).

## Desarrollo sin Docker para la API y la tienda

```bash
npm install
docker compose up -d mongo   # solo la base
npm run dev                  # API en :4000 (tsx watch) y tienda en :3000 (Vite)
```

Scripts útiles (desde la raíz):

```bash
npm run lint                 # tipos de shared, api y web
npm test                     # pruebas de la API (vitest) y de la tienda contra la API real; necesitan MongoDB
npm run build                # compila api (apps/api/dist) y tienda (apps/web/dist)
npm run seed                 # carga o actualiza el catálogo inicial sin pisar lo editado en el panel
npm run crear-admin -w @motos360/api -- correo@dominio.cl "clave larga"
npm run migrar-hostinger -w @motos360/api -- --probar   # trae lo guardado en el panel PHP anterior
```

## API

Base: `https://api.motos360.cl/v1` (en local `http://localhost:4000/v1`). Todo lo que cambia datos exige el encabezado `X-Motos360: 1` y un origen de `CORS_ORIGINS`.

| Público | |
|---|---|
| `GET /v1/catalogo` | Familias, productos y motos visibles, en una llamada (lo usa la tienda al abrir) |
| `GET /v1/productos?familia=&subcategoria=&q=&oferta=1` · `GET /v1/productos/:id` | Productos |
| `GET /v1/motos` · `GET /v1/motos/:id` · `GET /v1/familias` | Motos y familias |
| `GET /v1/fotos/:nombre` | Fotos subidas desde el panel (guardadas en MongoDB) |
| `POST /v1/solicitudes/contacto` · `/mayorista` · `/reserva-moto` · `/newsletter` | Formularios del sitio; responden con un número (K-, C-, R-) |

| Panel (cookie de sesión HttpOnly) | |
|---|---|
| `GET /v1/auth/sesion` · `POST /v1/auth/login` · `POST /v1/auth/logout` | Sesión con correo y clave (bloqueo tras 5 intentos) |
| `GET /v1/admin/items` | Todo el catálogo, con ocultos y valores originales |
| `PUT /v1/admin/items/:tipo/:id` | Edición: nombre, precio, oferta, descripción, foto, oculto (lo que no viene vuelve al original) |
| `POST /v1/admin/items/:tipo/:id/restaurar` | Vuelve al original |
| `POST /v1/admin/fotos` | Sube una foto (JPG, PNG o WEBP, máx. 5 MB); la guarda en 1200 y 480 px |
| `GET /v1/admin/solicitudes` · `PATCH /v1/admin/solicitudes/:id` | Solicitudes recibidas y su estado |

Estructura de `apps/api/src`: `config/` (variables de entorno validadas), `db/`, `middlewares/` (errores, validación, CSRF, límites), `modules/` (un módulo por tema: `catalogo`, `auth`, `admin`, `fotos`, `solicitudes`, cada uno con su modelo, servicio y rutas), `seed/` (datos iniciales y migración) y `scripts/`.

## Publicar

Paso a paso en **[docs/DESPLIEGUE.md](docs/DESPLIEGUE.md)**: MongoDB Atlas (São Paulo), la API como app Node.js en `api.motos360.cl`, la migración de lo que el dueño ya guardó y la tienda en `motos360.cl`.

Para subir la tienda por SSH (`scripts/deploy-hostinger.sh`) hace falta una clave SSH en hPanel:

```bash
ssh-keygen -t ed25519 -C "deploy motos360"   # la clave queda en ~/.ssh/id_ed25519
cat ~/.ssh/id_ed25519.pub                     # pega esta línea en hPanel → SSH Access → SSH keys
ssh -p 65002 u126572341@br-asc-web806.main-hosting.eu   # prueba
```

Al conectar la primera vez, acepta solo si la huella coincide con la de hPanel (ED25519 `SHA256:JSaEl9BMMuUQCNNolRNM+gxzTuHcSpQQUAnwpPIFkHk`). Nunca subas la clave privada ni contraseñas al repo.

## Páginas de la tienda

- `/`: inicio (hero con buscador por moto, beneficios, familias, ofertas, motos, mayoristas, testimonios, local)
- `/motos` y `/motos/:id`: showroom con filtros, ficha, cotización por WhatsApp y reserva (queda en la API)
- `/repuestos`, `/lubricantes`, `/accesorios` y sus subcategorías, con el filtro `?moto=` del buscador
- `/producto/:id`: ficha de producto, se cotiza por WhatsApp
- `/mayoristas`, `/nosotros`, `/contacto` (los formularios guardan en la API)
- `/terminos`, `/privacidad`, `/cambios-y-devoluciones`: borradores para revisión legal
- `/admin`: panel del dueño (productos y motos, solicitudes)

## Dónde se editan los datos

| Qué | Dónde |
|---|---|
| Precio, oferta, título, descripción, foto y visibilidad de cada producto o moto | Panel `/admin` |
| Catálogo inicial (productos, motos, familias) | `apps/api/src/seed/datos/*.json` y luego `npm run seed` |
| Contacto, dirección, horarios, redes | `apps/web/src/config/site.ts` |
| Cifras comerciales y testimonios | `apps/web/src/data/contenido.ts` |
| Marcas y modelos del buscador por moto | `apps/web/src/data/marcas-modelos.ts` |
| Colores de marca | `apps/web/src/index.css`, bloque «COLORES DE MARCA» |
| Logo e íconos | `apps/web/src/config/marca.ts` y `apps/web/public/brand/` |

Lo que falta confirmar con el dueño está marcado con `CONFIRMAR` y reunido en [docs/DATOS-POR-CONFIRMAR.md](docs/DATOS-POR-CONFIRMAR.md).

## Componentes compartidos

`apps/web/src/ui/components/atoms/`: `Button` (primary, secondary, ghost, whatsapp), `Price` (incluye "Precio a consultar"), `ProductImage` (marco único de fotos 1:1 y 4:3), `Badge` y `Logo`. Los encabezados de sección usan `SectionHeader` (`apps/web/src/ui/components/home/shared.tsx`).

## Marca

Logo en `apps/web/public/brand/`: `motos360-logo.webp` (horizontal, para el menú), `motos360-emblema-fondo-oscuro.webp` y `motos360-emblema-fondo-claro.webp` (ilustración sin fondo) y `motos360-icono.webp`. Favicons en `apps/web/public/favicon.ico`, `apps/web/public/favicon.svg` y `apps/web/public/brand/` (16, 32, 48, 180, 192 y 512). Para cambiar el logo basta reemplazar esos archivos con el mismo nombre, o cambiar la ruta en `apps/web/src/config/marca.ts`.
**Colores (paleta A):** naranja `#FF5A1F`, cian de detalle `#2DE2E6`, fondo `#0B0B12`, tarjeta `#1C1C28`, texto `#F3F1EC`, gris `#A3A6BC`.
**Tipografías:** Barlow Condensed (títulos), Plus Jakarta Sans (texto) y JetBrains Mono (datos), incluidas con `@fontsource`.
