// Constantes del game core. Único módulo donde se tocan números cuando el
// "feel" del juego necesita ajuste — HMR de este archivo recarga el módulo
// sin tirar el AudioContext ni la pestaña.
//
// Justificación de los valores: vienen del Daino legacy (juego.js:23-29, 405,
// 32, 41-42) como punto de partida que ya tenía un feel validado. El user
// puede afinar.

// --------------------------- Mundo / suelo ---------------------------

/**
 * Unidades de mundo desde el borde inferior de la vista hasta donde "pisa" el
 * Dino. Todas las medidas del juego (tamaños, alturas, px/s) están en unidades
 * de mundo; la pantalla las multiplica por la escala de la vista (WORLD_VIEW).
 */
export const GROUND_OFFSET_PX = 22;

/** Unidades de mundo por celda del arte pixel (assets/pixelart.js). */
export const PIXEL_SCALE = 4;

/**
 * Cuánto mundo se ve (tamaños de pantalla, Sep 2026).
 *
 * Antes el mundo se dibujaba a 1 unidad = 1 px CSS: un monitor ancho veía más
 * mundo, no uno más grande. En 1920 px un obstáculo aparecía 3 s antes de
 * llegar y la velocidad se diluía; en un móvil vertical, 0.4 s antes; y en un
 * 4K el juego era una franja diminuta al pie de un cielo vacío. Ahora la vista
 * se escala para enseñar el MISMO mundo en cualquier pantalla apaisada, con el
 * píxel del arte entero en píxeles de dispositivo (nunca emborronado).
 *
 *   targetHeight  Alto de mundo que se quiere ver. Fija la escala en casi todas
 *                 las pantallas (16:9 → ~1100 × 620 de mundo).
 *   minWidth      Ancho mínimo visible: lo que se lee por delante del Dino a la
 *                 velocidad máxima del charter (SPEED_RULES.maxSpeedPxS) nunca
 *                 baja de ~1.2 s. Manda en pantallas estrechas (4:3, vertical).
 *   maxWidth      Ancho máximo: en una ultrapanorámica se amplía aunque se vea
 *                 menos alto, para no volver a diluir la velocidad.
 *   minHeight     Alto mínimo: salto completo, ptero y HUD caben siempre.
 */
export const WORLD_VIEW = Object.freeze({
    targetHeight: 620,
    minWidth: 1000,
    maxWidth: 1600,
    minHeight: 420,
});

/**
 * Vista del MENÚ en una pantalla vertical. Ahí no se juega (el dino trota de
 * adorno) y el ancho mínimo de partida lo dejaba en 21 px al pie de la pantalla;
 * con este mínimo se ve al tamaño de un móvil apaisado. En horizontal el menú
 * usa WORLD_VIEW: la escena no cambia de escala al empezar a jugar.
 */
export const WORLD_VIEW_PORTRAIT_MENU = Object.freeze({ ...WORLD_VIEW, minWidth: 520 });

/** Aceleración hacia abajo en px/s² aplicada al Dino mientras está en el aire. */
export const GRAVITY = 2500;

/** Velocidad inicial (negativa = hacia arriba) que toma el Dino al saltar. */
export const JUMP_VELOCITY = 900;

// --------------------------- Dino ---------------------------

/** Tamaño del box lógico del Dino de pie en px (21×21 celdas × PIXEL_SCALE 4). */
export const DINO_SIZE = { w: 84, h: 84 };

/** X fija en pantalla donde vive el Dino (no se mueve horizontalmente). */
export const DINO_X = 120;

/**
 * Padding del hitbox respecto a los bordes del box visual. Generoso
 * a la derecha (legacy 30px) — hace al juego más "perdonador" cuando el
 * Dino aterriza tarde sobre un cactus pequeño.
 */
export const DINO_HITBOX_PADDING = { top: 10, right: 30, bottom: 15, left: 20 };

/**
 * El hueco de la caja del Dino de pie: su esquina de arriba a la izquierda, sobre
 * el lomo y detrás de la cabeza, donde el dibujo no tiene nada (la cabeza empieza
 * en la celda 11 y el lomo en la fila 8). Lo que solo pisa ese hueco no lo toca.
 *
 * Sin él, levantarse con la cola de un ptero todavía sobre el lomo era chocar con
 * el aire: se moría a 30-40 unidades de que nada se tocase (playtest, Oct 2026).
 * Medido contra los dibujos en tests/js/hitboxes.test.mjs.
 */
export const STANDING_NOTCH = Object.freeze({ w: 24, h: 22 });

/**
 * Box lógico del Dino AGACHADO (26×12 celdas × 4). Más ancho y mucho más
 * bajo que de pie — pasa por debajo del ptero. El box se ancla a la base
 * del box de pie (los pies no se mueven), centrado horizontalmente.
 */
export const DUCK_SIZE = { w: 104, h: 48 };

/** Padding del hitbox agachado. La cola/cabeza sobresalen y no cuentan. */
export const DUCK_HITBOX_PADDING = { top: 6, right: 30, bottom: 0, left: 16 };

// --------------------------- Feel del salto ---------------------------
// Una pulsación, un gesto: el salto es SIEMPRE el mismo arco, el que el charter
// usa para colocar cada obstáculo (su centro cruza al Dino en el ápice). Perdona
// imprecisiones de unos pocos frames (coyote, jump buffer). Todo determinista
// (timers en segundos de juego, no wall-clock).
//
// Hasta Oct 2026 la altura dependía de cuánto se mantenía la tecla (soltar pronto
// cortaba el salto). Medido con la física: con un toque de 0.1 s el salto sube 103
// en vez de 158 y dura 0.47 s en vez de 0.72, y pulsando EN el golpe ya no se
// salva un cactus a ninguna velocidad (a 300 px/s había que mantener ≥ 0.25 s).
// El nivel se construye y se valida con el salto completo, así que un toque
// corto, el gesto natural en un móvil, era morir "habiendo saltado". Para caer
// antes está el fast-fall (↓ en el aire).

/**
 * Multiplicador de gravedad cuando el jugador pulsa ↓ en el aire (fast-fall,
 * como el Chrome dino). Permite aterrizar antes para encadenar el siguiente
 * salto al ritmo.
 */
export const FAST_FALL_MULTIPLIER = 2.4;

/**
 * El mismo fast-fall cuando el Dino ya va hacia abajo: más fuerte, para que "bajar
 * ya" se note (playtest de Oct 2026: "baja más rápido, pero no lo suficiente").
 * Solo bajando: subiendo se queda el de siempre, porque un ↓ pulsado nada más
 * saltar (salto y ptero seguidos) con más gravedad dejaría al Dino agachado
 * encima del cactus que está saltando (medido: con 3.0 en todo el salto el
 * charter perdía esas combinaciones).
 */
export const FAST_FALL_DOWN_MULTIPLIER = 4;

/**
 * Salto con control (Oct 2026): un toque da el salto normal (el arco base, el que
 * el charter usa para colocar los obstáculos) y mantener la tecla lo hace MÁS
 * ALTO Y MÁS LARGO: pasado `afterS`, mientras sube con la tecla abajo la gravedad
 * es menor (hasta ~193 de alto y 0.85 s de aire, frente a 158 y 0.72 s). Un toque
 * (menos de `afterS`) es EXACTAMENTE el arco base: el nivel se supera a toques. El jugador
 * calcula su salto: corto y rápido con un toque, largo manteniendo. El arco
 * mantenido va siempre por encima del base, así que nunca quita margen sobre un
 * obstáculo; lo que cambia es que aterriza más tarde (decisión del jugador).
 * Más alto no cabe: con un anillo encima se saldría de las pantallas más anchas.
 *
 *   afterS        Cuánto hay que mantener para que el salto empiece a alargarse.
 *   liftGravity   Gravedad mientras sube con la tecla mantenida (× GRAVITY).
 */
export const JUMP_HOLD = Object.freeze({ afterS: 0.12, liftGravity: 0.7 });

/**
 * El salto mantenido con un GESTO (control facial de Vout: cejas, boca, cabeza).
 *
 * Un gesto es más lento que un dedo: el más rápido dura 0,2-0,4 s y su final llega
 * una o dos décimas después. Con la regla del teclado (JUMP_HOLD: mantenido desde
 * 0,12 s) todos los saltos de un gesto saldrían altos, y el salto del nivel, el que
 * usa el charter, no se podría hacer. Y esperar más para alargar la subida no
 * sirve: el Dino llega arriba a los 0,36 s y ya no queda subida que alargar.
 *
 * Así que con un gesto el salto es el del nivel hasta arriba, y si al llegar el
 * gesto SIGUE, el Dino se impulsa otra vez: acaba a la misma altura que el salto
 * mantenido del teclado y aterriza algo más tarde. Va siempre por encima del arco
 * base, como aquel.
 *
 *   afterS        Cuánto tiene que durar el gesto para contar como mantenido.
 *                 0,36 s es justo cuando el salto del nivel llega arriba.
 *   boostS        Cuánto dura el impulso (soltar a mitad lo deja a medias).
 *   boostGravity  Gravedad durante el impulso (× GRAVITY; negativa: hacia arriba).
 */
export const GESTURE_JUMP = Object.freeze({ afterS: 0.36, boostS: 0.1, boostGravity: -1.2 });

/** Ventana tras dejar el suelo en la que el salto todavía cuenta (coyote time). */
export const COYOTE_TIME_S = 0.09;

/** Si pulsas saltar un pelín antes de aterrizar, el salto se guarda y dispara al tocar suelo. */
export const JUMP_BUFFER_S = 0.12;

/**
 * Agacharse también es un gesto: un toque deja al Dino agachado al menos este
 * tiempo, y después no se levanta mientras tenga algo encima (modes/run.js).
 * Así basta pulsar en el golpe, como al saltar; mantener sigue valiendo.
 *
 * El ptero llega tras el golpe: su morro alcanza la cabeza del Dino entre 0.12 s
 * (250 px/s) y 0.30 s (1000 px/s) después. Con 0.4 s, un toque hasta 100 ms
 * antes del golpe sigue agachado cuando llega (275 ms a 250 px/s). No más: quien
 * mantiene suelta siempre después (el ptero cruza 0.36 s tras el golpe), así que
 * el mínimo no cambia nada para él ni para el validador del charter.
 */
export const DUCK_MIN_S = 0.4;

// --------------------------- Modos de movimiento (Ola 6) ---------------------------
// Cada modo cambia las reglas del cuerpo durante un tramo de la canción y entra y
// sale por un portal (systems/modes/). Correr (salto + agacharse) es el de siempre.

/**
 * Alto del pasillo de los modos con techo (antigravedad, vuelo): del suelo a la
 * superficie del techo, en unidades de mundo. Con el alto mínimo de la vista
 * (WORLD_VIEW.minHeight) el techo y su franja caben bajo el HUD.
 */
export const CORRIDOR_HEIGHT_PX = 300;

/**
 * Antigravedad: un pasillo con techo; cualquier pulsación invierte la gravedad
 * y el Dino cae hacia la otra superficie. Los cristales del suelo obligan a
 * subir y los del techo a bajar.
 *
 *   gravity         Aceleración hacia la superficie de destino (px/s²).
 *   kickPxS         Velocidad inicial al invertir: despega en seco en vez de
 *                   quedarse pegado a la superficie los primeros frames.
 *   maxSpeedPxS     Tope de velocidad vertical.
 *   leadMarginS     Adelanto del chart más allá de lo que tarda en despejar un
 *                   cristal (ver modes/flip.js: `leadS`).
 */
export const FLIP_MODE = Object.freeze({
    gravity: 5200,
    kickPxS: 450,
    maxSpeedPxS: 1500,
    leadMarginS: 0.24,
});

/**
 * Vuelo (Ola 6b): mientras se mantiene pulsado el Dino sube; al soltar, baja.
 * Siempre en línea recta y a velocidad fija: el camino que dibuja es exactamente
 * el ritmo de las pulsaciones, como las notas mantenidas de un juego de ritmo, y
 * un error de N ms desvía el Dino N ms × velocidad (el túnel lo tiene en cuenta).
 *
 *   climbPxS   Velocidad de subida (unidades de mundo por segundo).
 *   divePxS    Velocidad de bajada.
 *   baseMarginPx  Holgura fija del túnel, además del error de tiempo de la dificultad.
 */
export const FLY_MODE = Object.freeze({
    climbPxS: 300,
    divePxS: 300,
    baseMarginPx: 10,
    /**
     * Boca del túnel: segundos tras el portal sin muros. El Dino puede cruzarlo
     * al final de un salto (hasta ~130 de altura con un salto tardío) y baja a
     * `divePxS`; los muros empiezan cuando ya está en el suelo.
     */
    entryOpenS: 0.5,
});

/**
 * Orbe de doble salto (Ola 6c; en el código, "anillo"): un orbe en el aire que, si
 * se pulsa saltar mientras el Dino lo toca, lo vuelve a impulsar hacia arriba. Rompe el techo de densidad
 * del salto: dos saltos seguidos necesitan ≥ 0.68 s (hay que aterrizar), pero un
 * salto y su anillo caben a un contratiempo, que es donde la música los pide.
 *
 *   impulsePxS  Velocidad hacia arriba al activarse. Menos que un salto desde el
 *               suelo (900): el Dino ya va alto y un segundo salto completo lo
 *               sacaría de las pantallas más bajas (medido: ≤ 280 de altura).
 *   zonePadX/Y  El orbe se activa con esta holgura alrededor de su caja, como
 *               los orbes de Geometry Dash: se perdona el borde.
 *   leadS       El centro del aro cruza al Dino esto DESPUÉS del golpe. Pulsar
 *               pronto se guarda (jump buffer) y dispara al entrar; pulsar tarde
 *               solo vale mientras se atraviesa: así el margen queda centrado en
 *               el golpe (medido: ±130 ms a 1000 px/s, ±170 a 650).
 */
export const JUMP_RING = Object.freeze({
    impulsePxS: 760,
    zonePadX: 36,
    zonePadY: 24,
    leadS: 0.06,
});

/** Lo que se ve al activar un orbe (solo visual): chispas en su naranja. */
export const JUMP_RING_FX = Object.freeze({ color: 0xffa04d, sparks: 14 });

/**
 * Embestida (T13): el Dino va montado en un mamut y cada pulsación rompe el muro que
 * tiene delante. Es el modo que se toca como la canción: el muro revienta EN el golpe
 * (al correr, el obstáculo pasa un tercio de segundo después de pulsar) y dos golpes
 * seguidos caben a un cuarto de segundo (dos saltos necesitan siete décimas).
 *
 *   frontPx     La frente del mamut, por delante del centro del Dino: donde se choca.
 *   saddlePx    La altura del lomo: los pies del Dino, sobre el suelo.
 *   activeS     Lo que dura una embestida si no rompe nada.
 *   recoverS    …y lo que tarda entonces en poder embestir otra vez. Romper un muro no
 *               cansa: se puede volver a embestir en el acto. Por eso aporrear no vale.
 *   doubleTapS  Una pulsación a menos de esto de la anterior es el mismo dedo que rebota:
 *               no cuenta (dos golpes de la canción nunca están tan juntos).
 *   leadS       Cuándo llega un muro a la frente, tras el golpe: lo que se perdona al
 *               que pulsa tarde.
 *   reachPx     Desde cuánto antes lo rompen los colmillos, con la estocada: quien
 *               pulsa en el golpe lo ve reventar en el golpe.
 */
export const CHARGE_MODE = Object.freeze({
    frontPx: 64,
    saddlePx: 84,
    activeS: 0.36,
    recoverS: 0.26,
    doubleTapS: 0.1,
    leadS: 0.17,
    reachPx: 72,
});

/**
 * Duelo de ecos (T16, modes/echo.js): el Dino ruge en cada golpe y devuelve una roca.
 *
 *   frontPx     Dónde choca una roca, por delante del centro del Dino: su morro.
 *   leadS       Cuándo llega, tras su golpe: lo que se perdona al que pulsa tarde.
 *   earlyS      Lo que se perdona al que se adelanta. Algo más: quien aún no conoce el duelo
 *               pulsa al ver SALIR la roca, y eso en Difícil cae dos décimas antes del golpe.
 *   restS       Lo que tarda en volver a rugir quien ha rugido al aire. Más que la ventana
 *               de una roca: aporreando, alguna pasa entre dos rugidos.
 *   hoarseAt    Al tercer rugido al aire que no se compensa con una roca devuelta…
 *   hoarseS     …se tarda más: sin rocas rojas (Normal), aporreando se pasaba una de cada tres.
 *   doubleTapS  Como en la embestida: el mismo dedo que rebota no cuenta.
 *   hardMs      Lo que perdonan, por cada lado, las rocas que hacen de acento.
 */
export const ECHO_MODE = Object.freeze({
    frontPx: 46,
    leadS: 0.15,
    earlyS: 0.22,
    restS: 0.42,
    hoarseAt: 3,
    hoarseS: 0.55,
    doubleTapS: 0.1,
    hardMs: Object.freeze([120, 105, 95, 85, 75, 68, 62, 56, 51, 47, 43]),
});

/**
 * Los muros de la embestida, en celdas del arte. Los tres tamaños se rompen igual: el
 * tamaño dice lo fuerte que suena ese golpe (levels/charter.js). Los DUROS son sus
 * acentos: solo ceden a una embestida recién lanzada, así que castigan lo mismo pulsar
 * pronto que tarde; `hardMs` es lo que perdona cada uno por cada lado.
 *
 *   warnS        Lo que tardan en encenderse las grietas de un duro antes de que ceda.
 *   thickCells   Lo que ocupan. Su caja es más ancha y simétrica alrededor del centro,
 *                que es lo que cruza al Dino: así la cara del muro llega a la frente
 *                del mamut en el mismo instante a cualquier velocidad.
 */
export const WALL = Object.freeze({
    thickCells: 18,
    heights: Object.freeze({ low: 28, mid: 38, tall: 48 }),
    hardMs: Object.freeze([130, 110, 95, 80, 70, 60, 55, 50, 45]),
    hardReachPx: 14,
    warnS: 0.55,
});

/**
 * Lo que se ve al romper un muro (solo visual): sus propios trozos salen volando,
 * llevados por el empuje del mamut, y caen al suelo.
 *   forward       Cuánto los arrastra, en fracción de la velocidad del mundo (1: van con él).
 *   upPxS/gravity/lifeS/fadeS   Cómo vuelan y cuándo se apagan.
 *   kickPx/kickS  El golpe de cámara, con el muro más alto.
 */
export const SMASH_FX = Object.freeze({
    piece: Object.freeze({ wCells: 6, hCells: 6 }),
    forward: Object.freeze([0.55, 1.65]),
    upPxS: Object.freeze([-60, 640]),
    gravity: 1900,
    lifeS: 0.8,
    fadeS: 0.25,
    dust: 7,
    dustColor: 0xf2f5ff,
    kickPx: 6,
    kickS: 0.14,
});

/**
 * El mamut que lleva al Dino (solo visual; entities/Mount.js, systems/mountPath.js).
 *   xPx        Dónde queda su dibujo mientras lo lleva: con la frente en el plano con el
 *              que choca (`CHARGE_MODE.frontPx`).
 *   offPx      Fuera de la vista, por la izquierda.
 *   arriveS    Lo que tarda en alcanzar al Dino antes del portal, y en quedarse atrás.
 *   leaveS
 *   lungePx    Lo que se adelanta al embestir, y lo que recula cansado.
 *   recoilPx
 *   stridePx   Mundo que recorre en cada fotograma del galope.
 *   bobPx      Cuánto sube en cada zancada.
 */
export const MOUNT = Object.freeze({
    xPx: 81,
    offPx: -230,
    arriveS: 1.25,
    leaveS: 1.5,
    lungePx: 32,
    recoilPx: 12,
    stridePx: 74,
    bobPx: 6,
});

/** Color de cada modo: su portal, su franja en el mapa de la canción y su aviso. */
export const MODE_COLORS = Object.freeze({ run: 0x7fe6ff, flip: 0xc08bff, fly: 0xffd166, charge: 0x7dffb2, echo: 0xff8434 });

/**
 * Lo que rodea a un cambio de modo en la partida (solo visual).
 *   warnBeats/warnMinS  Cuándo empieza el aviso del HUD antes del portal.
 *   strength            Fuerza del momento al cruzarlo (ver DROP_FX).
 *   hintRuns            Partidas con este modo en las que se explican sus controles.
 *   linesClearPx        Franja sobre el suelo sin líneas de velocidad mientras el
 *                       pasillo está en pantalla (una raya dentro se leería como obstáculo).
 */
export const MODE_FX = Object.freeze({
    warnBeats: 8,
    warnMinS: 2.5,
    strength: 0.7,
    hintRuns: 3,
    linesClearPx: 360,
});

/**
 * Propulsión del vuelo (Ola 6b): mientras se mantiene, chispas en el oro del modo
 * saliendo de la cola del Dino hacia atrás y abajo. Una cada `periodS`.
 */
export const FLY_JET = Object.freeze({
    periodS: 0.04,
    /** Colores de las chispas de la llama (se alternan). */
    colors: Object.freeze([0xffd166, 0xff9a3c]),
    speedMin: 80,
    speedMax: 200,
    lifeS: 0.32,
    /** Chispas al encender el propulsor (empezar a mantener). */
    ignition: 7,
    /** Bocanadas de humo al apagarlo (soltar). */
    cutoff: 4,
    smokeColor: 0x5a6499,
});

/**
 * Doble salto (orbe, Ola 6c): el Dino da una voltereta hacia delante mientras
 * sube y suelta un soplo de aire bajo los pies. Es lo que cuenta "segundo salto"
 * sin leer nada. Solo visual.
 *   spinS       Duración de la vuelta completa.
 *   puff        Partículas del soplo, de qué color y a qué velocidad.
 */
export const DOUBLE_JUMP_FX = Object.freeze({
    spinS: 0.38,
    puff: Object.freeze({ count: 9, color: 0xf2f5ff, speedMin: 70, speedMax: 170, lifeS: 0.26 }),
});

// --------------------------- Animación ---------------------------

/**
 * Periodo del ciclo de carrera (alternancia de patas) a la velocidad de
 * referencia. Se escala inversamente con gameSpeed: a más velocidad, las
 * patas alternan más rápido.
 */
export const RUN_ANIM = Object.freeze({ periodS: 0.16, refSpeed: 400 });

/** Periodo default de animación de obstáculos multi-frame sin `animPeriodS` propio. */
export const OBSTACLE_ANIM_PERIOD_S = 0.18;

/** Polvo al correr: cada cuántos segundos suelta una motita en los pies. */
export const RUN_DUST = Object.freeze({ periodS: 0.24, color: 0x5a6499 });

/**
 * Techo global de partículas one-shot vivas (bursts). Si se alcanza, los
 * bursts nuevos se descartan — protege dispositivos modestos de una cascada
 * de muertes/aterrizajes seguidos.
 */
export const MAX_BURST_PARTICLES = 140;

// --------------------------- Obstáculos ---------------------------

/**
 * Largos de las hileras de cactus, en celdas del arte (ver `cactusRows`;
 * pixelart.js los dibuja). La escalera llega hasta 102 celdas (408 px) porque un
 * acento tiene que seguir apretando a la velocidad máxima del juego: el margen de
 * una hilera CRECE con la velocidad (cruza antes), así que a 1000 px/s la de 328
 * px todavía perdona ±82 ms y una canción corta y rápida no podía gastar su
 * presupuesto de exigencia (Sugar Red en Extremo gastaba 0.69 de 2.94). Con
 * 348-408 px el techo baja a ±42 ms y el charter vuelve a tener con qué apretar
 * arriba; a velocidades bajas esas hileras no se eligen solas (su margen se
 * vuelve 0 y accents.js las descarta).
 */
export const CACTUS_ROW_CELLS = Object.freeze(Array.from({ length: 17 }, (_, i) => 22 + 5 * i));

/**
 * Paso de medusa (charter 15): el acento que exige por los DOS lados, se juegue
 * como se juegue. Una medusa flota a la altura de la cabeza y, un hueco después,
 * hay un cactus: saltar pronto es subir contra sus tentáculos, saltar tarde es
 * comerse el cactus. El hueco decide el margen; el golpe sigue en su sitio.
 *
 * Por qué (tercer playtest de la dificultad, Oct 2026): una hilera de cactus solo
 * aprieta a quien da un toque en el golpe. Mantener el salto lo alarga ~130 ms y
 * regala todo el lado de pulsar pronto, y quien se guía por la vista salta antes
 * sin castigo. Medido con ±30 ms en Dawn of Faith (Difícil): a toques se superaba
 * el 12 % de las veces; manteniendo, el 45 %; adelantándose 35 ms, el 99 %. La
 * dificultad no puede depender del gesto.
 *
 *   gapCells       Huecos entre la medusa y el cactus, en celdas del arte, de 2 en
 *                  2 (8 de mundo: a 1000 px/s, 4 ms de margen por lado). Hasta 320
 *                  de mundo: más lejos, la medusa ya no se lee como parte del salto
 *                  (un acento que pide más margen que eso lleva una hilera).
 *   floater        Dibujo de la medusa (celdas) y altura de sus puntas sobre el
 *                  suelo: 92, por encima de la cabeza del Dino de pie (84), y
 *                  llega a 228, más de lo que sube un salto mantenido: ni se pasa
 *                  por encima ni estorba a quien corre o se agacha.
 *   leftPadCells   Aire a la izquierda de la caja: deja el centro del hueco donde
 *                  hace falta para que el margen sea el mismo por los dos lados a
 *                  cualquier velocidad (medido, tests/js/gates.test.mjs).
 *   leadS          El centro de la caja cruza al Dino esto después del golpe: lo
 *                  que tarda el salto en pasar de "ya toca la medusa" a "ya salva
 *                  el cactus", repartido entre los dos lados.
 */
export const GATE = Object.freeze({
    gapCells: Object.freeze(Array.from({ length: 32 }, (_, i) => 18 + 2 * i)),
    floater: Object.freeze({ wCells: 14, hCells: 34, altitudeCells: 23 }),
    leftPadCells: 1,
    leadS: 0.056,
});

/**
 * Pinza de cristales (charter 15): el acento de dos lados de la antigravedad. Un
 * cristal afilado en la superficie de LLEGADA y, enseguida, el del golpe en la
 * superficie del Dino: invertir pronto es subir contra el primero, invertir tarde
 * es comerse el segundo. La separación decide el margen. (Un cristal afilado solo
 * castiga llegar tarde: "quien los ve venir se adelanta sin castigo".)
 *
 *   sepCells   Separación entre los dos cristales, en celdas del arte, de 2 en 2;
 *              negativa: el de arriba pisa al de abajo (queda hueco de sobra entre
 *              los dos para cruzar en diagonal).
 *   padCells   Aire a la izquierda de la caja: centra el margen a cualquier velocidad.
 *   leadS      El centro de la caja cruza al Dino esto después del golpe.
 */
export const PINCH = Object.freeze({
    sepCells: Object.freeze(Array.from({ length: 40 }, (_, i) => -9 + 2 * i)),
    padCells: 0,
    leadS: 0.12,
});

/**
 * Márgenes de adelanto de los cristales afilados, en ms (ver `sharpCrystals`).
 * 95 y 80 llegaron con las piezas de colisión del cristal (Oct 2026): al chocar
 * solo por su dibujo, cada cristal perdona 5-25 ms más por el lado de pulsar
 * tarde, y con 110 como tope la zona roja de un Extremo dejaba de apretar (el
 * charter gastaba la exigencia antes, en vez de al final). La lista solo crece:
 * los charts publicados nombran estos kinds.
 */
export const SHARP_CRYSTAL_MARGINS_MS = Object.freeze([190, 160, 130, 110, 95, 80]);

/**
 * Piezas de colisión del grupo de cristales (el dibujo `crystal`, 13×16 celdas):
 * el cristal pequeño de la izquierda, la aguja del centro y el de la derecha. La
 * aguja conserva el alto de la caja de siempre (de él sale el adelanto de la
 * antigravedad); lo que cambia es que rozar el aire junto a ella ya no mata.
 */
const CRYSTAL_HIT_PARTS = Object.freeze([[6, 32, 6, 28], [16, 6, 16, 54], [36, 24, 10, 36]]);

/**
 * Catálogo de tipos de obstáculo — REGISTRO ÚNICO Y EXTENSIBLE. Añadir un
 * obstáculo nuevo = dibujar su sprite en assets/pixelart.js + una entrada
 * aquí; el charter, el spawner y Obstacle lo consumen sin tocar código.
 *
 * Campos por kind:
 *   w/h            Tamaño en px (= celdas del sprite × PIXEL_SCALE).
 *   altitude       px desde el suelo hasta la BASE: 0 = apoyado (cactus);
 *                  >0 = volador (se pasa agachándose o con salto preciso).
 *   sprites        Frames de animación (1 entrada = estático).
 *   animPeriodS    Segundos por frame cuando hay >1 sprite.
 *   mode           Modo de movimiento en el que existe (Ola 6): 'run' o 'flip'.
 *   surface        'floor' (se apoya en el suelo) o 'ceiling' (cuelga del techo
 *                  del modo; altitude se mide desde el techo hacia abajo).
 *   action         Qué hace el jugador para superarlo: 'jump', 'duck' o 'flip'.
 *   role           Papel musical en el charter (Ola 5):
 *                    'jump'    salto normal, un golpe del pulso;
 *                    'duck'    agacharse, para los sonidos brillantes y los
 *                              contratiempos;
 *                    'flip'    invertir la gravedad (el charter alterna suelo y techo);
 *                    'charge'  embestir; 'size', el mismo muro más bajo o más alto;
 *                    'echo'    devolver una roca del gigante (T16);
 *                    'accent'  variante de acento de otro kind (ver `accentOf`):
 *                              nunca se elige por papel, solo como acento.
 *   weight         Peso relativo entre kinds del MISMO papel (variedad
 *                  determinista con la seed del nivel).
 *   accentOf       Kind del que es variante de ACENTO (levels/accents.js): la
 *                  misma acción sobre un golpe fuerte, con menos margen de error.
 *                  El charter elige, entre las variantes del kind de cada acción,
 *                  la que deja el margen que pide la dificultad a la velocidad de
 *                  ese golpe. Añadir una variante = una entrada con `accentOf`.
 *   hitPad         Relleno propio de su caja de colisión ({ top, right, bottom,
 *                  left }; por defecto OBSTACLE_HITBOX_PADDING), para los dibujos
 *                  que no llenan su caja: la caja debe quedar dentro de lo que se ve.
 *   hitParts       Para los dibujos que ni así caben en una caja (un grupo de
 *                  alturas distintas): las piezas que chocan, cada una [x, y, w, h]
 *                  desde la esquina de arriba a la izquierda del kind. Sustituyen a
 *                  la caja; lo que envuelve a todas es su `obstacleHitbox`.
 *                  Regla para las dos (tests/js/hitboxes.test.mjs): cuando el juego
 *                  da choque, los dibujos se tocan o les falta una celda.
 *   precision      true en las variantes que solo son justas a partir de cierta
 *                  velocidad (las hileras largas): no valen a cualquier velocidad
 *                  ni junto a cualquier cosa, así que las pruebas genéricas de
 *                  "todo kind se juega solo" no las incluyen.
 *   leadMarginS    Antigravedad: adelanto propio sobre lo que tarda en despejarse
 *                  (por defecto FLIP_MODE.leadMarginS). Menos adelanto = el cristal
 *                  llega antes tras el golpe y pulsar tarde deja menos margen.
 *   trigger        (Ola 6c) No es un obstáculo sino un ACTIVADOR: no se choca con
 *                  él; si el jugador pulsa mientras el Dino lo atraviesa, el modo
 *                  vigente aplica su efecto (`MovementMode.trigger`: 'jump' vuelve a
 *                  saltar en el aire). No tiene `action` propia: la pulsación la
 *                  pide el obstáculo que lo acompaña en el mismo instante.
 *   zone           Holgura del activador alrededor de su caja ({ padX, padY }).
 *   armedSprite    Dibujo del activador cuando el Dino está a su alcance y
 *                  pulsar lo activaría: enseña "ahora" (Obstacle.setArmed).
 *   smash          (T13) Se rompe en vez de esquivarse: { faceX, reachPx, freshS }.
 *                  `faceX`, dónde está su cara dentro de la caja; `reachPx`, desde qué
 *                  distancia de la frente cede; `freshS`, lo reciente que tiene que ser
 *                  la embestida. Quien lo rompe es el modo (`MovementMode.strike`).
 *   hint           Cómo se explica las primeras partidas en que aparece
 *                  ({ label, keys, touch, color }; `id` si varios kinds son la
 *                  misma mecánica y se cuentan juntos).
 *   drawn          Franjas de altura sobre el suelo en las que dibuja su color
 *                  ([[desde, hasta], …]) cuando no llena su caja: el guardián de
 *                  legibilidad (scenes/readability.js) lo mide solo ahí.
 *   harmless       true si tocarlo no es chocar (geometry.obstacleHit).
 *   gate           true en los acentos de dos lados (`GATE`): tienen algo
 *                  encima antes del obstáculo, así que solo van donde hay sitio
 *                  antes (levels/accents.js) y no laten con el pulso.
 */
export const OBSTACLE_KIND = Object.freeze({
    CACTUS_SMALL: { w: 48, h: 96, altitude: 0, sprites: ['cactusSmall'], mode: 'run', surface: 'floor', action: 'jump', role: 'jump', weight: 1 },
    RING_JUMP: {
        w: 48, h: 104, altitude: 120, sprites: ['orbA', 'orbB'], armedSprite: 'orbLit', animPeriodS: 0.14, mode: 'run', surface: 'floor',
        trigger: 'jump', role: 'ring', actionLeadS: JUMP_RING.leadS, zone: { padX: JUMP_RING.zonePadX, padY: JUMP_RING.zonePadY }, weight: 1,
        hint: { label: 'Doble salto', keys: 'Salta y pulsa Espacio otra vez al tocar el orbe', touch: 'Salta y toca otra vez al llegar al orbe', color: 0xffa04d },
    },
    CACTUS_WIDE: { w: 100, h: 68, altitude: 0, sprites: ['cactusWide'], mode: 'run', surface: 'floor', action: 'jump', role: 'accent', accentOf: 'CACTUS_SMALL', relief: true, weight: 1 },
    ...cactusRows(),
    ...gates(),
    // hitPad: choca el cuerpo, que está en los dos fotogramas del aleteo; el ala
    // (arriba en uno, abajo en el otro) no. La cola acaba en punta (solo su fila
    // central llega a la celda 20): la caja termina donde el cuerpo aún tiene alto.
    // Por abajo pasa 6 del cuerpo, lo justo para que la cabeza del Dino de pie,
    // cuya caja empieza 10 por debajo de lo que se ve, siga chocando con él.
    PTERO: {
        w: 96, h: 56, altitude: 58, sprites: ['pteroA', 'pteroM', 'pteroB', 'pteroM'], animPeriodS: 0.1, mode: 'run', surface: 'floor', action: 'duck', role: 'duck', weight: 1,
        hitPad: { top: 20, right: 20, bottom: 10, left: 6 },
        // Desde el charter 16 llega en el primer minuto también en Relajado: las teclas del
        // principio ya no están en pantalla y saltarlo es lo que sale solo.
        // `air`: lo que se dice a quien se lo ha llevado por delante cayendo de un salto.
        hint: {
            label: 'Ptero', keys: 'Pulsa ↓ para pasar por debajo', touch: 'Toca la mitad derecha para agacharte', color: 0xff5d7e,
            air: { keys: 'En el aire, ↓ te baja de golpe', touch: 'En el aire, tocar a la derecha te baja de golpe' },
        },
    },
    CRYSTAL_FLOOR: { w: 52, h: 64, altitude: 0, sprites: ['crystal'], mode: 'flip', surface: 'floor', action: 'flip', role: 'flip', weight: 1, hitParts: CRYSTAL_HIT_PARTS },
    CRYSTAL_CEIL: { w: 52, h: 64, altitude: 0, sprites: ['crystal'], mode: 'flip', surface: 'ceiling', action: 'flip', role: 'flip', weight: 1, hitParts: CRYSTAL_HIT_PARTS },
    ...sharpCrystals(),
    ...pinches(),
    ...walls(),
    ...shards(),
});

/**
 * Hileras de saguaros de 88 a 328 de largo (tras el segundo playtest de la dificultad). Un
 * cactus suelto deja ±200 ms de margen a cualquier velocidad: saltarlo es fácil
 * aunque el nivel vaya rápido. Una hilera larga obliga a clavar el salto sin
 * mover el golpe: la acción sigue en su tiempo y el margen lo decide la longitud.
 * Medido con el simulador (salto completo, cactus de 96 de alto): 208 de largo
 * deja −60/+75 ms a 600 px/s y 328 deja −70/+90 a 1000. El charter elige la
 * hilera por el margen que pide la dificultad a la velocidad de cada golpe.
 * Mismo alto que el saguaro suelto: lo que cambia la exigencia es el largo. De
 * 5 en 5 celdas (20 de mundo): a 600 px/s, 20 de largo son ~17 ms de margen por lado.
 */
function cactusRows() {
    const out = {};
    for (const cells of CACTUS_ROW_CELLS) {
        const w = cells * PIXEL_SCALE;
        out[`CACTUS_ROW_${w}`] = { w, h: 96, altitude: 0, sprites: [`cactusRow${cells}`], mode: 'run', surface: 'floor', action: 'jump', role: 'accent', accentOf: 'CACTUS_SMALL', weight: 1, precision: true };
    }
    return out;
}

/**
 * Pasos de medusa (ver `GATE`): la medusa a la izquierda (llega primero), el
 * hueco y un saguaro. Chocan los tentáculos, la campana y el cactus; el hueco y
 * el aire bajo la medusa, no.
 */
function gates() {
    const out = {};
    const S = PIXEL_SCALE;
    const f = GATE.floater;
    const h = (f.altitudeCells + f.hCells) * S;
    const jellyX = GATE.leftPadCells * S;
    for (const cells of GATE.gapCells) {
        const cactusX = jellyX + (f.wCells + cells) * S;
        const w = cactusX + 48;
        out[`GATE_${cells * S}`] = {
            w, h, altitude: 0, sprites: [`gate${cells}A`, `gate${cells}B`], animPeriodS: 0.24, mode: 'run', surface: 'floor', action: 'jump',
            role: 'accent', accentOf: 'CACTUS_SMALL', weight: 1, precision: true, gate: true, actionLeadS: GATE.leadS,
            drawn: [[f.altitudeCells * S, h]],
            hitParts: [
                [jellyX + 4, 4, f.wCells * S - 8, 30],                      // campana
                [jellyX + 4, 34, f.wCells * S - 8, f.hCells * S - 34],      // tentáculos
                [cactusX + 6, h - 96 + 6, 36, 86],                          // el saguaro, con su caja de siempre
            ],
            hint: { id: 'gate', label: 'Medusa', keys: 'No saltes bajo la medusa: salta en el hueco', touch: 'No saltes bajo la medusa: salta en el hueco', color: 0xff5d7e },
        };
    }
    return out;
}

/**
 * Cristales afilados de la antigravedad (tras el mismo playtest): los acentos de
 * la zona roja. Con el adelanto normal (0.24 s sobre lo que tarda en despejarse)
 * pulsar hasta ~200 ms tarde sigue salvando; uno afilado llega antes tras el golpe.
 * Medido con el simulador, tras otro cristal a un beat: 130 ms de adelanto dejan
 * +80 ms a 600 px/s y +105 a 1000; pulsar pronto sigue siendo libre (quien los
 * ve venir se adelanta sin castigo, quien sigue el golpe los clava). Del mismo
 * rosa que el ptero: peligro.
 */
function sharpCrystals() {
    const out = {};
    for (const ms of SHARP_CRYSTAL_MARGINS_MS) {
        for (const [surface, base] of [['floor', 'CRYSTAL_FLOOR'], ['ceiling', 'CRYSTAL_CEIL']]) {
            out[`${base}_SHARP_${ms}`] = { w: 52, h: 64, altitude: 0, sprites: ['crystalSharp'], mode: 'flip', surface, action: 'flip', role: 'accent', accentOf: base, weight: 1, leadMarginS: ms / 1000, hitParts: CRYSTAL_HIT_PARTS };
        }
    }
    return out;
}

/**
 * Pinzas de cristales (ver `PINCH`): la caja ocupa el pasillo entero; el cristal
 * de guarda cuelga arriba a la izquierda (llega primero) y el del golpe se apoya
 * abajo a la derecha. Las del techo son el mismo dibujo reflejado. El nombre lleva
 * el ancho de la caja.
 */
function pinches() {
    const out = {};
    const S = PIXEL_SCALE;
    const crystal = { w: 52, h: 64 };
    for (const cells of PINCH.sepCells) {
        const guardX = PINCH.padCells * S;
        const targetX = guardX + crystal.w + cells * S;
        const w = Math.max(guardX, targetX) + crystal.w;
        const hitParts = [
            ...CRYSTAL_HIT_PARTS.map(([x, y, pw, ph]) => [guardX + x, crystal.h - y - ph, pw, ph]),
            ...CRYSTAL_HIT_PARTS.map(([x, y, pw, ph]) => [targetX + x, CORRIDOR_HEIGHT_PX - crystal.h + y, pw, ph]),
        ];
        for (const [surface, base] of [['floor', 'CRYSTAL_FLOOR'], ['ceiling', 'CRYSTAL_CEIL']]) {
            out[`${base}_PINCH_${w}`] = {
                w, h: CORRIDOR_HEIGHT_PX, altitude: 0, sprites: [`pinch${cells + 9}`], mode: 'flip', surface, action: 'flip',
                role: 'accent', accentOf: base, weight: 1, gate: true, actionLeadS: PINCH.leadS, hitParts,
                drawn: [[0, crystal.h], [CORRIDOR_HEIGHT_PX - crystal.h, CORRIDOR_HEIGHT_PX]],
                hint: { id: 'pinch', label: 'Pinza', keys: 'Invierte justo entre los dos cristales', touch: 'Invierte justo entre los dos cristales', color: 0xff5d7e },
            };
        }
    }
    return out;
}

/**
 * Muros de la embestida (ver `WALL`). La cara cruza la frente del mamut `actionLeadS`
 * después del golpe: pulsar más tarde que eso es estamparse.
 */
function walls() {
    const S = PIXEL_SCALE;
    const thick = WALL.thickCells * S;
    const w = 2 * (CHARGE_MODE.frontPx + thick);
    const faceX = w - thick;
    const wall = (cells, sprite, leadS, smash, extra) => ({
        w, h: cells * S, altitude: 0, sprites: [sprite], mode: 'charge', surface: 'floor', action: 'charge', weight: 1,
        actionLeadS: leadS, smash: { faceX, ...smash }, hitParts: [[faceX, 0, thick, cells * S]], ...extra,
    });
    const plain = { reachPx: CHARGE_MODE.reachPx, freshS: CHARGE_MODE.activeS };
    const out = {
        WALL: wall(WALL.heights.mid, 'wall', CHARGE_MODE.leadS, plain, { role: 'charge' }),
        WALL_LOW: wall(WALL.heights.low, 'wallLow', CHARGE_MODE.leadS, plain, { role: 'size' }),
        WALL_TALL: wall(WALL.heights.tall, 'wallTall', CHARGE_MODE.leadS, plain, { role: 'size' }),
    };
    for (const ms of WALL.hardMs) {
        out[`WALL_HARD_${ms}`] = wall(WALL.heights.tall, 'wallHard', ms / 1000, { reachPx: WALL.hardReachPx, freshS: (2 * ms) / 1000 }, {
            role: 'accent', accentOf: 'WALL', precision: true, litSprite: 'wallHardLit', hotSprite: 'wallHardHot',
            hint: {
                id: 'hardWall', label: 'Muro duro', color: 0xff5d7e,
                keys: 'Espera a que sus grietas ardan en blanco, y pulsa', touch: 'Espera a que sus grietas ardan en blanco, y toca',
                early: 'Demasiado pronto: espera a que sus grietas ardan en blanco y dale justo ahí.',
            },
        });
    }
    return out;
}

/**
 * Las rocas del duelo de ecos (T16). No van con el suelo: `timed` dice que vuelan por
 * tiempo, y quien las dibuja es entities/Duel.js. Su cara llega al Dino `actionLeadS`
 * después del golpe y un rugido la devuelve desde `smash.windowS` antes de eso. Las duras
 * castigan igual pronto que tarde.
 *
 * Las de la primera ronda (SHARD_SOFT) son de ensayo: `harmless`, no matan (T16.7).
 */
function shards() {
    const thick = 8 * PIXEL_SCALE;
    const w = 2 * (ECHO_MODE.frontPx + thick);
    const faceX = w - thick;
    const h = 24 * PIXEL_SCALE;
    const shard = (ms, earlyMs, extra) => ({
        w, h, altitude: 0, sprites: [], body: 'C', drawn: [[30, 270]], mode: 'echo', surface: 'floor', action: 'echo', weight: 1, timed: true,
        actionLeadS: ms / 1000, smash: { faceX, windowS: (ms + earlyMs) / 1000 }, hitParts: [[faceX, 0, thick, h]], ...extra,
    });
    const plain = [ECHO_MODE.leadS * 1000, ECHO_MODE.earlyS * 1000];
    const out = {
        SHARD: shard(...plain, { role: 'echo' }),
        SHARD_SOFT: shard(...plain, { role: 'rehearsal', harmless: true }),
    };
    for (const ms of ECHO_MODE.hardMs) out[`SHARD_HARD_${ms}`] = shard(ms, ms, {
        role: 'accent', accentOf: 'SHARD', precision: true, body: 'P',
        hint: {
            id: 'hardRock', label: 'Roca roja', color: 0xff5d7e,
            keys: 'El aro se hace pequeño: pulsa solo cuando la roca lo llene', touch: 'El aro se hace pequeño: toca solo cuando la roca lo llene',
            early: 'Demasiado pronto: las rojas no perdonan. Espera a que llene el aro pequeño.',
        },
    });
    return out;
}

/** Padding del hitbox del obstacle (más ajustado que el del Dino). Un kind puede traer el suyo (`hitPad`). */
export const OBSTACLE_HITBOX_PADDING = { top: 6, right: 6, bottom: 4, left: 6 };

// --------------------------- Velocidad por BPM ---------------------------

/**
 * Mapeo BPM → velocidad de scroll. Lineal entre los anclajes con clamp en
 * los extremos. Evita que canciones a 200 BPM se vuelvan injugables o que
 * canciones lentas se sientan estancadas.
 */
export const SPEED_BY_BPM = Object.freeze({
    /** BPM ancla bajo. */
    bpmLow: 60,
    /** Velocidad scroll en px/s para `bpmLow`. */
    speedLow: 300,
    /** BPM ancla alto. */
    bpmHigh: 180,
    /** Velocidad scroll en px/s para `bpmHigh`. */
    speedHigh: 540,
    /** Clamp inferior (px/s). */
    min: 250,
    /** Clamp superior (px/s). */
    max: 600,
});

/** Devuelve la velocidad de scroll en px/s para un BPM dado, clamped. */
export function speedFromBpm(bpm) {
    const { bpmLow, speedLow, bpmHigh, speedHigh, min, max } = SPEED_BY_BPM;
    const t = (bpm - bpmLow) / (bpmHigh - bpmLow);
    const speed = speedLow + t * (speedHigh - speedLow);
    return Math.max(min, Math.min(max, speed));
}

// --------------------------- Generación de nivel ---------------------------
//
// Los huecos entre obstáculos ya no son constantes de aquí (el antiguo
// SPAWN_WINDOW_S de 0.7-1.8 s, defecto D14): desde la Ola 5 el charter los
// deriva de la física para cada par de acciones, a la velocidad de ese tramo y
// con la tolerancia de la dificultad (levels/patterns.js, PAIR_GAP), y la
// densidad sale del arco de la canción (levels/difficulty.js).

/**
 * BPM de fallback si la autocorrelación del envelope no encuentra un pico
 * suficientemente fuerte (canciones sin pulso claro: ambient, drones, etc.).
 */
export const FALLBACK_BPM = 120;

/** Cap del deltaTime en segundos para lo VISUAL (animaciones, partículas, sacudida). */
export const DT_CAP_S = 1 / 30;

/**
 * Paso fijo de la física del Dino (Ola 3). La física avanza en pasos de este
 * tamaño hasta alcanzar el reloj de la canción, sin importar cuánto dure cada
 * frame (patrón "fixed timestep").
 *
 * Por qué: los obstáculos se colocan desde el reloj de audio, que avanza en
 * tiempo real. Si la física integrara con el delta del frame capado, un tirón
 * de 160 ms haría avanzar la canción 160 ms pero el salto solo 33 ms: el Dino
 * quedaría atrás del mundo y un jugador que pulsó a tiempo chocaría. Medido en
 * navegador con la máquina cargada. Con paso fijo, física y música no se
 * separan nunca.
 *
 * Es además el mismo paso que usa el simulador de jugabilidad
 * (playability.js): lo que valida el charter es exactamente lo que se juega.
 */
export const PHYSICS_STEP_S = 1 / 120;

/**
 * Máximo tiempo de física a recuperar en un solo frame.
 *
 * Por debajo de esto, la física SIEMPRE alcanza a la música aunque el frame
 * haya durado mucho: es barato (cada paso cuesta ~0.5 µs; 5 s son 600 pasos,
 * ~0.3 ms) y es lo único que mantiene al Dino sincronizado. Un tope menor
 * descartaría física en frames lentos pero legítimos — medido: con la pestaña
 * estrangulada a 1 FPS y un tope de 0.5 s, se perdía medio segundo de salto
 * por frame mientras los obstáculos seguían la canción.
 *
 * Solo por encima (depurador en pausa, suspensión del equipo) se descarta el
 * exceso: a esas alturas la partida está perdida de todos modos, y no tiene
 * sentido simular minutos de golpe.
 */
export const MAX_PHYSICS_CATCHUP_S = 5;

// --------------------------- Scenery ---------------------------
// Las capas del escenario (cordilleras, nubes, suelo) y sus números viven en la
// escena que las declara (scenes/registry.js, T01).

export const SCENERY = Object.freeze({
    /** Velocidad de scroll ambiente en px/s cuando NO hay partida (menú). */
    menuSpeed: 60,
});

// --------------------------- Juice ---------------------------

/** Screen shake al morir: duración total y magnitud inicial en px. */
export const SHAKE = Object.freeze({ durationS: 0.35, magnitudePx: 14 });

/** Congelación breve del mundo en el frame del impacto (hit-stop). */
export const HITSTOP_S = 0.09;

/** Flash blanco al morir: alpha inicial y duración del fade. */
export const DEATH_FLASH = Object.freeze({ alpha: 0.45, durationS: 0.28 });

/**
 * Drop (Ola 5): al entrar en un tramo mucho más intenso. Destello aditivo de
 * pantalla completa, golpe de cámara hacia abajo y ola de partículas por el
 * suelo, todo en unas décimas. Con `prefers-reduced-motion` solo se aviva el
 * fondo, sin destello ni golpe.
 */
export const DROP_FX = Object.freeze({
    flashS: 0.42,
    overlayAlpha: 0.16,
    overlayColor: 0xbfe9ff,
    kickPx: 6,
    kickS: 0.18,
    waveBursts: 6,
    /** Un "lift" (subir un nivel hacia el empuje): fondo al 50 %, sin destello ni golpe. */
    liftStrength: 0.5,
    /**
     * Un drop que cae en el destello verde de una historia (T02.6) destella en su
     * verde (FLASH_GREEN de scenes/skyModel.js) si el destello va por encima de esto.
     */
    greenFlashMin: 0.15,
    greenFlashColor: 0x4dff8c,
});

/**
 * Pulsar sobre el golpe (Ola 5): margen para reconocer que una pulsación cae
 * en el instante de acción de un obstáculo, y color del destello. Dentro de
 * `perfectS` se dice «Perfecto»; hasta `nearS`, si fue pronto o tarde (T22.2).
 */
export const ON_BEAT = Object.freeze({ windowS: 0.06, perfectS: 0.03, nearS: 0.2, color: 0x8fe0ff });

/**
 * Líneas de velocidad (afinado de velocidad, Sep 2026). Rayas de luz que cruzan
 * el cielo más rápido que el suelo cuando el nivel va por encima de su velocidad
 * de arranque (systems/speedCues.js decide cuántas), con una ráfaga en cada
 * acelerón. Solo visual: no tocan la jugabilidad ni la sincronía. Con
 * `prefers-reduced-motion` no existen.
 */
export const SPEED_LINES = Object.freeze({
    count: 26,
    /** Rayas extra de la ráfaga de un acelerón (cruzan toda la pantalla de golpe). */
    burst: 14,
    /** Velocidad de cada raya respecto a la del mundo: aire en primer plano. */
    speedFactor: Object.freeze([1.7, 2.8]),
    /** Largo en px con intensidad 0 y 1 (cada raya varía ±40 %). */
    lengthPx: Object.freeze([46, 170]),
    thicknessPx: 2,
    /** Alpha con intensidad 0 y 1 (mezcla aditiva). */
    alpha: Object.freeze([0.12, 0.34]),
    /**
     * Franja libre sobre el suelo: el Dino salta hasta ~160 px y el ptero vuela
     * a ~115 px. Una raya ahí se confundiría con un obstáculo.
     */
    clearAboveGroundPx: 200,
    /** Primera fracción de la altura sin rayas (la ocupa el HUD). */
    topFraction: 0.16,
    /** Fundido del conjunto al aparecer y al irse (1/s). */
    fadeRate: 5,
    /**
     * Una de cada tres rayas es blanca; las otras llevan los dos colores de los
     * efectos (fx/director.js: los de la escena o los de la canción, a juego con
     * el cielo), aclarados con `pastel` de blanco. Son rayas de LUZ, finas y casi
     * transparentes: un color saturado sumado tan flojo sobre el azul de la noche
     * no se lee como luz, sino como una raya granate.
     */
    white: 0xf2f5ff,
    pastel: 0.45,
});

/**
 * Marchas (afinado de velocidad).
 *   strength    En el primer tiempo que motiva un acelerón que no coincide con
 *               un drop ni un lift, un momento más discreto que ellos (ola de
 *               partículas por el suelo y fondo avivado, sin golpe de cámara).
 *   riserPulse  En los compases previos a un acelerón, el suelo y el fondo
 *               laten también a contratiempo, cada vez más fuerte (hasta este
 *               pulso): una subida que avisa sin palabras.
 */
export const GEAR_FX = Object.freeze({ strength: 0.4, riserPulse: 0.75 });

/** Partículas ambientales (capa 2): cuántas y rango de velocidad base px/s. */
export const AMBIENT_PARTICLES = Object.freeze({ count: 80, minSpeed: 8, maxSpeed: 26 });

// --------------------------- HUD ---------------------------

export const HUD = Object.freeze({
    fontName: 'DainoHud',
    fontSize: 32,
    fontColor: 0xffffff,
    /** Caracteres precompilados para BitmapFont.install. */
    chars: '0123456789 :./-%SCOREgameovrtryain',
    /** Padding desde el borde del viewport. */
    padding: 24,
});
