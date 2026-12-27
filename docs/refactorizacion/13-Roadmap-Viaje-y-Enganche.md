# 13 — Viaje y enganche

> **Qué es.** El roadmap de lo que hace que alguien se quede en Daino después de la primera partida: que pasen cosas distintas pronto, que cualquiera vea un nivel entero, épocas con su propio aspecto, mecánicas nuevas y algo que coleccionar.
>
> **Trabajos:** **T11** (enganche), **T12** (épocas), **T13** (el mamut), **T14** (fósiles y vestuario). Los números son del índice global, [`TRABAJOS.md`](TRABAJOS.md).
>
> **Autoridad.** Afina el doc 10 (reglas del charter: variedad) y el doc 11 (una escena gana época y vestuario de obstáculos). No cambia los invariantes de `CLAUDE.md` ni el doc 12.

## 1. De dónde sale

El 29 nov 2026 lo probaron dos amigos del user. Les gustaron los fondos y la música; lo vieron repetitivo ("un cactus y un pájaro nomás") y avisaron de que mucha gente no llegará a ver lo bueno porque se aburre antes.

Lo que se midió en producción el 23 dic 2026 (API pública):

| Nivel | Dificultad | Qué trae |
|---|---|---|
| One Day (el primero del catálogo) | 1 | 70 obstáculos, todos cactus, 2:28, ningún modo |
| HOPE | 2 | cactus, filas y ptero (desde el segundo 10); ningún modo |
| Time | 2 | cactus; antigravedad en 75-105 s |
| Running With the Wolves | 3 | medusa a los 12 s, ptero a los 19 s; antigravedad en 59-70 s, propulsor en 135-146 s |
| Sugar Red (40 s) | 3 | medusa, ptero, filas, un orbe; ningún modo |
| Dawn of Faith | 4 | propulsor en 88-109 s, antigravedad en 120-152 s |
| What's Up Danger | 5 | propulsor desde 132 s, antigravedad en 157-192 s |

Y además: al chocar se vuelve al principio, así que quien cae al 40 % no ve nunca el resto; solo una persona del ranking ha completado algún nivel (las partidas sin sesión no se registran).

**Referencias consultadas** (búsqueda normal; no hizo falta una investigación más larga):
- Muchos juegos pierden cerca del 20 % de las instalaciones en los dos primeros minutos, y las primeras sesiones largas se asocian a más regreso al día siguiente ([deltaDNA en Game Developer](https://www.gamedeveloper.com/business/how-first-session-length-impacts-game-performance)).
- Las mecánicas se presentan poco a poco, sin soltarlas todas de golpe ([Supersonic](https://supersonic.com/learn/blog/optimizing-ftue/)).
- El modo práctica de Geometry Dash: puntos de control, se vuelve al último, y ahí no se consiguen monedas ([wiki](https://geometry-dash.fandom.com/wiki/Practice_Mode)).
- Los juegos de correr dan motivos para volver con misiones, vehículos y cosméticos ([Game Developer](https://gamedeveloper.com/design/studying-gameplay-progression-on-runners)).

No se encontraron datos de retención rigurosos de Geometry Dash.

## 2. Decisiones

**Del user (23 dic 2026)**
- Niveles agrupados por **épocas, todos abiertos** desde el principio: sin candados.
- Primero el **enganche**, luego las épocas.
- Primera época: **Era glacial**, sobre la escena Nieve.
- El mamut **embiste al ritmo**: se pulsa en cada golpe para romper bloques de hielo.

**De diseño**
- La práctica no cuenta: ni marca, ni ranking, ni coleccionables.
- La variedad sale de reglas generales y se mide. Ningún nivel se retoca a mano.
- Una época es una propiedad de la **escena**. El vestuario de un obstáculo es solo dibujo: mismo tipo, misma caja de choque.
- El lenguaje del peligro no cambia de una época a otra: lo que está de pie en el suelo se salta; lo rosa en el aire se esquiva agachándose.
- **El mamut es siempre amigo**, nunca obstáculo: si no, montarlo confundiría.
- En el chart, el modo se llama `charge`, no "mamut": otra época puede vestirlo de otra cosa sin tocar los niveles.
- Nada da ventaja y nada se paga con dinero.

## 3. Trabajos

### T11 — Enganche (con T09 y T10, doc 10)

- [x] **T11.1 Modo práctica.** Al chocar, "Seguir desde aquí" (P); en pausa, "Practicar desde aquí". Vuelta al último punto de control (`systems/checkpoints.js`) con la música en marcha; al acabar, "Jugar entero". Las partidas de práctica, con `godMode` o "Sin colisiones" no se guardan en ningún sitio.
- [x] **T11.2 Variedad en el primer minuto** (`CHARTER_VERSION` 16). Medida en `levels/variety.js`; reglas en `levels/figurePlan.js` y `profile.variety`. Relajado y Fácil, al menos 3 figuras distintas en 60 s; el resto, 4, estrenadas con cambios de la canción. Tope de saltos iguales seguidos. La exigencia no sube (`referencePassRate`). Los niveles publicados por jugadores no se tocan.
  - One Day: de 1 figura y 71 saltos seguidos a 3 figuras, la primera novedad a los 21 s y rachas de 5. Time: de 52 saltos seguidos hasta los 73 s a 3 figuras, con novedad a los 12 s.
  - **El modo especial no se adelanta por fuerza.** Entre dos tramos que encajan casi igual gana el de la primera mitad; a uno peor no se va: en What's Up Danger eso sacaba el vuelo de la calma de 2:12, donde lo puso un playtest. One Day, HOPE, Sugar Red, Last Christmas y Mi Fiesta siguen sin modo: su música no tiene un tramo que lo pida (o su dificultad no los lleva).
- [x] **T11.3 Saber si funciona.** Contador anónimo por nivel y día (`level_runs`): partidas, hasta qué decena de % llegan (también las que se dejan desde la pausa) y cuántas son de práctica. Se manda sin credenciales; se ve en "Moderar > Partidas", últimos 30 días.
- [ ] **T11.4 Con gente.** Miguel, Frank y alguien que no lo haya visto: dónde lo dejan, qué les sorprendió, si volverían, si entienden "Seguir desde aquí". Y mirar "Partidas" a la semana de desplegar.

Los puntos (T09) y T11.2 salen en el mismo despliegue: los dos dejan las marcas anteriores sin comparación, y así el ranking se reinicia una sola vez.

### T12 — Viaje por épocas

**La historia que las une.** *La noche que cayó la Gran Roca, Daino echó a correr. Cada canción lo lleva a otra era; él busca la suya.* El orden no es el de los libros: empieza en el hielo que trajo la Roca y acaba en casa, que es lo más difícil. Se cuenta sin parar el juego: una frase por era en el catálogo y, detrás de cada nivel, algo que empieza **con la hora del cielo**, es decir, con la canción, y pasa a su propio paso (T12.9). Ninguna escena necesita saber qué canción suena.

| Era | Escenas | Lo que se salta y se esquiva | Lo que pasa detrás |
|---|---|---|---|
| Era glacial | Era glacial (antes "Nieve") | Estalagmitas, bloque de hielo, bloque colgado de una cadena, búho nival | Una manada de mamuts cruza el mar helado; una cría se cae al anochecer sin que nadie lo vea, pasa la noche sola llamando, y al alba su madre sale de la niebla a por ella |
| Mares piratas | Costa, Lluvia, One Day | Barriles, cañón con la mecha encendida, jaula colgada con quien no salió, loro | Un galeón se va con el sol, las orcas saltan; con el clímax sale del agua el errante y navega toda la noche; la ballena salta bajo la luna; al alba, el galeón vuelve |
| Ciudad | Ciudad | Máquina de refrescos y recreativa, contenedor con gato, semáforo, dron | Ya no queda ninguno como él, pero nadie los ha olvidado: un esqueleto en la vitrina del museo, un globo gigante sobre los tejados y un letrero que corre. Al atardecer la ciudad se enciende y con el clímax caen la noche y los fuegos |
| Prehistoria | **Prehistoria** (nueva, `valley`), Tormenta, Cordillera | Crías en su huevo, peñasco, panal colgado de una liana; mochila de bambú | La noche que cayó la Roca: crece en el cielo desde media tarde y cae con el clímax, un haz rojo sube al cielo, el volcán estalla y todos corren; al alba vienen a su encuentro. En la Tormenta, una de las montañas no es una montaña |

La Cordillera se queda como estaba, con sus cactus: es la imagen del juego, la del menú y la de los niveles sin escenario propio. La Lluvia pasa a los Mares piratas (en el plan iba en Prehistoria) porque es la Costa bajo la lluvia.

- [x] **T12.1 Base.** La era (`era`) y el vestuario (`wardrobe`) son propiedades de la escena (`scenes/registry.js`, `scenes/eras.js`): nada en la base de datos ni en el chart. `assets/look.js` da el aspecto al Dino y a los obstáculos; los vestuarios (`assets/wardrobes/`) son solo dibujo, con el mismo kind y la misma caja. **Con vestuario, todo lo que se juega va perfilado**: así caben detrás un día claro, la nieve o la selva, y el guardián mide el color contra la mancha de detrás además del contorno. Catálogo de oficiales agrupado por era, con "N de M superados" y sin candados.
  - **Un paisaje es un objeto de datos** (`entities/scenery/landKit.js`): piezas dibujadas con código, planos con su distancia y su aire, y colores por elevación del sol. Lo pintan `Landscape.js` (por paleta: una textura de tintas y una tabla de colores, `paletteArt.js`) y `Wanderers.js` (quien anda por él, con su sitio y su postura por la hora). Una era nueva es un módulo de dibujo, uno de luz y su mapa.
- [x] **T12.2 Era glacial** (`glacierPlan.js`): picos, orilla helada, icebergs, arco, costa con pinos y una cueva con lumbre. La estrenan Time y Last Christmas.
- [x] **T12.3 Fondos con más vida.** Ballena, orcas y gaviotas en Costa y Lluvia; en One Day, solo un soplo por la tarde y un salto en mitad de los diez años (es una despedida). La lluvia se tumba a rachas, más cuanto más llueve. **Ciudad** (`cityPlan.js`): avenida con museo, cine, parque, un letrero con un dinosaurio que corre al compás y una valla que enseña lo que suena; viaducto con tren y fuegos en el golpe (cambiada en T12.8). **Tormenta** (`titanPlan.js`): el que duerme.
- [x] **T12.4 Mares piratas** (`piratePlan.js`): peña de la calavera con sus antorchas, naufragio, fuerte, embarcadero, bancos de arena. HOPE la estrena. Mar turquesa de día.
- [x] **T12.5 Prehistoria** (`valleyPlan.js`, escena nueva `valley`, paleta `amber`): laguna, selva, volcán que humea y estalla, cuellilargos, tricornios y la Gran Roca. Ciclo de cielo propio, `rockfall`: la noche cae con el clímax aunque quede poca canción. El reparto automático la da a canciones salvajes (`castingVersion` 2): hoy, Running With the Wolves.
- [x] **T12.7 Repaso tras jugarlo el user** (23 dic 2026). Le gustaron la cría perdida, el Dino helado, la ciudad y la caída de la Roca; pidió esto:
  - **La canción cuenta el ciclo entero mientras se juega.** Las cortas ganaban de día o al atardecer y, bajo "¡Nivel superado!", el cielo corría hasta el hito siguiente: parecía un fallo, y en HOPE el errante salía cuando ya no se jugaba. Ahora todo nivel pasa por día, ocaso, noche y alba antes del final, y al ganar el cielo sigue al paso que llevaba hasta quedarse quieto (doc 11 §2.1).
  - **El hielo y la selva, dibujados de nuevo**, más cerca de las imágenes que inspiraron las eras: nieve gruesa y redonda, pocas caras grandes de hielo, montañas suaves con bosque al pie; palmeras y matas frondosas, césped que rebosa, tierra en losas, nubes bajas y un ocaso con naranja en el horizonte. La costa pirata hereda las plantas y la tierra. En la ciudad, edificios con caras, cristales y azoteas.
  - **Nada que mate puede parecer un premio.** El cofre lleno de oro se cambió por un cañón: el user fue a por él y perdió.
  - **Los que vuelan, con tres pasos de aleteo** y más dibujo (ptero, búho, loro y dron); bloques de hielo y peñasco rehechos. Misma rejilla y misma caja.
  - **Las barras del espectro son la luz del sitio** en el hielo (escarcha de día, aurora de noche) y en la Prehistoria (aire claro, últimos rayos, brasas), en vez del violeta de los efectos (`entities/scenery/barTones.js`). En la Cordillera siguen con los colores de la canción.
- [x] **T12.8 La Ciudad, de día, y nadie anda de espaldas** (23 dic 2026). El user jugó el T12.7: le gusta más, pero la Ciudad era "muy Blade Runner… todo de noche" y no entendió el esqueleto que salía corriendo, que además al acabar el nivel se iba hacia atrás.
  - **La Ciudad cuenta la canción como las demás** (ciclo `journey`; el `nocturne` ha desaparecido): calles al sol con fachadas de colores, ventanas que se encienden al atardecer, noche y fuegos con el clímax. Paleta de cielo propia (`urban`) y luz cálida en vez de violeta y neón; las barras, con la luz del sitio.
  - **El esqueleto se queda en su vitrina.** Lo que hace falta explicar no cuenta nada. Tampoco está ya el dirigible de los anuncios: en su lugar, un globo de desfile con forma de dinosaurio. **Quitado el 25 dic**: su cara sonriente era infantil y desentonaba con la historia (user). En su lugar cruzan aves sobre los tejados (`Flock.js`, `everyS`).
  - **Regla para todo el que anda por el fondo:** se vuelve hacia donde va (`entities/scenery/facing.js`). La manada de mamuts tenía el mismo fallo al volver a por la cría.
- [x] **T12.9 Las historias del fondo, a su paso y a la vista** (25 dic 2026). El user volvió a mirar el hielo y la Prehistoria: los mamuts «salen correteando rapidito», al volver «vienen corriendo todos», y al acabar la Prehistoria unos dinosaurios pequeños «aparecen de la nada» dando saltos. Pidió que la pérdida de la cría se notara («algo como triste, pero luego alivio de que volvieron») y que la caída de la Roca dejara algo más que un cielo oscuro.
  - **Por qué corrían.** El sitio de cada uno salía de la hora del cielo, y la noche de una canción puede durar ocho segundos o cuarenta: los cuellilargos cruzaban a 430 unidades por segundo, los que vuelan a más de 1000. Ahora la hora dice **cuándo empieza** cada momento, y dentro de él todo va en segundos de verdad y al paso de cada animal (`storyBeats.js`, `walker.js`, `troupe.js`). Un momento no empieza hasta que el anterior se ha podido ver, así que la historia se cuenta entera también en una canción corta.
  - **La cría que se pierde, en ocho momentos:** va la última y se entretiene; se cae en la nieve y nadie lo ve; se levanta, corre y llama mientras la nevada se los traga; pasa la noche sola, cabizbaja, llamando y escuchando; oye una voz desde la niebla y contesta; la madre sale hacia ella y la cría echa a correr; la toca con la trompa y llegan los demás; y siguen todos andando, con la cría **en medio**.
  - **Una llamada se ve:** tres arcos que salen de la trompa (`voice.js`). Con la canción sonando el juego no canta encima (T22), y sin verla no se entendía que alguien contestaba. Sale también cuando la manada contesta a la racha.
  - **Lo de delante cede el paso** (`clearing.js`): un arco de hielo tapaba a la cría justo al caerse. Mientras se cuenta algo no salen piezas altas; las que ya están se van por la izquierda.
  - **La Roca, cuando cae** (`Impact.js`): un destello, el único; un haz rojo que sube hasta arriba y se ve de lejos; una onda que cruza los montes y, al llegar, enciende el volcán, hace temblar la orilla y echa a correr a todos; piedras ardiendo; su luz en el agua, y una columna de humo encendida por debajo que se queda hasta el alba. Todo por encima de donde se juega.
  - **Los que lo esperan** llegan andando por la orilla unos segundos **antes** de que acabe la canción, uno lo llama, dan un solo brinco y siguen con él. Con el nivel superado ya no corre nadie.
- [x] **T12.10 Lo que pasa, pasa: la Roca a la vista, un alba de ceniza y la lumbre del hielo** (25 dic 2026). El user lo volvió a jugar: la Roca caía con él metido en el propulsor («lo empiezo a apreciar cuando ya se ve la explosión»); al superar el nivel salía un día azul, con el volcán en calma y los dinosaurios otra vez comiendo («es como si el meteorito nunca hubiera caído»); y ya no estaba la gente de la hoguera en el hielo, que le gustaba.
  - **La Roca cae cuando se la puede mirar.** Si el clímax pilla al Dino en un pasillo o en un duelo, cae en el cambio de la canción más cercano con seis segundos a cielo abierto antes y cuatro y medio después, y si puede ser corriendo (`SKY_CYCLES.rockfall.rules.openView`, `COVERED_BY`). Es una regla para cualquier canción: en Running With the Wolves pasa de 2:26 a 2:09, la calma de antes del propulsor, y el clímax se corre después, con todo ardiendo.
  - **El mundo no vuelve a ser el de antes.** El amanecer de la Prehistoria es de ceniza: cielo granate, un sol rojo tras el humo, la selva tostada, el volcán y la columna todavía encendidos, y ceniza cayendo. Los grandes no vuelven. Los tres pequeños que vienen a su encuentro sí, y ahora se les ve llegar aunque la canción sea corta: salen ocho segundos antes del final, sea la hora que sea.
  - **La cueva de la lumbre tiene cita** (`cameo.js`): sale del borde justo a tiempo de haber quedado atrás cuando la cría se cae. El plan de la canción dice cuántos segundos faltan para cada hora, y con eso se prepara lo de detrás (`secondsUntil`); también las piezas que ceden el paso, que hasta ahora lo estimaban y a veces fallaban. El fuego se enciende por la tarde y la cueva es oscura por dentro: con sol, la luz se veía blanca.
  - **Sin coste.** La columna de humo, que ahora dura hasta el final, solo se recoloca ocho veces por segundo cuando ya ha crecido.
- [ ] **T12.6 Con gente.** ¿Se entiende la historia sin contarla? ¿Distrae al jugar? ¿Cuál enseñarían?

### T13 — El mamut

El user lo dejó como lluvia de ideas ("tú verificas si eso es lo mejor… o si es mejor hacer eso y aparte otro más"). Lo que se miró antes de hacerlo:

| Idea | Qué aporta | Decisión |
|---|---|---|
| Montar un mamut y embestir al ritmo | Es lo único que cambia el verbo: no se esquiva, se rompe. Y sin saltos de por medio caben los golpes que al correr hay que callar | **Hecho (T13.1)** |
| Montar un mamut solo para correr más | Se ve bien, pero se juega igual | Se queda como parte de lo anterior: el mundo galopa |
| Una montura distinta en cada era (triceratops, orca, moto) | Más dibujo para la misma jugada, y se pierde al amigo | No: es **el mismo mamut en todas**, y cambia lo que rompe |
| El mamut en el último tramo, sin bajarse | Un final de verdad para las canciones cortas | Hecho |
| Caer del propulsor o del techo al lomo, justo en el estribillo final | El momento más grande de una canción (el puente y, sin respirar, el último estribillo) | Hecho |
| Estampida: que se sume la manada si se encadenan muros | Mucho dibujo para algo que quien juega no mira | No por ahora |
| Fósiles dentro de los muros | Un sitio natural para esconderlos: se ven a través del hielo y salen al romperlo | Hecho (T14.1) |
| Nivel submarino | Otra física entera (flotar y hundirse) | El siguiente modo candidato |

- [x] **T13.1 La embestida** (23 dic 2026; formato de chart 6, charter 17). Modo `charge`: el mamut alcanza al Dino en el portal, este se sube de un brinco, el mundo galopa y cada pulsación rompe un muro. Al acabar el tramo se baja y el mamut se queda atrás con la trompa en alto.
  - **Tres cambios sobre el plan**, medidos antes de dibujar nada: el muro revienta **en el golpe** (menos de 0,15 s tras pulsar; al correr, el obstáculo pasa a los 0,36 s); dos golpes caben a **un cuarto de segundo** (dos saltos necesitan siete décimas); y romper no cansa, fallar sí. Aporrear no llega ni a la mitad del tramo a ningún ritmo.
  - **Dónde aparece lo decide la canción**, como los otros modos: pide ritmo y grandeza. Lo tienen todas las dificultades (es el primer modo de Relajado) y puede ser el clímax en todas. En los oficiales: Last Christmas y Sugar Red (acaban montados), HOPE, Mi Fiesta, Running With the Wolves, What's Up Danger y Time (cae del techo al lomo). Dawn of Faith no: su clímax sigue siendo de la antigravedad, donde se jugó. One Day tampoco: es una despedida y se cuenta andando.
  - **Muros por era**: hielo con lo que se quedó dentro, cajas de la bodega, ladrillo de obra con un Daino pintado y arenisca con musgo; piedra en la Cordillera. Más alto cuanto más fuerte suena el golpe. Los **duros** (oscuros, con grietas rosas) solo ceden en el momento justo.
  - **La dificultad no se mueve**: lo que supera el jugador de referencia queda como estaba (Wolves 0,73 → 0,69; Mi Fiesta 0,30 → 0,28; What's Up Danger 0,15 → 0,14).
  - **Práctica**: dentro del mamut también hay puntos de control. En Time, encadenado con la antigravedad, chocar al final devolvía un minuto atrás.
- [x] **T13.3 Los muros duros se explican solos** (24 dic 2026). El user murió en el primero sin entenderlo ("un jugador al inicio no lo nota"), y tenía razón: su aviso no salía **nunca** (el HUD callaba las explicaciones dentro de un modo). Ahora las grietas son el reloj: apagadas al asomar, se encienden de abajo arriba y **arden en blanco mientras embestir lo rompería** (la misma cuenta que la física: `smashReadiness`); si embistes antes de tiempo, se apagan. Y al chocar con algo que tiene truco, el panel dice qué era y qué hacer, las tres primeras veces. No cambia ni la regla ni el margen.
- [ ] **T13.2 Con gente.** ¿Se entiende a la primera qué hay que hacer? ¿Se siente que se toca la canción? ¿Cansa en HOPE (36 s seguidos)? ¿Se entienden los muros duros sin leer nada?

### T14 — Fósiles y vestuario

- [x] **T14.1 Fósiles** (24 dic 2026). Tres por nivel (concha, huella, trilobites), uno por tercio. Cogerlos pide jugar **mejor lo que ya se hace**, ningún botón nuevo:
  - **Arriba de un salto**: un toque no llega y mantener sí. No mata: el salto largo ya era justo en todo nivel. Se arriesga llegar más tarde a lo siguiente.
  - **Dentro de un muro del mamut**: sale entero si se rompe justo en el golpe; si no, se hace trizas.
  - **Los tienen todos los niveles**, también los publicados por jugadores: dónde van sale del chart (`systems/fossils.js`), así que ni formato nuevo, ni charter nuevo, ni marcas reiniciadas.
  - Es tuyo al cogerlo, aunque choques después; cuenta una vez y el nivel lo enseña apagado. Sin puntos ni ventaja. En práctica no hay, ni en una canción propia jugada sin cuenta (no tiene número donde guardarlos).
- [x] **T14.2 Ropa, sencilla** (24 dic 2026; el user pidió no complicarse hasta tener opiniones). Una prenda cada vez, en «Tu Dino» (botón nuevo del menú; el color del Dino se ha mudado allí desde Ajustes): bufanda (3 fósiles, un solo nivel), gorra (8), sombrero de explorador (14) y pirata (20), de los 27 que hay en los oficiales. La bufanda es la del globo de la Ciudad.
  - **De temporada, para todos y sin fósiles**: del 1 de diciembre al 4 de enero el Dino lleva solo el **gorro de Navidad**, y el 5 y el 6, la **corona de Reyes**. Quien no lo quiera se lo quita, y fuera de esas fechas se puede seguir poniendo.
  - Una prenda es una entrada de `assets/outfits.js` (dibujo de pie y agachado, y cómo se consigue).
- [x] **T14.4 Los fósiles brillan, y la interfaz cabe en cualquier pantalla** (24 dic 2026). Dos cosas que vio el user al probarlo:
  - **Que se entienda que son un premio** ("no vaya a ser que alguien lo confunda con un obstáculo… como una moneda"). Tienen el canto de oro, rayos y un halo que late con la canción, y uno de cada dos golpes los cruza un reflejo. Nada de lo que mata brilla así. El que ya tienes sale apagado y sin brillo.
  - **Rótulos fuera de su caja** en «Tu Dino». La causa, en toda la interfaz: la letra de celdas ni se parte ni encoge, y a 125-175 % de escala (un portátil corriente) o en un móvil de 360 px mide más de lo previsto. Se ha repasado entera en once pantallas; lo que más mejora es el móvil en vertical (el ranking, los ajustes, "Subir mi canción" y Moderar se salían) y el panel de resultados, que se pone en dos columnas si no cabe.
  - `bun run check:ui` lo comprueba solo: después de tocar la interfaz, pasarlo.
- [ ] **T14.3 Con gente.** ¿Ven los fósiles y entienden que hay que mantener el salto? ¿Van a por ellos? ¿Qué ropa querrían? Con eso se decide si crece (cabeza y cuello a la vez, más prendas, por era).

## 4. Dónde quedó cada idea

| Idea | Decisión |
|---|---|
| Obstáculos y fondo según la época | T12, hecho |
| Que se vea el propulsor antes de aburrirse | T11.1 y T11.2 |
| Montar un mamut | T13.1, hecho |
| Monedas para ropa | T14, hecho: fósiles |
| Orcas, ballenas, lluvia con viento | T12.3, hecho |
| Propulsor con aspecto prehistórico | T12.5, hecho (dos troncos de bambú) |
| Nivel submarino; entrada al fondo del mar en One Day | Siguiente modo candidato |
| Monstruo que persigue | De momento, como parte del fondo: el que duerme en la Tormenta (T12.3). Que persiga de verdad, con el fondo del mar |
| Enemigos que se pisan, llaves a otra dimensión | Más adelante, siempre opcional |
| La Velada del Año | No: es un evento y una marca reales |
| Pagar por ventajas, niveles eternos | No |

## 5. Lista de despliegue

> **Decisión del user (24 dic 2026): se despliega cuando esté todo, T11-T14 y T15-T21**, menos el T19, que el 25 dic quedó aplazado ([doc 14](14-Roadmap-El-Silencio.md)). Hechos, T08, T11-T18 y T20-T23. El T17 no pide nada al desplegar; el T18 y el T20, solo sus migraciones; el T23, nada. Se sigue de arriba abajo y, al acabar, se vacía.
>
> Ojo: **un `git push` a `rewrite/v2` ya construye las imágenes de producción**. Hasta entonces, solo commits locales.

**El orden:**
1. **Desplegar Vout primero.** Lleva el arreglo de la vuelta al juego: al entrar desde Daino, tras un formulario suyo (correo y contraseña, doble factor, condiciones) el usuario se quedaba en la página de Vout. Hecho y probado por Vout el 24 dic contra el Daino local (la vuelta desde Google de verdad, sin probar). El contrato no cambia.
2. **En el admin de Vout**, mirar que Daino es app propia y que su origen es `https://daino.vout.cloud`. Lo demás ya lo comprobó Vout desde fuera: juego en "Cuenta opcional", dirección y vuelta correctas, y sin sesión se juega como invitado.
3. **Copia de la base `daino`** en Coolify, comprobada y **antes del push**: la migración 018 vacía marcas y ranking.
4. **`git push`**, esperar a que GitHub termine las tres imágenes y volver a desplegar Daino en Coolify. Si `DAINO_IMAGE_TAG` está fijado a un `sha-…`, cambiarlo al nuevo.
5. **Los dos comandos a mano** de más abajo.

**Ensayado el 27 dic 2026** con la imagen que hay en producción, datos inventados y las imágenes nuevas: cuentas, comentarios, ajustes y niveles de jugadores salen idénticos; marcas y ranking, a cero, con su copia; el sembrador dice `1 created, 2 local-only, 7 recharted`. De ahí salió un arreglo: con la base de datos caída al arrancar, `scripts/migrate.php` salía sin error y el contenedor atendía sin migrar.

**Si hay que volver atrás:** poner `DAINO_IMAGE_TAG=sha-0f602e9`, vaciar la base `daino` (borrar todas sus tablas: las nuevas no están en la copia) y restaurar la copia. También ensayado, y después se puede volver a subir sin problema.

**Variables de entorno nuevas:** ninguna que haya que poner. El T23 añade dos con su valor ya puesto, por si algún día se quieren cambiar: `PUBLISH_MAX_MINUTES` (7; más pide dar memoria al analizador, que hoy tiene 1200 MB) y `LEVELS_MAX_PER_USER` (100).

**Solo, al arrancar el contenedor** (migraciones):
- `018_points_reset.sql`: vacía marcas y ranking (los puntos cambian de escala). Copia en la tabla `progress_before_points`.
- `019_level_runs.sql`: tabla del contador anónimo de partidas.
- `020_fossils.sql`: tabla de los fósiles de cada persona. Vacía; no toca nada más.
- `021_level_tone.sql` (T15): la tonalidad de cada canción, una columna que la base de datos saca sola del análisis que ya tiene. Nada que repartir; un nivel sin análisis del servidor se queda sin nota afinada y suena un toque sin altura.
- `022_finds.sql` (T18): tabla de lo que encuentra cada persona fuera de los niveles. Vacía; no toca nada más.
- `023_challenges.sql` (T20): los retos, sus carreras y la cuenta de intentos por conexión. Tablas nuevas y vacías. Se limpian solas (30 días sin jugarse); en el peor caso, unos cientos de MB.
- `024_guest_names.sql` (T20.9): el nombre que se pone quien juega un reto sin cuenta. Una columna vacía.
- `025_arrivals.sql` (T21.4): qué niveles no salen en el catálogo, y el color y la ropa de quien termina un nivel. Columnas vacías.

**A mano, en la Terminal de `daino-php` de Coolify, después de desplegar:**
1. `php scripts/seed-official.php --rechart` — los oficiales con el charter nuevo y su escenario nuevo (los niveles de jugadores no se tocan). También crea el último nivel (T21.4), cuya canción va dentro de la imagen: tiene que decir `first-song … created`.
2. `php scripts/moderator.php add <usuario>` — el permiso de moderar para la cuenta del user, si aún no lo tiene allí.

**Opcional (T12):** los niveles de jugadores conservan el escenario que les tocó. Para que el automático pueda darles la Prehistoria hay que volver a repartir en el analizador (`python -m daino_analyzer cast`); solo cambia el fondo, no el chart ni las marcas.

**A tener en cuenta:**
- Last Christmas y Mi Fiesta no se publican: son canciones de prueba (`"local": true` en `database/seeds/official/manifest.json`) y fuera de local el sembrador las deja aparte (`local-only`), aunque estuviera su MP3. En producción hay siete oficiales a la vista, y el del T21.4, que hay que encontrar.
- Las marcas guardadas en el navegador también empiezan de cero (`daino:bests:2`).
- T14: nada más que la migración. El gorro de Navidad se quita solo el 5 de enero; si se despliega más tarde, nadie lo verá puesto hasta el diciembre siguiente (sigue en «Tu Dino»).
- T08: PHP 8.5.14, nginx 1.30.9 y el ffmpeg nuevo del analizador van dentro de las imágenes; no hay nada que hacer a mano. Después, `https://daino.vout.cloud/api/health` debe decir `8.5.14`.
- T21.5 sube el charter a 19: lo trae el mismo `--rechart` de arriba (cambia Running With the Wolves y el último nivel).
- T13 (el mamut) cambia el formato de chart (6) y el charter (17): no hay nada más que hacer, el `--rechart` de arriba ya los trae. Desplegando todo junto, el ranking se reinicia una sola vez. Los niveles publicados por jugadores siguen como están, sin mamut; una canción nueva o vuelta a subir puede tenerlo.

- T20: los topes por conexión se cuentan con la IP de quien juega, que en producción llega por Cloudflare y nginx (`real_ip`): si alguien ve «Demasiados intentos seguidos desde esta conexión» sin motivo, mirar primero eso. Un reto lleva el nivel exacto con el que se hizo: tras un `--rechart`, los retos de antes se ven y ya no se juegan (al estrenarlo no hay ninguno).

**Después de desplegar, mirar:** mandarse un reto por WhatsApp (que salga la vista previa con quién reta y cuánto) y abrirlo en otro móvil, la ficha de la sesión al entrar (sale con la página), una partida entera con cuenta, "Moderar > Partidas" y, a la semana, hasta dónde llega la gente (T11.4).
