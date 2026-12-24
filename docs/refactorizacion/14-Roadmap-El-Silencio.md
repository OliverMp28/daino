# 14 — El Silencio

> **Qué es.** El roadmap de la idea que une la historia, el sonido, las mecánicas y la gente. Hasta el T14 el juego era bonito y no contestaba: la historia pasaba detrás igual se jugara como se jugara, nada sonaba al saltar y lo único que Daino tiene y nadie más (cualquier canción es un nivel) no salía en ella.
>
> **Trabajos:** **T15** a **T21**. Los números son del índice global, [`TRABAJOS.md`](TRABAJOS.md).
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
- **Se despliega cuando esté todo** (T15-T21).

**De diseño**
- La primera capa se entiende sin leer; lo demás se insinúa y nunca hace falta para jugar.
- Nada da ventaja. Nunca se inventan jugadores: si no hay nadie, se dice.
- Lo nuevo **suma** a lo que ya se veía y se oía. Quien juega mal no ve ni oye menos que antes.
- Todo lo que suena se genera con código: sin archivos de audio.
- Siguen en pie: el rosa es peligro, el mamut es amigo, la Cordillera es la imagen del juego, nada destella más de tres veces por segundo.

## 3. Trabajos

### T15 — El despertar

- [x] **T15.1 El velo** (`entities/WorldVeil.js`). Una foto del mundo por encima del mundo y un frente de celdas del arte que avanza por ella: la deja en ceniza o la abre. Es una sola pasada de pintado, no toca ninguna capa, y con la ceniza puesta lo de debajo ni se pinta: el choque cuesta menos que la carrera.
- [x] **T15.2 Sonido propio** (`audio/SoundKit.js`). Saltar, agacharse, anillo, portal, muro, fósil, choque, final… y la **nota del golpe clavado**, que es de la canción:
  - **Afinada.** De la escala pentatónica de su tonalidad (`audio/tone.js`), con su afinación y sus modulaciones. La pentatónica y no el acorde de cada momento: ninguna de sus notas choca con los acordes habituales, y confundir una tonalidad con su relativa (el error más corriente) no se oye. Con una tonalidad dudosa suena un toque sin altura: mejor eso que desafinar.
  - **A tiempo.** Si se pulsa un poco antes, la nota espera al golpe. Con unos auriculares de mucho retraso, lo rítmico se calla.
  - **A su volumen.** Sigue a la canción: con la música callada baja, con la música arriba se oye.
  - Entra después del analizador del navegador: los efectos siguen bailando solo con la canción.
  - La tonalidad es `levels.tone`, una columna que la base de datos saca sola del análisis (migración 021). No hay nada que volver a repartir, ni toca el chart ni las marcas.
  - Ajustes: "Música" y "Sonidos del juego", cada uno con su volumen.
- [x] **T15.3 La racha despierta el mundo** (`systems/streak.js`). Golpes clavados seguidos, en cuatro niveles: la nota sube, el Dino deja estela, el fondo contesta (la manada alza la trompa, salta una ballena, los cuellilargos levantan la cabeza, un fuego sobre la Ciudad, una bandada en la Cordillera) y la estela se vuelve de oro. Superar sin clavar baja un nivel, no lo borra todo. No da puntos: los puntos ya cuentan la precisión.
- [x] **T15.4 El choque.** La canción se frena y se ahoga, y la ceniza se come el mundo desde donde caíste. **Solo conserva el color el rosa de lo que mata.** Al reintentar, el color vuelve con la música. El panel sale en el mismo instante que antes.
- [x] **T15.5 El principio** (`game/Opening.js`, `ui/opening.js`). La primera vez que se abre el juego: un desierto gris y mudo, un dinosaurio que corre solo y tres cactus. Cada salto suena, y donde suena hay color; la cuarta nota contesta de lejos y el color estalla. No se puede fallar: el mundo se para delante del cactus hasta que se pulsa. "Omitir" siempre a la vista; no sale con un enlace directo a un nivel ni con movimiento reducido; se repite desde Ajustes.
- [ ] **T15.6 Con el user.** ¿Se le pone la piel de gallina cuando estalla el color? ¿La nota molesta o acompaña? Si no convence, se repite antes de empezar el T16.

**Lo que cambió respecto al plan:** el principio no es una partida de verdad (`GameSession`) sino su propia escena, mucho más corta y sin nada que se pueda perder; y la tonalidad la saca la base de datos sola en vez de repartirla el analizador, así que al desplegar no hay que volver a repartir nada.

### T16 — Duelo de ecos

Un gigante toca un ritmo de la canción y en el compás siguiente se lo devuelves. Compás de llamada, compás de respuesta. Antes de dibujar nada, medir en cuántas canciones hay compases seguidos con el mismo ritmo, y si es justo para quien juega de oído y de vista. Cambia los niveles (formato y charter nuevos): por eso va pronto, para reiniciar marcas una sola vez.

### T17 — Grietas

En los grandes cambios de la canción el cielo se rasga y se sigue corriendo en otra era. Solo dibujo, con el velo del T15.1 y los momentos que cada chart ya trae. El estribillo lleva siempre a la misma era. One Day no lleva: es una historia cerrada. Si un equipo no llega, se queda en su era.

### T18 — Secretos

Cosas que se descubren jugando.

### T19 — No estás solo

Que se note que hay más gente, sin nombres y sin inventar a nadie: quienes superaron un nivel corren contigo en su amanecer, una luz por persona en la noche de cada canción y un mundo que despierta entre todos.

### T20 — Retar a un amigo

Un enlace que abre el nivel con tu carrera al lado. Se guardan las pulsaciones, no un vídeo: la física a paso fijo las repite igual. Funciona sin cuenta, solo con niveles publicados, con caducidad y límite.

### T21 — La primera canción

Un tema original, y el final de la historia.

## 4. Dos avisos

1. **Los parches de seguridad del T08 esperan al estreno.** Si se alarga, conviene una rama solo con ellos y desplegarla sin nada nuevo.
2. **La mayoría de las canciones oficiales son comerciales.** Cuanta más gente venga, más fácil es una reclamación: hay que ir buscando otras con permiso antes de promocionar el juego.
