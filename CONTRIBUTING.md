# Cómo trabajar en Motos 360

El plan de trabajo, con las tareas y su estado, está en **[docs/PLAN.md](docs/PLAN.md)**. Cada cambio corresponde a una tarea del plan.

Somos dos frentes trabajando en paralelo (Andres y Felipe, cada uno con su agente). Las reglas de coordinación están en **[CLAUDE.md](CLAUDE.md)** y en **[docs/equipo/](docs/equipo/README.md)**: antes de empezar una tarea, revisa el [tablero](docs/equipo/TABLERO.md) y deja tu aviso.

## Ramas y PR

- La rama base es **`integracion`**. Toda rama nueva sale de ahí y vuelve ahí.
- Nombres de rama según el tipo de cambio: `feat/`, `fix/`, `chore/`, `docs/`, `test/`, `perf/` (por ejemplo `feat/boleta-electronica`).
- **Un PR por tarea**, siempre hacia `integracion`, con la plantilla completa (número de tarea, qué cambia, cómo probarlo, pendiente).
- El CI corre en cada PR (lint, pruebas y build). No se integra un PR con el CI en rojo.

## Ramas protegidas

- **`main`** y **`chore/deploy-hostinger`**: nunca push, merge ni force-push sin un "sí" explícito del responsable para esa acción puntual.
- **`chore/deploy-hostinger` es el sitio estático que está en línea y vendiendo. No se toca.**

## Despliegues, secretos y datos

- No se despliega nada ni se ejecuta `scripts/deploy-hostinger.sh` sin un "sí" explícito.
- Los secretos van solo en variables de entorno. Nunca se suben al repo el `.env` ni claves de Mercado Pago, SMTP, JWT, MongoDB o SSH. Para valores de ejemplo está `.env.example`.
- Avisa y espera confirmación antes de cualquier acción que borre datos: `npm run seed` contra una base real, migraciones (`migrar-hostinger`), `docker compose down -v` o borrar ramas.

## Correr en local

Necesitas Node 22 (`nvm use` lee `.nvmrc`) y Docker para MongoDB.

```bash
docker compose up -d mongo   # solo la base
npm ci
npm run lint
npm test                     # necesita MongoDB; usa MONGODB_URI_TEST (por defecto motos360_test)
npm run build
```

Las pruebas borran su base de prueba al empezar: no apuntes `MONGODB_URI_TEST` a una base con datos reales. Más detalles (Docker completo, `npm run dev`, scripts) en el [README](README.md).

## Antes de pedir revisión ("lista")

- `npm run lint`, `npm test` y `npm run build` pasan.
- Hay pruebas nuevas o actualizadas para lo que cambia.
- La documentación está al día (README, `docs/` y el estado de la tarea en `docs/PLAN.md`).
- No quedan TODO sin registrar en el plan.
- Si cambia la interfaz, está probado en celular (375 px) y en escritorio.

## Trabajo con agentes en paralelo

- Máximo **4 agentes** a la vez.
- Cada agente trabaja en **una sola tarea**, en su propia rama y su propio `git worktree`.
- Solo corren en paralelo tareas que no tocan los mismos archivos. Los cambios a `packages/shared`, a los modelos de MongoDB o a `package.json` y `package-lock.json` van de a uno y antes de lo que dependa de ellos.
- Las auditorías (seguridad, rendimiento, accesibilidad) son **de solo lectura**: entregan hallazgos y las correcciones van después, como tareas aparte.
- Las reglas de esta guía valen igual para los agentes: no hacen push a ramas protegidas, no despliegan y no borran ramas ni datos.
- Los merges a `integracion` se hacen de a uno, corriendo lint, pruebas y build después de cada uno.
