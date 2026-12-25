// ¿Es la copia de desarrollo? Con el servidor de Vite en marcha, o servida por un PHP que
// se sabe local (`APP_ENV=local`, `daino:local` en la página).
//
// Hasta el T22 solo valía lo primero: el panel de desarrollo aparecía y desaparecía según
// estuviera Vite encendido o apagado, y no había manera de saber por qué.

export function isDevMode() {
    if (import.meta.env?.DEV) return true;
    return document.querySelector('meta[name="daino:local"]')?.getAttribute('content') === 'on';
}
