# PicoRadar

Web para radioaficionados con los **picoglobos** y los **satélites de aficionado** en vivo: https://unimakers-epse.github.io/picoradar/

No hay que compilar ni instalar nada: son archivos estáticos.

## Qué hace

- **Mapa** plano o globo 3D, con día y noche reales, luces de ciudades, línea gris, órbita y cobertura del satélite elegido.
- **Globos** de SondeHub Amateur actualizados cada 2 minutos: altitud, velocidad, rumbo, historial de 3 días y deriva prevista para 24 horas.
- **WSPR**: busca un globo U4B o Traquito por indicativo y canal (20 metros) y descodifica su telemetría.
- **Satélites**: posición cada segundo, frecuencias con Doppler y si alguien los ha oído hoy según AMSAT.
- **Pases** de 24 horas, o de 5 días para un solo satélite, con tabla minuto a minuto, avisos y exportación al calendario.
- **QSO**: con el locator de otra estación, muestra cuándo veis los dos el mismo satélite.
- **Cielo**: diagrama polar en directo con satélites, Sol y Luna.
- **Seguimiento** a pantalla completa: acimut, elevación y Doppler en grande, colores para pleno sol y apuntado con la brújula del móvil.
- Funciona **sin cobertura** con los últimos datos descargados y se puede instalar en el móvil.

## De dónde salen los datos

| Dato | Fuente | Cada cuánto |
|---|---|---|
| Globos | [SondeHub Amateur](https://amateur.sondehub.org/) | 2 min |
| Órbitas | [CelesTrak](https://celestrak.org/), formato OMM en CSV | 6 h |
| Actividad | [AMSAT Status](https://status.amsat.org/) | 15 min |
| Transmisores | [SatNOGS DB](https://db.satnogs.org/), copia en `datos/satnogs.json` | a mano |
| WSPR | [wspr.live](https://wspr.live/) | al buscar |
| Viento | [Open-Meteo](https://open-meteo.com/) | al prever una deriva |

CelesTrak dejó de servir TLE en julio de 2026, cuando se agotaron los números de catálogo de 5 cifras. Por eso se usa OMM. Además bloquea a quien pide datos más de una vez cada 2 horas: no bajes ese límite en `js/datos.js`.

## Archivos

```
index.html            estructura de la página
css/app.css           diseño
js/app.js             arranque, paneles y reloj
js/catalogo.js        ★ satélites y frecuencias: se edita a mano ★
js/datos.js           descargas, WSPR y deriva
js/orbita.js          SGP4, pases, Doppler, Sol y Luna
js/mapa.js            mapa plano y globo 3D
js/globos.js          panel de globos
js/cielo.js           diagrama polar
js/seguimiento.js     pantalla de seguimiento
js/vendor/libs.js     d3-geo, topojson-client y satellite.js en un archivo
sw.js                 copia para usarla sin cobertura
datos/                costas, órbitas de reserva y transmisores
herramientas/         programa que renueva esos archivos de reserva
```

Para probarla en tu ordenador hace falta un servidor, porque el navegador no deja cargar módulos desde un archivo suelto:

```
python3 -m http.server
```

y abre http://localhost:8000.

## Antes de transmitir

Las frecuencias vienen de las listas de AMSAT de diciembre (FM) y febrero (lineales) de 2026. Las que no están confirmadas lo indican en su ficha. Comprueba siempre en [AMSAT Status](https://status.amsat.org/) si el satélite está activo.

## Créditos

Código de terceros: [d3-geo](https://github.com/d3/d3-geo) y [topojson-client](https://github.com/topojson/topojson-client) (ISC), [satellite.js](https://github.com/shashwatak/satellite-js) (MIT). Letras Chakra Petch e IBM Plex (OFL). Tierra: NASA Blue Marble (dominio público). Luces nocturnas a partir de [GeoNames](https://www.geonames.org/) (CC BY 4.0). Costas de Natural Earth. SatNOGS DB se publica con licencia CC BY-SA 4.0 y Open-Meteo con CC BY 4.0.
