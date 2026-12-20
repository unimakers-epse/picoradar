# PicoRadar: traspaso del proyecto

Hola, Claude. Te paso un proyecto ya empezado. Adjunto `index.html`, que es la versión actual completa. Léela entera antes de tocar nada.

## Qué es

PicoRadar es una web para radioaficionados, en español, que muestra en un mapa del mundo:

- **Picoglobos** (globos de gran altitud con trackers APRS, WSPR u Horus 4FSK).
- **Satélites amateur**, con posición, acimut y elevación desde la estación del usuario, frecuencias, corrección Doppler y próximos pases.

El usuario es radioaficionado y vive en España, así que la estación por defecto es Madrid (IN80dk). Quiere que todo funcione **a tiempo real**. Ese es el objetivo principal.

## Cómo está hecha

- Es un único HTML autocontenido, con todo el CSS y el JS en línea. Tiene un tema oscuro de consola de radio: ámbar para los globos, cian para los satélites y verde para el observador. Usa las fuentes Chakra Petch, IBM Plex Sans e IBM Plex Mono.
- **Librerías que carga desde CDN** (en ningún caso se han probado con conexión real, compruébalo lo primero):
  - d3 7.9.0, de cdnjs, con jsDelivr como respaldo.
  - satellite.js 4.1.4, de cdnjs, con jsDelivr como respaldo. Su API global es `satellite.twoline2satrec`, `propagate`, `gstime`, `eciToGeodetic`, `eciToEcf` y `ecfToLookAngles`.
  - Contornos de los continentes: los toma de `plotly.js@2.35.2/dist/plotly-geo-assets.js`, que define `window.PlotlyGeoAssets.topojson.world_110m`. Si falla, prueba `world-atlas@2.0.2/land-110m.json/+esm` de jsDelivr. Si tampoco funciona, solo se dibuja la cuadrícula. Hay un decodificador TopoJSON propio (`topoFeature`) y una función `fixWinding` que corrige el sentido de los anillos para d3.
- **Mapa**: SVG con proyección equirectangular y zoom/arrastre mediante `d3.zoom`, que transforma un `<g>`. Los marcadores se reescalan con `1/k` para mantener un tamaño fijo en pantalla.
- **Capas**: cuadrícula, tierra, noche (`geoCircle` de 84° y 90° alrededor del punto antisolar), traza del satélite seleccionado (de −10 a +100 min), huella de cobertura, observador, globos, satélites y etiquetas.
- **Órbitas**: SGP4 en el navegador; las posiciones se recalculan cada segundo. Los pases de 24 h se calculan con pasos de 30 s y se afinan por bisección. El Doppler sale de la velocidad radial (diferencia de distancia en 1 s). Se marca la ISS como «visible» cuando el satélite está al sol y en el observador el Sol está por debajo de −6°.
- **Pestañas**: Globos, Satélites (frecuencias y Doppler del satélite elegido, más la lista ordenada por elevación), Pases (filtros de elevación mínima y de satélite) y Datos (locator o coordenadas del observador, cuadro para pegar JSON de SondeHub, cuadro para pegar TLE con comprobación de la suma de control, y enlaces).
- La estación del observador, los TLE pegados y la última pestaña abierta se guardan en `localStorage`, dentro de `try/catch`.

## Datos incluidos (ya antiguos)

- `SNAP_BALLOONS` guarda 26 estaciones de SondeHub Amateur (ventana de 6 h hasta el 20‑11‑2026 a las 18:17 UTC); 20 de ellas estaban en vuelo.
- `TLE_TEXT` tiene 16 satélites tomados de AMSAT nasabare, con época del 18–19 de noviembre de 2026. Todas las sumas de control están verificadas. **Hoy ya tienen alrededor de un mes y han perdido precisión: hay que actualizarlos.**
- `FREQ` son frecuencias de referencia que escribí de memoria. Algunas no están confirmadas: el tono de AO-123, el estado de JO-97, y RS95S, UMKA-1 y SONATE-2, que solo aparecen como «consulta SatNOGS». Contrástalo todo con AMSAT y SatNOGS DB.

## Por qué no es tiempo real todavía

Se publicó como artefacto de claude.ai, y ahí la política de seguridad **bloquea `fetch` a otros dominios**. Solo se pueden cargar scripts de cdnjs, jsDelivr y unpkg, y las imágenes remotas tampoco cargan, así que no sirven las teselas de Leaflet. Por eso los globos son una instantánea que el usuario tiene que actualizar pegando JSON a mano.

## Lo siguiente (por orden de prioridad)

1. **Versión para alojar fuera de claude.ai** (GitHub Pages, Netlify…), que descargue los datos sola:
   - Globos: `https://api.v2.sondehub.org/amateur/telemetry?duration=3h` (JSON con la forma `{callsign: {timestamp: {lat, lon, alt, datetime, comment, software_name…}}}`). Refresco cada 60 s. Ya existe `parseSondeHub()`.
   - WSPR: `https://db1.wspr.live/?query=…` (ClickHouse por HTTP) para picoglobos que no suben a SondeHub.
   - TLE: `https://celestrak.org/NORAD/elements/gp.php?GROUP=amateur&FORMAT=tle`, cacheados unas horas.
   - Frecuencias: SatNOGS DB `https://db.satnogs.org/api/transmitters/?format=json`.
   - Antes de dar nada por hecho, comprueba el CORS de cada API. Si alguna no lo permite, propón un proxy mínimo (por ejemplo, un Cloudflare Worker).
   - Con conexión libre ya se puede usar Leaflet con teselas oscuras, si mejora el mapa.
2. **Vista polar del cielo** de cada pase y un **modo seguimiento**: pantalla grande con acimut, elevación, frecuencia Doppler en vivo y cuenta atrás.
3. **Aviso de pase**: alerta sonora unos minutos antes de que el satélite salga por el horizonte.
4. **Visibilidad mutua** con el locator de otra estación, para planear QSO por satélite.
5. **Telemetría WSPR U4B/Traquito** decodificada (voltaje, temperatura, velocidad), **predicción de deriva** de los globos y **gráficas de altitud**.
6. **Línea gris** bien marcada y más satélites.

## Cómo trabajar con el usuario

- Escríbele en español de España, en tono cercano. Suele leer desde el móvil, así que conviene ser breve.
- Mantén la interfaz en español y los términos de radioaficionado: locator, QSO, AOS/LOS, CTCSS, LSB/USB.
- Avisa siempre de que debe comprobar en AMSAT si un satélite está activo antes de transmitir.
- No te inventes frecuencias. Si dudas de una, márcala para verificar.
