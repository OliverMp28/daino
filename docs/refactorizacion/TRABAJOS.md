# Índice de trabajos de Daino

> **Para qué existe.** Un solo sitio para ubicar cualquier trabajo grande del proyecto por su identificador, esté donde esté documentado. Si en un comentario del código, un commit o una conversación aparece `T03.1`, aquí se ve qué es y en qué documento está.

## Cómo se numera

- **Trabajo** = un objetivo grande (varias sesiones). Identificador **global** de proyecto: **`T` + dos cifras** (`T01`, `T02`…). Se asigna en orden, **nunca se reutiliza** (ni si un trabajo se cancela) y no depende del documento que lo describe.
- **Ola** = cada entrega de un trabajo: el número del trabajo, un punto y el orden (**`T01.2`** = segunda ola del T01).
- Cada trabajo vive en un roadmap (el documento que lo diseña). Un roadmap nuevo **no inventa números**: toma el siguiente libre de este índice y lo apunta aquí.
- En los roadmaps, cada ola tiene su casilla `[ ]` → `[x]` al completarse. En este índice se actualiza el estado del trabajo.
- Las dos cifras distinguen un trabajo (`T01`) de un Bloque (`Bloque 1`) o de una ola de la serie antigua (`Ola 1`).

**Siguiente número libre: `T24`.**

## Trabajos

| ID | Trabajo | Roadmap | Olas | Estado |
|---|---|---|---|---|
| **T01** | Escenario vivo: el cielo cuenta la canción (día → atardecer → noche con luna → amanecer) | [doc 11](11-Roadmap-Escenarios-Efectos.md) | T01.1 ✅ niebla fuera · T01.2 ✅ ciclo del cielo · T01.3 ✅ luna · T01.4 ⬜ playtest | En curso (falta el playtest) |
| **T02** | Escenas con personalidad e historia: ambientes que elige quien sube (Cordillera, Costa, Lluvia, Tormenta, Nieve, Ciudad de noche), su arco con la canción e historias de autor para oficiales (One Day: mar, barco y destello verde) | [doc 11](11-Roadmap-Escenarios-Efectos.md) | T02.1 ✅ escena por nivel · T02.2 ✅ la Costa · T02.3 ✅ lluvia, tormenta y nieve · T02.4 ✅ ciudad de noche · T02.5 ✅ automático · T02.6 ✅ historias y One Day · T02.7+ ⬜ más historias | En curso (quedan más historias) |
| **T03** | Efectos visuales al ritmo de la música: registro con nombre, un director que decide cuánto se ve cada uno, limitador que protege lo que se juega, la escena manda (One Day declara los suyos), el espectro en el paisaje y la identidad de cada canción (su paleta y su firma en el cielo) | [doc 11](11-Roadmap-Escenarios-Efectos.md) | T03.1 ✅ cimientos y control · T03.2 ✅ espectro en el paisaje y pulso por astro (con el color de los efectos a juego con el cielo, tras el segundo playtest) · T03.3 ✅ identidad por canción (paletas medidas contra el cielo, reparto en el servidor, aurora y lluvia de estrellas) · T03.4 ⬜ playtest | En curso (falta el playtest) |
| **T04** | La interfaz, hecha de lo mismo que el juego: letra propia de celdas, colores de la paleta con un papel cada uno, paneles y botones sin cristal ni resplandores, portadas que son el escenario de cada nivel y el Dino en el panel de resultados | [doc 12](12-Identidad-Interfaz.md) | T04.1 ✅ lenguaje visual, piezas y todas las pantallas · T04.2 ⬜ playtest | En curso (falta el playtest) |
| **T05** | Rendimiento en cualquier equipo: el cielo (lo único que pesa) en su propio búfer y a su ritmo, calidad automática que mide de verdad y baja primero el detalle del cielo, fotogramas parejos en cualquier pantalla y nada que se prepare a mitad de canción | [doc 10](10-Roadmap-Niveles-Rendimiento-UX.md) | T05.1 ✅ el cielo en su búfer · T05.2 ✅ calidad automática y ritmo propio · T05.3 ✅ sin tirones a mitad de canción · T05.4 ✅ móviles de verdad (probado en un Android: 60-62 FPS; y los tres fallos táctiles que salieron: botones, poner en horizontal, tirar para recargar) | Completo |
| **T06** | Una dirección para cada pantalla: `/niveles`, `/niveles/mios` y `/niveles/12-titulo` (la ficha de un nivel, que se comparte), con atrás y adelante que llevan a su pantalla, "atrás" que pausa la partida en vez de sacar de ella, recargar que deja donde se estaba y botón de compartir | [doc 10](10-Roadmap-Niveles-Rendimiento-UX.md) | T06.1 ✅ direcciones, historial, enlaces y compartir · T06.2 ⬜ probarlo en el móvil | En curso (falta la prueba en el móvil) |
| **T07** | Canciones de jugadores: la canción propia se guarda en el navegador (jugar y publicar no repiten el MP3), retirar, borrar y renombrar un nivel propio, moderación desde el juego (pestaña «Moderar», revisar antes de publicar, bloqueos y cupos) y el analizador que libera su memoria en reposo | [doc 10](10-Roadmap-Niveles-Rendimiento-UX.md) | T07.1 ✅ canción propia y ficha · T07.2 ✅ moderación · T07.3 ✅ memoria del analizador · T07.4 ⬜ probarlo en producción | En curso (falta la prueba en producción) |
| **T08** | Parches de seguridad de diciembre: PHP 8.5.14, nginx 1.30.9, paquetes de PHP, Vite y el analizador (ffmpeg 7.1.6) | [doc 10](10-Roadmap-Niveles-Rendimiento-UX.md) | T08.1 ✅ | Completo, en producción |
| **T09** | Los puntajes: qué significa un punto (precisión, no segundos), qué ve cada uno, marcas separadas por persona y que no se pueda hacer trampa | [doc 10](10-Roadmap-Niveles-Rendimiento-UX.md) | T09.1 ✅ confirmar el caso · T09.2 ✅ marcas por persona · T09.3 ✅ anti-trampa · T09.4 ✅ puntos nuevos y claridad | Completo, en producción |
| **T10** | La sesión se ve desde el primer momento, sin el "Iniciar sesión" que luego cambia a la ficha | [doc 10](10-Roadmap-Niveles-Rendimiento-UX.md) | T10.1 ✅ | Completo, en producción |
| **T11** | Enganche: que cualquiera vea un nivel entero (modo práctica), que en el primer minuto pasen cosas distintas y saber hasta dónde llega la gente | [doc 13](13-Roadmap-Viaje-y-Enganche.md) | T11.1 ✅ modo práctica · T11.2 ✅ variedad en el primer minuto · T11.3 ✅ contador anónimo · T11.4 ⬜ probarlo con gente | Hecho, en producción; falta el playtest |
| **T12** | Viaje por épocas: cada escena pertenece a una época, con su fondo y su vestuario de obstáculos; todo abierto. La primera, la Era glacial | [doc 13](13-Roadmap-Viaje-y-Enganche.md) | T12.1 ✅ base · T12.2 ✅ Era glacial · T12.3 ✅ fondos con más vida · T12.4 ✅ Mares piratas · T12.5 ✅ Prehistoria · T12.7 ✅ repaso tras jugarlo (ciclo entero, arte, cañón, pájaros, barras) · T12.8 ✅ la Ciudad de día y nadie de espaldas · T12.9 ✅ las historias del fondo a su paso, y la Roca cuando cae · T12.10 ✅ la Roca a la vista, un alba de ceniza y la lumbre del hielo · T12.6 ⬜ probarlo con gente | Hecho, en producción; falta el playtest |
| **T13** | El mamut: un modo en el que el Dino va montado, corre más y rompe un muro en cada golpe de la canción | [doc 13](13-Roadmap-Viaje-y-Enganche.md) | T13.1 ✅ la embestida · T13.3 ✅ los muros duros se explican solos · T13.2 ⬜ probarlo con gente | Hecho, en producción; falta el playtest |
| **T14** | Fósiles y vestuario: coleccionables en sitios con riesgo que solo sirven para vestir al Dino | [doc 13](13-Roadmap-Viaje-y-Enganche.md) | T14.1 ✅ fósiles · T14.2 ✅ ropa sencilla y de temporada · T14.4 ✅ brillan, y la interfaz cabe en cualquier pantalla · T14.3 ⬜ probarlo con gente | Hecho, en producción; falta el playtest |
| **T15** | El despertar: el juego tiene un principio, sonido propio afinado con cada canción, una racha que despierta el mundo y un choque que lo deja en silencio | [doc 14](14-Roadmap-El-Silencio.md) | T15.1 ✅ el velo · T15.2 ✅ sonido · T15.3 ✅ racha · T15.4 ✅ choque · T15.5 ✅ el principio · T15.6 ✅ probado (el principio gustó; el sonido, no: rehecho en T22.1) | Completo, en producción |
| **T16** | Duelo de ecos: un gigante toca un ritmo de la canción y en el compás siguiente se lo devuelves | [doc 14](14-Roadmap-El-Silencio.md) | T16.1 ✅ medirlo · T16.2 ✅ reglas · T16.3 ✅ charter · T16.4 ✅ cómo se entiende · T16.5 ✅ el final · T16.7 ✅ rocas que se devuelven, aro y ronda de ensayo · T16.8 ✅ pulsaciones que se perdían en práctica · T16.9 ✅ desde Normal, un nivel más y dificultad que va a más · T16.10 ✅ en Normal, sin rocas rojas · T16.6 ⬜ volver a probarlo con el user | Hecho, en producción; falta que lo juzgue el user |
| **T17** | Grietas: en los grandes cambios de la canción se sigue corriendo en otra era | [doc 14](14-Roadmap-El-Silencio.md) | T17.1 ✅ cuándo · T17.2 ✅ adónde · T17.3 ✅ cómo se ve · T17.4 ✅ que no pese · T17.5 ✅ probado · T17.6 ✅ se siente sin mirar al fondo | Hecho, en producción; falta que lo juzgue el user |
| **T18** | Secretos: cosas que se descubren jugando | [doc 14](14-Roadmap-El-Silencio.md) | T18.1 ✅ la llamada · T18.2 ✅ lo encontrado se guarda · T18.3 ✅ el paisaje se acuerda · T18.4 ✅ el menú · T18.5 ✅ una canción en silencio · T18.6 ✅ probado · T18.7 ✅ quien llama es alguien · T18.8 ✅ probado · T18.9 ✅ frases y luces | Hecho (25 dic 2026), en producción |
| **T19** | No estás solo: que se note que hay más gente, sin nombres y sin inventar a nadie | [doc 14](14-Roadmap-El-Silencio.md) | 💤 | Aplazado por el user (25 dic 2026): no entra en esta actualización |
| **T20** | Retar a un amigo: un enlace que abre el nivel con tu carrera al lado | [doc 14](14-Roadmap-El-Silencio.md) | T20.1-T20.7, T20.9 ✅ · T20.8 ⬜ con un amigo, ya desplegado | Hecho, en producción (25 dic 2026) |
| **T21** | La primera canción: un tema original y el final de la historia | [doc 14](14-Roadmap-El-Silencio.md) | T21.1 ✅ el tema y la pieza larga · T21.2 ✅ segunda versión · T21.3 ✅ el tema por el juego (menú, choques y «Tu Dino») · T21.4 ✅ el último nivel · T21.5 ✅ dobles saltos justos y el final, rehecho · T21.6 ✅ un final sobrio | Hecho; falta que el user vea el T21.6. Sin desplegar |
| **T22** | Que se entienda: lo que salió al probar el T15 y el T16. La canción contesta en vez de una nota encima, los golpes a ritmo se ven venir y se dicen, la dificultad deja de ser estrellas, Practicar siempre a mano y el panel de desarrollo, fijo en local | [doc 14](14-Roadmap-El-Silencio.md) | T22.1 ✅ sonido · T22.2 ✅ luces del suelo y palabras · T22.3 ✅ dificultad en cactus · T22.4 ✅ Practicar · T22.5 ✅ panel de desarrollo · T22.7 ✅ las palabras, solo mientras se aprende · T22.6 ⬜ probarlo con el user | Hecho, en producción; falta que lo juzgue el user |
| **T23** | Repaso: todo lo nuevo (T11-T18 y T22) probado junto con lo de siempre, y los límites al subir y publicar canciones | [doc 10](10-Roadmap-Niveles-Rendimiento-UX.md) | ✅ | Hecho (25 dic 2026), en producción |

## Pendientes sueltos (sin número)

- [ ] Buscar canciones con permiso de uso para los oficiales antes de promocionar el juego (doc 14 §4).
- [ ] Desplegar Vout (lleva el arreglo de la vuelta a Daino, hecho el 24 dic 2026) y después Daino, en el orden de [doc 13](13-Roadmap-Viaje-y-Enganche.md) §5.
- [ ] Jugar una partida entera como invitado dentro de Vout (que arranca sin sesión, en producción, ya lo comprobó Vout el 24 dic 2026).
- [ ] Medidas de gestos con la cámara dentro de Vout (para decidir `GESTURE_JUMP.afterS`).
- [ ] Playtests de la dificultad nueva, de One Day, de los ambientes y Automático y de la jugabilidad en móvil (los demás tienen número: T01.4, T03.4, T04.2).
- [ ] Comprobar en Coolify que con el analizador apagado su imagen ni se descarga.
- [ ] Poner al día papeles: tabla de estado de [doc 08](08-Bloques-Operativos.md); en [HISTORIAL-ESTADO.md](HISTORIAL-ESTADO.md), "preparada, sin desplegar" y "Lo siguiente" (sin T07).

El resto de lo pendiente ya tiene sitio: T01.4, T02.7+, T03.4, T04.2, T06.2, T07.4, Bloque 8 y Ola 7.

## Series anteriores (no se renumeran)

Anteriores a este índice. Conservan sus nombres porque todo el código y los documentos se refieren a ellos así.

| Serie | Qué es | Roadmap | Estado |
|---|---|---|---|
| **Bloques 0-8** | Construcción de la v2 capa a capa (framework, persistencia, identidad Vout, frontend, juego, UI, API) | [doc 08](08-Bloques-Operativos.md) | 0-7 ✅ · **Bloque 8** (hardening: PHPStan, Pest, CSP, rate limiting…) ⬜ |
| **Olas 0-7** | Rediseño de niveles, rendimiento y UX (sincronía, analizador, charter musical, modos de movimiento) | [doc 10](10-Roadmap-Niveles-Rendimiento-UX.md) | 0-6c ✅ · **Ola 7** (editor de niveles) 💤 aplazada como futura actualización |

Si el Bloque 8 o la Ola 7 se retoman, pueden seguir con su nombre o pasar a un número `T` nuevo: en ese caso se apunta aquí la equivalencia (por ejemplo, "T08 = antigua Ola 7").
