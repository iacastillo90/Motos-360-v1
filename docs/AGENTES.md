# Sitio legible para buscadores y agentes de IA

La tienda es una app de React que lee sus datos de la API. Para que buscadores y agentes que no
ejecutan JavaScript lean el contenido, `npm run build -w @motos360/web` hace dos pasos:
`vite build` y `node scripts/prerender.mjs`, que dibuja cada página pública en HTML **con los datos
que entrega la API en ese momento** (`GET /v1/sitio` y `GET /v1/catalogo`).

## Qué se genera (en `apps/web/dist/`)
| Archivo | Para qué |
|---|---|
| `index.html`, `_paginas/<ruta>.html` | Cada página ya dibujada, con título, descripción, canónica y JSON-LD (negocio, sitio, migas, producto o moto). El `.htaccess` las sirve en su URL limpia (`/contacto`, `/producto/<id>`). |
| `_paginas/<ruta>.md` | La misma página en Markdown: `/contacto.md`, `/index.md`, o la URL normal con `Accept: text/markdown`. |
| `404.html` + `404.php` | Las rutas que no existen responden 404 real. |
| `ficha.php` | Productos y motos creados en el panel después de publicar: responde 200 con su título, descripción, foto y canonical, preguntándole a la API. |
| `spa.html` | La app sin dibujar, para `/admin` y las rutas antiguas `/catalog`. |
| `sitemap.xml`, `llms.txt` | Índices para buscadores y agentes (`robots.txt` declara el sitemap y las Content-Signal). |
| `.well-known/mcp/server-card.json` | Ficha del servidor MCP, que vive en la API (`https://api.motos360.cl/mcp`). |

En el navegador, la página dibujada queda a la vista mientras llegan los datos de la API y después
React la reemplaza por la versión interactiva. Un script en `index.html` registra las herramientas
WebMCP apenas carga la página, sin esperar a la app, en `navigator.modelContext` y en
`document.modelContext` a la vez; cada herramienta consulta el servidor MCP de la API (la dirección
la escribe el build en `<meta name="motos360:api">`). El buscador por moto del inicio está marcado
como herramienta (`toolname`).

`/about`, `/contact`, `/terms` y `/privacy` redirigen (301 en `.htaccess` y `nginx.conf`) a
`/nosotros`, `/contacto`, `/terminos` y `/privacidad`, y el pie enlaza términos y privacidad con
`rel="terms-of-service"` y `rel="privacy-policy"`.

## Servidor MCP (en la API)
`POST https://api.motos360.cl/mcp` (JSON-RPC 2.0, Streamable HTTP, sin sesión), de solo lectura y
abierto a cualquier origen. Herramientas: `buscar_productos`, `ver_producto`, `listar_motos` y
`datos_contacto`. Lee directo de MongoDB: lo que el dueño cambia u oculta en el panel se ve al tiro.
La dirección anterior `motos360.cl/api/mcp` redirige ahí (308, conserva el POST).

## Cuándo se actualiza cada cosa
| Cambio en el panel | Personas | Servidor MCP y WebMCP | HTML, Markdown, sitemap y llms.txt |
|---|---|---|---|
| Precio, foto, ficha, ocultar, borrar, crear, contenido del sitio | Al tiro | Al tiro | En el próximo build y publicación de la tienda |

Por eso conviene volver a publicar la tienda (`scripts/deploy-hostinger.sh`) después de cambios
grandes en el catálogo, por ejemplo una tanda de productos nuevos.

Mientras tanto, la ficha de un producto o una moto nueva abre igual desde su enlace directo, con su título
y su foto en la vista previa de WhatsApp (`ficha.php`). Lo que sí espera a la publicación es el texto completo
para buscadores, el Markdown, el sitemap y las páginas de familias o subcategorías nuevas, que hasta
entonces responden 404 al abrirlas con su enlace directo.

## Variables del build
| Variable | Para qué |
|---|---|
| `VITE_API_URL` | La dirección pública de la API (queda en el sitio y en los enlaces del MCP) |
| `PRERENDER_API_URL` | Opcional: desde dónde leer la API durante el build, si no es la pública |
| `PRERENDER_REQUERIDO=1` | Falla si la API no responde (el script de publicación lo activa). Sin esta variable el build avisa y deja la app sin dibujar, que sirve para Docker y desarrollo. |

## Comprobar en el servidor
```bash
curl -sI https://motos360.cl/ | grep -i '^link'
curl -s -o /dev/null -w '%{http_code}\n' https://motos360.cl/no-existe        # 404
curl -s -H 'Accept: text/markdown' https://motos360.cl/contacto | head -5      # Markdown
curl -s https://api.motos360.cl/mcp -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | head -c 300
```

## Pruebas
- `apps/api/tests/mcp.test.ts`: el servidor MCP (protocolo, herramientas, cambios del panel, CORS).
- `apps/web/tests/prerender.mjs`: compila la tienda contra la API real y revisa páginas, sitemap, llms.txt, ficha y `.htaccess`.
- `apps/web/tests/demo/webmcp.mjs`: herramientas WebMCP en el navegador.
