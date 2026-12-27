# 14 — El Silencio

> **Qué es.** El roadmap de la idea que une la historia, el sonido, las mecánicas y la gente. Hasta el T14 el juego era bonito y no contestaba: la historia pasaba detrás igual se jugara como se jugara, nada sonaba al saltar y lo único que Daino tiene y nadie más (cualquier canción es un nivel) no salía en ella.
>
> **Trabajos:** **T15** a **T22**. Los números son del índice global, [`TRABAJOS.md`](TRABAJOS.md).
>
> **Autoridad.** Afina el doc 06 (el juego tiene un principio, y sonido propio), el doc 11 (el escenario contesta a quien juega) y el doc 13 (qué cuenta la historia). No cambia los invariantes de `CLAUDE.md` ni el doc 12.
>
> **Aquí no se destripa nada.** El repositorio es público y parte de la historia está para descubrirla. Lo escondido vive en un documento privado, y ni los comentarios del código ni los commits lo cuentan.

## 1. La idea

> **La Roca no quemó el mundo: lo dejó en silencio. El tiempo solo corre mientras suena una canción.**

Explica lo que el juego ya hacía: el cielo avanza con la música, chocar es que te alcanza el Silencio, y quien pone la canción es quien juega.

## 2. Decisiones

**Del user (24 dic 2026)**
- La historia es El Silencio.
- Se empieza por el arranque, el sonido y el choque (T15). Cada trabajo se prueba antes de pasar al siguiente: si uno no emociona, se corrige antes de seguir.
- Mecánica nueva: un duelo de ecos. Para traer gente: retar a un amigo.
- Que se sienta que el mundo tiene vida y que no se está solo. Huellas de otros en el suelo, no: o no se ven o saturan.
- La música propia se compone con código y la juzga el user.
- **Se despliega cuando esté todo** (T15-T21, sin el T19, aplazado el 25 dic 2026).

**De diseño**
- La primera capa se entiende sin leer; lo demás se insinúa y nunca hace falta para jugar.
- Nada da ventaja. Nunca se inventan jugadores: si no hay nadie, se dice.
- Lo nuevo **suma** a lo que ya se veía y se oía. Quien juega mal no ve ni oye menos que antes.
- Los sonidos del juego se generan con código, sin archivos de audio. La música propia (T21) también se compone con código, pero sí es un archivo: la tocan grabaciones de instrumentos en dominio público.
- Siguen en pie: el rosa es peligro, el mamut es amigo, la Cordillera es la imagen del juego, nada destella más de tres veces por segundo.

## 3. Trabajos

### T15 — El despertar

- [x] **T15.1 El velo** (`entities/WorldVeil.js`). Una foto del mundo por encima del mundo y un frente de celdas del arte que avanza por ella: la deja en ceniza o la abre. Es una sola pasada de pintado, no toca ninguna capa, y con la ceniza puesta lo de debajo ni se pinta: el choque cuesta menos que la carrera.
- [x] **T15.2 Sonido propio** (`audio/SoundKit.js`). *Sustituido en parte por el T22.1: mientras suena la canción ya no hay notas ni un sonido por salto.* Saltar, agacharse, anillo, portal, muro, fósil, choque, final… y la **nota del golpe clavado**, que es de la canción:
  - **Afinada.** De la escala pentatónica de su tonalidad (`audio/tone.js`), con su afinación y sus modulaciones. La pentatónica y no el acorde de cada momento: ninguna de sus notas choca con los acordes habituales, y confundir una tonalidad con su relativa (el error más corriente) no se oye. Con una tonalidad dudosa suena un toque sin altura: mejor eso que desafinar.
  - **A tiempo.** Si se pulsa un poco antes, la nota espera al golpe. Con unos auriculares de mucho retraso, lo rítmico se calla.
  - **A su volumen.** Sigue a la canción: con la música callada baja, con la música arriba se oye.
  - Entra después del analizador del navegador: los efectos siguen bailando solo con la canción.
  - La tonalidad es `levels.tone`, una columna que la base de datos saca sola del análisis (migración 021). No hay nada que volver a repartir, ni toca el chart ni las marcas.
  - Ajustes: "Música" y "Sonidos del juego", cada uno con su volumen.
- [x] **T15.3 La racha despierta el mundo** (`systems/streak.js`). Golpes clavados seguidos, en cuatro niveles: la nota sube, el Dino deja estela, el fondo contesta (la manada alza la trompa, salta una ballena, los cuellilargos levantan la cabeza, un fuego sobre la Ciudad, una bandada en la Cordillera) y la estela se vuelve de oro. Superar sin clavar baja un nivel, no lo borra todo. No da puntos: los puntos ya cuentan la precisión.
- [x] **T15.4 El choque.** La canción se frena y se ahoga, y la ceniza se come el mundo desde donde caíste. **Solo conserva el color el rosa de lo que mata.** Al reintentar, el color vuelve con la música. El panel sale en el mismo instante que antes.
- [x] **T15.5 El principio** (`game/Opening.js`, `ui/opening.js`). La primera vez que se abre el juego: un desierto gris y mudo, un dinosaurio que corre solo y tres cactus. Cada salto suena, y donde suena hay color; la cuarta nota contesta de lejos y el color estalla. No se puede fallar: el mundo se para delante del cactus hasta que se pulsa. "Omitir" siempre a la vista; no sale con un enlace directo a un nivel ni con movimiento reducido; se repite desde Ajustes.
- [x] **T15.6 Con el user** (24 dic 2026). El principio gustó tal cual. Los sonidos no: «por momentos parece que sí va al ritmo, pero al final no se siente que combina» y el del salto «estorba la melodía». Los golpes clavados no se entendían. De ahí, el T22.

**Lo que cambió respecto al plan:** el principio no es una partida de verdad (`GameSession`) sino su propia escena, mucho más corta y sin nada que se pueda perder; y la tonalidad la saca la base de datos sola en vez de repartirla el analizador, así que al desplegar no hay que volver a repartir nada.

### T16 — Duelo de ecos

Un gigante de piedra cae del cielo y golpea el suelo con un ritmo de la canción. En la frase siguiente le toca al Dino: las astillas que soltó llegan en ese mismo ritmo, y cada pulsación en su golpe es un rugido que se la devuelve. Formato de chart 7, charter 18.

- [x] **T16.1 Medirlo antes.** En once canciones, casi todas las parejas de compases de las que tienen ritmo comparten tres golpes o más; en las de cuerdas y pianos (One Day, Time, HOPE), ninguna. Donde no hay, no hay duelo.
- [x] **T16.2 Las reglas** (`systems/modes/echo.js`). Cualquier botón ruge, y el rugido es un instante: devolver no cansa y rugir al aire sí, así que ni mantener ni aporrear sirve. Las astillas vuelan por tiempo y no con el suelo: el margen es el mismo a cualquier velocidad y castiga igual pronto que tarde.
- [x] **T16.3 El ritmo es de la canción** (`levels/echoCharter.js`). Rondas de dos frases iguales de unos dos segundos. De los golpes que suenan en las dos se escogen los más fuertes; la primera ronda va en el pulso, cada una pide algo más y ninguna repite la anterior. Entre su último golpe y la primera respuesta pasa siempre medio segundo: el turno se tiene que notar. Desde Normal (en Fácil estuvo hasta el T16.9), una vez por nivel como mucho y nunca en el clímax (la mitad es escuchar).
- [x] **T16.4 Cómo se entiende.** Con los ojos encendidos toca él; apagados, escucha. Cada golpe suyo deja una astilla en el aire, separadas como sus golpes: el ritmo se ve escrito. Una astilla arde en blanco justo mientras un rugido la devuelve. Más dificultad, menos rato para mirarlas. Lo que toca y lo que se contesta es la misma melodía, en la tonalidad de la canción.
- [x] **T16.5 No se le mata.** Cada astilla devuelta es de oro y cierra una de sus grietas; sin ninguna, canta y se va, y el mundo le contesta. Es el mismo en todas las eras, como el mamut.
- [x] **T16.7 Rocas que se devuelven, no pinchos que se esquivan.** El user lo leyó al revés: «me lanza sus pinchos y yo tengo que evitarlos». Lo que cambia:
  - **Rocas redondas con una luz dentro**, del color de «pulsa a ritmo»; solo las que piden más precisión la llevan rosa. Las astillas rosas decían «esto mata, apártate».
  - **Un aro delante del Dino**: cada roca está en su centro justo en su golpe. Lo que tarda del aro al morro es lo que se perdona a quien llega tarde.
  - **La primera ronda es de ensayo** (`SHARD_SOFT`, `harmless`): lo que se escapa rebota y no mata, ni suma. Encima del Dino, la tecla (o «Toca») se hunde en cada golpe.
  - **Lo dice:** «No las esquives: pulsa Espacio cuando cada roca entre en el aro y se la devuelves», al llegar y, si se choca, en el panel.
  - **Se llega sin sufrir:** desde Practicar se empieza en el duelo, y con «Sin choques» se ve entero.
  - Al final no canta con una nota: la canción se abre entera (T22.1).
- [x] **T16.8 Lo que fallaba al practicarlo** (25 dic 2026). El user lo probó en práctica: «le doy y no, y aún así pierdo». Tenía razón:
  - **Una roca que ya había pasado se quedaba con la pulsación de la siguiente**, y así con todas las de detrás: fallar una hacía fallar el resto de la ronda. Pasaba donde un fallo no acaba la partida: en la ronda de ensayo y con «Sin choques», y ahí también con los muros del mamut. En una partida normal, el mamut nunca lo tuvo.
  - **Ponía PERFECTO en pulsaciones que no servían** (rugir cansado). Ahora dice CANSADO, y solo cuando de verdad no va a llegar. Igual en el mamut.
  - **Se perdona algo más a quien se adelanta** (220 ms; tarde, 150). Quien no conoce el duelo pulsa al ver salir la roca, y eso en Difícil cae dos décimas antes del golpe. Las duras siguen castigando igual por los dos lados.
  - **La primera ronda que mata ya no lleva rocas duras** (`MODE_CASTING.echo.plainRounds`).
  - Practicando sin choques canta si se le devuelven tres de cada cuatro; antes, una sola escapada lo dejaba mudo.
- [x] **T16.9 Dónde sale y cuánto cuesta** (25 dic 2026). El user lo volvió a probar: se entiende, pero «es muy fácil, o es mi percepción», no lo quiere en un nivel fácil y le gustaría en alguno más.
  - **En Fácil ya no sale.** Escuchar y repetir es para quien ya juega: Normal, Difícil y Extremo.
  - **Un nivel más: Running With the Wolves** (Normal), en 1:10. Por regla general, no a mano: donde la canción repite su ritmo casi clavado, y ningún otro modo encajaría allí, el duelo gana sitio (`MODE_CASTING.echo.rare`). A cambio, ese nivel pierde la antigravedad de 0:59.
  - **No era percepción: era más fácil que el resto de su nivel.** Con un error de ±45 ms lo pasaba el 76-79 %. Ahora las rocas duras son más y van **donde el duelo aprieta**, en las últimas rondas (`ACCENT_RULES.roundBonus`): 60 % en What's Up Danger, 69 % en Mi Fiesta y 85 % en Running With the Wolves, lo mismo que cuesta correr en cada uno. Quien va bien de ritmo (±30 ms) lo pasa en el 94-98 %: si se falla, es del pulso, no del juego. La ronda de ensayo y la primera que cuenta siguen sin duras.
- [x] **T16.10 En Normal, todas azules** (25 dic 2026). El user probó Running With the Wolves: las rocas azules, bien; con las rojas, «pienso que puedo hacerlo, pero resulta que no». Tenía razón. Una azul perdona 220 ms al que se adelanta y una roja, 75: quien ha aprendido con las azules pulsa al verla llegar, y con una roja eso es perder siempre en el mismo sitio. Lo que se había medido (cuántos lo pasan fallando un poco al azar) no lo veía, porque quien juega no falla al azar: tiene una costumbre.
  - **En Normal no hay rojas** (`echo.hardShare`: 0 en Normal, 0,4 en Difícil, 0,5 en Extremo). Quien va siempre 90 ms pronto, ahora lo pasa.
  - **Donde las hay, se ve qué piden:** el aro se vuelve rosa y del tamaño de la roca, y mientras toca el gigante se explica una vez.
  - **Sin rojas, aporreando se pasaba una de cada tres.** Ahora, al tercer rugido al aire que no se compensa con una roca devuelta, el Dino se queda ronco y tarda más (`hoarseAt`, `hoarseS`): se queda en nada, y a quien falla una no le cambia.
  - En What's Up Danger el duelo sigue en 0:53, con nueve rojas de veinticinco.
- [ ] **T16.6 Con el user.** ¿Se entiende a la primera a quién le toca? ¿Se juega de oído o solo mirando? ¿Apetece que salga en más canciones?

**Lo que cambió respecto al plan:** la frase no es siempre un compás (medio, uno o dos, lo que quede cerca de dos segundos: más corto no da tiempo a escuchar y más largo no se recuerda), y las canciones largas admiten ahora un cuarto momento, para que el duelo no le quite el sitio a nadie. En los oficiales sale en Running With the Wolves (1:10), en What's Up Danger (0:53) y en Mi Fiesta (0:50, solo en local); en las demás no cabe o no hay ritmo que repetir.

**Por qué no en más** (medido en el T16.7 con nueve oficiales y dos canciones de jugadores, y otra vez en el T16.9): One Day, Time y HOPE no repiten su ritmo; Last Christmas y Sugar Red duran 40 segundos y su único momento es el clímax; Dawn of Faith es casi todo cuerdas. No se fuerza. En canciones de jugadores sale cuando la canción da pie (conga, 3:23).

**En producción, en dos:** Running With the Wolves (Normal) y What's Up Danger (Extremo). Mi Fiesta es una canción de prueba y no se publica.

### T17 — Grietas

En los grandes cambios de la canción el cielo se rasga y se sigue corriendo en otra era; cuando ese trozo acaba, se vuelve. Solo dibujo: ni los obstáculos, ni su ritmo, ni los puntos lo saben, y ninguna marca se reinicia.

- [x] **T17.1 Cuándo** (`scenes/rifts.js`, puro). Donde la canción cambia de verdad (un drop, un acelerón, un estribillo que sube), y se vuelve en el cambio siguiente o en un compás que redondee. Sale para cualquier canción, sin tocar ningún chart. Las reglas:
  - Como mucho tres, y nunca más de un 30 % del nivel fuera. Una visita dura de 6 a 20 segundos: menos no da tiempo a mirar, más ya no es una visita. Se empieza y se acaba en casa.
  - **Nunca mientras en su era se cuenta algo.** Cada escena dice sus ratos tranquilos (`rift.quiet`, en horas de su cielo) y la visita entera cabe en uno: la cría que se pierde, la Roca que cae y el barco fantasma se ven completos. Por eso Time y Last Christmas no llevan.
  - Nunca en un pasillo ni en un duelo, que tapan el cielo: no se vería. Con el mamut, sí.
- [x] **T17.2 Adónde.** A la Prehistoria desde cualquier era, a la hora en que todos comen en la orilla; y desde la Prehistoria, a una noche del hielo. Siempre al mismo sitio en toda la canción. La Cordillera (la imagen del juego) y One Day (una historia cerrada) se quedan como están.
- [x] **T17.3 Cómo se ve** (`entities/Rift.js`). Unos golpes antes, una raja baja del cielo y se ensancha con cada uno; por ella se ve ya la otra era. En el cambio revienta y se está dentro, con el nombre de la era. Al volver se encoge hasta una raya de luz. Nunca baja a la franja donde se juega, y lo que se juega va siempre por delante.
  - **Cada obstáculo va vestido de la era en que se le va a encontrar**, así que los de la otra asoman un poco antes de que el cielo se abra.
  - Si se choca allí, se choca allí; al reintentar se vuelve a empezar en casa. Practicando desde un punto que cae en una visita, se empieza ya en ella.
- [x] **T17.4 Que no pese.** Nunca se pintan dos mundos a la vez: lo que se va es una foto. La otra era se monta escondida al empezar el nivel, y solo si esa canción tiene grietas. Sin ellas: con movimiento reducido, con los efectos al mínimo y en un equipo que ya va justo, que se queda en su era.
- [x] **T17.5 Con el user** (25 dic 2026). Gusta y no distrae, pero quien salta mira al Dino: nota que algo ha pasado y no siempre qué, y a veces no llega a leer el nombre de la era. En un equipo que va justo sigue sin haber grietas, decidido con el user.
- [x] **T17.6 Que se sienta sin mirar al fondo** (`entities/RiftWave.js`). En el golpe, un aro de luz se abre desde el Dino y el suelo se enciende a los dos lados, con chispas, un golpe de cámara y la propia canción que se abre. (Con solo el suelo, el user no lo notó.) Sale de él y no de la derecha: una luz que viene se lee como algo que esquivar. El nombre de la era dura 2,6 s en vez de 1,5.

**En los oficiales:** Sugar Red 0:29, HOPE 0:27 (en el clímax, montado en el mamut), Running With the Wolves 0:59 y 1:40, Dawn of Faith 0:44 y What's Up Danger 0:41 y 1:41. Mi Fiesta (solo en local), 1:55.

**Lo que cambió respecto al plan:** «el gris se acerca en los descansos de la canción» no se ha hecho. En las canciones medidas casi todos los descansos están al final, donde manda el amanecer.

### T18 — Secretos

Cosas que se descubren jugando. Aquí va lo que hace falta para mantenerlas, no lo que significan. Ninguna hace falta para jugar, ninguna da puntos ni ventaja, y ningún chart ni marca cambia.

- [x] **T18.1 La llamada** (`systems/farCall.js`, puro; `entities/FarCall.js`). En un rato tranquilo, alguien del fondo llama: cuatro luces en el cielo, una por golpe de la canción. Quien clava los cuatro golpes siguientes le ha contestado, las luces se llenan de oro y vuelan hasta el Dino. **Se ve y no se oye:** con la canción sonando no suena nada que no sea suyo. Las reglas:
  - Corriendo, en la frase más tranquila, con quien llama a la vista (`call` de cada escena, en horas de su cielo) y con acciones que clavar justo después. Nunca cerca de una grieta ni de un cambio de modo. Como mucho tres por nivel.
  - No se explica mientras se juega, y dejarla pasar no cuesta nada. Practicando se ve y contesta igual, pero no se guarda, como todo en práctica.
- [x] **T18.2 Lo encontrado se guarda** (`finds.js`, `storage/localFinds.js`; en el servidor, `Find`, `/api/finds` y la migración 022). Con sesión, en la cuenta (lo encontrado sin conexión se manda después); sin ella, en el navegador y no se sube al entrar, como los fósiles. «Tu Dino» tiene un hueco por era y un botón para escuchar lo que se lleva.
- [x] **T18.3 El paisaje se acuerda** (`scenery/fallen.js`, `storage/localFalls.js`). Hay detalles en el hielo, en la vitrina del museo y en el mar que dependen de quién juega y de cuánto ha jugado. Todo queda en su navegador.
- [x] **T18.4 El menú sabe qué hora es** (`ui/menuLife.js`). De noche es de noche, con la luna de ese día; el Dino se cansa de esperar; sin internet vuelve el desierto, y tras muchos días sin jugar el gris ha avanzado y se va al tocar algo. No quita nada: el menú funciona igual en todos los casos.
- [x] **T18.5 Una canción en silencio** (`audio/silence.js`) también es un nivel.
- [x] **T18.6 Con el user** (25 dic 2026). Las luces se ven y se entiende solo que hay que contestarlas. Pero el «Te ha oído» en plena carrera no se lee, y al leerlo la pregunta era «¿quién?» y «¿para qué?». Lo del hielo se ve sin buscarlo. El Dino del menú se sienta a los 20 s en vez de a los 25.
- [x] **T18.7 Quien llama es alguien** (`assets/kin.js`, `entities/scenery/Kin.js`). Uno en cada era, como Daino, con su nombre, sus colores y una luz: entra por detrás, llama, espera, y si se le contesta brinca y corre un rato en la misma dirección; si no, se da la vuelta. Quién es y qué se sabe de él lo dice el panel, y se queda en «Tu Dino». Los animales ya no llaman; siguen contestando a la racha.
- [x] **T18.8 Con el user** (25 dic 2026). Se entiende y gusta, sin enganchar del todo. Una frase no se entendía (la del tejado) y pidió que se viese que esos cuatro son los de las luces.
- [x] **T18.9 Las frases y las luces.** Frases nuevas, que dejan una pregunta, y encima de cada retrato, en el panel y en «Tu Dino», las cuatro luces que se completaron.

**En los oficiales, la llamada:** Time 0:14 y 0:41, HOPE 0:09, Running With the Wolves 0:09 y 0:35, Dawn of Faith 2:36, Sugar Red 0:16 y What's Up Danger 0:08, 1:24 y 2:02. Se pueden encontrar las cuatro.

**Lo que cambió respecto al plan:** iba a ser un sonido, y desde el T22 no puede serlo: en partida se ve. La melodía entera no se adelanta (T21); hasta entonces, las cuatro eras hacen la misma llamada del principio del juego, cada una a su altura.

### T19 — No estás solo (aplazado)

> **Fuera de esta actualización** (user, 25 dic 2026): ver correr a otros es un efecto bonito, pero hoy no aporta como para retrasar lo demás. No hay nada escrito en el código. Si se retoma, sirve lo de abajo.

Que se note que hay más gente, sin nombres y sin inventar a nadie: quienes superaron un nivel corren contigo en su amanecer, una luz por persona en la noche de cada canción y un mundo que despierta entre todos.

### T20 — Retar a un amigo

Un enlace que abre el nivel con tu carrera al lado. Decidido con el user (25 dic 2026): **cada quien juega cuando puede** (nada en directo), **un enlace vale para todo un grupo**, y **con cuenta o sin ella** (con ella sale su nombre; sin ella, el que cada quien se ponga, si quiere: T20.9).

- [x] **T20.1 La cinta** (`systems/tape.js`, `systems/runStep.js`, `systems/ghostRun.js`). No se guarda un vídeo ni posiciones: las pulsaciones y en qué paso de la física entró cada una. La física va a paso fijo, así que la misma cinta da la misma carrera en cualquier equipo, pantalla o a cualquier ritmo de fotogramas. Tres minutos ocupan menos de 5 KB. Lleva también lo que se cobró en cada acción: con eso se sabe cuántos puntos llevaba en cada instante.
  - Lo que le pasa al Dino en un paso vive ahora en un solo sitio, `runStep.js`, que usan la partida y el fantasma.
  - Cambiar la física deja sin valor las cintas guardadas: hay que subir `TAPE_VERSION`. Una prueba con cintas congeladas (`tests/fixtures/run-tapes.json`) avisa.
- [x] **T20.2 El fantasma** (`entities/Ghost.js`). Corre un cuerpo por detrás, y no encima: donde se mira solo hay un Dino. Va con el retraso justo para saltar cada obstáculo en su sitio, así que **nunca enseña antes de tiempo cuándo pulsar**. Vuela, se da la vuelta y monta en el mamut contigo. Donde cayó, cae.
- [x] **T20.3 En la partida.** Bajo los puntos, quién es y cuánto le sacas ahora mismo. Al llegar más lejos que alguien, «Pasas a Frank», con un golpe de oro en los pies.
- [x] **T20.4 Contra quién.** La primera vez, contra quien te reta; después, contra quien tengas justo delante; en cabeza, contra ti. O contra quien se elija en la tabla.
- [x] **T20.5 El enlace y la tabla** (`/reto/…`, `ui/challengeView.js`, `ui/dareDialog.js`). «Retar» en los resultados y en la ficha de un nivel, con tu mejor carrera. Quien abre el enlace ve quién le reta, en qué canción, cuánto hay que superar y un botón. En «Niveles», la pestaña «Retos» guarda los tuyos; al volver al juego se dice si alguien te ha pasado.
- [x] **T20.6 El servidor** (`ChallengeService`, migración 023). Una carrera por persona, la mejor. Comprueba que la cinta cuadra con sus puntos y que ese nivel los da. 30 días sin que nadie juegue y se borra; 100 personas por reto, 30 retos por persona y un tope por conexión.
- [x] **T20.7 Lo que puede salir mal.** Sin red al acabar, la carrera se guarda y se manda sola al volver. Si el reto se cierra, el nivel cambia o se retira, se dice y se sigue jugando. Si el rival mejora mientras miras la tabla, se corre contra su carrera nueva. Quien se va a iniciar sesión vuelve a su reto, y puede ponerle su nombre a lo que jugó sin ella.
- [x] **T20.9 Quién es quién** (`ui/guestName.js`, `App\Services\GuestName`, migración 024). El user lo probó y le mareaba: «Un amigo» puede ser quien reta, quien juega u otra persona. Ahora:
  - **Quien juega sin cuenta puede ponerse un nombre**, en tres sitios y nunca a la fuerza: al retar (a la segunda pulsación el botón dice «Crear sin nombre»), en la pantalla del reto y en el panel al acabar, que es cuando apetece. Se recuerda y vale para todos sus retos.
  - **Sin nombre se sale por lo que se es en ese reto**, no por algo que pueda ser cualquiera: «Quien te reta», «Invitado 2». Al abrir el enlace, «Edwin te reta» o «Te han retado». En la lista, de quién es cada reto. Y siempre se dice con qué nombre se juega.
  - Dos iguales se distinguen («Ana» y «Ana 2»); el de una cuenta es suyo. Letras de cualquier idioma, números y - _ ', hasta 16: cabe un apodo y no una dirección web. Solo lo ve quien tiene el enlace y se borra con el reto.
  - **Una carrera es de quien la empezó.** Si la sesión se acaba jugando, espera guardada a que esa persona vuelva a entrar; antes se apuntaba como de un invitado. Mientras tanto se dice quién jugó ahí y qué pasa si se sigue sin cuenta.
  - Quien entra con su cuenta y había jugado ahí sin ella: si se fue a iniciar sesión desde el reto, pasa a su nombre sola; si no, se pregunta «¿Eras tú?» (en un ordenador puede jugar más de una persona). Si con la cuenta ya tenía otra, se queda la mejor.
  - De paso: recargar en la pestaña «Retos» daba un error 404.
- [ ] **T20.8 Con el user**, y con un amigo de verdad. En local lo ha probado (25 dic 2026): funciona, y de ahí salió el T20.9. Falta con un amigo, ya desplegado. ¿Se entiende qué es ese Dino de detrás? ¿Pica lo bastante como para reintentar? ¿Y para mandárselo a alguien más?

**Se puede hacer trampa, si se sabe cómo.** El servidor comprueba que la carrera cuadra, pero no vuelve a jugarla: alguien que sepa programar podría inventarse una. Por eso un reto es entre amigos y no cuenta para el ranking.

**Lo que no se puede arreglar sin cuenta:** quien borra los datos del navegador, cambia de móvil o abre el enlace dentro de otra aplicación es alguien nuevo en la tabla. Con cuenta, no: por eso se ofrece.

**Lo que no hace, a propósito:** avisos fuera del juego (se ve al volver), jugar los dos en directo y retar con un nivel sin publicar.

### T21 — La primera canción

Un tema original, y el final de la historia. **Hecho; el user ha jugado el final del T21.5 y falta que vea el del T21.6.**

- [x] **T21.1 El tema y la pieza larga** (`scripts/music/`; la segunda versión, en T21.2). El user pidió que la música tuviera dirección y base: una melodía que se oye de varias formas (casa, dolor, esperanza que duele, fuerza, épica), con identidad de videojuego y sin que la tapen las canciones de los niveles.
  - **Las cuatro notas del principio (sol-do-re-sol) no cambian nunca; cambia lo que suena debajo.** No llevan la tercera, que es la nota que dice si algo es triste o alegre.
  - **El tema son cuatro frases** (pregunta, respuesta, la que duele y la que vuelve a casa), escritas para que encajen también las cuatro a la vez.
  - **El bajo cuenta la historia.** En casa baja do-si-la-sol; en la pérdida, do-si♭-la♭-sol; la esperanza son esas cuatro del revés, y si el último do es mayor es la cadencia de pasar de nivel de los juegos clásicos.
  - **La pieza larga** (3:20, a 126 pulsos fijos para que sea un nivel): día, caída, a solas, luces, todos y alba. La melodía se corta antes de su última nota a 0:36, y esa nota no llega hasta 2:43.
  - **Quién toca:** la voz del Dino es una onda de consola de 8 bits; el resto, una orquesta grabada (VSCO 2 CE y VCSL, dominio público) y sintetizadores hechos con código.
  - **Cómo se hace:** `theme.py` (el tema), `first_song.py`, `cues.py` (ganar, chocar y las cuatro voces), `menu.py`, `band.py`, `orchestra.py` y `mixer.py`. `python scripts/music/samples.py` baja las grabaciones y `render.py <pieza>` las graba en `storage/music/`, que no va en el repositorio. Hace falta Python con numpy, scipy y soundfile.
  - **Cómo se comprueba sin oírla:** roces de semitono en la partitura, sonoridad y reparto de graves y agudos contra los oficiales, y el analizador de niveles como oyente que no sabe lo que está escrito: oye 126,1 pulsos, do mayor en el día y do menor después, y la melodía escrita casi siempre por encima de lo demás. Con ese análisis salen niveles jugables en 2, 3 y 4.
- [x] **T21.2 Segunda versión, con lo que dijo el user.** Eligió la melodía A.
  - **La voz del Dino ya no es una onda de pulso** (`orchestra.py`, `VOICES`): sus notas gustaban, su sonido chirriaba. Tenía demasiado entre 2 y 6 kHz, que es donde más se nota (a solas, el 23 % del sonido; ahora, menos del 1 %). La nueva sigue siendo de consola, con los armónicos que se apagan pronto, algo de aire y dos voces apenas separadas. Hay otras dos para comparar: silbido y cajita de música.
  - **Más épica, y solo donde toca.** El llanto casi llega y a 1:13 se corta. La primera vuelta con todos va más contenida. Antes de la llegada hay medio compás en el que el Dino llama solo, y la última frase se canta el doble de despacio, con la llamada subiendo por debajo: la nota que faltaba no llega hasta 2:49. Un órgano suena ahí y en ningún otro sitio. Dura 3:28.
- [x] **T21.3 El tema por el juego.**
  - [x] **La música del menú** (`ui/menuMusic.js`, `resources/audio/`). Al user le gustó la idea con condiciones: que no canse, que no suene por sorpresa y que quien juega tenga el control. No suena hasta que se pide con su botón, que está en el menú y se recuerda; va unos veintidós decibelios por debajo de una canción (el user la pidió más baja dos veces); dura un minuto y deja casi tres de silencio; al abrir un panel se calla y al cerrarlo sigue; al irse a jugar se acaba. De noche es otra pieza. La única vez que suena sin pedirla es al acabar entero el principio del juego, y no se apunta como elegida.
  - [x] **Dos voces para el Dino**, según lo que se oiga. La redonda, en la pieza larga; el silbido, donde se oye muchas veces y sin querer (el menú y los choques): la redonda, repetida, satura.
  - [x] **La llegada (2:44-3:00), un poco más grande**, sin tocar lo demás: los trombones doblan la melodía, más timbal y tambores, y un gong en la penúltima nota.
  - [x] **Una nota por choque** (`audio/fallTune.js`): la siguiente de la melodía, silbada, cuando de la canción ya solo queda un rumor grave. Para que no suene rara va en la tonalidad en la que estaba la canción al chocar. Si se reintenta, se corta: nunca queda encima de la canción. Con el reintento automático no suena. Por qué nota va cada quien se guarda en su navegador. Son treinta y cinco. La primera versión iba tan baja, y tan tarde para quien reintenta enseguida, que el user no la oyó.
  - [x] **La frase de cada quien en «Tu Dino»** (`ui/kinVoices.js`): al tocar a uno suena la suya, y «Escuchar» las junta, porque encajan. Se descargan al pedirlas; sin red suena la llamada de antes.
  - Con la canción de un nivel sonando, nada: sigue en pie la regla del T22.
- [x] **T21.4 El último nivel.** Es un nivel que hay que encontrar, con la música propia. Aquí va cómo está hecho; lo que se cuenta en él, no: se descubre jugándolo.
  - **Cómo se llega.** Contestando a los cuatro que llaman (T18). Quien no ha contestado a ninguno no ve nada; con alguno, el catálogo dice cuántos le faltan; con los cuatro, sale su tarjeta, y «Ir con ellos» en «Tu Dino» y en los resultados (`ui/secret.js`). No está en ninguna lista pública, no cuenta para el ranking global y no se puede compartir ni retar con él: un enlace le quitaría la gracia a quien lo recibe.
  - **Es una historia de autor** (`scenes/stories/firstSong.js`), como One Day: sus momentos van anclados a la estructura de la canción y el nivel lo hace el charter de siempre, sin retocar nada a mano. De paso, una historia puede ahora pasar por otras eras una detrás de otra (`visits`, sobre las grietas del T17), decir quién llama y cuándo (`callers`, `systems/storyCalls.js`), elegir qué modos admite y pedir que el paisaje cercano no tape nada a ciertas horas (`open`).
  - **Quien corre al fondo sigue las reglas del T12.9:** va a su paso, entra y sale por los bordes y nadie aparece de la nada (`crewPlan.js`; lo comprueba un test fotograma a fotograma).
  - **De quien lo termina con su cuenta se guarda el color y la ropa que llevaba** (migración 025). El servidor dice cuántos son y cómo iban los últimos, nunca quiénes; si no hay nadie, no se inventa a nadie.
  - **Donde el equipo va justo** o se pide menos movimiento, no se viaja: la historia se cuenta entera sin salir de casa.
  - La canción va en el repositorio (`database/seeds/official/audio/`): es nuestra, y así el sembrador no necesita que nadie suba el MP3.
- [x] **T21.5 Lo que salió al jugarlo** (26 dic 2026). El user lo acabó con «Sin colisiones»: había dobles saltos que parecían imposibles. La historia se entendía a medias, no estaba claro qué eran las luces que siguen a Daino y el final se quedaba corto.
  - **Los dobles saltos: tenía razón** (`CHARTER_VERSION` 19, `PAIR_GAP` en `levels/patterns.js`). Había un pterodáctilo medio segundo después de aterrizar, y solo se pasaba con ↓ en el aire, que hace caer de golpe y no se enseña en ninguna parte. Regla nueva: **nadie tiene que saber ese truco; siempre cabe esperar a pisar y agacharse**, y de Normal para abajo, también dejando pulsado el salto. Un test lo mira en todos los oficiales. Solo cambian el último nivel y Running With the Wolves. Y si alguien choca así, el panel le cuenta el truco.
  - **Las luces tienen forma**: cada una es quien se la dio, y salta y se agacha donde lo ha hecho Daino (`entities/StoryLights.js`).
  - **El final, rehecho** (`game/Finale.js`, bajo demanda). Aquí, cómo está hecho; lo que se cuenta, jugándolo:
    - Una historia de autor puede decir cuándo acaba su nivel (`finale.endS`, `levelEndSec`): los demás acaban con el último obstáculo. Desde el alba no hay nada que esquivar, así que se puede mirar.
    - **Se sigue jugando hasta el último segundo, con la tecla de siempre**, y no se puede fallar. Si nadie pulsa, sigue solo. No es un vídeo.
    - Quienes corren al lado de Daino van por su mismo suelo y a su mismo tamaño (`scenery/packPlan.js`, `Pack.js`), con las reglas de siempre: nadie aparece de la nada, nadie estorba mientras hay algo que esquivar y nunca se inventa a nadie. Lo que se ve depende de lo que haya vivido quien juega.
    - La marca se guarda en cuanto se acaba la canción. Salir o reintentar desde la pausa durante el final también cuenta como superado, aquí y en cualquier nivel.
    - La última pieza de música (`resources/audio/answer.mp3`, `cues.py`) no suena encima de ninguna canción: la de este nivel ya se ha callado.
- [x] **T21.6 Un final sobrio** (26 dic 2026). El user entendió el final y sabía qué hacer, pero algo le sonaba cursi y no sabía decir qué. Era la suma de los adornos: mucho color a la vez, todos moviéndose a la vez, un cielo de postal y una frase de cierre; y en la música, coro, arpa, campanitas y la misma despedida dulce tres veces. Aquí, cómo está hecho; lo que se cuenta, jugándolo:
  - **A contraluz** (`assets/rim.js`, `scenery/packArt.js`): con el sol detrás, de cada uno se ve la sombra y el filo que le da la luz. Se pinta una vez por postura y se enciende con la hora; no hay filtros. Solo cuando ya no hay nada que esquivar.
  - **Un amanecer propio** para esta escena (paleta `homecoming`), y el cielo se queda ahí: no llega a hacerse de día.
  - **La otra orilla** (`scenery/crowdPlan.js`, `Crowd.js`), con las reglas de siempre: se entra y se sale por los bordes, y nunca hay nadie de más.
  - **Lo que se dice, en pocas palabras y sin explicar lo que hay que sentir.**
  - **La música:** la canción se apaga antes de acabar la frase, y lo que falta suena una sola vez, al final y con una sola voz. La respuesta (`answer`) es una nota en todas las octavas y su quinta, sin acorde alegre; `leave` es la última. Las dos en `scripts/music/cues.py`.
  - Al cambiar el MP3, el nivel se ha vuelto a analizar y a generar: mismas reglas, otros obstáculos en algunos sitios.

### T22 — Que se entienda

Lo que salió cuando el user probó el T15 y el T16 en su portátil (24 dic 2026). Va antes que el T17.

- [x] **T22.1 La canción contesta** (`audio/songAnswer.js`). Fuera las notas del golpe clavado y los sonidos de saltar, agacharse, rugir y demás. Afinadas o no, eran otra melodía encima de la suya. Además llegaban tarde siempre: entre que algo suena y se oye pasa el retraso de salida (40 ms con altavoces, 200 con auriculares inalámbricos), y un sonido que nace de una pulsación no puede adelantarse. Ahora:
  - **Regla: con la canción sonando no suena ni una nota que no sea suya, ni nada que se repita en cada salto.**
  - Al acertar, sus agudos se abren unas décimas. Con racha, el chasquido de ese mismo golpe, recortado de la canción, vuelve medio pulso después; con más racha, más veces. Medio pulso después sí se llega siempre, y cae en su sitio.
  - Quedan los golpes sin altura donde se ve uno: el muro que revienta, la piedra del gigante, chocar, un fósil, un portal. El principio, que es mudo, no cambia.
  - `levels.tone` y `audio/tone.js` se quedan para lo que suene en un hueco de la canción.
- [x] **T22.2 Los golpes a ritmo se ven y se dicen** (`systems/beatMarks.js`, `entities/BeatMarks.js`, `entities/Verdict.js`).
  - **Una losa de luz en el suelo por cada salto, agachada o inversión**, que pasa bajo el Dino justo en su golpe, con una flecha que dice hacia dónde. Mide lo que dura la ventana a esa velocidad: mientras se pisa, vale; en la flecha, es perfecto. No puede mentir: sale del mismo instante que cobra los puntos. Va en el suelo y no encima, porque lo que está de pie se salta.
  - **PERFECTO** (30 ms o menos), **BIEN** (hasta 60), **PRONTO** y **TARDE**, sobre el Dino. Pronto y tarde, solo cuando está claro de qué golpe se habla: agacharse antes y aguantar es jugar bien, y la segunda pulsación de un doble salto no es de nadie.
  - En el panel, «A ritmo: 24 de 40». Los puntos no cambian.
- [x] **T22.3 La dificultad no son estrellas** (`ui/pixel/difficultyMeter.js`). Una estrella se lee como un premio (lo dijo alguien que no conocía el juego). Ahora son cinco cactus, cada uno más alto que el anterior, del verde al rosa, y siempre con su nombre. Doc 12.
- [x] **T22.4 Practicar, siempre** (`ui/practiceModel.js`, `ui/practicePanel.js`). Salía a veces: solo tras chocar pasado el primer punto de control, con otro nombre en la pausa y nunca con el reintento automático. Ahora está en la ficha de cada nivel, en la pausa y en los resultados, con el mismo nombre, y abre lo mismo: los trozos de la canción («0:50 Duelo de ecos») y **«Sin choques»**, que dice cada choque y deja seguir corriendo.
- [x] **T22.5 El panel de desarrollo, fijo en local** (`ui/devMode.js`). Dependía de que el servidor de Vite estuviera encendido. Ahora lo dice el servidor (`APP_ENV=local`); en producción no se pide nunca.
- [x] **T22.7 Las palabras, solo para aprender** (`systems/coach.js`, 25 dic 2026). El user preguntó si de verdad tenían que salir siempre. No: quien ya sabe tiene la luz del suelo, dorada o celeste, y una palabra en cada salto es ruido. Tampoco hay un ajuste que buscar; se callan solas:
  - Salen todas hasta llevar 12 golpes a ritmo en cada modo, y siempre en práctica. Cada modo se aprende aparte: el primer duelo se explica aunque ya se sepa saltar.
  - Después, PRONTO y TARDE solo si se repite hacia el mismo lado. CANSADO y CHOQUE, siempre: sin ellas parecería un fallo del juego.
  - Lo que se puede corregir se dice en el panel, que es donde hay tiempo: «Sueles pulsar un poco pronto».
- [ ] **T22.6 Con el user.** ¿El brillo y el eco acompañan o siguen estorbando? ¿Se entiende la luz del suelo sin que nadie la explique? ¿Las palabras animan o cansan? ¿Entiende los cactus quien no conoce el juego?

## 4. Dos avisos

1. **Los parches de seguridad del T08 esperan al estreno.** Si se alarga, conviene una rama solo con ellos y desplegarla sin nada nuevo.
2. **La mayoría de las canciones oficiales son comerciales.** Cuanta más gente venga, más fácil es una reclamación: hay que ir buscando otras con permiso antes de promocionar el juego.
