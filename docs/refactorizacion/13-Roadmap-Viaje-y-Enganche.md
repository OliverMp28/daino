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

| Época | Escenas |
|---|---|
| Era glacial | Nieve |
| Prehistoria | Cordillera, Lluvia, Tormenta |
| Mares piratas | Costa, One Day |
| Ciudad | Ciudad |

- [ ] **T12.1 Base.** Época y vestuario en `scenes/registry.js`; `Obstacle` recibe el dibujo; catálogo de oficiales agrupado por época con lo completado; los guardianes (`hitboxes.test.mjs`, `scenes/readability.js`) revisan todos los vestuarios.
- [ ] **T12.2 Era glacial.** Fondo: pinos nevados, icebergs, arco de hielo, siluetas de mamuts lejos. Obstáculos: estalagmitas, bloque de hielo, bloque colgado de una cadena con carámbanos, búho nival.
- [ ] **T12.3 Fondos con más vida.** Orcas y ballenas a lo lejos en Costa y One Day; lluvia que se inclina con el viento; repaso de Tormenta y Ciudad.
- [ ] **T12.4** Mares piratas (barriles, anclas, cofres).
- [ ] **T12.5** Prehistoria (volcán, siluetas de dinosaurios, huevos; el propulsor con aspecto de la época).

### T13 — El mamut

- [ ] **T13.1** Modo `charge`: el mamut llega desde atrás, el Dino se monta, el mundo acelera y cada golpe de la canción rompe un bloque de hielo; al acabar el tramo frena y se sigue corriendo. La embestida dura un instante y necesita recuperarse: ni mantener ni aporrear sirve. Relajado también lo tiene. Formato de chart 6, charter 17.

### T14 — Fósiles y vestuario

- [ ] **T14.1** Pocos fósiles por nivel, en sitios con riesgo; cada uno cuenta una vez y no salen en práctica.
- [ ] **T14.2** Ropa para el Dino (gorro, poncho) con la técnica de capas de la mochila (`dinoOverlay`).

## 4. Dónde quedó cada idea

| Idea | Decisión |
|---|---|
| Obstáculos y fondo según la época | T12 |
| Que se vea el propulsor antes de aburrirse | T11.1 y T11.2 |
| Montar un mamut | T13 |
| Monedas para ropa | T14, como fósiles |
| Orcas, ballenas, lluvia con viento | T12.3 |
| Propulsor con aspecto prehistórico | T12.5, solo el dibujo |
| Nivel submarino; entrada al fondo del mar en One Day | Siguiente modo candidato tras el mamut |
| Monstruo que persigue | Con el fondo del mar, primero como parte del fondo |
| Enemigos que se pisan, llaves a otra dimensión | Más adelante, siempre opcional |
| La Velada del Año | No: es un evento y una marca reales |
| Pagar por ventajas, niveles eternos | No |
