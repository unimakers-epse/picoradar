# PicoRadar

Web para radioaficionados que muestra en un mapa del mundo los **picoglobos** (APRS, WSPR, Horus 4FSK) y los **satélites amateur**: posición en vivo, acimut y elevación desde tu estación, frecuencias con corrección Doppler y próximos pases.

Es un único archivo `index.html`, sin compilar ni instalar nada.

## Funciones

- Mapa con zoom, franja de día y noche, traza y huella del satélite seleccionado.
- Órbitas calculadas en el navegador con SGP4 (satellite.js), actualizadas cada segundo.
- Pases de las próximas 24 h, con filtro de elevación mínima y marca de pases visibles de la ISS.
- Lista de globos con locator, altitud, antigüedad del dato y enlace a QRZ.
- Estación configurable con locator Maidenhead o coordenadas.
- Carga manual de datos frescos: JSON de SondeHub y TLE de CelesTrak o AMSAT (con comprobación de la suma de control).

## Publicarla en GitHub Pages

1. Sube el contenido de esta carpeta a un repositorio nuevo.
2. Ve a **Settings → Pages**, elige **Deploy from a branch**, rama `main` y carpeta `/ (root)`.
3. En un par de minutos estará en `https://TU_USUARIO.github.io/NOMBRE_DEL_REPO/`.

También puedes abrir `index.html` directamente en el navegador.

## Estado de los datos

- Los globos que trae el archivo son una instantánea de SondeHub del 20‑11‑2026. Para verlos en vivo, pega el JSON de `https://api.v2.sondehub.org/amateur/telemetry?duration=3h` en la pestaña **Datos**.
- Los TLE incluidos tienen época de noviembre de 2026; conviene actualizarlos desde la pestaña **Datos**.
- Las frecuencias son de referencia. Comprueba en [AMSAT Live Status](https://www.amsat.org/status/) si un satélite está activo antes de transmitir.

La próxima versión descargará los datos sola desde SondeHub, wspr.live y CelesTrak. El plan completo está en [`docs/HANDOFF.md`](docs/HANDOFF.md).

## Fuentes de datos

[SondeHub Amateur](https://amateur.sondehub.org/) · [AMSAT](https://www.amsat.org/) · [CelesTrak](https://celestrak.org/) · [SatNOGS](https://network.satnogs.org/)

Librerías: [d3](https://d3js.org/) · [satellite.js](https://github.com/shashwatak/satellite-js) · contornos Natural Earth (vía plotly geo assets / world-atlas).
