# Sitio legible para buscadores y agentes de IA

`npm run build` hace dos pasos: `vite build` y `node scripts/prerender.mjs`. El segundo dibuja cada
página pública en HTML, así los agentes que no ejecutan JavaScript leen el contenido.

## Qué se genera
| Archivo | Para qué |
|---|---|
| `dist/index.html`, `dist/_paginas/<ruta>.html` | Cada página ya dibujada, con título, descripción, canónica y JSON-LD (negocio, sitio, migas, producto o moto). El `.htaccess` las sirve en su URL limpia (`/contacto`, `/producto/<id>`). |
| `dist/_paginas/<ruta>.md` | La misma página en Markdown: `/contacto.md`, `/index.md`, o la URL normal con `Accept: text/markdown`. |
| `dist/404.html` + `404.php` | Las rutas que no existen responden 404 real. |
| `dist/spa.html` | La app sin dibujar, para `/admin` y las rutas antiguas `/catalog`. |
| `dist/sitemap.xml`, `dist/llms.txt` | Índices para buscadores y agentes (`robots.txt` declara el sitemap y las Content-Signal). |
| `dist/api/_catalogo.json` + `api/mcp.php` | Servidor MCP de solo lectura en `/api/mcp` (buscar productos, ficha, motos, contacto). Aplica al vuelo los cambios del panel. Ficha en `/.well-known/mcp/server-card.json`. |

En el navegador, un script en `index.html` registra las mismas herramientas con WebMCP
(`navigator.modelContext.registerTool`), que consultan `/api/mcp`, y el buscador por moto del inicio
está marcado como herramienta (`toolname`).

`/about`, `/contact`, `/terms` y `/privacy` redirigen a sus páginas en español: los revisores de
agentes buscan esas direcciones en el inicio, y el pie las usa.

## Cambios del panel
El prerender lee `cambios.json` de la carpeta privada (`MOTOS360_PRIVADO` o
`~/domains/motos360.cl/motos360-privado`). Lo que el dueño cambia en `/admin` se ve al tiro para
las personas y en el servidor MCP; en el HTML y Markdown para agentes aparece en el próximo build.

## Comprobar en el servidor
```bash
curl -sI https://motos360.cl/ | grep -i '^link'
curl -s -o /dev/null -w '%{http_code}\n' https://motos360.cl/no-existe        # 404
curl -s -H 'Accept: text/markdown' https://motos360.cl/contacto | head -5      # Markdown
curl -s https://motos360.cl/api/mcp -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | head -c 300
```
