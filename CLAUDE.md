# Reglas para agentes de IA (Claude Code y otros)

> **⚠️ Estás en `chore/deploy-hostinger`, el sitio que está publicado en Hostinger y vendiendo. Aquí NO se trabaja.**
> Cámbiate a la rama de trabajo antes de hacer cualquier cosa: `git fetch origin && git switch integracion`.
> Esta es una copia de referencia; la versión al día de estas reglas y de `docs/equipo/` está en `integracion`. Algunos enlaces (por ejemplo `docs/PLAN.md`) solo existen en `integracion`.

Este repo lo trabajan **dos personas, cada una con su propio agente de IA, en paralelo**:

| Frente | Persona | Qué lleva |
|---|---|---|
| **A** | Andres | Asistente de atención (chatbot), calidad y seguridad, infraestructura, despliegue y salida a producción, relación con el dueño |
| **B** | Felipe | Catálogo y datos (importación, compatibilidad repuesto-moto, inventario externo), panel de clientes, analítica, pruebas de Mercado Pago y, después, mayoristas en línea |

El detalle del reparto está en [`docs/equipo/REPARTO.md`](docs/equipo/REPARTO.md). **No trabajas solo**: el otro agente puede estar cambiando el repo en este mismo momento.

## Antes de escribir una sola línea

1. **Revisa en qué rama estás.** La rama de trabajo es **`integracion`**. Si estás en `main` (versión anterior, sitio estático) o en `chore/deploy-hostinger` (el sitio que está publicado y vendiendo), **no trabajes ahí**: `git fetch origin && git switch integracion`.
2. Actualízate: `git fetch origin && git switch integracion && git pull --ff-only`.
3. Lee, en este orden: [`docs/equipo/TABLERO.md`](docs/equipo/TABLERO.md) (quién trabaja en qué **ahora**), [`docs/equipo/REPARTO.md`](docs/equipo/REPARTO.md) (qué le toca a cada frente y qué archivos), [`docs/equipo/HOJA-DE-RUTA.md`](docs/equipo/HOJA-DE-RUTA.md) (todas las fases y su estado) y [`docs/equipo/NORMAS.md`](docs/equipo/NORMAS.md) (cómo se escribe, prueba y entrega el código). El contexto del negocio y la deuda técnica están en [`docs/equipo/CONTEXTO.md`](docs/equipo/CONTEXTO.md); el detalle y los criterios de aceptación de cada tarea, en [`docs/PLAN.md`](docs/PLAN.md).
4. Mira los PR abiertos (`gh pr list` o la pestaña Pull requests): un PR abierto es trabajo en curso aunque no esté en el tablero.
5. Si la tarea que te pidieron **no es de tu frente**, o choca con algo en curso del otro, **detente y avisa a tu persona** antes de seguir.

## Avisar antes de empezar (obligatorio)

Nadie empieza una tarea sin dejar el aviso en el repo:

1. Crea la rama de la tarea desde `integracion` actualizada (`feat/2.3-compatibilidad`, `fix/…`, `chore/…`, `docs/…`, `test/…`, `perf/…`).
2. Agrega tu fila en la sección "En curso" de `docs/equipo/TABLERO.md` (frente, tarea, rama, archivos o carpetas que vas a tocar, fecha) y **abre de inmediato un PR en borrador** hacia `integracion` con el título `[A] 2.3 …` o `[B] 2.3 …`. El PR en borrador es el aviso visible al instante; la fila del tablero entra a `integracion` con el PR.
3. Si vas a tocar una **zona compartida** (abajo), anúncialo también con un PR chico que solo cambia el tablero ("tablero: B toma packages/shared para 2.3"), que se integra apenas pasa el CI, antes de empezar el cambio.
4. Al terminar, el mismo PR mueve tu fila a "Terminado" y actualiza el estado de la tarea en `docs/PLAN.md` y en `docs/equipo/HOJA-DE-RUTA.md` (solo las filas de tu tarea).

## Zonas compartidas: de a uno

Estos archivos los toca **un frente a la vez**, con aviso previo en el tablero y en un PR chico que se integra antes de lo que depende de él:

- `packages/shared/**` (tipos, validación zod, permisos, estados de pedido)
- Modelos de MongoDB (`apps/api/src/modules/*/*.model.ts`) e índices
- `package.json`, `package-lock.json` (de cualquier workspace) y `.nvmrc`
- `apps/api/src/app.ts` (registro de rutas y middlewares), `apps/api/src/config/env.ts`, `.env.example`
- `apps/web/src/App.tsx` (rutas de la tienda) y `apps/web/src/admin/panel/PanelApp.tsx` (menú del panel)
- `.github/workflows/**`, `docker-compose.yml`, `scripts/**`, `apps/web/public/.htaccess`, `apps/web/nginx.conf`

En `docs/PLAN.md` y en la hoja de ruta, cada uno edita **solo las filas de sus tareas**.

## Reglas que no se rompen

1. **Nunca** hagas push, merge ni force-push a `main` ni a `chore/deploy-hostinger`. Solo con un "sí" explícito de Andres en el chat para esa acción puntual; una aprobación anterior no vale para la siguiente.
2. **No despliegues** en Hostinger ni ejecutes `scripts/deploy-hostinger.sh` (ni nada que publique) sin ese "sí".
3. Todo cambio va en una **rama nueva desde `integracion`** y entra por **Pull Request a `integracion`**. Nunca push directo a `integracion`.
4. **Secretos fuera del repo.** Mercado Pago, SMTP, JWT, MongoDB y SSH solo por variables de entorno. No leas, copies ni subas `.env` reales. Los ejemplos van en `.env.example`.
5. **Datos:** nada que pueda borrar o pisar datos (seed o migración contra una base real, `docker compose down -v`, borrar ramas) sin avisar y esperar confirmación. Las pruebas usan solo `MONGODB_URI_TEST`.
6. **Una tarea, una rama, un PR.** No mezcles tareas ni "aproveches" de arreglar cosas de la zona del otro frente: anótalo en el tablero (sección "Hallazgos para el otro frente").
7. **No integres tu propio PR sin el visto bueno de tu persona.** Si el PR toca una zona compartida o la zona del otro frente, además necesita la revisión del otro frente.
8. No hagas `git push --force` a ramas que no son tuyas, no reescribas historia publicada y no borres ramas del remoto.
9. Si algo es ambiguo o es una decisión de negocio, **pregunta a tu persona**; no supongas.

## Antes de pedir revisión

```bash
npm ci
docker compose up -d mongo      # las pruebas necesitan MongoDB
npm run lint && npm test && npm run build
```

Las tres tienen que pasar en local y el CI tiene que quedar en verde. Además: pruebas nuevas para lo que cambia, documentación al día, sin `TODO` sin registrar en el plan y, si cambia la interfaz, revisado a 375 px y en escritorio. El detalle está en [`docs/equipo/NORMAS.md`](docs/equipo/NORMAS.md).

## Idioma y estilo

- Documentación, commits, PR y textos de la interfaz en **español de Chile**. El código sigue el estilo que ya tiene el repo (nombres de dominio en español: `pedidos`, `catalogo`, `asistente`).
- Respuestas a tu persona: directas y concretas; di qué cambiaste, cómo se prueba y qué queda pendiente.
