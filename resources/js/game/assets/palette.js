// Paleta global del pixel art. Cada carácter de los sprites de pixelart.js es un
// color de aquí ('.' = transparente).
//
// Vive aparte de pixelart.js (que importa Pixi) para que el guardián de
// legibilidad del escenario (scenes/readability.js) mida los mismos colores
// que se dibujan, en Node y sin Pixi.
//
// Sincronía: P/C espejan COLOR_BEAT/COLOR_HIGH de background.frag.

/** El contorno de lo que se juega en las escenas con vestuario (assets/look.js). */
export const OUTLINE_INK = '#0d1430';

export const PALETTE = Object.freeze({
    // Dino
    W: '#f2f5ff', // cuerpo — blanco frío que destaca sobre el fondo oscuro
    w: '#b9c6ea', // panza/sombra — periwinkle suave
    K: '#0d0f1c', // ojo / detalles oscuros
    C: '#7fe6ff', // púas del lomo — cian (COLOR_HIGH)
    // Cactus
    G: '#3ddc84', // cuerpo cactus — verde neón (guiño al verde del legacy)
    g: '#1f9e58', // sombra cactus
    L: '#b6ffd9', // brillo/espina
    // Ptero
    P: '#ff5d7e', // cuerpo ptero — rosa beat (COLOR_BEAT): peligro aéreo
    p: '#c73a5c', // sombra ptero
    '^': '#ff9fb2', // su filo a la luz
    '~': '#8c2a4e', // su sombra honda: garras, borde del ala
    // Medusa del paso (charter 15): el rosa del peligro, algo más claro, porque flota
    // hasta 228 de altura y ahí el cielo del alba es el más claro de lo que se juega.
    Z: '#ff7a96', // campana y tentáculos
    z: '#d2486c', // sombra y nudos de los tentáculos
    // Suelo
    E: '#8b9aff', // línea de borde superior — periwinkle brillante
    D: '#12152e', // relleno tierra
    s: '#333b66', // motas
    // Arena de la Costa (T02.2): el mismo papel que el suelo (oscuro, el fondo de
    // contraste de lo que se juega) en tonos de arena mojada; la hora la tiñe.
    A: '#ffd9a0', // línea de la orilla
    a: '#221a2c', // arena mojada
    b: '#5c4a5e', // conchas y guijarros
    // Suelo nevado (T02.3): la capa de nieve encima y la tierra helada debajo.
    S: '#eef3ff', // nieve
    j: '#171c30', // tierra helada
    J: '#5a6a92', // escarcha
    // Vestuario de la Era glacial (T12.2): hielo claro, para que se lea delante del
    // hielo del fondo, y la cadena de la que cuelga el bloque.
    X: '#effcff', // arista que da a la luz
    I: '#8eecfb', // hielo
    i: '#4dbbec', // hielo en sombra
    y: '#2580cc', // hielo hondo
    B: '#c4cfe6', // eslabón
    u: '#6d7ba6', // eslabón en sombra
    // Vestuario y suelo de la Prehistoria (T12.5)
    1: '#a6d65c', // hierba a la luz
    2: '#5d9a3e', // hierba, musgo y lianas
    3: '#241a26', // tierra húmeda
    4: '#5e4652', // raíces y guijarros
    5: '#d6d3e2', // piedra a la luz
    6: '#9d98b8', // piedra
    7: '#5f5b80', // piedra en sombra
    ':': '#433f62', // sus grietas
    8: '#d9bd92', // cáscara en sombra y sus motas (la cáscara es S)
    9: '#ff9348', // cría
    T: '#ffcf92', // su panza
    t: '#d4622a', // su lomo en sombra
    f: '#f0a83c', // cera y madera
    h: '#a8622c', // cera y madera en sombra
    l: '#ffdc8c', // miel a la luz
    // Vestuario de los Mares piratas (T12.4)
    '#': '#d09a5c', // madera a la luz
    '%': '#9c6238', // madera
    '&': '#5a3626', // madera en sombra
    '=': '#9aa9de', // hierro a la luz (en sombra, el del eslabón)
    $: '#ffd24a', // oro
    '+': '#e09a2c', // oro en sombra
    // Vestuario de la Ciudad (T12.3)
    0: '#ff4a3c', // luz roja
    '*': '#35c2b4', // chapa pintada
    '@': '#1d7f84', // chapa en sombra
    // La ropa del Dino (T14): el rojo del gorro y de la bufanda, la misma que lleva el globo
    // de la Ciudad. Es tela: el rojo de peligro es rosa y no sale en ninguna prenda.
    x: '#d8323c', // tela
    ';': '#96202f', // tela en sombra
    // El mamut que lleva al Dino (T13), en su color a cualquier hora: es de los que se
    // juegan, no del paisaje. La manta, en el verde del modo (MODE_COLORS.charge).
    '<': '#d98a5a', // pelo a la luz
    '>': '#a85a3c', // pelo
    '!': '#5e2f2c', // pelo en sombra
    '(': '#7dffb2', // manta
    ')': '#2fae85', // manta en sombra
    '|': OUTLINE_INK, // el contorno, dentro del dibujo
    // Calle de la ciudad (T02.4): el bordillo y el asfalto.
    c: '#9aa3c7', // bordillo
    d: '#14141e', // asfalto
    e: '#3a3e5a', // marcas y gravilla
    // Nube (T01): en claros, porque la hora la tiñe (Sprite.tint). El cuerpo
    // es blanco y su sombra un gris azulado: de día queda blanca con volumen, al
    // atardecer toma el color del cielo y de noche es una silueta.
    n: '#ffffff', // cuerpo de la nube
    N: '#c9d0e6', // sombra inferior de la nube
    // Antigravedad (Ola 6): cristales y techo en el violeta del modo (MODE_COLORS.flip)
    V: '#c08bff', // cristal
    v: '#7d4fd6', // sombra cristal
    Y: '#f3e6ff', // brillo cristal
    H: '#ffd6e2', // brillo del cristal afilado (acento: el rosa del ptero, peligro)
    U: '#b58cff', // línea del techo
    // Vuelo (Ola 6b): techo en el oro del modo (MODE_COLORS.fly)
    F: '#ffd166', // línea del techo
    // Orbe de doble salto (Ola 6c): naranja, un color que no usa ningún portal
    // ni obstáculo (los portales son cian, violeta y oro; el peligro, rosa).
    R: '#ffb057', // borde del orbe y chevrón encendido
    r: '#ff6f2c', // cuerpo del orbe y chevrón apagado
    Q: '#ffffff', // brillo
    // Mochila propulsora del modo vuelo (Ola 6c): acero oscuro con la franja del
    // oro del modo (F); la llama usa Q · F · R · r. Los skins no la tocan.
    M: '#8e9ad6', // borde de la mochila
    m: '#3d4577', // cuerpo de la mochila y correa
    k: '#171a30', // tobera
    // Portal: en grises para teñirlo con el color de cada modo (Sprite.tint)
    O: '#ffffff', // aro
    o: '#a6a6a6', // aro interior
    q: '#5c5c5c', // destellos del interior
});
