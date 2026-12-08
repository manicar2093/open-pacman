// game.js
// Estado y reglas. Depende de globals de maze.js: MAZE, TUNNEL_ROW,
// PACMAN_START, GHOST_STARTS.

const DIRS = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
};
const OPPOSITE = { left: 'right', right: 'left', up: 'down', down: 'up' };
// Prioridad de desempate del arcade (spec 01): en igualdad de distancia,
// los fantasmas prefieren up > left > down > right.
const DIR_PRIORITY = [ 'up', 'left', 'down', 'right' ];

const PACMAN_SPEED = 0.125; // 1/8 celda/frame -> alinea cada 8 frames
const GHOST_SPEED = 0.1;    // 1/10 celda/frame

// Personalidades de caza (spec 01). Leads y rangos en celdas.
const AMBUSH_LEAD = 4; // Pinky: celdas por delante de Pac-Man
const FLANK_LEAD = 2;  // Inky: pivote delante de Pac-Man para reflejar a Blinky
const CLYDE_RANGE = 8; // Clyde: a esta distancia (celdas) o menos se retira

// Espera en la caseta (spec 02): rebote vertical de ±0.5 celdas alrededor
// de la fila 14, donde empiezan los tres fantasmas de dentro.
const BOB_LOW = 13.5;
const BOB_HIGH = 14.5;

// Dots que Pac-Man debe comer en la vida actual para liberar a cada
// fantasma de la caseta (spec 02). Valores del nivel 1 del arcade.
const EXIT_DOT_LIMITS = { hunter: 0, ambush: 0, flank: 30, shy: 60 };

// Frames consecutivos sin comer ningun dot que fuerzan la salida del
// siguiente fantasma (spec 02): ~4 s a 60 fps. Regla del arcade para el
// caso degradado del jugador parado.
const FORCE_RELEASE_FRAMES = 240;

// Modo inicial de un fantasma (spec 02): Blinky (hunter) nace fuera de la
// caseta y caza desde el primer frame; los demas esperan dentro. Indexado
// por kind, como los limites de dots, no por indice de GHOST_STARTS.
function initialGhostMode( kind ) {
  return kind === 'hunter' ? 'hunting' : 'waiting';
}

// Crea una partida nueva. Copia MAZE (pristino) a game.grid para poder comer
// dots sin destruir el original, y reiniciar.
function createGame() {
  const grid = MAZE.map( ( row ) => row.slice() );
  // La celda de inicio de Pacman arranca sin dot.
  grid[ PACMAN_START.y ][ PACMAN_START.x ] = 0;

  let dots = 0;
  for ( const row of grid ) for ( const v of row ) if ( v === 2 ) dots++;

  const game = {
    state: 'start',
    score: 0,
    lives: 3,
    dotsRemaining: dots,
    // Dots comidos en la vida actual (spec 02): gobierna la salida
    // escalonada de la caseta y se reinicia en cada vida.
    dotsEatenThisLife: 0,
    // Frames consecutivos sin comer (spec 02): al llegar a
    // FORCE_RELEASE_FRAMES fuerza la salida del siguiente fantasma.
    framesSinceDot: 0,
    grid,
    pacman: {
      x: PACMAN_START.x,
      y: PACMAN_START.y,
      dir: 'left',
      nextDir: null,
      speed: PACMAN_SPEED,
    },
    ghosts: GHOST_STARTS.map( ( g ) => ( {
      x: g.x,
      y: g.y,
      dir: 'up',
      speed: GHOST_SPEED,
      kind: g.kind,
      mode: initialGhostMode( g.kind ),
    } ) ),
  };

  // Con limite 0 (Pinky), la liberacion es inmediata en cada arranque.
  releaseDueGhosts( game );
  return game;
}

function aligned( v ) {
  return Math.abs( v - Math.round( v ) ) < 1e-3;
}

// Una celda es muro para el actor dado?
//   pacman: bloqueado por pared (1) y puerta (3)
//   ghost:  bloqueado solo por pared (1); la regla solo-salida de la puerta
//           la aplica canMove, que conoce la direccion del movimiento
function isWall( grid, x, y, actor ) {
  if ( y < 0 || y >= grid.length ) return true;
  if ( x < 0 || x >= grid[ 0 ].length ) return true;
  const v = grid[ y ][ x ];
  if ( v === 1 ) return true;
  if ( v === 3 && actor === 'pacman' ) return true;
  return false;
}

// Puede el actor avanzar desde (x,y) en la direccion dir?
function canMove( grid, x, y, dir, actor ) {
  const d = DIRS[ dir ];
  if ( !d ) return false;
  const tx = x + d.x;
  const ty = y + d.y;
  // Tunel: salir por un borde en la fila del tunel siempre es valido.
  if ( ty === TUNNEL_ROW && ( tx < 0 || tx >= grid[ 0 ].length ) ) return true;
  if ( isWall( grid, tx, ty, actor ) ) return false;
  // Puerta de la caseta (spec 01): solo-salida para fantasmas, cruzable
  // unicamente hacia arriba. Para Pac-Man la puerta ya es muro en isWall.
  if ( grid[ ty ][ tx ] === 3 && actor === 'ghost' && dir !== 'up' ) return false;
  return true;
}

function wrapTunnel( a, width ) {
  if ( Math.round( a.y ) === TUNNEL_ROW ) {
    if ( a.x < 0 ) a.x += width;
    else if ( a.x >= width ) a.x -= width;
  }
}

function movePacman( game ) {
  const p = game.pacman;
  const grid = game.grid;
  const width = grid[ 0 ].length;

  if ( aligned( p.x ) && aligned( p.y ) ) {
    p.x = Math.round( p.x );
    p.y = Math.round( p.y );

    // Aplicar giro pendiente si es posible.
    if ( p.nextDir && canMove( grid, p.x, p.y, p.nextDir, 'pacman' ) ) {
      p.dir = p.nextDir;
      p.nextDir = null;
    }
    // Comer dot.
    if ( grid[ p.y ][ p.x ] === 2 ) {
      grid[ p.y ][ p.x ] = 0;
      game.score += 10;
      game.dotsRemaining--;
      game.dotsEatenThisLife++;
      // Comer reactiva el temporizador de liberacion forzada (spec 02).
      game.framesSinceDot = 0;
      // Cada dot puede cumplir el limite del siguiente fantasma (spec 02).
      releaseDueGhosts( game );
    }
    // Si no puede seguir, se detiene en la celda.
    if ( !canMove( grid, p.x, p.y, p.dir, 'pacman' ) ) return;
  }

  const d = DIRS[ p.dir ];
  p.x += d.x * p.speed;
  p.y += d.y * p.speed;
  wrapTunnel( p, width );
}

// Opciones validas en el cruce: sin reversa; en callejon sin salida se
// permite el giro de 180.
function ghostChoices( game, g ) {
  const options = Object.keys( DIRS ).filter(
    ( dir ) => dir !== OPPOSITE[ g.dir ] && canMove( game.grid, g.x, g.y, dir, 'ghost' )
  );
  return options.length ? options : [ OPPOSITE[ g.dir ] ];
}

// Logica comun de caza: entre las opciones validas (sin reversa), la
// direccion que minimiza la distancia Manhattan a la celda objetivo
// (tx, ty); en empate gana la prioridad de DIR_PRIORITY. Sin esa prioridad
// Clyde no puede salir de la caseta: el flip a CLYDE_RANGE celdas le gira
// un paso antes de la puerta (hallazgo validado durante la spec 01).
function chaseTarget( game, g, tx, ty ) {
  const choices = ghostChoices( game, g );
  let best = choices[ 0 ];
  let bestDist = Infinity;
  for ( const dir of DIR_PRIORITY ) {
    if ( !choices.includes( dir ) ) continue;
    const d = DIRS[ dir ];
    const dist = Math.abs( g.x + d.x - tx ) + Math.abs( g.y + d.y - ty );
    if ( dist < bestDist ) {
      bestDist = dist;
      best = dir;
    }
  }
  g.dir = best;
}

// Celda objetivo de cada personalidad (spec 01):
//   hunter: la celda de Pac-Man (Blinky, persecucion directa).
//   ambush: AMBUSH_LEAD celdas delante de Pac-Man segun su dir actual (Pinky).
//   flank:  reflejo de Blinky a traves de la celda FLANK_LEAD-delante-de-
//           Pac-Man (Inky). Convencion: game.ghosts[0] es siempre Blinky.
//   shy:    Pac-Man si esta a mas de CLYDE_RANGE celdas; si no, su esquina
//           (1,29) (Clyde).
// Los kinds sin caso propio conservan la eleccion aleatoria.
function decideGhost( game, g ) {
  const p = game.pacman;
  const px = Math.round( p.x );
  const py = Math.round( p.y );

  if ( g.kind === 'hunter' ) {
    chaseTarget( game, g, px, py );
  } else if ( g.kind === 'ambush' ) {
    const d = DIRS[ p.dir ];
    chaseTarget( game, g, px + d.x * AMBUSH_LEAD, py + d.y * AMBUSH_LEAD );
  } else if ( g.kind === 'flank' ) {
    const b = game.ghosts[ 0 ]; // indice 0 = Blinky (orden fijo de GHOST_STARTS)
    const d = DIRS[ p.dir ];
    const ax = px + d.x * FLANK_LEAD;
    const ay = py + d.y * FLANK_LEAD;
    chaseTarget( game, g, 2 * ax - Math.round( b.x ), 2 * ay - Math.round( b.y ) );
  } else if ( g.kind === 'shy' ) {
    const dist = Math.abs( g.x - px ) + Math.abs( g.y - py );
    if ( dist > CLYDE_RANGE ) chaseTarget( game, g, px, py );
    else chaseTarget( game, g, 1, 29 ); // esquina de Clyde
  } else {
    const choices = ghostChoices( game, g );
    g.dir = choices[ Math.floor( Math.random() * choices.length ) ];
  }
}

// Espera dentro de la caseta (spec 02): rebote vertical entre BOB_LOW y
// BOB_HIGH, sin laberinto ni personalidad. Reutiliza dir (invertida al
// tocar un limite), asi los ojos del render miran arriba/abajo gratis.
function moveWaiting( g ) {
  g.y += DIRS[ g.dir ].y * g.speed;
  if ( g.y <= BOB_LOW ) {
    g.y = BOB_LOW;
    g.dir = 'down';
  } else if ( g.y >= BOB_HIGH ) {
    g.y = BOB_HIGH;
    g.dir = 'up';
  }
}

// Libera a todo fantasma 'waiting' cuyo limite de dots este cumplido
// (spec 02). Blinky nunca espera; con limite 0, Pinky sale al instante.
function releaseDueGhosts( game ) {
  for ( const g of game.ghosts ) {
    if ( g.mode !== 'waiting' ) continue;
    if ( game.dotsEatenThisLife >= EXIT_DOT_LIMITS[ g.kind ] ) {
      g.mode = 'exiting';
      g.dir = 'up'; // recupera una fila entera y el guion retoma el control
    }
  }
}

// Salida forzada (spec 02): acumulados FORCE_RELEASE_FRAMES sin comer
// ningun dot, sale el siguiente fantasma 'waiting' en orden de
// GHOST_STARTS (Pinky -> Inky -> Clyde). Cubre al jugador parado.
function forceRelease( game ) {
  for ( const g of game.ghosts ) {
    if ( g.mode !== 'waiting' ) continue;
    g.mode = 'exiting';
    g.dir = 'up';
    game.framesSinceDot = 0;
    return;
  }
}

// Guion de salida (spec 02): alinear a la columna de puerta mas cercana
// (13 si x <= 13, si no 14), subir hasta la fila 11 y pasar a 'hunting'.
// La puerta (fila 12) se cruza hacia arriba: la regla solo-salida de
// canMove queda intacta y nadie puede reentrar.
function decideExit( g ) {
  const doorX = g.x <= 13 ? 13 : 14;
  if ( g.x < doorX ) g.dir = 'right';
  else if ( g.x > doorX ) g.dir = 'left';
  else if ( g.y > 11 ) g.dir = 'up';
  else g.mode = 'hunting';
}

function moveGhost( game, g ) {
  // En espera no hay decision ni alineacion que comprobar: solo el rebote.
  if ( g.mode === 'waiting' ) {
    moveWaiting( g );
    return;
  }

  const grid = game.grid;
  const width = grid[ 0 ].length;

  if ( aligned( g.x ) && aligned( g.y ) ) {
    g.x = Math.round( g.x );
    g.y = Math.round( g.y );
    // spec 02: mientras 'exiting' manda el guion de salida; al pisar la
    // fila 11 el guion pasa el fantasma a 'hunting' y su personalidad
    // toma el control en ese mismo frame.
    if ( g.mode === 'exiting' ) decideExit( g );
    if ( g.mode === 'hunting' ) decideGhost( game, g );
    if ( !canMove( grid, g.x, g.y, g.dir, 'ghost' ) ) return;
  }

  const d = DIRS[ g.dir ];
  g.x += d.x * g.speed;
  g.y += d.y * g.speed;
  wrapTunnel( g, width );
}

function resetPositions( game ) {
  const p = game.pacman;
  p.x = PACMAN_START.x;
  p.y = PACMAN_START.y;
  p.dir = 'left';
  p.nextDir = null;
  // Re-escalonado (spec 02): modos iniciales y contadores a cero, asi la
  // secuencia se repite igual en cada vida (Pinky ya, Inky a 30, Clyde 60).
  game.dotsEatenThisLife = 0;
  game.framesSinceDot = 0;
  game.ghosts.forEach( ( g, i ) => {
    g.x = GHOST_STARTS[ i ].x;
    g.y = GHOST_STARTS[ i ].y;
    g.dir = 'up';
    g.mode = initialGhostMode( g.kind );
  } );
  releaseDueGhosts( game );
}

function collides( a, b ) {
  return Math.abs( a.x - b.x ) < 0.5 && Math.abs( a.y - b.y ) < 0.5;
}

function update( game ) {
  // Temporizador de forzado (spec 02): sube cada frame; movePacman lo
  // pone a cero al comer. Sin comer nada, cada 240 frames sale el
  // siguiente fantasma 'waiting'.
  game.framesSinceDot++;
  if ( game.framesSinceDot >= FORCE_RELEASE_FRAMES ) forceRelease( game );

  movePacman( game );
  game.ghosts.forEach( ( g ) => moveGhost( game, g ) );

  for ( const g of game.ghosts ) {
    if ( collides( game.pacman, g ) ) {
      game.lives--;
      if ( game.lives <= 0 ) {
        game.state = 'lost';
        return;
      }
      resetPositions( game );
      break;
    }
  }

  if ( game.dotsRemaining <= 0 ) game.state = 'won';
}

window.createGame = createGame;
window.update = update;
window.DIRS = DIRS;
