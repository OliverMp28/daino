# Roadmap — Escenarios y efectos visuales (Sep 2026)

> **Qué es este documento.** El user quiere trabajar dos frentes visuales, cada uno con su propia sesión para darle el enfoque que merece:
>
> 1. **Escenario** (trabajos **T01** y **T02**): el cielo y el paisaje. Que el paso del tiempo se sienta (día → atardecer → noche con luna → amanecer) y que la arquitectura permita, más adelante, **escenas con personalidad e historia** por nivel (el ejemplo del user: un nivel con "One Day" de Piratas del Caribe con el mar en el horizonte, un barco que aparece y el destello verde).
> 2. **Efectos al ritmo de la música** (trabajo **T03**): varios efectos, progresivos, que no aparezcan todos en todos los niveles, que se integren en el escenario sin estorbar la vista, que den a cada canción su identidad de color, y un **panel dev** para activarlos por nombre ("el efecto X quítalo").
>
> Se trabaja primero el escenario. Los efectos, en otra sesión.
>
> **Autoridad.** Por debajo de 04, 05, 06, 07, `vout-integration/`, 09 y 10. Refina el doc 06 §3: la Capa 1 deja de ser "el fondo audio-reactivo" y pasa a ser **el cielo del escenario con los efectos encima** (ver §2.4). Para todo lo que es nivel, charter o sincronía, manda el 10.
>
> **Cómo se lee.** Los trabajos de este documento tienen **número global de proyecto** (índice único en [`TRABAJOS.md`](TRABAJOS.md)): **T01** escenario vivo, **T02** escenas por nivel, **T03** efectos con la música. Cada trabajo se hace en **olas** (entregas) con el número del trabajo delante: **T01.2** es la segunda ola del T01. Esos identificadores no se repiten nunca en el proyecto, así que un `T01.2` en un comentario del código solo puede ser esto. Cada ola tiene su casilla en la lista de §3: se marca `[x]` al completarla, y un trabajo se marca cuando están todas sus olas.
>
> **Estado:** T01 casi terminado (T01.1, T01.2 y T01.3 ✅; falta el playtest, T01.4). T02 en curso: diseñado entero con el user (§3, T02); T02.1 (escena por nivel), T02.2 (la Costa), T02.3 (lluvia, tormenta y nieve), T02.4 (ciudad de noche), T02.5 (Automático por el carácter de la canción) y T02.6 (historias de autor y One Day) ✅; quedan las historias siguientes (T02.7+). T03 casi terminado: rediseñado con el user (§2.11-2.17 y §3, T03); T03.1 (cimientos y control), T03.2 (el espectro en el paisaje y el pulso por astro, con dos rondas de ajustes tras jugarlo: §2.16) y T03.3 (identidad por canción: paleta y firma, §2.17) ✅; queda el playtest (T03.4).

---

> **Desde el T12 ([doc 13](13-Roadmap-Viaje-y-Enganche.md), 23 dic 2026)** cada escena pertenece a una era y puede vestir los obstáculos. La Nieve es la **Era glacial**; Costa, Lluvia y One Day son los **Mares piratas**; la Ciudad y la Tormenta tienen historia propia, y hay una escena nueva, **Prehistoria** (`valley`). Lo que aquí se dice de esos paisajes es cómo nacieron; cómo son hoy, allí. Con vestuario el juego va perfilado y el fondo puede ser claro: el guardián lo mide de otra manera.

## Índice

- [1. Diagnóstico](#1-diagnóstico)
- [2. Decisiones vinculantes](#2-decisiones-vinculantes)
- [3. Los trabajos y sus olas](#3-los-trabajos-y-sus-olas)
- [4. Orden y dependencias](#4-orden-y-dependencias)
- [5. Riesgos](#5-riesgos)
- [6. Ideas descartadas (con motivo)](#6-ideas-descartadas-con-motivo)

---

## 1. Diagnóstico

### 1.A Qué hay hoy en el fondo

Inventario antes del T01. La última columna es la clave de todo este documento: hoy **escenario y efectos viven mezclados en las mismas fórmulas**.

| Elemento | Dónde | Qué lo mueve | ¿Escenario o efecto? |
|---|---|---|---|
| Degradado del cielo (oscuro arriba, violeta en el horizonte) | `background.frag` | `uProgress`: se oscurece con la canción | escenario |
| Estrellas (celdas hash que titilan) | `background.frag` | `uTime`; los agudos las avivan | escenario + efecto |
| Sol synthwave (cian→rosa con rendijas) | `background.frag` | baja con `uProgress`; late con el beat | escenario + efecto |
| Halo del sol | `background.frag` | base constante + graves, pulso, drops | escenario + efecto |
| Glow del horizonte (rosa y cian) | `background.frag` | base constante + graves, pulso, build, flash, agudos | escenario + efecto |
| **Ondas senoidales** | `background.frag` | medios + RMS | efecto — **quitado en la T01.1** |
| Ecualizador pixel (40 barras) | `background.frag` | FFT, intensidad del tramo | efecto |
| Tinte del clímax, destello al beat, break desaturado, giro por cambio de tonalidad | `background.frag` | estructura de la canción (Olas 5 y 6c) | efecto |
| Viñeta | `background.frag` | fija | escenario |
| Montañas (2 crestas en parallax) | `entities/Scenery.js` | scroll | escenario |
| Nubes (4 siluetas oscuras) | `entities/Scenery.js` | deriva propia + parallax | escenario |
| Suelo y su línea de luz | `entities/Scenery.js` | scroll; la línea late con el beat | escenario + efecto |
| Motas (80) | `entities/ParticleLayer.js` | RMS × intensidad | efecto |
| Líneas de velocidad | `entities/SpeedLines.js` | `speedCues` | efecto de juego |
| Drop, lift y marcha: destello, golpe de cámara, ola de partículas | `GameSession.js` | eventos del chart | efecto de juego |

### 1.B El efecto borroso eran las "ondas senoidales" (quitado en la T01.1)

Lo que el user describió ("una especie de nube o difuminación con formas circulares en todo el fondo, se mueve de derecha a izquierda y palpita con el ritmo") era un resto del shader v1 del Bloque 4 que sobrevivió al rediseño:

```glsl
float wave = sin(uv.x * 14.0 + uTime * 1.1) * 0.5 + 0.5;
wave += sin(uv.y * 22.0 - uTime * 0.6) * 0.25;
col += vec3(wave) * (0.018 + mid * 0.10 + rms * 0.06);
```

- La suma de un seno horizontal y otro vertical dibuja un **cartón de huevos**: manchas redondas y difusas. La fase `14x + 1.1t` avanza hacia la izquierda.
- Es **gris** (`vec3(wave)`) y **aditivo** sobre toda la pantalla: lava los colores y emborrona el cielo.
- En el menú suma 0.018 (no se ve). En partida, con medios a 0.5 y RMS a 0.3, llega a ~0.11, y hasta ~0.18 con la música a tope, sobre un cielo de 0.02-0.18: **multiplica el brillo por zonas y late con la canción**.

Verificado con capturas de What's Up Danger en 0:24 y 0:44 (bandas de niebla gris en el tercio superior y la franja media) y después del cambio en 1:07 (cielo limpio). `uMid` y `uRMS` siguen declarados: son parte del bus de audio que usará el T03.

### 1.C Las barras del ecualizador se esconden detrás de las montañas

El user: "se ve bien, solo que a veces parece escondido". Es literal: las barras suben desde el horizonte `bin² × (0.11 + 0.09 · intensidad)` de la altura, 0.03-0.13 con la música típica y como mucho 0.20. La cordillera lejana tiene crestas de hasta ~81 unidades de 620 (0.13; se creía que 130: ver la T02.2) y **se dibuja encima** (el escenario va sobre el shader). Solo asoman por los valles. Es trabajo de la T03.1: el ecualizador necesita su propio plano, no el fondo del fondo. Desde la T02.2 las barras salen de la línea del suelo en cualquier escena (`uGround`): en la Costa el mar las tapa igual que la cordillera.

**Resuelto en la T03.2**: el ecualizador ya no está en el shader. El espectro se pinta con el paisaje de cada escena (barras que nacen de la silueta de las crestas o de los tejados, el mar por bandas, la línea del suelo) y en bandas logarítmicas (repartido en lineal, la mitad derecha quedaba vacía).

### 1.D Legibilidad: los sprites están pensados para un cielo oscuro

El dino, los cactus, el ptero, los cristales y el orbe son colores neón **sin contorno**. La franja donde se juega no es solo el suelo: va del 40 % al 97 % de la altura (el doble salto sube hasta ≈0.51, el techo de la antigravedad cae en ≈0.40-0.48, el orbe entre 0.60 y 0.77). Un día "de verdad" los borraría. Contraste WCAG medido:

| Fondo | Dino | Cactus | Ptero | Cristal | Orbe |
|---|---|---|---|---|---|
| Noche actual `#1b1230` | 16.4 | 10.0 | 6.1 | 7.1 | 6.4 |
| Cielo pastel `#8ec5ff` | 1.66 | **1.02** | 1.63 | 1.38 | 1.53 |
| Azul medio `#4a7fd0` | 3.68 | 2.25 | 1.36 | 1.60 | 1.44 |
| Azul profundo `#2f5aa8` | 6.12 | 3.74 | 2.26 | 2.66 | 2.40 |
| Azul noche `#1d3470` | 10.9 | 6.62 | 4.01 | 4.71 | 4.25 |

Con un cielo pastel el cactus desaparece (1.02:1). Para que los obstáculos rosa, violeta y naranja (luminancia ≈0.30-0.36) lleguen al 3:1 de la WCAG 1.4.11 (gráficos que hay que percibir), el fondo que tienen detrás no puede pasar de una luminancia ≈0.067. El user eligió **día azul intenso** (§2.2): cielo en azules profundos y saturados, sin tocar los sprites.

### 1.E El sol no se entiende

El user: "no reconozco si es sol o luna". Un disco cian→rosa con rendijas en un cielo nocturno con estrellas, que siempre es el mismo, no es ni lo uno ni lo otro. Con el ciclo, el sol es un sol (blanco-dorado de día, el disco synthwave con rendijas justo en el ocaso) y la luna es una luna.

### 1.F Escenario y efectos están mezclados

El halo del sol es `0.10 + 0.05·respiración` (escenario) `+ graves·0.22 + pulso·… + flash·0.25` (efecto), en la misma línea. El glow del horizonte, igual. Mientras sea así, no se puede cambiar el cielo según la hora sin tocar los efectos, ni apagar un efecto sin apagar parte del cielo. Separarlos es la base de los dos frentes.

---

## 2. Decisiones vinculantes

### 2.1 El cielo cuenta la canción (anclado a la música)

Elegido por el user frente a "reloj fijo" y "proporcional". El ciclo se deriva **en runtime** de los eventos `section` del chart (`t`, `level`, `climax`), igual que `speedCues` deriva las marchas de `world.speedChanges`: **sin campos nuevos en el chart, sin tocar el charter ni `CHARTER_VERSION` y sin re-hornear**.

- Horas del viaje (con la cordillera delante, que tapa hasta 130 unidades): 14:30 inicio → 17:15 empieza la hora dorada → ~18:13 el sol synthwave asoma sobre las crestas → ~18:50 se ha hundido → 19:30 noche cerrada → 5:00 primera luz → 6:36 el sol asoma sobre las crestas. Un día más corto empieza más tarde: el sol baja siempre al mismo ritmo (120 s de 14:30 a la hora dorada).
- **Canción larga** (cabe el viaje completo): el atardecer empieza en el límite de sección de `[max(60 s, 35 % D), inicioClímax − 20 s]` más cercano a `inicioClímax − 36 s` ("la calma antes del anochecer"); **la noche cae con el drop del clímax**; el amanecer llega en el último límite de sección tras el clímax que deje 8-26 s hasta el final (si no lo hay, en `D − 20 s` si la noche ha durado ≥ 15 s; si tampoco, el nivel acaba de noche); el sol sale al terminar la canción.
- **Sin clímax utilizable** (ausente, antes de 1:00 o chart sin estructura): el atardecer empieza en el primer límite ≥ `max(60 s, 45 % D)` y la noche cae 36 s después.
- **Canción corta**: el mismo viaje entero, más apretado (desde el T12.7). La tarde y la noche se encogen con la canción (`shortDayFraction`, `eveningMinFraction`, `dawnFraction`) y siempre sale el sol al terminar lo que se juega. Antes acababan al atardecer.
- **Tras superar el nivel** (desde el T12.7), el cielo sigue AL PASO QUE LLEVABA y se va quedando quieto bajo el panel; nunca más deprisa que jugando. Solo una historia de autor sigue hasta su última escena, despacio. Antes corría hasta el hito siguiente y parecía que el fondo se aceleraba. Tras chocar, se congela con el mundo.
- **La noche corta no da vértigo**: nada baja de cierto paso (`nightRateMax`) y una escena con noche corta puede tener su propia luna y sus estrellas más lentas (el valle). Desde el T12.10, en el valle la noche no cae sin más con el clímax: cae donde se pueda mirar el cielo (`openView`, doc 13), y su amanecer es de ceniza.
- (Reparto anterior al T12.7; el vigente lo fija la prueba.) Lo que salía para los oficiales (y queda como test de regresión, `tests/js/sky-clock.test.mjs`), atardecer / noche / alba: What's Up Danger 1:59 / 2:37 / 3:22 (canción de 3:35); Time 1:15 / 1:45 / 2:26; Dawn of Faith 1:28 / 2:00 / 2:57; Mi Fiesta 1:54 / 2:36 / 3:04; Running With the Wolves 2:00 / 2:26 / acaba de noche (el clímax dura hasta el final); HOPE atardecer en su outro (1:02-1:19); Sugar Red atardecer desde 0:16 y Last Christmas desde 0:10.

Por qué así: en una canción típica el día cubre intro, estrofas y estribillos; el atardecer cae en el puente o en la estrofa que prepara el final (la calma, el aviso de que llega la noche); la noche de neón es el clímax, y el amanecer es la resolución. Es el arco emocional de casi cualquier canción, y es la filosofía del proyecto desde la Ola 5: "la sensación de final sale de la canción, no de un temporizador".

### 2.2 Día azul intenso; la luz tiñe el escenario, nunca el juego

- Elegido por el user frente a "día claro + contorno en los sprites". De día el cielo es de azules profundos y saturados, con el sol blanco-dorado, las nubes blancas y las montañas en azul de sombra.
- Los colores del juego significan algo (rosa = peligro aéreo, violeta = antigravedad, oro = vuelo, naranja = orbe). **La hora tiñe cielo, nubes, montañas y suelo; nunca el Dino, los obstáculos, los portales ni el túnel.**

### 2.3 Todo cielo pasa el guardián de legibilidad

`scenes/readability.js` mide, para cada hora de cada escena y en cada altura donde puede haber juego, el contraste de los colores del juego con lo que tienen detrás (cielo a esa altura y montañas). Las alturas y los colores salen del registro de obstáculos y de la paleta del pixel art: un obstáculo nuevo entra solo en la prueba. Umbrales: **4.5:1 el Dino**, **3:1 el cactus** (WCAG 1.4.11) y **2.5:1 los obstáculos de color y los portales**. El último se calibró con una maqueta de tres cielos de día con los sprites reales: con 3:1 el cielo de la franja jugable tendría que ser más oscuro que el azul puro (`#0000ff` tiene luminancia 0.072) y el día se lee como tarde avanzada; con 2.5:1 el ptero rosa sobre azul intenso se lee sin problema por la diferencia de tono. No se miden el disco del sol ni la luna (locales, se cruzan en décimas). Es un test: una paleta nueva, o una escena nueva, que borre un obstáculo no pasa.

### 2.4 Escenario ≠ efectos

- **Escenario**: lo que existe aunque no suene nada. Depende de la hora (y de la escena), nunca del audio.
- **Efecto**: lo que reacciona a lo que suena o a la estructura. Tiene **nombre**, vive en un registro (T03.1) y se puede apagar.
- Las bases constantes del halo del sol y del glow del horizonte pasan a la paleta del cielo. Lo que late se queda como efecto, igual que está, hasta la T03.1.

### 2.5 Una escena es un registro

Una escena declara su paleta, su ciclo, sus astros (dónde sale y se pone el sol, cómo es la luna) y sus capas (`ridge`, `clouds`, `ground`… y en el T02 `sea`, props y cues). Añadir una escena es una entrada del registro más, si hace falta, un tipo de capa nuevo. Nada del juego ni del charter cambia.

### 2.6 El menú, al atardecer synthwave

Elegido por el user frente a "hora real del jugador" y "noche con luna": sol con rendijas tocando el horizonte, cielo rosa y violeta, primeras estrellas arriba. Es el aspecto de siempre del menú, ahora coherente con el ciclo. El paso menú → partida va por el fundido a negro que ya existe.

### 2.7 Todo lo que se ve tiene nombre

Cada elemento del escenario (y, desde la T03.1, cada efecto) tiene un id y una etiqueta en español, y un interruptor en el panel dev. Así el user y el desarrollo hablan de lo mismo ("la neblina del horizonte", "el filo de las crestas") en vez de adivinar.

### 2.8 Un escenario tiene tres capas (T02, con el user)

1. **Ambiente** (dónde pasa): genérico y reutilizable (la Cordillera, la Costa, la lluvia…). Está en un **inventario cerrado y probado**: quien sube un nivel elige entre los ambientes curados (pasan el guardián y se ven bien). Por dentro, lugar y clima se componen (una capa de lluvia sirve para cualquier lugar); fuera se enseña una lista de ambientes.
2. **Arco del ambiente** (qué le pasa con la canción): automático. Lee la hora y la estructura del chart, **nunca la señal en vivo** (eso son efectos, §2.4): el cielo del T01, el faro que se enciende al anochecer, la tormenta que arrecia hacia el clímax. Es la personalidad que reciben los niveles de la comunidad sin que nadie programe nada.
3. **Historia de autor** (de UNA canción): momentos coreografiados y props propios, hechos en código, montados sobre un ambiente (One Day = Costa + su historia). Solo en oficiales (o, en el futuro, en un nivel de la comunidad destacado a mano). **Nunca en el inventario**: el barco pirata no puede acabar en un reguetón.

### 2.9 La escena no toca el juego

Ni el chart, ni las marcas, ni los obstáculos. Por eso el autor de un nivel puede cambiar su ambiente **siempre**, también publicado (a diferencia de la dificultad). Un id que un cliente no conozca (una escena más nueva que él) se juega con la de siempre.

### 2.10 Una historia se ancla a su canción

A eventos de la canción (`planSky(...).events`, el clímax, los drops, el final), nunca a segundos puestos a mano: sobrevive a un re-charteo y a un analizador nuevo. Nada con forma de obstáculo en el escenario (§6: los pájaros).

### 2.11 Un efecto es una entrada de registro; el director decide cuánto (T03, con el user)

Cada efecto tiene nombre, familia, plano, condición, coste y protección de lo que se juega (`fx/registry.js`). **Cuánto se ve en cada instante lo decide un solo sitio**, el director (`fx/director.js`), como producto de cinco capas, cada una con una sola responsabilidad:

| Capa | Decide | Dónde vive |
|---|---|---|
| Escena | Dónde pueden vivir los efectos, su espectro propio y qué veta | `scene.fx` y sus capas (`scenes/registry.js`) |
| Hora del cielo | Qué astro lleva el pulso (el sol de día, las estrellas de noche) y si hay sitio para la luz | `when` del efecto; el limitador |
| Canción | Su paleta y, si le pega, su firma (T03.3, §2.17) | `fx/casting.js` (servidor), `levels.fx_auto`, `fx/identity.js` |
| Arco | Cuándo y cuánto: intro mínima, clímax máximo | intensidad del tramo (`songDirector`) |
| Jugador y equipo | El máximo: Completos, Suaves o Mínimos; el tier bajo apaga los caros | `settings`, `RenderProfile` |

Los pintores (el shader, las capas del escenario, las motas, las líneas, los momentos de la partida) solo leen el nivel de su efecto. **Familias = huecos**: un nivel lleva como mucho un efecto de espectro y una firma, así que no se amontonan por construcción. Los efectos son solo visuales: ni el chart ni el juego los leen.

### 2.12 La franja jugable está protegida por un limitador

Lo que se juega (colores neón sin contorno) se lee porque el fondo es oscuro, y de día el cielo ya está en el límite (§1.D). Los efectos son luz que se suma encima. En vez de vigilar la fórmula de cada uno, **toda la luz de los efectos pasa por un limitador** dentro de la franja jugable (del suelo a 364 unidades): nunca sube el fondo por encima de un techo de luminancia. Un efecto nuevo queda protegido sin hacer nada. Dentro de la franja, además, nada tiene forma de obstáculo ni se mueve como uno.

### 2.13 La escena manda sobre los efectos

Una escena puede declarar su política (`fx`: qué permite o veta, cuánto atenúa, de qué color van, qué se aparta en sus instantes clave). Los ambientes no declaran nada. Una historia de autor es dueña de su horizonte, su sol y su mar y lo declara: **sin casos especiales en el shader ni en la partida**. El color de los efectos nunca tiñe los sprites ni el escenario.

### 2.14 Las luces se ven cuando oscurece; los efectos se hacen con el escenario

Los efectos se construyen con piezas del propio paisaje (su silueta, su mar, sus estrellas, su suelo), no como capas encima. Y siguen al cielo: de día, cuando detrás de lo que se juega no cabe luz, la música se ve en lo que no la necesita (las barras del espectro son silueta oscura, el cielo respira oscureciéndose entre golpes, el filo de las crestas y la línea del suelo laten); al atardecer las barras se encienden, y de noche (que cae con el clímax, §2.1) son luz. La progresión sale sola de la canción. **La música tiene que sentirse a cualquier hora** (playtest): proteger lo que se juega no puede dejar el día sin efectos.

### 2.15 Nada de pantalla destella más de tres veces por segundo

Lo que late con el pulso (hasta 6 veces por segundo en una subida a contratiempo) no llega a ser un destello: su cambio de luminancia se queda por debajo del umbral de la WCAG 2.3.1, con margen. Los destellos de verdad (el del drop) van sueltos. Lo prueba un test.

### 2.16 El color de un efecto va a juego con lo que tiene detrás (segundo playtest, con el user)

"Las barras se ven grisáceas: son rojizas y con el fondo azulado queda raro." Un efecto no trae un color fijo: trae una intención (un cálido y un frío) y **el cielo de la hora dice cómo se ve** (`fx/tones.js`). Cuatro reglas, las mismas para cualquier escena, hora, paleta o efecto nuevo:

- **A juego con el cielo.** Un color de efecto no queda a más de 70° de tono del cielo que tiene detrás: dos colores lejanos, mezclados, pasan por el gris. Lo hace el director con los dos colores de los efectos; los pintores no saben nada. Los colores que fija una escena (una historia de autor) son parte de su paleta y no se tocan.
- **Bajo el techo, solo tonos que brillan en oscuro.** A la luminancia que deja la franja jugable (§2.12), un añil, un violeta o un magenta siguen siendo color; un rojo es un granate y un cian o un amarillo, un gris. Lo que pinta color dentro de la franja usa ese arco.
- **Del cálido al frío se va por el tono**, no en línea recta por sRGB, que pasa por un malva sucio.
- **Nada pasa de sombra a luz con un solo color.** A mitad de camino mediría lo mismo que su cielo y desaparecería. Se hace en dos partes (la barra se enciende de la punta hacia abajo).

Lo protege un test que recorre todas las escenas y horas.

### 2.17 La identidad de los efectos es de la canción: una paleta que el cielo admite y, como mucho, una firma (T03.3, con el user)

Cada canción tiene **su paleta** y, solo si le pega de verdad, **su firma** en el cielo. Las reparte el servidor por cómo suena, con el mismo motor que el escenario Automático (retratos de dos o más condiciones, encaje y ventaja mínimos, y red). El autor no elige.

- **Una paleta solo elige dentro de lo que el cielo admite.** El cielo de detrás del juego va siempre del azul al magenta (tono 265°-339° en todas las escenas y horas) y un color de efecto no queda a más de 70° de él (§2.16): caben los tonos del cian al rosa. Medido, un naranja o un oro se vuelven rosa de día y de noche, y el oro salta de cian a rosa a media tarde. No hay paletas cálidas, salvo en las historias de autor, que traen sus colores.
- **Una paleta entra si pasa tres medidas** en todos los ambientes y horas (`fx/paletteCheck.js`, con test): **estable** (su tono no salta entre horas vecinas), **viva** (conserva su croma tras ponerse a juego con el cielo) y **distinta** de las demás. Mejor cuatro distintas que cinco parecidas.
- **Una firma como mucho, y con red.** Sin un encaje claro, la paleta de siempre (Neón) y ninguna firma: una propuesta equivocada es peor que ninguna.
- **Una firma es una luz del cielo nocturno.** De día no existe. En los ambientes de **cielo cerrado** (Lluvia, Tormenta) la veta su política: la firma de ese nivel es su clima. En la **Nieve** la aurora sí se ve (su nevada esconde las estrellas para que no se confundan con los copos, no el cielo); la lluvia de estrellas, que son estrellas, no.
- **El reparto es de la canción; verlo depende de la escena y de la hora.** Se guarda lo que le pega a la canción (`levels.fx_auto`), valga o no para el escenario de hoy: si su autor cambia de escenario, la firma aparece o se aparta sola. Lo decide el director al jugar, sin casos especiales.
- **Se calcula en el servidor y el cliente solo lee.** El reparto no viaja en el bundle, no toca el chart (un nivel público también lo recibe) y el servidor no guarda listas de paletas: un cliente ignora el id que no conoce y cae en lo de siempre.
- **La luz que se suma a un cielo oscuro va en colores vivos.** Un color pálido sumado a medias no se lee como luz, sino como polvo.

---

## 3. Los trabajos y sus olas

### Lista de control

- [ ] **T01 — Escenario vivo**: el cielo y el paisaje cuentan la canción.
  - [x] T01.1 — Quitar la niebla borrosa del fondo (Sep 2026).
  - [x] T01.2 — Ciclo del cielo (día, atardecer, noche con luna, amanecer) anclado a la canción, escenario en capas y panel dev "Cielo" (Sep 2026).
  - [x] T01.3 — Luna con más detalle y magia (Sep 2026).
  - [ ] T01.4 — Playtest humano del ciclo y ajustes de tablas.
- [ ] **T02 — Escenas con personalidad e historia**: cada nivel puede tener su escenario (§2.8-2.10).
  - [x] T02.1 — Escena por nivel: base de datos, manifest, selector de quien sube, runtime y carga bajo demanda (Sep 2026).
  - [x] T02.2 — La Costa: horizonte despejado, mar con reflejos, islas, faro y arena (Sep 2026).
  - [x] T02.3 — Clima como capa: lluvia/tormenta y nieve, y ambientes compuestos (Sep 2026).
  - [x] T02.4 — Ciudad de noche (Sep 2026).
  - [x] T02.5 — Automático por el carácter de la canción (Sep 2026).
  - [x] T02.6 — Historias de autor, empezando por One Day (Sep 2026).
  - [ ] T02.7+ — Una ola por cada historia nueva.
- [ ] **T03 — Efectos al ritmo de la música**: lo que reacciona a lo que suena.
  - [x] T03.1 — Cimientos y control: registro, director, limitador de la franja jugable, política por escena, ajuste del jugador y panel dev "Efectos" (Oct 2026).
  - [x] T03.2 — El espectro en el paisaje y el pulso por astro (Oct 2026).
  - [x] T03.3 — Identidad por canción: paletas medidas contra el cielo, reparto en el servidor y firmas (aurora, lluvia de estrellas en el clímax) (Oct 2026).
  - [ ] T03.4 — Playtest humano y afinado; coste de cada efecto con GPU real.

---

### T01 — Escenario vivo

#### ✅ T01.1 — Quitar la niebla borrosa (Sep 2026)

Ver §1.B.

#### ✅ T01.2 — Ciclo del cielo y escenario vivo (Sep 2026)

##### Qué se construyó (y en qué se desvió del plan, con motivo)

- **Núcleo puro** `resources/js/game/scenes/`, sin Pixi y probado en Node:
  - `color.js`: hex↔sRGB, OKLab (para interpolar sin grises sucios: del azul del día al naranja del ocaso en sRGB sale un marrón) y contraste WCAG.
  - `palettes.js`: `SKY_PALETTES.synthwave`, keyframes por **elevación del sol** (tarde y alba con listas propias, que comparten el pleno día y la noche cerrada: pasar de una a otra no da saltos), `samplePalette` sin asignaciones por frame.
  - `skyModel.js`: `skyStateAt(hora, escena, out)` → sol (posición, tamaño, colores, rendijas, halo), luna, estrellas (visibilidad y giro), lucero, colores de cielo, nubes, montañas y suelo; `skyColorAt` (el mismo degradado que el shader, para el guardián y el CSS); `SKY_PHASES`.
  - `skyClock.js`: `planSky` (§2.1) con `SKY_HOURS`, `SKY_RULES` y `SKY_CYCLES` (`journey`, y `fixed` para escenas de hora quieta); `hourAt`, `timeAtHour`, `phaseAt`, `events` (`eveningStart`, `sunDown`, `nightfall`, `dawnStart`, `sunrise`: los anclajes para los cues del T02) y `epilogue`.
  - `registry.js`: `SCENES` (la "Cordillera"), `SKY_ELEMENTS` (lo que pinta el shader, con su hueco en `uShow0/uShow1`), `sceneElements`, `resolveScene`, `sceneCycle`.
  - `readability.js`: el guardián (§2.3).
- **`assets/palette.js`**: la paleta del pixel art sale de `pixelart.js` (que importa Pixi) para que el guardián mida los mismos colores que se dibujan.
- **Shader v3** (`background.frag`, `audioFilter.js`): grupo `skyUniforms` aparte de `audioUniforms`. Cielo de tres paradas con neblina pegada al horizonte; sol blanco-dorado de día que en la hora dorada crece, se calienta y gana las rendijas; luna pixelada con mares y halo frío; estrellas de una celda que salen de arriba abajo (las brillantes antes) y **giran** alrededor de un polo fuera de pantalla (~15° en una noche: el paso del tiempo); lucero de la tarde y del alba; estrella fugaz rara (una franja de 7 s de cada ~3). Lo que late (halo del beat, glow del horizonte, ecualizador, tinte del clímax, destello, break, giro de tonalidad) sigue igual como efecto. Las bases constantes del halo y del glow pasaron a la paleta. `uProgress` ya no existe (y `songDirector.progress`, que solo servía para poner el sol, tampoco).
- **Escenario en capas** (`entities/scenery/`: `Ridge.js`, `Clouds.js`, `Ground.js`, `index.js` con `LAYER_TYPES`); `entities/Scenery.js` pasa a compositor. Crestas dibujadas en blanco y teñidas por la hora, con un **filo** de luz en la cresta (el sol bajo al atardecer, la luna de noche). Nubes redibujadas en claros (dos formas) con filos de arriba y de abajo derivados del propio sprite (`edgeRows`): blancas de día, doradas por debajo al atardecer, siluetas con filo plateado de noche; su **cobertura** depende de la hora (pocas a mediodía, muchas en el ocaso, cielo despejado de noche): una que sobra se deshace donde está y una que falta entra por la derecha. Los números del escenario salieron de `config.js` (`SCENERY` solo conserva `menuSpeed`) a la escena.
- **Cableado**: el engine es dueño de la escena y de la hora (`setSkyHour`, `setScene`, `getSky`, `getScene`, `setSkyElementVisible`, `setAudioFxEnabled`); la `GameSession` calcula su plan al construirse, empuja la hora cada frame y, tras ganar, reproduce el **epílogo** bajo el panel (desde la hora que se estaba viendo); `AppController` devuelve el cielo del menú al entrar en MENU. Con `prefers-reduced-motion`, el engine vuelca el cielo en `--daino-sky-top/mid/horizon` (≤ 2 Hz) y el degradado del body los usa.
- **Panel dev "Cielo"** (`ui/devTools.js`): hora y fase, anclas del nivel en curso, fijar hora con un deslizador, "Recorrer el ciclo" (de 14:30 a 7:00 en 24 s), efectos del audio sí/no, selector de escena y un interruptor por elemento con nombre.

Desviaciones del plan:
- **El momento synthwave, a 4.5° y no en el horizonte.** Con el sol a 0° el disco queda detrás de la cordillera. El keyframe `SUNSET` se puso con el sol asomando sobre las crestas (ajustado con capturas), y el menú a esa hora (18:12). *(Corrección de la T02.2: aquí se escribió que la cordillera lejana "tapa hasta 130 unidades". Sus crestas llegan a ~81 y sus valles bajan casi al suelo: el hash de las alturas devolvía [−0.5, 0.5) y no [0, 1). El dibujo no cambió; los números y el guardián, sí.)*
- **El sol vive a la derecha: sale en x 0.72 y se pone en 0.82.** Con la salida al este de verdad (x ≈ 0.3), el sol del amanecer caía en la zona que se lee justo delante del Dino y su halo lavaba a los obstáculos. Y saliendo en 0.62, el panel de resultados (que ocupa ~0.33-0.67) tapaba el epílogo. La luna sí cruza el cielo entero.
- **El halo del sol, antes que el disco.** Sumado encima quemaba el disco a blanco y se perdía el degradado dorado→rosa del ocaso; con máscara aparecía un anillo oscuro. Ahora se pinta el resplandor y el disco encima, como un objeto delante de su propia luz.
- **Neblina de día casi nula y horizonte más oscuro de lo previsto.** La franja de 40-58 unidades (justo sobre la cordillera) es donde vuela el ptero: con la neblina prevista bajaba de 2.5:1. El brillo del día lo dan el sol, las nubes y la parte alta del cielo.
- **Umbral de 2.5:1 para los obstáculos de color** en vez de 3:1 (§2.3, con la maqueta).
- **Halo ancho del sol de día reducido** (0.30 → 0.16): las primeras capturas mostraban medio cielo lavado.

##### Verificación — hecha, con medidas reales

- **Tests**: `tests/js/sky-clock.test.mjs` (8: los 8 oficiales como regresión, 500 estructuras sintéticas con hora monótona y continua, noche en el drop, sin estructura, epílogo, ciclo fijo) y `tests/js/sky-model.test.mjs` (10: sol, luna, estrellas y lucero por hora, la luna cruza y el cielo gira, el menú synthwave, continuidad del color, **guardián a 620 horas** — cada 3 minutos de 0:00 a 7:00 del día siguiente — sin un fallo, el guardián detecta un cielo pastel, nubes por encima del juego, registro completo, degradado CSS). **295 JS** en verde; PHP y Python sin tocar.
- **Continuidad**: el minuto de cielo que más cambia (el ocaso, 18:13) se mueve 0.0126 en OKLab; un salto visible es del orden de 0.05.
- **E2E** con Playwright contra el servidor de Vite, What's Up Danger entero sin colisiones y sin forzar la hora. Hora medida en la partida: 0:30 → 15:12 · 1:40 → 16:49 · 1:58 → 17:13 · 2:08 → 17:46 (hora dorada) · 2:22 → 18:36 (ocaso) · 2:32 → 19:11 (crepúsculo) · 2:38 → 19:41 (noche, el drop del clímax cae en 2:37) · 2:55 → 23:14 · 3:15 → 3:25 · 3:27 → 5:32 (alba) · 3:34 → 6:28; fin 6:36 y, tras el epílogo, 7:00 bajo el panel. **60 FPS en todas las fases** (media 16.67 ms, p95 17.1 ms, en 1280×720). La pausa congela el cielo. Sin errores de consola.
- Capturas a cada hora en el menú y en partida (con obstáculos y HUD); `prefers-reduced-motion` emulado: el degradado CSS y los tintes siguen la hora; el panel dev apaga cada elemento por su nombre.
- **Bundle**: 185.46 KB gzip (176.04 antes, umbral 200). Los módulos nuevos pesan 9.87 KB gzip frente a 1.54 del `Scenery.js` anterior; el resto es el texto del shader, que crece 3.4 KB porque sus comentarios viajan en el bundle (`vite-plugin-glsl` con `compress: false`).

##### Limitaciones que quedan

- **Falta el playtest humano** del reparto de horas (¿se siente la calma antes de la noche?, ¿el amanecer del final llega a tiempo?). Todo está en tablas: `SKY_HOURS`, `SKY_RULES`, las paletas y la escena, y el panel dev deja ver cualquier hora al momento.
- **Alba rápida si el outro es corto**: en What's Up Danger dura 13 s (de noche a sol asomando).
- **Si el clímax dura hasta el final** (Running With the Wolves) el nivel acaba de noche; el amanecer solo se ve en el epílogo, tras ganar.
- El disco del sol cruza el carril de los obstáculos en el ocaso y el amanecer (pequeño y en décimas; ya pasaba con el sol de antes).
- Con `prefers-reduced-motion` no hay sol, luna ni estrellas: solo el degradado y los tintes.
- En pantallas de muy poca altura de mundo (< ~450) las nubes no caben por encima del juego y no salen.
- La luna siempre llena: las fases (una por nivel, por ejemplo) son personalidad del T02.
- Los comentarios del shader viajan en el bundle: `compress: true` de `vite-plugin-glsl` solo en build ahorraría ~2-3 KB gzip (probarlo con el bundle real antes; T03.3 o Bloque 8).

#### ✅ T01.3 — Luna con más detalle y magia (Sep 2026)

Tras ver la T01.2, el user: la luna "se ve muy simple al moverse con esos píxeles grandes… poco mágica". Sigue siendo pixel art, pero:
- A **media celda del arte** (solo la luna): más detalle sin salirse del estilo.
- **Volumen**: esfera iluminada desde arriba a la derecha con el brillo en 5 escalones (como un sprite con su paleta); sombra fría y luz cálida.
- **Mares** con ruido suave y **5 cráteres** con el borde encendido.
- **Magia alrededor**: corona cercana, luz ancha que baña el cielo, halo lunar tenue en anillo (~3.4 radios) y un destello que titila en su borde.
- Radio de 0.042 a 0.05 del alto de pantalla. El resplandor usa el mismo borde pixelado que el disco: con el círculo exacto quedaba un contorno de celdas oscuras.

#### ⬜ T01.4 — Playtest humano del ciclo

Jugar niveles largos y cortos y ajustar las tablas (`SKY_HOURS`, `SKY_RULES`, `palettes.js`, la escena): ¿se siente la calma antes de la noche?, ¿el amanecer final llega a tiempo?, ¿el día se lee como día? El panel dev "Cielo" enseña cualquier hora al momento. Con esto se marca el T01.

### T02 — Escenas con personalidad e historia

#### Diseño (con el user, Sep 2026)

El user abrió el T02 con preguntas antes de construir nada: ¿es solo para One Day (aún no está en el catálogo)?, ¿para qué canciones y cómo se eligen?, ¿cómo se desarrolla un escenario propio?, y sobre todo: ¿cómo encaja con que la gente suba sus canciones y cree niveles sin código? Un inventario de escenarios le parecía bien para lo genérico (lluvia, playa), pero no para la personalidad de un nivel. La respuesta es el modelo de tres capas (§2.8).

**Qué es viable y qué no:**

| Opción | ¿Viable? | Por qué |
|---|---|---|
| Inventario de ambientes, elegido por quien sube | ✅ | No toca chart ni marcas: se puede cambiar siempre (§2.9) |
| Arco automático de cada ambiente | ✅ | Es el mecanismo del cielo del T01, generalizado |
| Historias de autor en los oficiales | ✅ | En código, ancladas a eventos de la canción (§2.10) |
| "Automático" por el carácter de la canción | ⚠️ | Como el reparto de modos; el audio no dice "piratas" ni "triste" con fiabilidad: solo encajes claros y, si no, la Cordillera |
| Historia de autor para un nivel destacado de la comunidad | ⏳ | Viable, pero es trabajo a mano |
| Momentos genéricos colocados por quien sube | ⏳ | Solo con el editor (Ola 7, aplazada) |
| Subir imágenes o dibujar escenarios | ❌ | Moderación, derechos, estilo pixel y guardián de legibilidad |
| Elegir por título o letra, o con IA | ❌ | Sin modelos pesados (servidor pequeño), derechos, fiabilidad |
| Historias de autor en el inventario | ❌ | Lo que el user descarta: pierden su sentido |

**Qué canciones tienen historia y cómo se eligen:** un oficial con imágenes reconocibles que se puedan contar en el cielo evocándolas (sin logos ni personajes), con momentos donde anclarlas (clímax, drop, final), y solo si aporta. Candidatas del catálogo actual, por confirmar: Running With the Wolves (lobos y aurora), Time (si es la de Origen: la ciudad que se pliega), What's Up Danger (si es la de Spider-Verse: la ciudad y el salto de fe, que ya coincide con la antigravedad).

**Decisiones del user:**
- **Automático = por el carácter de la canción, con red** (T02.5): el análisis del servidor propone un ambiente solo si el encaje es claro, se mide con los oficiales antes de encenderlo y quien sube ve la propuesta. Si no hay encaje claro, la Cordillera.
- **One Day primero**; las demás historias, una ola cada una.
- **Aún no hay MP3 de One Day**: la historia se construye y se prueba con otra canción, y se hornea como oficial cuando llegue.
- **Primera tanda de ambientes: Costa, lluvia/tormenta, nieve y ciudad de noche.**

#### ✅ T02.1 — Escena por nivel (Sep 2026)

- **Registro** (`scenes/registry.js`): cada escena declara `kind` (`ambient`/`story`), `selectable`, `blurb` (su línea del selector) y `horizonRise`. `SELECTABLE_SCENES`, `AUTO_SCENE`, `SCENE_ID_PATTERN` y `playSceneId(level)`: la elegida si este cliente la conoce; si no, la de siempre (hasta la T02.5).
- **Servidor**: migración `012_add_level_scene.sql` (`levels.scene VARCHAR(32)`, NULL = Automático, CHECK del formato con `BINARY`: con la colación de la tabla, `REGEXP` no distingue mayúsculas); `Services/SceneCatalog.php` (ambientes elegibles, espejo del registro vigilado por un test JS); `Level` (`scene` en `LIST_COLUMNS`, `create` y `updateMetadata`); `LevelPresenter` lo expone; `POST /api/levels/{id}/scene` (`changeScene`: solo el autor, 404 a los demás, 422 si no es elegible, en cualquier estado); el seeder de oficiales lee `scene` del manifiesto (una historia de autor solo llega así).
- **Cliente**: selector "Escenario" en la ficha de los niveles propios (Automático + ambientes, con una muestra del cielo de cada uno calculada con el modelo del cielo: `catalogModel.sceneChoiceView`/`sceneSwatch`); en los ajenos, "Escenario: Costa" entre los datos. `publishTracker.changeScene`.
- **Runtime**: `AppController` carga la escena del nivel (`request.level`, o el nivel propio de una canción local) con `engine.loadScene` mientras sigue el aviso de carga, la pone en `startAttempt` ANTES de crear la sesión (su plan del cielo usa el ciclo de la escena) y el menú vuelve a la de siempre bajo el fundido.
- **Carga bajo demanda**: `entities/scenery/index.js` separa `LAYER_TYPES` (en el bundle: cordillera, nubes, suelo) de `LAZY_LAYER_TYPES` (`import()` literal: mar y faro, 2.7 KB gzip en sus chunks). `engine.loadScene` (async, cae a la Cordillera si el chunk no llega) y `setScene` (síncrona con la escena cargada; desde el panel dev, la carga y la pone al llegar salvo que se pida otra).
- **Panel dev**: el selector de escena carga la que se elija y sigue a la escena vigente (la del nivel en partida).

#### ✅ T02.2 — La Costa (Sep 2026)

- **Horizonte por escena**: `horizonRise` (120 en la Costa). El engine pasa al shader `uHorizon` (el horizonte del cielo) y `uGround` (la línea del suelo, donde se anclan los efectos: el ecualizador sigue saliendo del suelo, tapado por el mar como por la cordillera). Sol, luna, estrellas, lucero y neblina ya iban en fracciones del cielo: el sol se pone en el agua a la vista. Con reduced motion, el degradado CSS termina en la línea del mar (`--daino-sky-horizon-offset`).
- **El mar** (`entities/scenery/Sea.js`, bajo demanda): pixel art en 7 bandas más finas cuanto más lejos, cada una con el color del agua a su distancia (`skyModel.seaColorAt`: refleja el cielo, más a ras del horizonte y menos en la orilla, y se oscurece; el agua profunda la pone la escena, `sea.deep`); crestas en 6 filas con parallax por profundidad que cabecean en dos fotogramas; **reflejo del sol y de la luna** (`seaGlint`): una columna de guiones que titila bajo el astro, larga y encendida con el sol bajo, apagada al ponerse, y plateada de noche. Capa Pixi y no shader: el mar se ve también con reduced motion (sin el reflejo, porque tampoco hay sol ni luna).
- **Islas**: la capa `ridge` gana `anchor: 'horizon'` y `gaps`/`gapRun` (tramos hundidos en rachas): islas y cabos sobre la línea del mar, con el filo de luz de las crestas.
- **El faro** (`entities/scenery/Lighthouse.js` + `lighthouseArt.js`, bajo demanda): torre a rayas en un cabo, teñida con el color de lo lejano. Su arco: la lámpara se enciende al anochecer (con la elevación del sol) y gira toda la noche (el haz se estira y se encoge al girar y la lámpara destella cuando apunta hacia quien mira); al amanecer se apaga. Tan lejos que cruza la pantalla en 3-4 minutos: entra por la derecha al empezar y sigue a la vista cuando anochece.
- **Arena**: `Ground` gana `params.sprite`; tira `groundSand` (paleta `A`/`a`/`b`) en `pixelart.js`, que también gana `artTexture(key, rows)` para que las capas bajo demanda traigan su propio arte.
- **Guardián de legibilidad con cualquier capa**: `scenes/backdrops.js` dice qué pone detrás del juego cada tipo de capa (montañas e islas, mar, faro; nubes y suelo nada) y a qué alturas; un tipo sin entrada hace fallar la prueba. `readability.js` lo usa y el cielo empieza en el horizonte de la escena.

**Hallazgos (y lo que cambió fuera de la Costa):**
- **El hash de las crestas devolvía [−0.5, 0.5), no [0, 1)**: el último `^=` deja un entero con signo. La cordillera se dibujaba con alturas `baseRise ± jag/2` (crestas lejanas de ~1 a ~81, no de 40 a 130). Arreglado (`entities/scenery/ridgeShape.js`) y la cordillera reescrita con `baseRise` −5 y −10: **se dibuja idéntica** (diferencia 0 medida en 4 anchos de vista). Las islas y el mar, que usan el hash como [0, 1), dependían del arreglo.
- **El guardián del T01 medía una cordillera que no existía**: daba por tapado el cielo por debajo de 40 unidades, pero los valles bajan casi al suelo. Ahora mide la forma real (la de la vista más ancha, que contiene a las demás). Con la forma real, la Cordillera fallaba **439 veces** entre el atardecer y el alba: la neblina del horizonte borraba el cristal afilado, el cristal y el portal de la antigravedad a 8-32 unidades; y en la Costa, con el horizonte a la vista, el orbe. **La neblina de las horas cálidas y de luz baja quedó a la mitad** (`GOLDEN`, `SUNSET`, `SUN_DOWN`, `BLUE_HOUR`, `BLUE_DAWN`, `PINK_DAWN`, `SUNRISE`, `LATE_AFTERNOON`, `MORNING` y `LATE_MORNING`; las noches conservan la suya, que es oscura). Las dos escenas pasan con 0 fallos a 620 horas. En el menú el cambio casi no se ve (comparado con una captura del menú del T01).
- **En producción, un chunk bajo demanda que importa Pixi rompía el juego entero**: el reparto por defecto de Rolldown partió Pixi en varios chunks que se importaban en círculo y el build no arrancaba ("Class extends value undefined" en el chunk del CanvasRenderer). En desarrollo no pasa (Vite no parte nada). `vite.config.js` pone **Pixi entero en su propio chunk** (`advancedChunks`). Verificado con el build real: menú, un oficial en la Costa (el mar y el faro se descargan al empezarlo) y una canción local (análisis en el Worker y charter bajo demanda).

**Desviaciones del plan:**
- El cargador de escenas vive en `entities/scenery/index.js` (junto a los tipos de capa), no en `scenes/sceneLoader.js`: el núcleo `scenes/` es puro y sin Pixi.
- La neblina se tocó en la paleta y no con un factor por escena: la necesitaban las dos escenas.
- El brillo del horizonte que late con los graves (un efecto) ahora se ve entero sobre el mar, como una línea de neón; en la Cordillera asomaba por los valles. Se deja como está: su plano y su fuerza son de la T03.1.

**Verificación — hecha, con medidas reales:**
- **Tests**: `tests/js/scenes.test.mjs` (11: registro, lista elegible igual en PHP y JS y mismo patrón que la migración, cada capa con fondo declarado e implementación, escenas del manifiesto, `playSceneId`, selector, el mar sin saltos y más oscuro en la orilla, el reflejo, las islas y la cordillera idéntica, el guardián mide el mar, el guardián mide la forma real y la neblina cabe justa); guardián a 620 horas en las dos escenas. `tests/php/SceneTest.php` (6) y el seeder con escenario en `CatalogTest`. **306 JS, 78 PHP.**
- **E2E** con Playwright y una sesión de prueba: el autor elige Costa en la ficha de su nivel privado (petición, respuesta y BD), lo juega con su MP3 y la partida va en la Costa; un oficial con `scene = coast` en la BD se juega en la Costa desde el catálogo (el mar y el faro se descargan al empezar), acaba bajo el panel con el epílogo en el mar y el menú vuelve a la Cordillera. **60 FPS** en partida en la Costa de día (media 16.64 ms, p95 17.0) y de noche (16.89, p95 17.1), 1280×720. Capturas a cada hora con obstáculos y HUD; reduced motion con el degradado hasta el mar. Sin errores de consola.
- **Bundle** (build real): el chunk principal pasa de 186.1 a 77.9 KB gzip porque Pixi va aparte (140.7 KB); lo que se carga al arrancar suma 220.8 KB frente a 219.2 (principal + Geometry, +1.6). La Costa, 2.7 KB aparte, solo al empezar un nivel con ella.

#### ✅ T02.3 — Clima como capa: lluvia, tormenta y nieve (Sep 2026)

**El arco del ambiente** (§2.8, capa 2), ya como mecanismo general:
- `scenes/weather.js` (puro): una escena declara `arc`, curvas `[[hora, valor]]` en horas continuas (12:00 a 36:00; las 5:00 son 29) para `overcast`, `rain`, `lightning`, `snow` y `windows` (`ARC_KEYS`). `arcAt(escena, hora, out)` las muestrea. **Van por hora, no por segundos**: como la hora ya sigue la estructura de la canción (la noche cae con el clímax y el alba llega con el final), una curva que sube hacia la noche sube hacia el clímax. La tormenta estalla con él sin leer nada más del chart y sin tocar el charter.
- **Cielo encapotado**: `scene.overcast {tint, mix, dark}`. `skyModel.overcastStateAt` vela en OKLab, con la fuerza del arco `overcast`, el cielo, el sol (el disco hacia el color del cielo, halo y brillo apagados), la luna, las estrellas y el lucero, las nubes (más cobertura y más opacas), las montañas, su filo y el suelo. `state.arc` lleva además los colores de la lluvia y de la nieve, sacados del cielo de esa hora: las gotas y los copos se tiñen con la luz.

**Tres ambientes compuestos** (lugar + clima), elegibles en el selector (`SceneCatalog.php` al día):
- **Lluvia**: la Costa bajo una lluvia mansa que arrecia al anochecer y escampa con el alba. Nubes de tormenta (10) y cielo gris azulado.
- **Tormenta**: la Cordillera con relámpagos. La lluvia sube hasta el clímax y los relámpagos empiezan en el ocaso, llegan al máximo con la noche y paran antes del alba.
- **Nieve**: cordillera con las crestas nevadas, suelo nevado ("Suelo nevado") y una nevada que arrecia hacia el clímax y amaina con el alba.

**Capas nuevas** (bajo demanda, cada una en su chunk):
- `entities/scenery/Rain.js`: gotas en dos profundidades, sesgadas por el viento. Las cercanas salpican en el suelo.
- `entities/scenery/Snow.js`: copos de media celda (lejos) y de una celda (cerca) que se mecen y se van hacia atrás con el mundo, más deprisa cuanto más cerca.
- `entities/scenery/Lightning.js`: destello del cielo (aditivo, alfa 0.2, hasta el horizonte) y rayo quebrado con ramas. Va detrás de las montañas y las nubes: las crestas quedan en silueta.
- `Ridge` gana `snowRim`, la nieve de las crestas (elemento "Nieve de las crestas" en el panel dev). `Ground` usa los sprites nuevos `groundSnow` y `groundCity` de `pixelart.js`.

**Los relámpagos y la seguridad:**
- El reloj de relámpagos (`createLightningClock`, `LIGHTNING` en `weather.js`) decide cuándo cae un rayo con la frecuencia del arco: de ~10 s entre rayos a 2.8 s con la tormenta a tope. Nunca sigue al beat: es escenario, no efecto (§2.4).
- Límite WCAG 2.3.1 (≤ 3 destellos por segundo): un rayo son dos destellos y entre dos rayos pasan ≥ 1.4 s. Lo prueba un test sobre 30 minutos de tormenta a tope.
- Apagados con reduced motion y con **"Reducir efectos visuales"** de AJUSTES. Hasta ahora ese interruptor no hacía nada visible: `settings.setReduceEffects` emite `daino:reduceeffectschange` y `AppController` llama `engine.setSceneryFlashes`.

**Presupuesto:** `Scenery.setDetail(particleRatio)` desde `applyBudget` del engine. El tier bajo, y los modales abiertos, tienen menos gotas y copos.

**Guardián:** lluvia, nieve y relámpagos no ponen fondo opaco detrás del juego (`backdrops.js` → `null`). El velo del encapotado sí cambia el cielo, y el guardián lo mide: **0 fallos a 620 horas en las seis escenas**.

**Ajustes tras las capturas:**
- Gotas de una celda de ancho: parecían barrotes. Pasan a media celda y en vertical.
- Copos de 2×2: parecían bloques. Pasan a media celda y una celda.
- De noche los copos se confundían con las estrellas: la Nieve se encapota a 0.9 de noche y las estrellas no salen.
- La nieve de las crestas, fina, se leía como un contorno: ahora mide dos celdas.
- Bajo la tormenta la luna se veía demasiado: el velo la apaga más (alfa × (1 − 0.8 · encapotado)).

**Verificación:**
- **Tests**: `tests/js/weather.test.mjs` (6):
  - las curvas;
  - la tormenta con los oficiales como regresión (estalla con el clímax y escampa con el alba);
  - los arcos de la lluvia, la nieve y la ciudad;
  - el límite WCAG y el hueco entre rayos;
  - sin tormenta no cae ningún rayo y la misma semilla cae igual;
  - la forma del destello.

  En `scenes.test.mjs`, además, el encapotado vela el sol, la luna y las estrellas, y la muestra del selector usa el color de la nieve.
- **E2E**, en 1280×720:
  - 60 FPS en partida: tormenta de noche 16.64 ms (p95 16.9), lluvia 16.65, nieve 16.65.
  - Relámpagos vistos en partida.
  - Con "Reducir efectos visuales", 0 muestras con destello en 12 s, frente a 56 con el interruptor apagado.
  - Con reduced motion no hay relámpagos y la lluvia se queda quieta.

#### ✅ T02.4 — Ciudad de noche (Sep 2026)

> **Sustituido en parte por T12.8** (doc 13, dic 2026): la escena se llama "Ciudad", tiene día como las demás (ciclo `journey`, paleta `urban`) y el ciclo `nocturne` ya no existe. Siguen el skyline, sus ventanas y el guardián.

- **Ciclo `nocturne`** (`skyClock.js`, `NOCTURNE_RULES`): la ciudad vive la noche entera.
  - Empieza a las 19:00 (hora azul) y anochece hacia el segundo 20 (entre 10 y 32 s, y nunca pasado el 35 % de la canción).
  - La medianoche cae con el clímax (al menos 20 s después del anochecer).
  - El alba y la salida del sol siguen las reglas del ciclo de siempre, pero **el alba nunca antes de que acabe el clímax**. En un clip corto caía encima de él (Last Christmas).
  - Si no cabe el alba, el nivel acaba de noche: una canción muy corta, como mucho a las 23:00; una a la que el clímax no le deja sitio, de madrugada y sin llegar a la primera luz.
  - El menú de la Ciudad, a las 21:30.
- **Skyline** (`entities/scenery/Skyline.js`, bajo demanda, + `skylineShape.js`, puro):
  - Dos filas de edificios en parallax, rasterizadas una vez por tamaño de vista (una celda por píxel) y dibujadas como tiras que se repiten.
  - Teñidas con el color de lo lejano y de lo cercano (el de las montañas).
  - Ventanas en 4 colores y 6 escalones: el arco `windows` las enciende al caer la noche, las tiene casi todas a medianoche y las apaga de madrugada. Tienen luz propia y no se tiñen.
  - Luces rojas en las antenas que parpadean de noche.
  - Suelo "Calle" (`groundCity`).
- **Guardián**: el tipo `skyline` tiene su entrada en `backdrops.js`. Con huecos entre edificios lejanos fallaba **113 veces**: el cristal afilado a ras de suelo quedaba contra el cielo claro de la hora azul. La fila lejana va **sin huecos** (`gapMax: 0`, y `skylineBuildings` llena hasta el borde), y el guardián la da por opaca hasta la altura del edificio más bajo. 0 fallos.
- **Verificación**:
  - `sky-clock.test.mjs` (+2): el ciclo nocturno de los oficiales como regresión (What's Up Danger anochece a 20.7 s, medianoche en 157.2 s y alba en 202.7 s; Running With the Wolves, sin alba porque el clímax llega al final), los clips de 40 s acaban de noche, y 500 estructuras sintéticas empiezan a las 19:00, no retroceden ni saltan y, si tienen alba, dura lo que dicen las reglas.
  - `scenes.test.mjs` (+1): la fila lejana sin huecos, los edificios y las ventanas.
  - E2E con HOPE en la Ciudad: empieza a las 19:00, anochece a 26.7 s, alba a 62.7 s y sol asomando a 79 s. 60 FPS (16.63 ms). El menú vuelve a la Cordillera.

**T02.3 y T02.4 juntas:**
- **Build real** (`bun run build`, verificado en el navegador con `VITE_DEV_SERVER` vacío):
  - Chunk principal 80.0 KB gzip (77.9 tras la T02.2): el arco y el velo van en el modelo del cielo, que se calcula siempre.
  - Aparte, bajo demanda: lluvia 1.25, nieve 1.04, relámpagos 0.77 y ciudad 1.67 KB.
  - Un oficial en la Tormenta descarga los chunks de la lluvia y los relámpagos al empezar; uno en la Ciudad, el del skyline. Sin errores (solo el 404 del favicon).
- **Tests: 316 JS y 78 PHP.**

**Limitaciones:**
- El destello de un relámpago no lo mide el guardián: dura décimas y queda detrás de las montañas.
- Con reduced motion la lluvia y la nieve se ven quietas, y no hay relámpagos.
- La lluvia no moja nada: ni charcos ni el Dino.
- Clima sobre la Ciudad (lluvia de neón): el registro ya lo permite, pero no está entre los ambientes probados.

#### ✅ T02.5 — Automático por el carácter de la canción (Sep 2026)

Lo pedido (§3, decisiones del user): Automático propone un ambiente por cómo suena la canción solo si el encaje es claro; si no, la Cordillera. Se mide con los oficiales antes de encenderlo, y quien sube ve la propuesta. El audio no dice "piratas" ni "Navidad". Sí dice si una canción es intensa, sombría, un bucle de club o una pieza quieta, y eso es lo que se usa.

**Cómo decide:**
- **`levels/songTraits.js`** (puro) mide la canción ENTERA frente a todas las demás. (`songCharacter.js` mide cada tramo frente a su propia canción.) Son ocho rasgos en [0,1], comparables entre canciones:

  | Rasgo | Qué es | De qué sale |
  |---|---|---|
  | `arousal` | Activación | Percusividad de los golpes, pulso marcado, golpes fuertes por minuto, tempo y sonoridad |
  | `valence` | Luminosa (1) o sombría (0) | Modo de la tonalidad (con su confianza) y cuánto rato suenan acordes menores |
  | `drama` | Contrastes | Rango dinámico, y separación entre pasajes fuertes y suaves (ventanas de 4 s, p90 − p25, sin los extremos) |
  | `groove` | Bucle de máquina | Armonía que no se mueve (cambios de acorde por compás) o graves que dominan la mezcla |
  | `sparkle` | Brillo | Nivel de los agudos en la mezcla |
  | `brightHits` / `shimmer` | Brillo de los golpes / brillo entre golpes | El brillo, repartido según la parte aguda del ataque de los golpes |
  | `stillness` | Quietud | Tempo lento y pocos sucesos por minuto |

  `arousal` y `valence` son los dos ejes del modelo circumplejo de las emociones en música. Los demás separan lo que esos dos no distinguen. Todo sale del análisis del servidor de analizador ≥ 2 y de canciones de al menos 20 s. Con el análisis del navegador, un analizador 1 o un clip corto no hay propuesta.
- **`scenes/sceneCasting.js`**: en `SCENE_CASTING`, cada ambiente declara uno o varios **retratos** (rutas) de las canciones que le pegan, con dos o más condiciones sobre los rasgos.
  - El encaje de un retrato es el **producto** de sus condiciones: un solo rasgo nunca basta.
  - Se propone el mejor ambiente si encaja (`minFit` 0.45) y le saca ventaja al segundo (`minMargin` 0.15). Un empate es la Cordillera: una propuesta equivocada es peor que ninguna.
  - La Cordillera no tiene retrato: es la red.
  - `castScene(analysis)` nunca lanza: el escenario no puede impedir chartear un nivel.
  - `SCENE_CASTING_VERSION` 1.

  | Ambiente | Retrato (`why`) | Condiciones |
  |---|---|---|
  | Tormenta | intensa, sombría y con grandes contrastes | activación ≥ media, drama alto, valencia baja |
  | Ciudad de noche | rítmica, en bucle y oscura | activación alta, bucle, valencia no luminosa |
  | Costa | luminosa y bailable | activación alta, brillo de los golpes, valencia luminosa |
  | Costa | tranquila y cálida | calma, valencia muy luminosa, que se mueva (no quieta) |
  | Nieve | tranquila y pausada | calma, quietud, valencia no sombría |
  | Nieve | brillante y cristalina | brillo entre golpes, valencia luminosa, sin bucle de club |
  | Lluvia | melancólica y suave | calma de verdad, valencia sombría, sin brillo ni estallidos |

**Dónde se calcula:**
- **En el servidor**, junto al chart y con el mismo análisis: `scripts/lib/chartFromAnalysis.mjs` devuelve `sceneAuto` y `sceneCasting` (el porqué).
  - El worker lo guarda en **`levels.scene_auto`** (migración `013`). Con el chart de un nivel publicado congelado no cambia: la propuesta es la de su análisis guardado.
  - Los oficiales lo llevan en el horneado (`sceneAuto` y `sceneCasting` con rasgos y encajes) y el seeder lo importa como metadata.
  - `python -m daino_analyzer cast-scenes [--dry-run] [--level=IDS]` (con `scripts/cast-scenes.mjs`) reparte de nuevo los niveles que ya tienen análisis cuando cambian las reglas.
  - `bun run scenes:report [-- x.json]` enseña rasgos y encajes de los oficiales o de cualquier análisis.
- **En el cliente**, solo `scene_auto`: el reparto no viaja en el bundle.
  - `registry.playSceneId`: la elegida, si no la de Automático, si no la Cordillera. `autoSceneId` solo acepta ambientes elegibles que el cliente conoce.
  - Selector de la ficha propia (`catalogModel.sceneChoiceView`): "Automático: Tormenta", con la muestra de ese cielo y "Elegido por cómo suena tu canción". Si no hay propuesta, dice por qué: no encaja con otro ambiente, se está analizando, o se decidirá al publicarla (análisis del navegador).
  - En la ficha ajena: "Escenario: Ciudad de noche".

**Medido con los 8 oficiales y 2 niveles de la comunidad** (`bun run scenes:report`):

| Canción | Automático | Por qué | Encaje | Lo que le pega (juicio) |
|---|---|---|---|---|
| Dawn of Faith | Tormenta | intensa, sombría y con grandes contrastes | 0.70 | Tormenta o Cordillera |
| HOPE | Costa | tranquila y cálida | 0.98 | Costa, Nieve, Lluvia o Cordillera |
| Last Christmas | Nieve | brillante y cristalina | 0.64 | Nieve, Ciudad, Costa o Cordillera |
| Mi Fiesta | Ciudad de noche | rítmica, en bucle y oscura | 1.00 | Ciudad, Costa o Cordillera |
| Running With the Wolves | Cordillera | ningún ambiente encaja | 0 | Tormenta, Nieve o Cordillera |
| Sugar Red | Ciudad de noche | rítmica, en bucle y oscura | 1.00 | Ciudad, Tormenta o Cordillera |
| Time | Nieve | tranquila y pausada | 1.00 | Nieve, Lluvia, Costa o Cordillera |
| What's Up Danger | Ciudad de noche | rítmica, en bucle y oscura (Tormenta 0.05) | 0.60 | Ciudad, Tormenta o Cordillera |
| conga (comunidad) | Costa | luminosa y bailable | 0.81 | — |
| Instrumental (comunidad) | Cordillera | ningún ambiente encaja | 0 | — |

**Robustez:** se aplicaron 14 alteraciones, una a una, a los 8 oficiales, y **ninguno acabó en un ambiente que no le pega**.
- Las alteraciones cubren los errores típicos del analizador y las diferencias de máster: tempo al doble y a la mitad, tonalidad relativa, confianza −0.15, máster ±3 dB, rango ±3 dB, agudos ±2 dB, graves ±1.5 dB y sucesos ±20 %.
- La tonalidad relativa (el error típico del modo) deja siempre sin propuesta, nunca en otra.
- Tempo al doble o a la mitad solo mueve entre Costa y Nieve, que les pegan a las dos.

**Hallazgos:**
- **El brillo solo no distingue una canción de invierno de una latina: brillan las dos.** Las separa de dónde viene. En conga sale de los golpes (congas, timbales: el 44 % del ataque es agudo); en Last Christmas suena entre golpes (campanas, pads: el 27 %). De ahí `brightHits` y `shimmer`.
- **El rango dinámico engaña.** HOPE tiene 24 dB, casi todos por su final en silencio. Lo que cuenta es la separación entre pasajes: 0.10 en HOPE y 0.52 en Dawn of Faith.
- **Un test lo pilló: con energía media, cualquier canción muy en menor salía Lluvia.** Las otras condiciones de su retrato ("sin brillo, sin estallidos") las cumple una canción neutra. Lluvia pide ahora calma de verdad (activación de 0.6 a 0.3).
- **La valencia es el rasgo más frágil** (relativa, paralela, acordes de quinta): nunca decide sola.

**Decisiones (vinculantes):**
- **Automático sale de rasgos absolutos de la canción entera y de retratos de al menos dos condiciones.** Un solo rasgo nunca propone un ambiente.
- **Una propuesta equivocada es peor que ninguna.** Pide encaje y ventaja sobre el segundo; si no, la Cordillera.
- **Se calcula en el servidor con su análisis, junto al chart.** El cliente solo lee `scene_auto`, y lo elegido por el autor (o el `scene` del manifiesto) manda.
- **Cambiar las reglas no re-chartea**: sube `SCENE_CASTING_VERSION`, re-hornea, siembra y `cast-scenes`.

**Verificación:**
- **Tests JS**: `tests/js/scene-casting.test.mjs` (9):
  - los oficiales como regresión;
  - las 14 alteraciones;
  - la tonalidad relativa;
  - la tabla completa y con sentido;
  - un retrato de libro por ambiente, Lluvia incluida;
  - la red: neutro, empate y un rasgo extremo solo;
  - sin análisis del servidor;
  - determinismo;
  - el charter devuelve la propuesta sin cambiar el chart, igual que el horneado.

  En `scenes.test.mjs`, además, el orden de la escena al jugar y los tres textos del selector.
- **Tests PHP**: la API enseña `scene_auto`, ninguna petición lo escribe, CHECK de la BD, y el seeder importa, actualiza y rechaza lo que no es un ambiente elegible.
- **Tests Python**: se guarda con su análisis (también un id malformado y un chart congelado), el contrato con Node usando un análisis real, y `cast-scenes` (dry-run, idempotente, análisis del navegador).
- **Totales**: 326 JS, 81 PHP y 112 Python.
- **Charts idénticos** tras re-hornear: solo se añaden `sceneAuto` y `sceneCasting`.
- **Bundle**: chunk principal 80.26 KB gzip (+0.22). El reparto no viaja al cliente (comprobado en el build: sus textos no están).
- **E2E**:
  - las fichas de los 8 oficiales enseñan su escenario;
  - el selector de un nivel propio muestra los tres estados;
  - Time se juega en la Nieve y Dawn of Faith en la Tormenta, y el menú vuelve a la Cordillera;
  - sin errores.

**Limitaciones:**
- **Calibrado con 10 canciones.** Los retratos se afinarán con más; `cast-scenes --dry-run` y `scenes:report` dicen qué cambiaría.
- **Lluvia no le toca a ninguna de las 10** (ninguna es triste y tranquila): está probada solo con un retrato de libro.
- **Géneros sin datos** (reggae, lo-fi, metal) quedan en la Cordillera salvo encaje claro.
- **Una canción local sin publicar se juega en la Cordillera**: el análisis del navegador no sirve para esto, como para la dificultad.
- **La ficha no enseña el porqué** ("intensa, sombría…"), solo el ambiente. El porqué está en el horneado y en el informe.

#### ✅ T02.6 — Historias de autor, empezando por One Day (Sep 2026)

Lo pedido: el sistema de historias de autor y la primera, **One Day** (Piratas del Caribe: En el fin del mundo, Hans Zimmer), con el MP3 ya en `storage/official/`: "que se sienta la historia de Will y Elizabeth". Tras la primera versión, el user pidió **mejorar mucho el diseño** de la escena **sin que pese ni dé tirones**.

**Cómo es una historia** (`scenes/stories/`, puro y sin Pixi):
- **Momentos** en orden. Cada uno se ancla a la estructura de su canción (`at`: una función del esquema `songOutline` —límites de sección, drops, subidas, clímax— y de los demás momentos, nunca segundos a mano) y ocurre a una **hora del cielo**: un número, otro momento, o `{ limb: 'set' | 'rise', dh }` = el último instante del sol al ponerse (o el primero al salir) en el horizonte de SU escena, calculado con el modelo del cielo (`sunLimbHour`).
- **Cámara lenta** (`holds`): alrededor de un momento la hora casi se para; el destello verde dura segundos de canción.
- **Rótulos** (`captions`): unos pocos, con su momento.
- **Pistas** (`tracks`): la coreografía de cada objeto (el barco, el cabo) en claves por hora del cielo. El escenario depende de la hora, nunca del audio (§2.4): el panel dev enseña cualquier instante moviendo la hora, y el epílogo tras superar el nivel sigue la historia sin código aparte.
- `bindStory` la liga a su escena al cargar el registro (las horas del filo del sol en SU horizonte); `placeStory` la coloca en una canción (orden y aire entre momentos; si no caben, en proporción: una historia nunca rompe un nivel). El ciclo `story` de `planSky` va de momento en momento, y el plan lleva `story` (momentos, rótulos y ventanas de cámara lenta en segundos de canción).
- Una escena de historia: `kind: 'story'`, nunca elegible, con su `story` y, si la pide, `greenFlash`. Llega por el manifiesto del catálogo oficial (`scene`).

**One Day, momento a momento** (chart horneado, charter 12; la canción dura 2:27):

| Momento | Ancla | Canción | Cielo | Qué pasa |
|---|---|---|---|---|
| El día | el principio | 0:00 | 16:54 | Tarde dorada. El galeón fondeado frente al cabo de la isla (faro, casa entre árboles, palmeral); en el borde, ella. Rótulo: "Un día en tierra, diez años en el mar." |
| La partida | la primera subida (último límite 18-36 s antes de la despedida) | 0:35 | 17:27 | Leva anclas y navega hacia el sol, que baja; deja estela. |
| El sol toca el mar | la subida hacia el drop | 0:55 | 18:18 | El barco, en silueta dentro del disco del sol. Empieza a hundirse con él. |
| La despedida | el drop de la primera mitad (inicio del clímax) | 1:03 | 18:55, último filo | El barco se ha ido tras el horizonte; **destello verde**, con cámara lenta. En la isla ya arden el faro y las ventanas. |
| Diez años después | 11 s antes del regreso | 1:28 | 05:00 | Una noche que son diez años: la luna cruza, las estrellas giran, en el cabo arde un farol. Rótulo: "Diez años después…"; a su lado, el hijo. |
| El regreso | la última gran subida de la orquesta (primer límite con canción por delante) | 1:39 | 05:51, primer filo | **Destello verde** al salir el sol y el barco **emerge** del mar con el agua cayendo de sus velas y las luces de popa encendidas; el farol se aviva. |
| Rumbo a casa | la coda (re mayor) | 2:12 | 07:00 | Navega hacia el cabo con la luz de la mañana. |
| Fin | el final | 2:27 | 07:36 | Tras superar el nivel, el epílogo lo acerca al cabo (08:06). |

**El diseño** (segunda versión, tras pedir el user mejorarlo mucho):
- **La luz de una película de piratas**: paleta propia `golden` (`palettes.js`): teal y oro en vez de neón. Día azul marino algo verdoso, ocaso ámbar y óxido con un **sol de oro sin rendijas** (las rendijas son synthwave), noche azul petróleo, alba rosa y oro; el mar en azul petróleo (`deep #03222b`). Pasa el guardián a la primera: la franja jugable sigue oscura y el oro lo ponen el disco, su halo, las nubes y el reflejo del mar.
- **El destello verde** (shader + `skyModel`): el filo del sol se vuelve verde, sube un rayo de celdas, el cielo a ras del agua se tiñe de esmeralda, la línea del horizonte se enciende a los dos lados y el reflejo del mar se vuelve verde. El verde se **mezcla**, no se suma: sumado al óxido del ocaso salía amarillo y sobre el rosa, blanco.
- **El galeón** (`storyArt.js`, a media celda, 104 × 72 de mundo sobre el agua): tres palos con velas cuadradas hinchadas, latina, foques, bauprés, bandera y gallardetes. En materiales que tiñe la hora (`storyColors`): casco oscuro, velas de lona (la luz de las nubes, en sombra), filo de luz en el costado del sol y ventanas de popa que se encienden con su farol. Navegando deja **estela**; al emerger, **agua que cae** de las velas (gotas que cogen la luz) y espuma.
- **La isla** (cuarta versión; dos playtests del user). Tercera: "parece una roca", "ella es enorme al lado del barco", "pon un faro o una casa" → dejó de ser un cabo suelto en el horizonte y pasó a ser **una costa cercana** (`storyIsland.js`, dibujada con código). Cuarta: "ese color grisáceo se siente a muy rocoso", "más área verde, algo de marrón y tierra", "la casa es la típica de tejado triángulo", "las dos palmeras alrededor de la casa, puestas con calzador", "se siente desértica" → es **verde y habitada**.
  - **Perspectiva**: su pie está en el agua junto a la orilla (`ISLAND_LIFT` 26 sobre el suelo), muy por debajo del horizonte (120) y delante del mar. Lo cercano se ve grande y lo lejano pequeño: por eso **ella** (48 de alto) puede ser casi tan alta como el barco del horizonte (72) sin que choque, y dentro de la isla las proporciones se respetan (faro 72 > casa 52 > ella 48 > el niño 32; lo vigila un test).
  - **La tierra, por capas** (`paintLand`): la ladera y la tierra baja son **hierba** hasta la franja de la orilla (con manchas más oscuras, un sendero que baja de la meseta y un bote varado); en la meseta, césped grueso, **una franja de tierra** debajo y la **roca** solo en la pared del cabo: parda, a estratos que ondulan, con grietas, musgo en las repisas y hiedra que cuelga a cortinas. De la tierra a la vista, la roca es el 37 % (era casi toda). Donde ella espera, la hierba del borde está **gastada** hasta la tierra.
  - **La casa** (`cottageRows`): cuerpo de piedra encalada con tejado a cuatro aguas, chimenea de piedra y buhardilla; un cobertizo adosado con su leñera; un porche hacia el mar con barandilla y farol; ventanas con contraventanas y cruceta. **Arropada por árboles** de copa redonda (detrás, a los dos lados) y arbustos al pie. Los detalles son pequeños a propósito: se nota que hay más sin que compitan con su silueta.
  - **El palmeral**: seis palmeras de tres formas (alto e inclinación distintos, tronco con anillos, hojas que se arquean con sus foliolos, cocos) agrupadas en la tierra baja y al pie de la ladera, unas en la cresta y otras en la cara (más cerca). Ninguna junto a la casa (lo vigila un test). Arbustos por la ladera y una cerca que sube por su hombro.
  - **Vida**: al caer el sol se encienden las ventanas y el farol del porche, sale **humo** de la chimenea y **el faro gira** (su haz se alarga a un lado, se encoge y sale por el otro); las palmeras se mecen. Ella, en el borde, con el pelo y la falda al viento y el **farol en la mano**: de noche su aura le enciende la silueta y se refleja en el agua. Desde el alba, el hijo a su lado.
  - **Tintas** (`storyIslandParts.js`, `ISLAND_INKS`): cada carácter del dibujo es un material que tiñe la hora (`storyColors`: roca, tierra, hierba, hojas, madera, muro, tejado, faro y sus franjas) y uno de sus tres tonos; la luz viene del mar. Las piezas (faro, casa, árboles, arbustos, palmeras, bote, cerca) son dibujos pequeños que `ISLAND_LAYOUT` coloca sobre el terreno, en cinco grupos que se pintan en orden (tierra, árboles de detrás, faro, casa, lo de delante): añadir algo es una pieza y una línea del reparto.
  - **Los colores no pueden ser más claros**: lo que se juega pasa por delante y el guardián exige 2.5:1 al ptero rosa (luminancia del fondo ≤ 0.092). Probado: un verde y una roca más claros daban 33 902 fallos. El verde gana en **saturación** (`#2f6628`), la roca es parda (`#6e5540`) y la tierra, rojiza (`#73492a`), todos bajo ese techo. El faro es gris claro y no blanco porque el Dino, blanco, pasa por delante. El guardián mide, a cada altura, el material más claro que llega a ella (`islandMaterialSpans`).
  - **Pintada en trozos recortados**: con un sprite del tamaño entero por material (940 × 272 de mundo, casi todo aire) la GPU mezclaba ~10 megapíxeles transparentes por fotograma (60 → 50 FPS medido). Partida en tiras recortadas a su contenido cuesta lo mismo que no pintarla; los materiales de un mismo grupo no se solapan (cada celda es de uno).
- **Tercer playtest del user (Oct 2026), cuatro retoques:**
  - **El mar corría y la isla no** ("da disonancia"): las crestas del mar corrían con el mundo, como si la vista avanzase, junto a una isla quieta. En la historia el mar ya no corre con el mundo (`STORY_SEA`: `parallax` 0 y `drift`, el avance propio de las olas hacia la isla) y **las olas rompen en la pared del cabo** (`BREAKERS` en `StoryCliff.js`: una raya de espuma llega y saltan gotas). El mar tiene rumbo y la isla, un sitio.
  - **El sol volvía a asomar en el destello**: su latido con el beat lo hinchaba y el filo reaparecía cuando ya se había puesto. Ahora el sol solo late mientras está entero sobre el horizonte (`sunClear` en el shader, en cualquier escena).
  - **Diez años que se notan** (antes solo aparecía el hijo): pista `years` y grupos `ISLAND_YEARS`. Antes, dos plantones con su tutor; después, son árboles (uno grande tras la casa), la hiedra ha trepado por el faro y el cobertizo, hay un columpio, más arbustos y un bote pequeño junto al otro. Cambia a medianoche, cuando todo es silueta.
  - **Rótulos**: "Un día en tierra, diez años en el mar." y, con el sol tocando el mar, "No pierdas de vista el horizonte." (se va antes del destello; lo vigila un test). "Diez años después…" se quitó por obvio.
- **El cielo de la historia**: la luna cruza la noche de la espera y se pone antes del alba (el regreso es del sol); sin las islas ni el faro que pasan en la Costa (podrían tapar el punto del destello).
- **Rótulos de película**: serif cursiva de sistema (sin fuentes que descargar), entre dos filetes, con un velo oscuro suave detrás (caen en la franja de las nubes).
- **El cielo es de la historia en sus instantes clave**: en las ventanas de cámara lenta y mientras se lee un rótulo, las líneas de velocidad se apartan (`GameSession._storyHushAt`), y **el drop que cae en el destello destella en verde** (`DROP_FX.greenFlashColor`, el mismo verde del shader).

**Rendimiento** (lo pidió el user; medido con la GPU real, Intel UHD Graphics 620 a 1920 × 1080):
- One Day cuesta lo mismo que la Costa y la Cordillera: 60 FPS (p95 17 ms) en el barco con el sol, el destello, la noche con el farol y la emergencia.
- **Hallazgo: los tirones no eran de la escena sino del HUD.** Justo en el drop de la despedida había fotogramas de 100-170 ms con el hilo principal libre: la GPU no daba abasto componiendo el HUD DOM sobre el lienzo. El `backdrop-filter` del botón de pausa (un blur que se recalcula cada fotograma porque el lienzo cambia), los `drop-shadow` de los chevrones de marcha, el `brightness` del golpe de marcha y del latido del clímax se sumaban en el momento más intenso. Con el HUD oculto, cero tirones.
- Arreglado **para todos los niveles**: los efectos del HUD solo animan opacidad, transformaciones o color (el latido del clímax es la opacidad de un velo, el aviso de modo también, la marcha destella por color), el botón de pausa no desenfoca, el marcador se reescribe como mucho a 20 Hz (subía en cada fotograma) y la barra de progreso avanza a pasos de 0.1 % sin transición de ancho. Resultado: **cero tirones > 40 ms** en toda la partida y el hilo principal **un 35-40 % más libre** (420-460 → 250-350 ms de tareas por segundo).
- La historia no añade trabajo por fotograma: tintes cuantizados que solo se aplican si cambian, faroles que no tocan nada si están quietos, sin asignaciones en `light()`.

**La jugabilidad del principio** (playtest del user: "casi hasta el 0:30 no pasa nada"): no era de la escena sino del charter, y de cualquier canción que abra con un tramo de reposo. Arreglado con una regla general (charter 13, "La partida empieza con la música", doc 10): la primera acción de One Day pasa del segundo 35 al 7.7 (cuando empieza el pulso) y a los 30 s ya se han jugado 9.

**Decisiones (vinculantes):**
- **Una historia son momentos anclados a la estructura de su canción y pistas por hora del cielo.** Nada del audio en vivo, nada de segundos a mano: sobrevive a un re-charteo.
- **El regreso es al alba, no al ocaso como en la película**: el reloj del cielo nunca retrocede, y la noche de la espera son los diez años.
- **Evocar sin copiar**: un galeón cualquiera y siluetas sin caras ni logos.
- **El horizonte es del destello**: en los instantes clave de una historia los efectos se apartan o toman su color.
- **Una historia puede traer su propia luz** (paleta), siempre que pase el guardián.
- **El HUD en partida no usa filtros CSS** (`filter`, `backdrop-filter`): solo opacidad, transformaciones y color.
- **Un escenario de historia se dibuja por piezas y tintas**: piezas pequeñas con código, un reparto que las coloca y materiales que tiñe la hora. Lo verde, lo habitado y lo que no debe estar (una palmera pegada a la casa) se protegen con tests.
- **El color de un escenario se gana en saturación y en área, no en claridad**: el techo de luminancia lo pone el guardián.

**Verificación:**
- **Tests JS**: `tests/js/story.test.mjs` (12): el relato en su canción (instantes del chart horneado), el cielo que nunca retrocede y pasa por cada momento, dos destellos de segundos con su pico en su momento y dentro de su ventana, el destello solo en las escenas que lo piden (y el verde del drop igual al del shader), las horas del filo del sol, las pistas del barco y del cabo, `trackAt` y `bindStory`, la historia colocada en los demás oficiales y en estructuras raras, la isla (verde: la roca es la menor parte; habitada: faro, casa con varias ventanas, árboles, palmeral sin palmeras junto a la casa, arbustos, cerca y bote; solo tintas conocidas; proporciones, perspectiva, pies en la tierra, el farol en su mano, llega al borde de cualquier pantalla) y los materiales. El guardián recorre la escena a 620 horas sin un fallo (`sky-model.test.mjs`). Los tests que contaban 8 oficiales leen ahora el manifiesto.
- **Totales**: 339 JS, 81 PHP y 112 Python. `bake:official --check`: los 9 horneados iguales.
- **E2E** (Chrome con la GPU real, por CDP): One Day entero a ~60 FPS, rótulos a los 5 s y a los 88 s, destellos con pico 0.99 (1:03) y 0.97 (1:39), resultados con el epílogo, sin errores; con reduced motion el escenario cuenta la historia sin shader (barco, farol, hijo).
- **Build de producción** en el navegador: al empezar el nivel llegan sus chunks (`StoryShip`, `StoryCliff`, el arte compartido y el mar), sin errores.
- **Bundle**: chunk principal 85.1 KB gzip (los datos de la historia y la paleta van en él; +4.8), Pixi 140.7. El arte y las capas de la historia, aparte y bajo demanda: 12.8 KB gzip (barco 2.06, isla 8.59, arte compartido 2.18).

**Limitaciones:**
- Las figuras son siluetas (ella, 48 de alto): se leen por la forma y el farol, no por el detalle.
- Con reduced motion no hay sol ni destello (no hay shader); la historia la cuentan el barco, el farol y el hijo.
- One Day es Relajado: sin modos ni anillos; la historia no los tiene en cuenta.
- El galeón no es el Holandés Errante de la película, a propósito.

#### ⬜ T02.7+ — Una historia más por ola

- Cuando se elija la canción (candidatas arriba). Cada una, con su ambiente y sus cues.

### T03 — Efectos al ritmo de la música

#### Diseño (con el user, Oct 2026)

El user pidió planificarlo bien: escalable, controlable, agradable e inmersivo, que no estorbe a la vista, que no sea "un espagueti de efectos" (que aparezcan cuando tengan sentido y aporten) y que no dañe ni el escenario ni la jugabilidad; su ejemplo, One Day, cuyo escenario es una historia de autor.

**Lo que había** (leído en el código antes de empezar):
- Unos 14 efectos sin registro: fórmulas con constantes dentro de `background.frag`, la línea del suelo, las motas, las líneas de velocidad y los momentos de la `GameSession`.
- Todos los niveles llevaban todos los efectos todo el tiempo; solo los modulaba la intensidad del tramo.
- El único control era todo o nada (panel dev).
- One Day se protegía con casos especiales en el shader (`1.0 - 0.9 * uSunFlash`) y en la partida (`_storyHushAt` para las líneas de velocidad). Cada historia nueva habría pedido más.
- El ecualizador, detrás de las montañas y del mar, y con las barras en reparto lineal (§1.C).
- El guardián de legibilidad medía el cielo sin efectos: el brillo del horizonte y el bombeo del cielo pintaban dentro de la franja jugable sin que nadie los midiera.
- "Reducir efectos visuales" (AJUSTES) solo apagaba los relámpagos.

**Lo que eligió el user:**
- Efectos nuevos: **espectro en el paisaje**, **estrellas vivas** y **aurora**. No eligió "nubes y sol que laten" (§6).
- Color: **paletas curadas** por canción (frente a "siempre rosa y cian" y a "giro libre por tonalidad").
- Historias: **lo esencial, con los colores de la escena**, declarado por la historia (frente a "ninguno" y a "todos, atenuados").
- En la T03.3: paletas **solo las que casan con el cielo** (frente a añadir también cálidas), y la aurora **también en la Nieve** (primero eligió "solo con cielo despejado"; con ello ningún oficial la enseñaba: ver la T03.3).

El modelo y sus decisiones, en §2.11-2.17. Las olas sustituyen a las T03.1-T03.3 de antes, que no se habían empezado.

#### ✅ T03.1 — Cimientos y control (Oct 2026)

##### Qué se construyó

- **Núcleo puro `resources/js/game/fx/`** (sin Pixi, probado en Node):
  - `registry.js`: `FX` (17 efectos con nombre: los de siempre, migrados, más el espectro y el filo de las crestas), `FX_FAMILIES` (pulso, espectro, firma, aire, momentos, tono, juego), `FX_PREFS` (lo que elige el jugador), `FX_COLORS` (el rosa y el cian de siempre).
  - `signals.js`: un objeto por fotograma con todo a lo que un efecto puede reaccionar: lo que suena (graves, medios, agudos, RMS), el pulso (con el contratiempo de las subidas y el acento del primer tiempo), la estructura (intensidad, clímax, subida, break, tonalidad, destello), la velocidad, el cielo (noche, estrellas, sol, lluvia o nieve, lo más claro del cielo) y el silencio de una historia.
  - `director.js`: el nivel de cada efecto = escena × jugador × equipo × reparto × hora (`when`) × arco (`arc`) × historia (`hush`) × panel dev, con fundido (nada aparece ni desaparece de golpe). Guarda por qué un efecto no se ve. Da también los dos colores de los efectos (los de la escena si los fija; si no, los de la canción girados por sus cambios de tonalidad: el giro que hacía el shader, ahora en JS).
  - `policy.js`: la política `fx` de una escena (`allow`, `deny`, `temper` para todo o por familia, `colors`, `hush`).
  - `limiter.js`: el limitador de la franja jugable (§2.12). Mide la luminancia con un sustituto sin potencias (Σ w·c²) que queda por encima de la real; es convexo, así que mezclar hacia el fondo nunca se pasa del techo (0.085; el fondo más claro que aún deja leer al ptero y a los cristales afilados tiene 0.092 de luminancia real).
  - `skyAmounts.js`: cuánto pone cada efecto del cielo según las señales, en una tabla (`SKY_FX`).
  - `flashSafety.js`: el bombeo máximo para el cielo de cada hora.
- **El shader solo compone.** `background.frag` ya no recibe graves, pulso ni intensidad: recibe cantidades ya calculadas (`uFxA/B/C`), dos colores (`uFxWarm/uFxCool`) y el limitador (`uFxBand`, función `fxLimit`). Afinar un efecto es cambiar un número de `SKY_FX`.
- **El engine es dueño de las señales y del director.** Cada fotograma: señales → director → pintores. `setMusic(frame)` sustituye a `setBeatPulse`, `setMusicState` y `setSpeedFx`; nuevos `speedBurst`, `setFxPref`, `setFxOverrides`, `getFx`, `getFxLevels`, `getFxColors`. Las capas del escenario reciben `setFx(fx)` (antes `setPulse`).
- **La partida solo informa.** `GameSession` llena un fotograma de música; el destello, el golpe de cámara y la ola de un drop, y el rebote de los obstáculos, leen el nivel de su efecto. La ola usa los dos colores de los efectos.
- **One Day, por política** (`scenes/registry.js`): `allow` = pulso del suelo, estrellas vivas, los tres momentos del drop, calma del break y líneas de velocidad; lo que late, a 0.6; colores oro y verde azulado; el aire se aparta en sus instantes clave. Se quitaron los casos especiales del shader y de la partida.
- **El jugador**: "Efectos visuales: Completos · Suaves · Mínimos" en AJUSTES sustituye al interruptor. Por defecto, Completos (el interruptor antiguo ya no se lee: ver los ajustes del playtest). Suaves: a 0.55 y sin nada que cambie la pantalla entera (bombeo, destello y golpe de cámara). Mínimos: solo el pulso del suelo y las líneas de velocidad, y sin relámpagos. Con `prefers-reduced-motion`, Mínimos.
- **El equipo**: cada tier de calidad dice hasta qué coste pinta (`fxCost` en `RenderProfile`). Hoy todos los efectos son baratos; la aurora (T03.3) será cara.
- **Panel dev "Efectos"** (`ui/devFxPanel.js`): por familia y por efecto, encendido, "solo", intensidad de 0 a 2, su nivel en vivo y por qué no se ve; el maestro, la preferencia del jugador simulada y las señales en vivo.

##### Lo que cambia a la vista

- **De día, el brillo del horizonte y el tinte del clímax ya no aclaran la franja jugable.** Medido: de día el cielo de la franja está en 0.075-0.095 de luminancia frente a un máximo de 0.092; no cabía luz. En la Costa el brillo rosa caía justo a la altura del ptero. De noche y al atardecer se ven como antes, hasta el techo.
- **El bombeo del cielo respira hacia abajo** (desde el playtest): entre golpes el cielo se oscurece y en el golpe vuelve a su brillo. Antes lo aclaraba ×1.27: de día un golpe subía la luminancia de lo más claro del cielo 0.13 (el umbral de destello es 0.10) y dentro de la franja jugable no cabía. Oscurecer se ve a cualquier hora y nunca quita contraste.
- **One Day**: sin brillo del horizonte, latido del sol, bombeo, tinte, motas ni espectro; el pulso del suelo y la ola del drop, en sus colores.

##### En qué se desvió del plan

- **Un limitador en vez de un techo de brillo por efecto** (`ceilings.js` no existe; §6).
- **El shader recibe cantidades, no ganancias**: así las fórmulas viven en JS y las puede usar el test de destellos.
- **`temper` por familia**: con un solo número, el drop de One Day, que cae en el destello verde, quedaba al 60 %.
- El modo `?debug=uniforms` del shader desaparece (las señales se ven en el panel dev); `uFFT` solo lo usa `?debug=fft`.

##### Verificación — hecha, con medidas reales

- **Tests** (35 nuevos, 400 JS en verde; PHP y Python sin tocar):
  - `fx-registry.test.mjs` (9): cada efecto con nombre, familia, plano, coste y protección; huecos; preferencias (las de `settings.js` son las del registro); tiers; la política de cada escena; sitio para el espectro en cada ambiente; el shader sin señales del audio y con `fxLimit` donde se suma luz; las cantidades del cielo iguales a las fórmulas de antes.
  - `fx-director.test.mjs` (12): por defecto todo a 1 (mover el control no cambia el aspecto); sin partida; fundidos; preferencias; tier; panel dev; arco; lluvia; silencio de una historia; colores; **One Day entero con su chart horneado: los ocho efectos vetados, a cero en cada instante**.
  - `fx-guard.test.mjs` (7): el techo cabe bajo lo que necesita lo más difícil de leer; el limitador con 20 000 colores al azar; **el guardián con luz sin límite en las 7 escenas a 620 horas, sin un fallo**; la calma del break; los colores de las barras; **destellos: el golpe cambia la luminancia menos de 0.10 en cualquier escena y hora**; los drops de los oficiales, a más de 1 s.
- **E2E** (Chrome con la GPU real, por CDP):
  - One Day hasta la noche: los efectos vetados, a cero toda la partida (medido cada fotograma); el destello verde con su rayo y el horizonte limpio; sin errores.
  - Panel "Efectos": 17 filas; "solo" deja uno; intensidad 2; el motivo ("el sol no está en el cielo") a la vista. Suaves y Mínimos, en vivo.
  - Con reduced motion emulado: se juega, con los efectos en Mínimos; sin errores.
- **Bundle**: chunk principal 92.3 KB gzip (86.9 antes; +5.4), Pixi 140.7.

##### Limitaciones

- El limitador y el sustituto de luminancia son conservadores: de noche la luz de los efectos en la franja jugable no pasa de 0.07 de luminancia real aunque cupiera algo más.
- El halo del sol con los graves pasa por el limitador: al atardecer, con el sol dentro de la franja, casi no late.
- Los números de la calma del break están repetidos en el shader y en `skyAmounts.js` (un test vigila que coincidan).

#### ✅ T03.2 — El espectro en el paisaje y el pulso por astro (Oct 2026)

##### Qué se construyó

- **`fx/spectrum.js`** (puro): 24 barras en bandas **logarítmicas** (45 Hz-11 kHz) desde los 1024 bins nativos del AnalyserNode. Cada barra se mide contra sí misma: lleva su suelo (lo que suena de fondo en su banda) y su techo (su pico reciente) y enseña dónde está entre los dos. Los bytes del analizador van en decibelios y suavizados: a todo volumen quedan casi todos arriba y quietos; así se ve lo que se mueve. Sube al instante, cae suave y el silencio es plano.
- **Barras tras la silueta** (`entities/scenery/SilhouetteSpectrum.js`, tipo de capa `spectrum`): 36 barras detrás de la capa anfitriona, que las recorta: asoman justo por encima de la cresta que tienen delante. Anfitrionas: las montañas lejanas (Cordillera, Tormenta, Nieve) y los edificios lejanos (Ciudad), que exponen su silueta (`heightAt`). **De noche son luz** (de cálido, los graves, a azul, los agudos, en escalones); **de día son silueta** (el color más oscuro del paisaje a esa hora, con un punto del color del efecto); el atardecer las va encendiendo. *(El color cambió tras el segundo playtest: ver "Ajustes tras el segundo playtest" más abajo.)*
- **El mar por bandas** (`Sea.js`): cada fila de crestas se aviva con una banda, los graves en la orilla y los agudos en el horizonte (Costa y Lluvia).
- **Las ventanas de la ciudad** (`Skyline.js`): cada escalón de ventanas sigue una banda; se atenúan y vuelven a su luz con cada golpe (nunca más brillantes que en el escenario).
- **El filo de las crestas** (`Ridge.js`, efecto `ridgePulse`): el filo de luz del escenario se enciende con los graves y el pulso. Las montañas laten, de día y de noche.
- **Estrellas vivas** (shader, efecto `starPulse`): de noche laten con el pulso, más en el primer tiempo, y titilan con los agudos como antes.
- El ecualizador del shader, fuera (tres lecturas de textura menos por píxel).

##### En qué se desvió del plan

- **De día las barras son silueta, no luz**: no cabe luz detrás de lo que se juega, y pintadas como tinte del mismo brillo que el cielo lo ensuciaban (§6).
- Las ventanas de la ciudad y el filo de las crestas no estaban en el plan: salieron del playtest.
- **Mezcla normal con un color ya limitado**, no aditiva: con la aditiva había que saber qué había sumado ya el shader debajo. Así es seguro por construcción.
- **El extremo frío de las barras es azul, no cian**: bajo el mismo techo de luminancia, el cian es un gris verdoso.
- Las estrellas no se abren en cruz (§6).

##### Verificación — hecha, con medidas reales

- **Tests**: `spectrum.test.mjs` (6): bandas sin huecos ni solapes y 1 kHz hacia la mitad; silencio plano; un golpe levanta su barra y no las demás; sube al instante y cae suave; grupos e interpolación; las bandas en vivo iguales con 1024 bins que con 256. El guardián recorre las escenas con las barras como fondo, de día (silueta) y de noche (luz) (400 JS en total).
- **E2E** (Chrome con la GPU real): Running With the Wolves (Cordillera), Mi Fiesta (Ciudad) y HOPE (Costa), con capturas de día, al atardecer, de noche y al alba. Las barras tienen de media 0.5 de nivel y 0.3 de desviación en toda la banda (antes, la mitad derecha vacía). **59.5-60 FPS** en las tres. El bot de toques gana What's Up Danger (Extremo, en la Ciudad de noche, con vuelo y antigravedad) al 100 % a 59.9 FPS (p99 17.4 ms), sin errores de consola. Dawn of Faith en la Tormenta: las barras tras las crestas bajo la lluvia, y las motas fuera.
- **Coste** (antes de los ajustes del playtest), encendiendo y apagando dentro de la misma partida (Mi Fiesta, 6 s cada medida, cuatro rondas): con todo encendido, 18.8 % del hilo principal; sin el espectro, 17.1 %; sin ningún efecto, 17.0 % (medias de 4 medidas, con ±2 puntos de ruido entre ellas; fotogramas p95 16.9 ms en los tres casos). Una primera versión ocultaba con `visible` cada barra en silencio y costaba entre 0.5 y 1.5 ms más por fotograma: en Pixi v8 cambiar `visible` rehace las instrucciones de dibujo de la escena. Ahora se quedan transparentes.

##### Limitaciones

- De día el espectro es más discreto que de noche por construcción: silueta oscura sobre un cielo azul, no luz.
- Con reduced motion o "Mínimos" no hay espectro.
- Los números, por si el siguiente playtest pide más o menos: las barras, `SPECTRUM_BARS` y `SPECTRUM_RULES`; el mar, `CREST_FX`; las ventanas, `WINDOW_FX_DEPTH`; el filo de las crestas, `RIDGE_PULSE`; el suelo, `GROUND_PULSE`; el cielo, `SKY_FX`.

##### Ajustes tras el primer playtest (Oct 2026)

El user jugó y dijo tres cosas: "parece que todos los niveles están con los efectos al mínimo: cuando lo pongo en Suaves o Completos recién los veo"; "las barras que se mueven con la música se ven debajo del suelo"; y "los efectos no se sienten tanto aún: **debe sentirse la música**; en What's Up Danger tampoco se nota".

- **Los efectos al mínimo sin haberlo pedido.** Por defecto eran Completos (comprobado con un perfil limpio), pero la preferencia heredaba el interruptor antiguo "Reducir efectos visuales", que solo apagaba los relámpagos: quien lo tenía marcado (lo más probable en el navegador del user) se quedaba sin ningún efecto de la música. Ya no se lee: por defecto, Completos, y solo cuenta lo que se elija en el ajuste nuevo. Test con la clave antigua puesta.
- **El espectro del suelo, fuera.** Los tramos que crecían bajo la línea se leían como un error de dibujo, no como un efecto. La línea del suelo se queda con su pulso, más marcado y con un resplandor de dos celdas debajo.
- **De día no se sentía la música**, y era por diseño: el limitador quitaba de la franja jugable toda la luz de los efectos y las barras se apagaban con el cielo claro. Proteger lo que se juega no puede dejar el día sin efectos, así que de día la música va en lo que no necesita sumar luz:
  - **Las barras, de día, son silueta**: el color más oscuro del paisaje (el de las montañas cercanas) con un punto del color del efecto. Se ven a lo ancho de toda la pantalla, y más altas (`maxRise` 72 → 104).
  - **El cielo respira hacia abajo**: el bombeo ya no aclara el cielo en el golpe (no cabía de día y era un destello); lo oscurece entre golpes (9-23 % según el tramo) y lo devuelve a su brillo en el golpe. Va antes de las estrellas, la luna y el sol: respira el cielo, no los astros (el sol apagándose entre golpes se veía sucio).
  - **El filo de las crestas late** con los graves y el pulso (efecto nuevo `ridgePulse`).
  - **El sol late más** (radio y halo: de día está por encima de la franja jugable).
- **En la Ciudad no se sentía** (What's Up Danger): las barras apenas asomaban sobre los edificios lejanos. Ahora suben más y **las ventanas bailan** con las bandas.
- **Verificación**: 400 JS en verde (el guardián con las barras de día y de noche, los destellos con el bombeo nuevo: el golpe cambia la luminancia menos de 0.10 a cualquier hora). E2E con la GPU real: capturas seguidas de Running With the Wolves de día (las barras oscuras a lo ancho, el filo de las crestas encendido, el sol entero) y de noche, y de What's Up Danger (barras de luz sobre los tejados, ventanas por grupos). El bot de toques vuelve a ganar What's Up Danger al 100 % a 59.7 FPS (p99 17.4 ms, un fotograma suelto de 167 ms), sin errores. Coste con los ajustes (Mi Fiesta, 6 s cada medida, cuatro rondas, con la máquina más cargada que en la medida anterior): con todo encendido, 26.8 % del hilo principal; sin el espectro, 25.6 %; sin ningún efecto, 25.0 %; fotogramas p95 16.9-17.0 ms en los tres casos.

##### Ajustes tras el segundo playtest (Oct 2026): el color de los efectos

El user mandó una captura de la Cordillera de día: "el efecto de barras se nota medio grisáceo: es rojizo, pero con el fondo azulado se ve raro; pasa lo mismo cuando se hace de noche, y puede que pase más con otros escenarios". Pidió que los efectos se viesen y se sintiesen mejor **sin esos problemas visuales**.

**Qué pasaba, medido** (capturas de las siete escenas a varias horas y una maqueta con los cielos y las crestas reales):

| | Antes | Ahora |
|---|---|---|
| Distancia de tono del cálido de los efectos al cielo de detrás | 107° de día (rosa sobre azul), 87° de noche | ≤ 70° a cualquier hora de cualquier escena |
| Viveza de las barras (croma ÷ claridad, OKLab) | 0.33 en los graves, **0.22 en el centro**, 0.28 en los agudos | 0.40 en los graves, 0.48 en el centro, 0.62 en los agudos |
| Color de las barras de noche | granate → malva grisáceo → azul acero | magenta → violeta → añil |
| Color de las barras de día | el de las montañas cercanas con un 25 % de granate: un morado pardo | el mismo magenta → violeta → añil, en sombra |

Tres causas, ninguna de una escena concreta:

1. **El color del efecto no sabía qué tenía detrás.** El rosa de los efectos está a 107° del azul del día: mezclados, pasan por el gris.
2. **Bajo un techo de luminancia no todos los colores siguen siendo color.** A la luminancia que deja la franja jugable el rojo es un granate y el cian, un gris verdoso (el verde se come el presupuesto de luminancia). El azul puro mide justo 0.072.
3. **Del cálido al frío en línea recta por sRGB** se pasa por un malva sucio.

**Qué se construyó** (§2.16):

- **`fx/tones.js`** (puro). `harmonize`: un color de efecto gira hacia el tono del cielo de detrás hasta quedar a 70° como mucho, con su brillo y su viveza (OKLCh). `vividAt`: el color más vivo que cabe en sRGB para un tono (siempre está en una arista del cubo RGB: una tabla de 360 tonos, calculada una vez). `spectrumLight`/`spectrumShade`/`spectrumDay`: el color de cada barra, por el tono, dentro del arco que brilla en oscuro (`TONE_RULES.arc`, del añil al magenta rosado), como luz o en sombra. Números en `TONE_RULES` y `SPECTRUM_TONES`.
- **El director pone los colores a juego con el cielo** (`fx/director.js`): los dos colores de los efectos, girados por la tonalidad como antes y después armonizados con el cielo de detrás del juego (`signals.sky.band`, que el engine lee con la hora). De día el cálido es un magenta; en el ocaso rosa sigue siendo el rosa de siempre. Los que fija una escena (One Day) no se tocan. Todos los pintores lo reciben sin cambiar: el brillo del horizonte, el tinte del clímax, el pulso del suelo, la ola del drop.
- **Las barras** (`SilhouetteSpectrum.js`): magenta → violeta → añil. De noche, luz (a la luminancia del techo); de día, **el mismo tono en sombra** (0.65 × la luminancia del cielo): vivo y algo más oscuro que el cielo se lee como color; apagado, como suciedad. **Al anochecer cada barra se enciende de la punta hacia abajo**: son dos Sprites (la sombra entera y la luz encima). Con un solo color que pasaba de sombra a luz, a mitad de camino la barra medía lo mismo que su cielo y desaparecía, justo en la subida al clímax; así la punta es luz contra el cielo alto, ya oscuro, y el pie es silueta contra el resplandor del horizonte.
- **Las líneas de velocidad** llevaban tres colores fijos; el rosa, sumado casi transparente sobre el azul de la noche, era una raya granate. Ahora llevan los dos colores de los efectos, aclarados (`SPEED_LINES.pastel`), y blanco.
- **El guardián mide lo que se pinta**: el tono más claro de todo el arco, como luz y a plena opacidad (`scenes/backdrops.js`).

**Probado y descartado**: la "marca del pico" (la raya que en un ecualizador se queda un instante donde llegó la barra). Sueltas por la franja jugable eran rayas flotando a la altura del ptero (§6).

**Verificación**: `fx-tones.test.mjs` (8): el color más vivo de cada tono; el rosa sobre el azul gira al magenta con su mismo brillo; lo que ya está cerca no cambia y un cielo gris no arrastra a nadie; **el playtest como regresión** (a ninguna hora de ninguna escena, con ningún giro de tonalidad, un color de efecto queda a más de 70° del cielo); One Day conserva su oro y su verde azulado; las barras son color de punta a punta en las cuatro escenas que las llevan, a 361 horas, sin gris en medio y bajo el techo; cualquier par de colores da una rampa con color; y una barra no desaparece contra su cielo con ninguna claridad. **418 JS** en verde (el guardián de las 7 escenas a 620 horas con los colores nuevos). E2E con la GPU real: capturas de la Cordillera, la Ciudad, la Costa, la Tormenta y la Nieve de día, al atardecer (cinco horas seguidas), de noche y al alba; What's Up Danger hasta el clímax, dos pasadas, a **59.8-59.9 FPS** (p95 16.8-16.9 ms, p99 17.0-17.2 ms, 5-9 fotogramas de más de 40 ms en 166 s), sin errores de consola; One Day, con sus efectos vetados a cero y sus colores, como antes. Build de producción cargado y jugado en el navegador. Bundle principal 94.9 KB gzip (+0.9).

**Límites**: el color se ha juzgado con capturas, no jugando: si gusta lo dice quien juega. El extremo añil de las barras es lo más claro que hay detrás del juego (0.083 de luminancia; el ptero queda a 2.68:1, con 2.5 de mínimo). Las barras van siempre del añil al magenta: una paleta de canción (T03.3) que no esté en ese arco se nota en lo que queda por encima de la franja jugable (el tinte del clímax, las líneas de velocidad, las firmas), no en las barras.

#### ✅ T03.3 — Identidad por canción (Oct 2026)

El user pidió hacerla bien: "no metas cosas por meter sin pensar, que sea escalable y viable". Así que se midió antes de decidir, y se quitó lo que no aportaba.

##### Lo que se midió antes de diseñar

Las paletas que apuntaba este documento ("neón, brasa, hielo, ultravioleta, oro…") no eran todas posibles. Con la regla del segundo playtest (§2.16), medido en los seis ambientes de las 13:00 a las 6:36:

| Paleta candidata | Qué le pasa tras ponerla a juego con el cielo |
|---|---|
| Brasa (naranja y ámbar) | De día y de noche, rosa y rosa pálido (tono 335°-355°): solo es naranja en el ocaso de la Costa. Igual que una paleta de rosas |
| Oro (oro y melocotón) | De día, cian; a media tarde salta a rosa (más de 60° de golpe): un cambio de color a mitad de canción |
| Violeta y azul · lavanda y celeste · rosas | No cambian a ninguna hora |

De ahí la decisión (con el user): solo paletas dentro de lo que el cielo admite (§2.17).

##### Qué se construyó

- **Cinco paletas** (`fx/palettes.js`), cada una con su rampa propia en las barras del espectro:

  | Paleta | Colores | Para canciones… | Barras |
  |---|---|---|---|
  | **Neón** | rosa y cian | sin encaje claro: la de siempre, y la red | del magenta al añil |
  | **Ultravioleta** | violeta y azul eléctrico | rítmicas, en bucle y oscuras | del violeta al añil |
  | **Fucsia** | rojo rosado y violeta | intensas, sombrías y con grandes contrastes | del magenta al violeta |
  | **Hielo** | lavanda y celeste | tranquilas y pausadas, cristalinas o melancólicas | añiles |
  | **Rosa** | rosas claros | tranquilas y cálidas | rosas |

  Medidas (`fx/paletteCheck.js`: `measurePalettes`, `paletteIssues`, `PALETTE_RULES`): el tono de ninguna salta más de 6.6° entre horas vecinas (límite 15°); la que menos croma conserva es Neón, el 66 % (su cian en el ocaso de la Costa; límite 60 %); las dos más parecidas, Hielo y Rosa, quedan a 0.109 en OKLab (límite 0.09; 0.02 ya se nota).
- **Dos firmas** (familia `signature` del registro), pintadas por el shader del cielo, sin capas ni chunks nuevos:
  - **Aurora**, para las canciones que fluyen (tranquilas, y quietas o luminosas). Cortinas de rayos en pixel art (columnas de dos celdas, brillo en escalones) sobre lo que se juega. El borde de abajo es el color cálido de la canción y el cuerpo, el frío, como en una aurora de verdad; y no es casual: el borde es lo que entra en la franja jugable, donde solo brillan los tonos del añil al magenta. Fluye con la música (más deprisa con los medios y la intensidad), los graves la mecen y respira con el pulso hacia abajo (un 10 %). Entra con el cuerpo de la canción y despacio. Coste `mid`: fuera en calidad baja.
  - **Lluvia de estrellas**, para las que estallan (con energía y grandes contrastes). En el clímax, tandas de fugaces sobre el pulso: dos o tres en cada primer tiempo y, si el compás dura 1.9 s o más, una o dos a mitad de compás; así cae una tanda cada 1-2 s a cualquier tempo. El mismo trazo que la fugaz del escenario (ahora una función del shader, `meteor`), algo más largo, con un punto del color frío y siempre por encima de la franja jugable.
- **Reparto** (`fx/casting.js`, solo servidor): `PALETTE_CASTING`, `SIGNATURE_CASTING`, `castFx`, `fxAutoOf`, `FX_CASTING_VERSION`. El motor de retratos se sacó de `sceneCasting.js` a **`levels/portraits.js`** (`route`, `rankPortraits`, `pickPortrait`, `traitsOfAnalysis`): escenarios y efectos lo comparten y los rasgos de la canción se miden una vez. Los oficiales:

  | Oficial | Paleta | Firma | Se ve la firma |
  |---|---|---|---|
  | Time | Hielo | aurora | sí: Nieve, noche en el clímax |
  | What's Up Danger | Ultravioleta | lluvia de estrellas | sí: Ciudad, 30 tandas en su clímax |
  | Running With the Wolves | Neón | lluvia de estrellas | no: su clímax es el final y acaba en el ocaso, sin noche |
  | HOPE | Rosa | aurora | no: dura 79 s y acaba en el ocaso |
  | One Day | (Hielo) | (aurora) | no: su historia fija sus colores y veta las firmas |
  | Dawn of Faith | Fucsia | — | |
  | Mi Fiesta · Sugar Red | Ultravioleta | — | |
  | Last Christmas | Hielo | — | |

- **Del servidor al juego**: `chartFromAnalysis` devuelve `fxAuto` y `fxCasting`; los horneados los llevan; migración `014` (`levels.fx_auto`, JSON compacto `{"palette":"ice","signature":"aurora"}` o NULL); `Services/FxIdentity` (solo la forma, sin lista cerrada); `Level`, `LevelPresenter` (`fx_auto` en la API) y el seeder; en el analizador, `jobs.fx_auto_or_none`, el worker y `casting.py` (antes `scenes.py`: recalcula las dos columnas en una pasada; comando `cast`, y `cast-scenes` sigue valiendo). `bun run cast:report` enseña rasgos y encajes.
- **En el juego**: `fx/identity.js` (`resolveFxIdentity`: lo que este cliente no conoce cae en lo de siempre), `engine.setFxIdentity` (AppController la pone al empezar el nivel y la quita al volver al menú), el director (`signature`: de su familia solo se ve la de la canción; sin reparto, ninguna) y `fx/skyAmounts.js` (filas `aurora` y `meteors`, y los relojes que el shader no puede llevar: cuánto ha fluido la aurora y en qué golpe cayó la última tanda, en `uFxD`).
- **La escena sigue mandando**: `denyFamilies` en la política (`fx/policy.js`); Lluvia y Tormenta vetan la familia `signature` entera (una firma nueva queda vetada sin tocar nada). One Day no cambia: su lista cerrada ya las dejaba fuera.
- **Panel dev "Efectos"**: fila "Canción" con la paleta y la firma que trae el nivel, y selectores para probar cualquier otra en vivo.

##### En qué se desvió del plan

- **Sin temperamento** ("una balada, más suave"). El arco ya escala los efectos con cada tramo, y bajar los de una canción tranquila va contra "la música tiene que sentirse".
- **Sin motas por banda**. Las motas van al 6-22 % de opacidad: no se vería.
- **Sin paletas cálidas** (lo medido, arriba).
- **La aurora baja hasta la franja jugable** (el plan decía "en lo alto"). Por encima solo queda el 29 % de la pantalla: la primera versión era una franja de 100 px que no se leía como aurora. Su borde entra en la franja, donde pasa por el limitador.
- **La aurora, también en la Nieve.** El user eligió primero "solo con cielo despejado", con un dato equivocado de quien lo implementaba: que HOPE la enseñaría. HOPE acaba en el ocaso. Con esa regla ningún oficial la enseñaba; probada sobre la Nieve con Time, se ve limpia, y el user la aceptó.
- **Las tandas también a mitad de compás**: solo en los primeros tiempos, una canción lenta (compás de 2.9 s) tenía una fugaz cada 3 s.
- **El servidor no valida los ids** contra una lista (para el escenario sí lo hace): no hace falta un espejo en PHP, y añadir una paleta no toca el servidor.

##### Verificación — hecha, con medidas reales

- **Tests**: JS **451** (23 nuevos), PHP **85** (4 nuevos), Python **115** (3 nuevos), todos en verde.
  - `fx-palettes.test.mjs` (6): las tres medidas; por qué no hay naranja ni oro; cada paleta, su rampa de barras; la identidad de un nivel (lo desconocido se ignora); el director pinta con la paleta y una historia sigue mandando.
  - `fx-casting.test.mjs` (9): los oficiales como regresión; **14 alteraciones del análisis** (tempo al doble, tonalidad relativa, máster más alto…) nunca dan una paleta ni una firma que no pega; retratos de libro; la red (un rasgo extremo solo no propone nada; las dos firmas no se pisan); sin análisis del servidor, nada; el charter devuelve la identidad sin tocar el chart.
  - `fx-signatures.test.mjs` (8): una firma como mucho y ninguna sin reparto (y el espectro, que es de la escena, no se toca); de día no hay, Lluvia y Tormenta la vetan y en la Nieve la aurora sí; calidad baja y Mínimos; **las tandas caen sobre el pulso a 64-190 BPM, a 30 y 60 FPS, una cada 1-2 s**; **la aurora respira por debajo de un destello con cualquier paleta** (menos de 0.08 de luminancia); el shader pinta lo que dicen los números de JS.
  - One Day entero, con la identidad que le da el reparto: sus firmas, a cero en cada instante, y sus colores.
  - PHP (`FxAutoTest.php`): la forma canónica; la API la enseña y ninguna petición la escribe; la BD solo guarda JSON; el seeder la importa y rechaza una mal formada. Python: el worker la guarda, un chart público congelado la conserva y `cast` recalcula las dos columnas.
- **En el navegador** (Chrome con la GPU real, Intel UHD 620, 1600 × 900, partidas enteras con la identidad que trae el nivel):
  - **Time** (Nieve, Hielo y aurora): la aurora entra a los 108.9 s (el clímax empieza en el 105), sigue todo el clímax y se va con el alba (140-146 s). Sin errores.
  - **What's Up Danger** (Ciudad, Ultravioleta y lluvia de estrellas): 30 tandas en su clímax (157-194 s), una cada 1.2-1.3 s (primer tiempo y mitad de un compás de 2.53 s), cada una a un fotograma de su golpe. Sin errores.
  - **Running With the Wolves**: 59.8 FPS (p95 17.0 ms, p99 17.7). **One Day**: firmas a cero toda la partida y sus colores; 59.2 FPS.
  - Capturas de la aurora con las cinco paletas en la Cordillera, y en la Costa, la Ciudad y la Nieve; ausente en la Tormenta.
- **Coste**, alternando dentro de la misma partida (de noche, calidad alta): sin firma 60.2 FPS (p95 17.4 ms), con aurora 60.2 (17.2), con lluvia 60.2 (17.2). En la Nieve de noche, el shader de antes frente al nuevo: 59.2 y 60.7 FPS. La aurora no tiene un coste medible.
- **Build de producción** jugado en el navegador (What's Up Danger, Time y HOPE): sin errores, sin chunks nuevos, y el reparto no viaja en el bundle. Principal **103.4 KB gzip** (+2.0), Pixi 140.7.
- **Operación** hecha en local: migración `014`, `bake:official` (los charts no cambian), `seed:official` (9 actualizados) y `cast` (12 niveles con análisis; 1 de la comunidad cambió).

##### Limitaciones

- **Una firma necesita la noche.** (Desde el T12.7 toda canción tiene la suya: HOPE ya enseña su aurora.) Una canción corta, o con el clímax al final, acababa en el ocaso y no la enseñaba (HOPE, Running With the Wolves). De los oficiales, hoy se ven la aurora de Time y la lluvia de What's Up Danger.
- Las paletas comparten arco (del cian al rosa): la identidad se nota sobre todo en las barras, la línea del suelo, el tinte del clímax y la aurora.
- Se ha juzgado con capturas, no jugando: si gusta lo dice la T03.4.
- **Las medidas de FPS de las partidas enteras no son limpias.** Mientras se medía, otro navegador abierto en la máquina (Edge) usaba un tercio de la GPU: Time y What's Up Danger dieron 56 FPS (p95 32-33 ms) y HOPE bajó sola a calidad baja (30 FPS). Por eso el coste se midió alternando dentro de la misma partida. Conviene repetirlas con la máquina libre.
- El shader pesa 5 KB más de texto (sus comentarios viajan en el bundle: `compress` en build, T03.4).
- Números, por si el playtest pide más o menos: `SKY_FX.aurora` y `SKY_FX.meteors` (cuánto, a qué ritmo), los retratos (`PALETTE_CASTING`, `SIGNATURE_CASTING`, `FX_CASTING_RULES`), los colores (`FX_PALETTES`). Cambiar un retrato sube `FX_CASTING_VERSION`: re-hornear, sembrar y `cast`.

#### ⬜ T03.4 — Playtest y afinado

¿Cada canción se siente distinta (su paleta)?, ¿la aurora de Time y la lluvia de estrellas de What's Up Danger gustan o distraen?, ¿se nota la música en la pantalla sin distraer?, ¿los colores de las barras gustan de día y de noche (magenta, violeta, añil)?, ¿se ve bien cómo se encienden al anochecer?, ¿las barras de noche se quieren más?, ¿el suelo de día molesta o acompaña?, ¿One Day se siente limpio? El panel "Efectos" deja apagar, ver solo o subir cada efecto mientras se juega. Coste de cada efecto medido con la GPU real (con "solo"), y `compress` del shader en build (sus comentarios viajan en el bundle).


---

## 4. Orden y dependencias

```
T01 (escenario vivo) ──► T02: T02.1 ──► T02.2 (Costa) ──► T02.3 (clima) ─┐
                    │                    │                T02.4 (ciudad) ─┴─► T02.5 (automático)
                    │                    └──────────────────────────────────► T02.6 (historias, One Day) ──► T02.7+
                    └─► T03 (efectos): T03.1 ──► T03.2 ──► T03.3 ──► T03.4
```

- El T01 va primero porque separa escenario y efectos (§1.F): la T03.1 registra efectos sobre un cielo que ya no los necesita.
- T02 y T03 no dependen entre sí: se pueden hacer en cualquier orden. El T02 necesita el T01 (registro de escenas, eventos del cielo). La T03.2 necesita la T03.1 (registro y director) y aprovecha el T01 y el T02 (estrellas, hora y las siluetas y el mar de cada escena como lienzo). La T03.3 necesita las dos (un reparto necesita un registro y huecos donde repartir) y el análisis del servidor (como el T02.5).
- Dentro del T02: el automático (T02.5) necesita varios ambientes entre los que elegir; One Day (T02.6) necesita la Costa y, para hornearse, su MP3. T02.3 y T02.4 no dependen entre sí.

---

## 5. Riesgos

| Riesgo | Mitigación |
|---|---|
| El día azul intenso no se lee como "día" | Sol blanco-dorado grande con halo, nubes blancas y neblina clara en el horizonte (detrás de las montañas, fuera de la franja jugable). Revisión con capturas a cada hora. |
| Un obstáculo cruza el sol del atardecer (rosa sobre disco rosa) | Ya pasaba (captura de 1:07 en §1.B). El disco es pequeño y se cruza en décimas. El sol vive en la mitad derecha (T01.2): nunca delante del Dino. |
| Coste del shader (luna, estrellas giradas, estrella fugaz) | Sin bucles, cálculos locales con recorte por distancia, se quitan las ondas. Medido en la T01.2: 60 FPS en todas las fases de What's Up Danger (p95 17.1 ms). |
| Teñir `Graphics` cada frame rehace el lote | Tintes cuantizados a 8 bits por canal y aplicados solo cuando cambian. |
| `prefers-reduced-motion` no tiene shader | Variables CSS del cielo por hora (≤ 2 Hz); los tintes del escenario siguen la hora. Sol, luna y estrellas no se dibujan (limitación aceptada), y el mar tampoco pinta su reflejo. |
| Un chunk bajo demanda parte Pixi y el build de producción no arranca (visto en la T02.1) | Pixi entero en su chunk (`advancedChunks` en `vite.config.js`). Todo cambio en cómo se parte el bundle se verifica con el build real en el navegador, no con el servidor de Vite. |
| Cada escena nueva engorda el arranque | Sus capas van bajo demanda (`LAZY_LAYER_TYPES`) y traen su arte (`artTexture`). |
| Los relámpagos provocan una crisis fotosensible | Como mucho 2 destellos por rayo y ≥ 1.4 s entre rayos: nunca más de 3 destellos en un segundo (WCAG 2.3.1; lo prueba un test sobre 30 minutos de tormenta a tope). Apagados con reduced motion y con "Reducir efectos visuales" (AJUSTES). El destello solo aclara el cielo detrás de las montañas (alfa 0.2), no la pantalla (T02.3). |
| La lluvia o la nieve tapan el juego o cuestan FPS | Gotas de media celda y tenues, detrás del juego; cuántas caen lo multiplica el presupuesto de render (`setDetail`: el tier bajo y los modales, menos). Medido: 60 FPS con la tormenta a tope (T02.3). |
| Una historia da tirones justo en su momento clave | Medido con la GPU real: los tirones del drop de One Day venían de los filtros CSS del HUD, no de la escena; el HUD en partida ya no usa `filter` ni `backdrop-filter` (T02.6). |
| Un efecto borra lo que se juega | Toda la luz de los efectos pasa por el limitador de la franja jugable; el guardián lo comprueba con luz sin límite en las 7 escenas a 620 horas (T03.1). Las capas Pixi que pintan luz en la franja usan colores ya bajados al techo y mezcla normal. |
| Los efectos provocan una crisis fotosensible | Lo que late con el pulso cambia la luminancia menos de 0.08 (el umbral de destello es 0.10); el bombeo del cielo tiene tope según lo claro que esté; el destello del drop va suelto. Test sobre todas las escenas y horas (T03.1). |
| Un efecto se ve sucio contra el cielo de alguna escena u hora | Los colores de los efectos se ponen a juego con el cielo de detrás y lo que pinta color en la franja jugable usa solo tonos que brillan en oscuro (§2.16). Test sobre todas las escenas y horas. |
| Un efecto estropea una historia de autor | La historia declara qué permite (lista cerrada) y sus colores; el director lo cumple. Test: One Day entero con los efectos vetados a cero (T03.1). |
| Los efectos se amontonan | Familias = huecos (un espectro y una firma por nivel) y un solo director. Cada efecto tiene nombre e interruptor en el panel dev (apagar, solo, intensidad, por qué no se ve). |
| Una paleta que el cielo borra o confunde con otra | Las tres medidas de cada paleta en todos los ambientes y horas (estable, viva, distinta), con test (T03.3). |
| Una canción recibe una paleta o una firma que no le pega | Retratos de ≥ 2 condiciones, encaje y ventaja mínimos, y red (Neón, sin firma). Medido con los oficiales y 14 alteraciones de su análisis (T03.3). |
| "Automático" pone un ambiente que no pega | Solo encajes claros (retratos de ≥ 2 condiciones, encaje y ventaja mínimos), medido con los oficiales y con 14 alteraciones de su análisis sin un solo fallo, y quien sube lo cambia (T02.5). |

---

## 6. Ideas descartadas (con motivo)

- **Pájaros al atardecer volviendo a casa.** Serían un buen "aviso de la noche", pero son un animal que vuela: comparten forma con el ptero, y la regla del pulido de la 6c es que un elemento nuevo no comparte forma con otro que hace algo distinto.
- **Teñir los sprites del juego con la luz del cielo.** Rompe el código de colores (§2.2).
- **Día claro sin contorno.** El cactus queda a 1.02:1 (§1.D).
- **Día claro con contorno de 1 píxel en los sprites.** Posible, pero cambia el aspecto de todos los personajes y obstáculos; el user eligió el día azul intenso.
- **Reloj fijo** (atardecer siempre a las 2:00) y **ciclo proporcional**. El primero deja de día las canciones de menos de 2:00 y no sabe dónde está el clímax; el segundo mete una noche de 8 s en un clip de 40 s. El user eligió anclarlo a la música.
- **Gaviotas en la Costa.** Por lo mismo que los pájaros al atardecer: vuelan como el ptero.
- **Nubes y sol que laten** (las nubes encendidas por debajo con los graves, anillos del sol en los primeros tiempos). Propuesto en el diseño del T03; el user no lo eligió. Queda como idea: las nubes viven por encima de lo que se juega, así que no costaría legibilidad.
- **Barras de LUZ de día detrás de las montañas.** Con el cielo claro no cabe luz detrás de lo que se juega; unas barras del mismo brillo que el cielo se probaron y solo lo ensuciaban (columnas pardas sobre el azul). De día son silueta oscura (T03.2); desde el segundo playtest, del mismo tono vivo que de noche, en sombra.
- **Barras de día con el color de las montañas y un punto del color del efecto** (T03.2). Un azul marino con un 25 % de granate es un morado pardo: "se ven grisáceas".
- **La marca del pico de un ecualizador** (una raya que se queda un instante donde llegó cada barra y cae despacio). Probada en el segundo playtest: sueltas por la franja jugable eran rayas flotando a la altura a la que vuela el ptero.
- **El espectro en la línea del suelo** (tramos que crecían hacia abajo con cada banda). Era lo único que se veía de día en la primera versión; en el playtest se leyó como un error ("las barras se ven debajo del suelo").
- **Apagar las barras de día** (primera versión de la T03.2). Dejaba el día sin espectro y el user no sentía la música.
- **Un bombeo que aclara el cielo.** De día era un destello y dentro de la franja jugable no cabía. Ahora oscurece entre golpes.
- **Heredar el interruptor "Reducir efectos visuales" como Mínimos.** Dejaba sin efectos a quien solo había querido quitar los relámpagos.
- **Un techo de brillo por efecto** (lo que decía el plan de la T03.1). Obligaba a repetir en JS la fórmula de cada efecto del shader y a recordar hacerlo con cada efecto nuevo. El limitador protege a todos a la vez.
- **Estrellas que se abren en cruz en el primer tiempo.** Cada estrella vive en su celda de 3 × 3 con la posición al azar: una cruz se recortaba en el borde de la celda. Laten en brillo.
- **Estrellas que se alargan en el clímax** ("salto a la velocidad de la luz"). Dirían lo mismo que las líneas de velocidad, que ya están en el clímax. En su lugar, la lluvia de estrellas (T03.3).
- **Paletas cálidas (brasa, oro).** El cielo de detrás va del azul al magenta y un efecto no queda a más de 70° de él: un naranja se pinta rosa de día y de noche, y el oro salta de cian a rosa a media tarde (T03.3, medido).
- **Temperamento por canción** (los efectos de una balada, más suaves). El arco ya escala cada tramo, y bajarlos en una canción tranquila va contra "la música tiene que sentirse" (T03.3).
- **Motas por banda.** Van al 6-22 % de opacidad: no se vería (T03.3).
- **La aurora solo por encima de la franja jugable.** Solo queda el 29 % de la pantalla: era una franja de 100 px que no se leía como aurora. Su borde entra en la franja, bajo el limitador.
- **La aurora con los colores de la paleta tal cual.** Un rosa pálido sumado a medias sobre el cielo de la noche era un gris polvoriento. Va con el tono de cada color llevado a una viveza fija.
- **Sumar las dos cortinas de la aurora donde se cruzan.** Con el pulso, ese punto cambiaba 0.14 de luminancia (un destello). Se ve la de más luz.
- **La aurora solo con cielo despejado.** Las canciones tranquilas caen en la Nieve, y las cortas acaban en el ocaso: ningún oficial la enseñaba (T03.3).
- **Tandas de la lluvia de estrellas solo en los primeros tiempos.** A 82 BPM, una fugaz cada 3 s.
- **Una lista de paletas en el servidor** (como la de ambientes). Obligaría a mantener un espejo en PHP; el cliente ignora el id que no conoce.
- **Que quien sube suba imágenes o dibuje su escenario.** Moderación, derechos, un estilo que no casa con el pixel art y nada que garantice la legibilidad (T02).
- **Elegir el escenario por el título, la letra o con IA.** Sin modelos pesados en un servidor pequeño, con derechos de por medio y sin fiabilidad (T02).
- **Historias de autor en el inventario de ambientes.** Pierden su sentido: la historia de One Day es de One Day (T02, decisión del user).
- **El mar dentro del shader.** El reflejo sería más fácil, pero con reduced motion (sin shader) la Costa se quedaría sin mar, y el guardián no mediría su color. Es una capa Pixi (T02.2).
