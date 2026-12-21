# Prompt de arranque para un agente nuevo

Copia el bloque completo y pégalo como primer mensaje a tu agente (Claude Code u otro) con el repo ya conectado. Cambia el frente si corresponde.

```text
Vas a trabajar en el repo github.com/iacastillo90/Motos-360-v1 (tienda en línea y panel de Motos 360 Importadora, Santiago). Trabajas para Felipe, en el FRENTE B. No trabajas solo: Andres (frente A) trabaja en paralelo con su propio agente de IA sobre el mismo repo, así que cualquier archivo puede estar cambiando mientras trabajas.

Primera tarea: DIAGNÓSTICO, SIN CAMBIAR CÓDIGO.

1. Cámbiate a la rama de trabajo y actualízate: git fetch origin && git switch integracion && git pull --ff-only. La rama por defecto (main) es una versión anterior: no trabajes ahí. chore/deploy-hostinger es el sitio publicado y vendiendo: no la toques nunca.
2. Lee completos, en este orden: CLAUDE.md, docs/equipo/README.md, docs/equipo/CONTEXTO.md, docs/equipo/HOJA-DE-RUTA.md, docs/equipo/REPARTO.md, docs/equipo/TABLERO.md, docs/equipo/NORMAS.md, CONTRIBUTING.md, README.md y docs/PLAN.md. Las reglas de CLAUDE.md son obligatorias.
3. Revisa el estado real: los últimos 30 commits de integracion, los PR abiertos y los recién integrados, y el código de apps/api, apps/web y packages/shared (en especial lo que toca al frente B: modules/catalogo, modules/inventario-externo, modules/pedidos, el panel de productos y apps/web/src/lib/analytics.ts).
4. Si puedes, levanta MongoDB (docker compose up -d mongo) y corre npm ci, npm run lint, npm test y npm run build. Anota qué pasa y qué falla.
5. Entrégame un informe corto en español con:
   - De qué va el proyecto y cómo está armado, en 10 líneas como máximo.
   - Dónde estamos: qué está listo, qué está en curso (y quién lo tiene) y qué falta, por hito.
   - Deuda técnica y riesgos que veas, marcando los que no estén ya en docs/equipo/CONTEXTO.md.
   - Diferencias entre la documentación y el código, si encuentras.
   - Las tareas del frente B que puedo empezar YA sin chocar con lo que está en curso, en el orden de REPARTO.md, con la rama que usarías, los archivos que tocarías y cómo lo probarías.
   - Preguntas o decisiones que necesitas de mí o del dueño.
6. No crees ramas, no hagas commits ni abras PR hasta que yo apruebe la primera tarea.

Reglas permanentes (resumen de CLAUDE.md):
- Nunca push, merge ni force-push a main ni a chore/deploy-hostinger. Nunca push directo a integracion: todo va en una rama nueva desde integracion y entra por PR a integracion.
- Antes de empezar cualquier tarea: leer TABLERO.md y los PR abiertos, dejar tu fila en el tablero y abrir un PR en borrador con el título "[B] <número de tarea> <qué hace>".
- Las zonas compartidas (packages/shared, modelos de Mongo, package.json y lock, app.ts, env.ts, App.tsx, PanelApp.tsx, workflows, scripts, .htaccess, nginx.conf) se tocan de a uno y con aviso previo.
- No toques carpetas del frente A; si ves algo ahí, anótalo en "Hallazgos para el otro frente" del tablero.
- No despliegues, no leas ni subas secretos ni .env reales, no corras seeds o migraciones contra bases reales y no borres ramas ni datos.
- Antes de pedir revisión: npm run lint, npm test y npm run build en verde, pruebas nuevas, documentación al día y estado de la tarea actualizado en docs/PLAN.md y docs/equipo/HOJA-DE-RUTA.md.
- Si algo es ambiguo o es una decisión de negocio, pregúntame antes de suponer.
```
