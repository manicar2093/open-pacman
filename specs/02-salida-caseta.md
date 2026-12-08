# SPEC 02 — Salida escalonada de la caseta

> **Status:** Aprovado
> **Depends on:** SPEC 01
> **Date:** 2026-12-06
> **Objective:** Los fantasmas salen de la caseta de forma determinista y escalonada según el arcade — contador de dots por vida — en lugar de patrullarla hasta que su personalidad vote por la puerta.

## Por qué esta spec

Hoy los fantasmas dentro de la caseta usan su personalidad de caza desde el primer frame. Como la puerta solo se cruza hacia arriba, salen únicamente cuando la posición de Pac-Man hace que subir minimice la distancia a su objetivo. Con Pac-Man debajo de la caseta, subir siempre empeora: dan vueltas al perímetro interior (cols 11–16, filas 13–15) hasta que el azar de la persecución los alinee con la puerta. Resultado: tardan muchísimo en salir. La spec 01 lo dejó fuera de alcance a propósito ("Salida escalonada de la caseta con temporizadores"); este issue es exactamente ese aplazamiento.

## Scope

**In:**

- Campo `mode` por fantasma: `'waiting' | 'exiting' | 'hunting'`. Blinky nace `'hunting'` (ya está fuera); Pinky, Inky y Clyde nacen `'waiting'`.
- Liberación por contador de dots con los valores del nivel 1 del arcade: `EXIT_DOT_LIMITS = { hunter: 0, ambush: 0, flank: 30, shy: 60 }` contra `game.dotsEatenThisLife`, que se incrementa al comer un dot y se reinicia en cada vida.
- Mientras `'waiting'`: rebote vertical de ±0.5 celdas alrededor de la fila 14 (y ∈ [13.5, 14.5]), sin personalidad. Reutiliza `dir`, así que los ojos del render miran arriba/abajo sin tocar `render.js`.
- Al liberar: `mode = 'exiting'` y `dir = 'up'`. Guion de salida: alinear a la columna de puerta más cercana (13 si x ≤ 13, si no 14) y subir hasta la fila 11; ahí pasa a `'hunting'`.
- Liberación forzada: `game.framesSinceDot` se incrementa en cada `update` y se resetea al comer; al llegar a `FORCE_RELEASE_FRAMES` (240 frames ≈ 4 s a 60 fps) se libera el siguiente fantasma `'waiting'` en orden de `GHOST_STARTS` (Pinky → Inky → Clyde).
- Helper `releaseDueGhosts(game)`: libera a todo fantasma `'waiting'` con su límite cumplido; se llama desde `createGame`, `resetPositions` y al comer cada dot. Con límite 0, Pinky sale al instante en cada arranque de vida.
- `resetPositions` re-escalona: modos a su estado inicial, `dotsEatenThisLife = 0`, `framesSinceDot = 0`.
- La regla solo-salida de `canMove` (spec 01) no se modifica; el guion basta para salir y la regla sigue impidiendo reentrar.

**Out of scope (for future specs):**

- Fases scatter/chase temporizadas, power pellets y modo asustado (specs futuras ya anotadas en la 01).
- Cruise Elroy y velocidades distintas por fantasma.
- Límites post-muerte específicos del arcade (dependen de los dots restantes); aquí se simplifica re-escalonando igual en cada vida.
- Delta-time: desacoplar el bucle de `requestAnimationFrame`.
- Animación pixel-perfect de la espera del arcade; el rebote aquí es de media celda.

## Data model

```js
// game.js — constantes nuevas
const EXIT_DOT_LIMITS = { hunter: 0, ambush: 0, flank: 30, shy: 60 }; // nivel 1 del arcade
const FORCE_RELEASE_FRAMES = 240; // ~4 s a 60 fps sin comer ningún dot
const BOB_LOW = 13.5;
const BOB_HIGH = 14.5; // rebote alrededor de la fila 14 (inicio de los tres de dentro)

// game.js — campos nuevos
// game:    { ..., dotsEatenThisLife: 0, framesSinceDot: 0 }
// fantasma: { x, y, dir, speed, kind, mode }  // mode: 'waiting' | 'exiting' | 'hunting'
```

Convenciones:

- `mode` es la única pieza nueva del objeto fantasma; el rebote y el guion de salida reutilizan `dir`.
- `EXIT_DOT_LIMITS` se indexa por `kind`, no por índice: sigue válido si cambia el orden de `GHOST_STARTS` (que la spec 01 fija: índice 0 = Blinky, referencia de Inky).
- La liberación forzada recorre los fantasmas en orden de `GHOST_STARTS`; Blinky nunca está `'waiting'`.
- Solo cambia `src/js/game.js`. `maze.js`, `render.js`, `main.js` e `index.html` quedan intactos.

## Implementation plan

1. **`game.js` — estado y rebote.** Añadir `mode` a cada fantasma en `createGame` (Blinky `'hunting'`, resto `'waiting'`), las constantes `BOB_LOW`/`BOB_HIGH` y el movimiento de espera: un fantasma `'waiting'` ignora `decideGhost` y rebota invirtiendo `dir` al tocar `BOB_LOW` o `BOB_HIGH`. Prueba manual: Blinky caza desde el primer frame, los otros tres rebotan en su sitio y la consola queda limpia.
2. **`game.js` — guion de salida y liberación por dots.** Rama `'exiting'` en la decisión: si `x` no está en su columna de puerta, avanzar en horizontal hacia ella; si está, subir; al alcanzar la fila 11 pasar a `'hunting'`. Constante `EXIT_DOT_LIMITS`, contador `dotsEatenThisLife` (se incrementa en `movePacman` al comer) y helper `releaseDueGhosts(game)` que pone a cada fantasma con límite cumplido en `'exiting'` con `dir = 'up'`; llamarlo desde `createGame` y tras comer cada dot. Prueba manual: Pinky sale al arrancar, Inky y Clyde siguen encerrados y nadie reentra tras salir.
3. **`game.js` — forzado y re-escalonado.** Contador `framesSinceDot` (se incrementa en `update`, se resetea al comer) y liberación forzada al llegar a `FORCE_RELEASE_FRAMES`. En `resetPositions` restaurar modos, `dotsEatenThisLife = 0`, `framesSinceDot = 0` y llamar `releaseDueGhosts`. Prueba manual: sin comer ningún dot, Inky sale a los ~4 s y Clyde a los ~8 s; tras perder una vida la secuencia se repite igual.

## Acceptance criteria

- [ ] Al arrancar una vida, Pinky sale de la caseta de inmediato; Inky y Clyde permanecen rebotando en su sitio.
- [ ] Inky sale tras 30 dots comidos en la vida actual y Clyde tras 60; mientras esperan no usan su personalidad ni patrullan la caseta.
- [ ] Si pasan ~4 s sin comer ningún dot, se libera el siguiente fantasma en orden Pinky → Inky → Clyde.
- [ ] Cada fantasma sale por la puerta hacia arriba (columna 13 o 14) y ninguno reentra después (regla solo-salida intacta).
- [ ] Al perder una vida, los fantasmas vuelven a la caseta y la secuencia se reinicia (Pinky ya, Inky a 30, Clyde a 60).
- [ ] Fuera de la caseta nada cambia: personalidades, velocidad, colisiones, túnel y condiciones de victoria/derrota siguen como en la spec 01.
- [ ] Una partida completa (ganar y perder) no muestra errores en consola.

## Decisions

- **Sí:** contadores de dots del nivel 1 del arcade (Pinky 0, Inky 30, Clyde 60), elegido por el usuario; el ritmo del peligro sigue el progreso del jugador.
- **Sí:** liberación forzada a los ~4 s sin comer (regla del arcade), elegido por el usuario; cubre el caso degradado del jugador parado.
- **Sí:** rebotar en el sitio mientras esperan, elegido por el usuario; reutiliza `dir`, así que el feedback visual de los ojos sale gratis sin tocar `render.js`.
- **Sí:** re-escalonar igual tras cada muerte, elegido por el usuario; el contador por vida (`dotsEatenThisLife`) es homogéneo y sin casos especiales.
- **Sí:** máquina de estados explícita con un solo campo `mode` ('waiting'/'exiting'/'hunting') en vez de flags dispersos.
- **Sí:** guion de salida propio en vez de un "objetivo de caza" hacia la puerta. La spec 01 ya demostró que confiar en minimizar distancia dentro de la caseta es frágil (hallazgo Clyde/`DIR_PRIORITY`).
- **Sí:** la liberación fuerza `dir = 'up'`. Un fantasma liberado a mitad de rebote está desalineado; subiendo recupera una fila entera (13 o 14) y el guion retoma el control ahí.
- **No:** liberación por segundos. Descartada en las preguntas: el ritmo quedaría fijo e independiente del progreso del jugador.
- **No:** salir todos a la vez. Descartado: mata el pacing clásico y dispara la dificultad desde el primer frame.
- **No:** quedarse inmóvil en vez de rebotar. Descartado por el usuario a favor del look del arcade.
- **No:** delta-time. El bucle entero ya corre ligado a `requestAnimationFrame` (condición preexistente); el temporizador hereda esa condición en vez de ampliar el alcance.

## Risks

| Riesgo | Mitigación |
| --- | --- |
| `requestAnimationFrame` no garantiza 60 fps: en pantallas de 120 Hz todo el juego, incluido el forzado de ~4 s, corre al doble de velocidad | Condición preexistente de todo el juego, no introducida aquí. Se acepta; delta-time va en su propia spec si llega. |
| Un fantasma liberado a mitad de rebote está desalineado y la decisión solo ocurre en celdas alineadas | La liberación fuerza `dir = 'up'`: el fantasma sube hasta una fila entera y el guion retoma el control ahí. |
| Inky toma a Blinky de `game.ghosts[0]`; un cambio de orden rompería su flanqueo | Los fantasmas nunca se reordenan: `mode` es un campo por objeto, no una lista. La convención de la spec 01 (índice 0 = Blinky) se conserva. |

## What is **not** in this spec

- Fases scatter/chase temporizadas, power pellets y modo asustado.
- Cruise Elroy y velocidades distintas por fantasma.
- Límites post-muerte específicos del arcade.
- Delta-time / desacoplar el bucle de `requestAnimationFrame`.
- Animación pixel-perfect de la espera del arcade.

Cada una de ellas, si llega, va en su propia spec.
