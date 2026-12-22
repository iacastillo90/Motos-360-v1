# Tablero: quién trabaja en qué

> **Léelo antes de empezar cualquier tarea y actualízalo en el PR de la tarea.** Si vas a tocar una zona compartida (ver `CLAUDE.md`), avisa primero con un PR chico que solo cambia este archivo y se integra apenas pasa el CI.
>
> Además de este tablero, cada tarea en curso tiene un **PR en borrador** abierto hacia `integracion` con el título `[A] …` o `[B] …`. Si hay un PR abierto que no figura aquí, igual cuenta como trabajo en curso.

## En curso

| Frente | Tarea | Rama / PR | Archivos o carpetas que toca | Zona compartida tomada | Desde |
|---|---|---|---|---|---|
| A | 1.9 reglas de trabajo en equipo | `claude/project-thread-zip258` | `CLAUDE.md`, `AGENTS.md`, `docs/equipo/`, `README.md`, `CONTRIBUTING.md` | — | 21-dic |

## Siguiente en la fila (anunciado, sin empezar)

| Frente | Tarea | Notas |
|---|---|---|
| B | B1 diagnóstico del repo, luego 3.1a y 2.2a | Ver `REPARTO.md` |

## Hallazgos para el otro frente

Algo que viste en la zona del otro y no corregiste (una línea cada uno: qué, dónde, por qué importa).

| Para | Hallazgo | Quién lo anotó | Fecha |
|---|---|---|---|
| B | El dueño pidió sacar el buscador por moto del inicio (22-dic). `MotoFinder.tsx` queda en el repo sin usarse: definir en 2.3d si va en el catálogo o se borra | A | 22-dic |
| B | El dueño por ahora no vende por mayor (22-dic): se quitó de toda la tienda y `/mayoristas` lleva a `/contacto`. La página y el formulario quedan en el código sin usarse, y el asistente responde que solo hay venta al detalle (`packages/shared/src/asistente.ts`). Confirmar con Andres antes de partir la fase 8B | A | 22-dic |

## Terminado (últimas 10)

| Frente | Tarea | PR | Fecha |
|---|---|---|---|
| A | Tienda y asistente sin venta por mayor (decisión de Andres) | PRNUM | 22-dic |
| A | Inicio y menú sin venta por mayor, testimonios antes de "Por qué Motos 360" (pedido del dueño) | #91 | 22-dic |
| A | Footer con imagen de moto, igual en claro y oscuro (pedido por Andres) | #85 | 22-dic |
| A | Modo claro y oscuro de la tienda, claro por defecto (pedido por Andres) | #83 | 22-dic |
| A | Hero sin buscador por moto, párrafo ni botones (pedido del dueño) | directo a `integracion`, pedido por Andres | 22-dic |
| A | 8.5 C despliegue con aprobación (preparado, sin ejecutar) | #79 | 21-dic |
| A | 8.3 B respaldos de MongoDB | #78 | 21-dic |
| A | 6.6 O observabilidad (sin herramienta elegida) | #77 | 21-dic |
| A | 6.5 E pruebas de punta a punta con Playwright | #75 | 21-dic |
| A | 6.4 A7 accesibilidad del panel | #74 | 21-dic |
| A | 6.2 S2 cabeceras de seguridad | #73 | 21-dic |
| A | 6.1 S1 hallazgos medios de la API | #71 | 21-dic |
| A | 8.2 hosting de la API decidido (Hostinger Node.js) | #67 | 21-dic |
| A | 7.1 propuesta de despacho para el abogado | #66 | 20-dic |
