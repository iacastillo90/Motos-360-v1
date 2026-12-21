# Normas de trabajo

> Valen igual para personas y agentes. Complementan `CLAUDE.md` (reglas que no se rompen) y `CONTRIBUTING.md` (cómo correr el proyecto).

## 1. Flujo de una tarea

1. Elegir una tarea de **tu frente** en [`REPARTO.md`](REPARTO.md) que no choque con nada de [`TABLERO.md`](TABLERO.md).
2. `git fetch origin && git switch integracion && git pull --ff-only`, y crear la rama: `feat/2.2a-exportar-catalogo`.
3. Avisar: fila en el tablero + PR en borrador `[B] 2.2a Exportar catálogo` hacia `integracion`.
4. Leer el código que vas a tocar **antes** de cambiarlo, y la tarea completa en `docs/PLAN.md` (criterios de aceptación).
5. Escribir las pruebas junto con el cambio (o antes).
6. Commits chicos y con sentido. Subir la rama seguido (`git push -u origin <rama>`): así el otro frente ve el avance.
7. Poner la rama al día con `integracion` al menos una vez al día y antes de pedir revisión.
8. Correr `npm run lint && npm test && npm run build`, completar la plantilla del PR, sacarlo de borrador y pedir revisión.
9. Al integrar: actualizar el tablero, la hoja de ruta y `docs/PLAN.md` (solo tus filas).

## 2. Tamaño de los cambios

- Un PR = una tarea o un problema chico de la hoja de ruta (2.2a, 2.2b…). Si un PR pasa de ~400 líneas cambiadas sin contar pruebas ni datos, probablemente son dos.
- Cambios de contrato (`packages/shared`, modelos, estados) en un PR propio, que se integra antes de la lógica que lo usa.
- Nada de refactors "de pasada" en archivos ajenos a la tarea. Si ves algo, anótalo en el tablero.

## 3. Código limpio

- **TypeScript estricto.** Sin `any` (usa `unknown` y valida), sin `// @ts-ignore`, sin `eslint-disable` salvo con un comentario que diga por qué.
- **Validación en el borde:** toda entrada de la API pasa por un esquema zod `.strict()`, idealmente en `packages/shared` para que la tienda use el mismo. Nunca operadores `$` de MongoDB desde la entrada del usuario.
- **Estructura de un módulo de la API:** `*.routes.ts` (HTTP, validación, permisos), `*.service.ts` (reglas del negocio), `*.model.ts` (Mongoose). La lógica no va en las rutas.
- **Permisos:** siempre desde la lista única `packages/shared/src/permisos.ts`. Nada de comparar roles a mano.
- **Errores:** usar los errores de `apps/api/src/lib/errores.ts`. Un 500 nunca devuelve detalles internos. Toda promesa tiene su `await` o su `.catch`.
- **Sin datos fijos en el código:** textos del negocio, teléfonos, WhatsApp, condiciones y precios vienen del contenido del sitio o del catálogo (la API), no escritos en componentes.
- **Nombres en español** como el resto del dominio (`pedido`, `catalogo`, `compatibilidad`), claros y sin abreviaturas raras. Funciones cortas que hacen una cosa.
- **Comentarios** para explicar el *por qué*, no el *qué*. Sin código comentado.
- **Dependencias:** solo si ahorran trabajo real y están mantenidas. Una dependencia nueva es zona compartida (`package.json` y lock): avisa, explica en el PR por qué y revisa su peso si va a la tienda.
- **Rendimiento de la tienda:** el CI falla si una ruta pública pasa de 150 kB gzip de JS inicial. Lo pesado se carga con `import()` dinámico (como el widget del asistente).
- **Accesibilidad:** etiquetas en formularios, foco visible, todo usable con teclado, textos alternativos, contraste AA.

## 4. Pruebas

- Todo comportamiento nuevo o corregido lleva pruebas. Un bug corregido lleva la prueba que lo habría detectado.
- API: vitest en `apps/api/tests`, contra MongoDB real de prueba (`MONGODB_URI_TEST`, por defecto `motos360_test`). Usa los ayudantes de `tests/ayuda.ts` y `tests/preparar.ts`.
- Tienda: pruebas en `apps/web/tests` contra la API real. Punta a punta: Playwright (`e2e/`, tarea 6.5).
- Probar también los casos malos: entrada inválida, sin permiso (403), sin sesión (401), recurso que no existe (404), límites.
- Mercado Pago y correo siempre simulados en pruebas (pasarela simulada, cartero falso). Nunca credenciales reales en pruebas.
- **Nunca** se salta, desactiva ni borra una prueba para que el CI pase. Si una prueba está mal, se corrige y se explica en el PR.
- Las pruebas borran su base al empezar: jamás apuntes `MONGODB_URI_TEST` a una base con datos reales.

## 5. Commits

- En español, en imperativo o descriptivo, con el ámbito: `feat(catalogo): exportar a CSV`, `fix(panel): …`, `test(pedidos): …`, `docs(equipo): …`.
- Un commit por paso lógico. Sin archivos generados (`dist/`), sin `.env`, sin datos personales.
- Los commits hechos por un agente llevan la línea `Co-Authored-By` del agente.

## 6. Pull Requests

- Hacia `integracion`, título `[A]` o `[B]` + número de tarea + qué hace.
- Plantilla completa (`.github/pull_request_template.md`): tarea, qué cambia, cómo probarlo paso a paso, pendiente y la lista de "lista".
- Capturas a 375 px y escritorio si cambia la interfaz.
- El CI en verde es obligatorio. Se integra de a uno.
- Revisión: la persona del frente revisa siempre lo de su agente. Lo que toca zona compartida o la carpeta del otro frente lo aprueba también el otro frente.

## 7. Revisar un PR (checklist corta)

- ¿Hace lo que dice la tarea y nada más?
- ¿Hay pruebas que fallarían sin el cambio?
- ¿Valida la entrada, revisa permisos y no filtra datos internos ni privados (precios mayoristas, tokens, datos personales)?
- ¿Respeta las zonas del otro frente y la regla de "de a uno" en las compartidas?
- ¿La documentación y el estado en el plan quedaron al día?

## 8. Seguridad y datos personales

- Secretos solo por variables de entorno; ejemplos en `.env.example`.
- No escribir en logs tokens (`?t=`), claves, ni datos personales completos.
- Datos personales de clientes (Ley 19.628 y Ley 21.719): solo lo necesario, nunca en pruebas, fixtures ni capturas.
- Fotos: validar tipo real y tamaño. Nada de ejecutar archivos subidos.

## 9. Documentación

- Si cambia cómo se usa algo, se actualiza el doc correspondiente en el mismo PR (`README.md`, `docs/…`).
- Decisiones del dueño: en `docs/equipo/CONTEXTO.md` → "Decisiones vigentes", con fecha.
- Deuda técnica nueva: en `docs/equipo/CONTEXTO.md` → "Deuda técnica" y, si es tarea, en el plan.

## 10. Al cerrar una sesión de trabajo

El agente deja a su persona un resumen corto: **hecho** (con enlaces a los PR), **en curso**, **bloqueos y decisiones** que necesita, y **riesgos nuevos**. Si quedó trabajo a medias, la rama queda subida y el tablero lo dice.
