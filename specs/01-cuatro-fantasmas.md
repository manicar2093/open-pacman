# SPEC 01 — Cuatro fantasmas con comportamiento clásico

> **Status:** Implemented
> **Depends on:** Ninguna
> **Date:** 2026-12-04
> **Objective:** Los cuatro fantasmas clásicos (Blinky, Pinky, Inky y Clyde) actúan en el laberinto cada uno con su propio comportamiento y Blinky persigue agresivamente a Pac-Man.

## Por qué esta spec

El MVP tiene 2 fantasmas y uno es puramente aleatorio: el juego se siente plano. Los comportamientos clásicos del arcade dan a cada fantasma un rol táctico reconocible y hacen que escapar exija decisiones, no solo suerte.

## Scope

**In:**

- `GHOST_STARTS` pasa de 2 a 4 fantasmas con kinds propios: `hunter` (Blinky), `ambush` (Pinky), `flank` (Inky) y `shy` (Clyde).
- Cada personalidad elige dirección en los cruces minimizando distancia Manhattan a su celda objetivo:
  - Blinky: la celda de Pac-Man (persecución directa y agresiva; ya existe hoy, se conserva).
  - Pinky: 4 celdas delante de Pac-Man según su dirección actual.
  - Inky: reflejo de la posición de Blinky a través de la celda 2-posiciones-delante-de-Pac-Man.
  - Clyde: la celda de Pac-Man si está a más de 8 celdas; si no, su esquina (1,29).
- Posiciones iniciales clásicas: Blinky (13,11) sobre la puerta; Pinky (13,14), Inky (12,14) y Clyde (15,14) dentro de la caseta.
- La puerta de la caseta pasa a ser de solo-salida para fantasmas: cruzable únicamente hacia arriba.
- `GHOST_COLORS` se reordena a rojo, rosa, cian y naranja para que cada fantasma tenga su color clásico.

**Out of scope (for future specs):**

- Fases scatter/chase con temporizador (decisión explícita del usuario: spec futura).
- Power pellets, modo asustado y fantasmas comestibles.
- "Cruise Elroy" (aceleración de Blinky al quedar pocos dots) y velocidades distintas por fantasma.
- Salida escalonada de la caseta con temporizadores (exit timers).

## Data model

```js
// maze.js — GHOST_STARTS pasa de 2 a 4 entradas
const GHOST_STARTS = [
  { x: 13, y: 11, kind: 'hunter' }, // Blinky: rojo, fuera, sobre la puerta
  { x: 13, y: 14, kind: 'ambush' }, // Pinky: rosa, centro de la caseta
  { x: 12, y: 14, kind: 'flank' },  // Inky: cian, izquierda de la caseta
  { x: 15, y: 14, kind: 'shy' },    // Clyde: naranja, derecha de la caseta
];
```

El objeto fantasma no cambia de forma: sigue siendo `{ x, y, dir, speed, kind }`. No hay más datos nuevos; las celdas objetivo se calculan al vuelo en `decideGhost`.

Convenciones:

- Coordenadas en celdas (no píxeles), redondeadas al evaluar objetivos.
- Orden fijo en `game.ghosts`: el índice 0 es siempre Blinky; Inky lo usa como referencia.
- Constantes nuevas en `game.js`: `AMBUSH_LEAD = 4`, `FLANK_LEAD = 2`, `CLYDE_RANGE = 8`. Esquina de Clyde: `(1, 29)`.

## Implementation plan

1. **`game.js` — objetivos por personalidad.** Extraer del caso `hunter` la lógica "entre las opciones válidas (sin reversa), elegir la que minimiza distancia Manhattan a una celda objetivo" a un helper `chaseTarget(game, g, tx, ty)`. Añadir los casos `ambush`, `flank` y `shy` según el Scope; los kinds sin caso propio conservan la elección aleatoria actual como rama por defecto. Prueba manual: el juego corre igual que hoy (los kinds nuevos aún no se usan) y la consola queda limpia.
2. **`game.js` — puerta de solo-salida.** En `canMove`, una celda de valor 3 (puerta) con actor `'ghost'` solo es transitable si `dir === 'up'`. Prueba manual: los fantasmas salen de la caseta hacia arriba y ninguno vuelve a bajar por la puerta.
3. **`render.js` — colores clásicos.** Reordenar `GHOST_COLORS` a `['#ff0000', '#ffb8ff', '#00ffff', '#ffb852']` (rojo, rosa, cian, naranja). Prueba manual: sin cambios funcionales.
4. **`maze.js` — los cuatro en posición.** Sustituir `GHOST_STARTS` por las 4 entradas del modelo de datos. Prueba manual: una partida completa — Blinky acosa desde el primer frame, los otros tres salen de la caseta, cada uno muestra su patrón, chocar quita vida y resetea posiciones, y comer todos los dots gana.

## Acceptance criteria

- [x] Al iniciar una partida se ven cuatro fantasmas: rojo sobre la puerta (13,11) y rosa, cian y naranja dentro de la caseta.
- [x] Blinky (rojo) persigue directo: reduce su distancia a Pac-Man siempre que haya camino.
- [x] Pinky (rosa) apunta 4 celdas delante de Pac-Man: corta el paso en vez de seguirlo.
- [x] Inky (cian) flanquea: su rumbo cambia según dónde estén Blinky y Pac-Man a la vez.
- [x] Clyde (naranja) persigue a más de 8 celdas y se retira hacia (1,29) al acercarse a 8 o menos.
- [x] Ningún fantasma reentra en la caseta después de salir.
- [x] Colisiones y vidas siguen igual: chocar resta una vida y resetea posiciones; con 0 vidas se pierde.
- [x] El juego se gana comiendo todos los dots y la consola no muestra errores.

## Decisions

- **Sí:** set clásico del arcade. El usuario lo eligió y el laberinto ya replica el nivel 1, así que los comportamientos encajan con la geometría.
- **Sí:** Blinky fuera de la caseta en (13,11) y los demás dentro. Reproduce el original y evita programar una salida escalonada.
- **Sí:** puerta de solo-salida. Sin esta regla la caseta funciona de refugio; el original tampoco permite reingreso.
- **Sí:** conservar el kind `hunter` para Blinky (ya existe y ya es agresivo). Kinds nuevos en inglés funcional (`ambush`, `flank`, `shy`), consistente con el código actual.
- **Sí:** mismo `GHOST_SPEED` para los cuatro. Las diferencias están en el objetivo, no en la velocidad.
- **Sí:** Inky toma a Blinky de `game.ghosts[0]`; el orden de `GHOST_STARTS` queda fijado y documentado.
- **Sí:** rama aleatoria de `decideGhost` como respaldo para kinds sin caso. Ningún fantasma la usa ya, pero evita romper el juego si falta un caso.
- **Sí:** desempate del arcade al minimizar distancia: `up > left > down > right` (`DIR_PRIORITY`). Decisión añadida durante la implementación: sin ella, el flip de Clyde a `CLYDE_RANGE` celdas le gira un paso antes de la puerta y **no puede salir de la caseta en ninguna configuración** (verificado algebraica y empíricamente); con la prioridad clásica sale en casi toda posición de Pac-Man. La spec no definía el desempate, así que esto sigue siendo "minimizar distancia Manhattan".
- **Sí:** extender `game.js`, `maze.js` y `render.js` en lugar de crear un `ghosts.js` nuevo. Con cuatro archivos, separar añade churn sin beneficio.
- **No:** reproducir el bug de desbordamiento del original (Pinky e Inky también desviaban 4 a la izquierda cuando Pac-Man miraba arriba). Es un defecto célebre del arcade, no un diseño.
- **No:** fases scatter/chase temporizadas, power pellets, Cruise Elroy, velocidades distintas y salida escalonada. Quedan como specs futuras.

## Risks

| Riesgo | Mitigación |
| --- | --- |
| Cuatro perseguidores activos sin fases scatter pueden hacer el juego difícil | Aceptado por ahora; la alternancia scatter/chase llega en su propia spec. |
| Los objetivos se evalúan solo en celdas alineadas (~cada 10 frames), con información ligeramente desfasada | Suficiente a `GHOST_SPEED = 0.1`; es el mismo desfase que ya tiene `hunter` hoy. |
| Si alguien reordena `GHOST_STARTS`, Inky flanquearía respecto a otro fantasma | Convención documentada: el índice 0 es Blinky. |

## What is **not** in this spec

- Fases scatter/chase temporizadas.
- Power pellets y modo asustado.
- Cruise Elroy y velocidades por fantasma.
- Salida escalonada de la caseta.

Cada una de ellas, si llega, va en su propia spec.
