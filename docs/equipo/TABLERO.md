# Tablero: quién trabaja en qué

> **Léelo antes de empezar cualquier tarea y actualízalo en el PR de la tarea.** Si vas a tocar una zona compartida (ver `CLAUDE.md`), avisa primero con un PR chico que solo cambia este archivo y se integra apenas pasa el CI.
>
> Además de este tablero, cada tarea en curso tiene un **PR en borrador** abierto hacia `integracion` con el título `[A] …` o `[B] …`. Si hay un PR abierto que no figura aquí, igual cuenta como trabajo en curso.

## En curso

| Frente | Tarea | Rama / PR | Archivos o carpetas que toca | Zona compartida tomada | Desde |
|---|---|---|---|---|---|
| A | 6.1 S1 hallazgos medios de seguridad de la API | rama de la tanda D | `apps/api/src/app.ts`, `config/env.ts`, `middlewares/`, `modules/auth`, `modules/fotos`, `modules/pedidos/pedidos.routes.ts`, `modules/agentes` | `app.ts`, `env.ts` | 21-dic |
| A | 6.2 S2 cabeceras de seguridad de la tienda | rama de la tanda D | `apps/web/public/.htaccess`, `apps/web/nginx.conf` | `.htaccess`, `nginx.conf` | 21-dic |
| A | 6.4 A7 accesibilidad del panel | rama de la tanda D | `apps/web/src/admin/panel/**` | `PanelApp.tsx` | 21-dic |
| A | 6.5 E pruebas de punta a punta con Playwright | rama de la tanda D | `e2e/`, `.github/workflows/` | workflows, posiblemente `package.json` | 21-dic |
| A | 1.9 reglas de trabajo en equipo | `claude/project-thread-zip258` | `CLAUDE.md`, `AGENTS.md`, `docs/equipo/`, `README.md`, `CONTRIBUTING.md` | — | 21-dic |

## Siguiente en la fila (anunciado, sin empezar)

| Frente | Tarea | Notas |
|---|---|---|
| A | 6.6 observabilidad, 8.3 respaldos, 8.5 despliegue con aprobación | Después de integrar la tanda en curso |
| B | B1 diagnóstico del repo, luego 3.1a y 2.2a | Ver `REPARTO.md` |

## Hallazgos para el otro frente

Algo que viste en la zona del otro y no corregiste (una línea cada uno: qué, dónde, por qué importa).

| Para | Hallazgo | Quién lo anotó | Fecha |
|---|---|---|---|
| | | | |

## Terminado (últimas 10)

| Frente | Tarea | PR | Fecha |
|---|---|---|---|
| A | 8.2 hosting de la API decidido (Hostinger Node.js) | #67 | 21-dic |
| A | 7.1 propuesta de despacho para el abogado | #66 | 20-dic |
| A | 6.3 T6 zod fuera del JS inicial (120 kB) | #65 | 20-dic |
| A | 6.1 I4 mapa solo con embeds de Google Maps | #64 | 20-dic |
| A | 6.3 T4 caché y T7 índices | #62 | 20-dic |
| A | 5.4 widget del asistente | #61 | 20-dic |
| A | 4.1 resumen del negocio y devoluciones | #60 | 20-dic |
| A | 5.5 asistente en el panel | #59 | 20-dic |
