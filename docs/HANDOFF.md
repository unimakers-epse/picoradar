# PicoRadar: notas para quien siga con el proyecto

Estado a 23 de diciembre de 2026, versión 2. El uso y la lista de archivos están en el [README](../README.md).

## Decisiones que conviene conocer

- **Sin compilación.** Módulos de JavaScript servidos tal cual por GitHub Pages. `js/vendor/libs.js` es lo único generado: se hizo con esbuild a partir de `d3-geo`, `topojson-client` y las partes sin WebAssembly de `satellite.js` 7.2.
- **Mapa en tres lienzos.** El fondo es un sombreador WebGL2 que deshace la proyección píxel a píxel y mezcla día y noche. Encima van las costas y, en otro lienzo, lo que se mueve. Si no hay WebGL2 se dibujan los continentes en plano.
- **Doppler.** Sale de la diferencia de distancia en un segundo. Las frecuencias corregidas solo se enseñan con el satélite sobre el horizonte.
- **La barra de tiempo** mueve mapa, noche y cielo. Pases, avisos y seguimiento van siempre en hora real para que nadie apunte la antena con una hora simulada.
- **Brújula del móvil.** Usa el eje de la cámara trasera. En iPhone, `alpha` no apunta al norte y se calibra con `webkitCompassHeading`.
- **WSPR.** Canales U4B/Traquito solo en 20 metros. La descodificación se comprobó con el ejemplo publicado por Traquito (0Y6RLQ EI27 33 = 12 360 m, −28 °C, 3,35 V, 72 nudos).

## Ideas pendientes

1. Mandar el Doppler a la radio (Hamlib) o al rotor; haría falta un programa puente en el ordenador.
2. Avisos con la web cerrada; necesitaría un servidor de notificaciones.
3. Canales WSPR en otras bandas.
4. Telemetría extendida de Traquito.

## Trato con el usuario

- Español de España, breve; suele leer desde el móvil.
- Avisar siempre de comprobar en AMSAT antes de transmitir.
- No inventar frecuencias: si hay duda, `verificar: true` en `js/catalogo.js`.
