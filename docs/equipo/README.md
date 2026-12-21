# Trabajo en equipo

> **⚠️ Estás en `chore/deploy-hostinger`, el sitio que está publicado en Hostinger y vendiendo. Aquí NO se trabaja.**
> Cámbiate a la rama de trabajo antes de hacer cualquier cosa: `git fetch origin && git switch integracion`.
> Esta es una copia de referencia; la versión al día de estas reglas y de `docs/equipo/` está en `integracion`. Algunos enlaces (por ejemplo `docs/PLAN.md`) solo existen en `integracion`.

Documentación para trabajar de a dos (Andres y Felipe), cada uno con su agente de IA, sobre el mismo repo.

| Archivo | Para qué |
|---|---|
| [`../../CLAUDE.md`](../../CLAUDE.md) | Reglas para los agentes. Claude Code lo lee solo al abrir el repo |
| [`CONTEXTO.md`](CONTEXTO.md) | De qué va el proyecto, arquitectura, ramas, decisiones del dueño, pendientes y deuda técnica |
| [`HOJA-DE-RUTA.md`](HOJA-DE-RUTA.md) | Todas las fases e hitos de principio a fin, con su estado, frente y qué choca con qué |
| [`REPARTO.md`](REPARTO.md) | Qué le toca a cada frente, en qué orden y con qué carpetas |
| [`TABLERO.md`](TABLERO.md) | Quién trabaja en qué **ahora**. Se lee antes de empezar y se actualiza en cada PR |
| [`NORMAS.md`](NORMAS.md) | Cómo se escribe, prueba, revisa y entrega el código |
| [`PROMPT-ARRANQUE.md`](PROMPT-ARRANQUE.md) | Primer mensaje para el agente de quien se suma al proyecto |
| [`../PLAN.md`](../PLAN.md) | Plan detallado con criterios de aceptación y PR de cada tarea |

## Para quien se suma (primer día)

1. Clonar y pasar a la rama de trabajo:
   ```bash
   git clone https://github.com/iacastillo90/Motos-360-v1.git
   cd Motos-360-v1
   git switch integracion          # main es la versión anterior; no se trabaja ahí
   nvm use                         # Node 22
   cp .env.example .env            # valores de ejemplo, solo para local
   docker compose up -d mongo
   npm ci
   npm run lint && npm test && npm run build
   ```
2. Levantar todo con `docker compose up --build -d` y mirar la tienda (<http://localhost:8080>) y el panel (`/admin`, con `ADMIN_EMAIL` y `ADMIN_PASSWORD` del `.env`).
3. Pasarle a tu agente el contenido de [`PROMPT-ARRANQUE.md`](PROMPT-ARRANQUE.md) para que haga un diagnóstico antes de tocar nada.
4. Elegir tu primera tarea en [`REPARTO.md`](REPARTO.md), avisar en el tablero y empezar.

## Ramas largas

- `integracion`: aquí se trabaja. Todo entra por PR.
- `main`: versión anterior (sitio estático). Solo recibe `integracion` en la salida a producción, con "sí" de Andres.
- `chore/deploy-hostinger`: el sitio publicado y vendiendo. No se toca.

Estos documentos también están copiados en `main` y en `chore/deploy-hostinger` para que cualquier agente que abra esas ramas sepa que tiene que cambiarse a `integracion`. **La versión al día es siempre la de `integracion`.**
