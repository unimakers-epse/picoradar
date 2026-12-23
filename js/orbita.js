/* Mecánica orbital: SGP4, pases, Doppler, Sol y Luna. */
import { twoline2satrec, json2satrec, propagate, gstime, eciToGeodetic, eciToEcf, ecfToLookAngles } from "./vendor/libs.js";
import { RAD, DEG, RE, C, distGrados, normLon } from "./util.js";

/* ---------- Elementos orbitales ---------- */
const sumaTLE = l => { let s = 0; for (let i = 0; i < 68; i++) { const c = l[i]; if (c >= "0" && c <= "9") s += +c; else if (c === "-") s++; } return s % 10 === +l[68]; };

export function leerTLE(txt) {
  const L = txt.split(/\r?\n/).map(s => s.trimEnd()).filter(Boolean), sats = [], malos = [];
  for (let i = 0; i < L.length; i++) {
    if (!L[i].startsWith("1 ") || !L[i + 1]?.startsWith("2 ")) continue;
    const previa = L[i - 1], nombre = previa && !/^[12] /.test(previa) ? previa.trim().replace(/^0 /, "") : "NORAD " + L[i].slice(2, 7).trim();
    if (L[i].length >= 69 && L[i + 1].length >= 69 && sumaTLE(L[i]) && sumaTLE(L[i + 1])) sats.push({ nombre, l1: L[i], l2: L[i + 1] });
    else malos.push(nombre);
    i++;
  }
  return { sats, malos };
}

const deJD = rec => new Date((rec.jdsatepoch - 2440587.5 + (rec.jdsatepochF || 0)) * 86400000);

/* «e» es un TLE {nombre,l1,l2} o un registro OMM de CelesTrak (JSON o CSV). */
export function crearSat(e) {
  try {
    const omm = "MEAN_MOTION" in e;
    const rec = omm ? json2satrec(e) : twoline2satrec(e.l1, e.l2);
    if (rec.error) return null;
    const epoca = omm ? new Date(e.EPOCH.endsWith("Z") ? e.EPOCH : e.EPOCH + "Z") : deJD(rec);
    return { id: omm ? +e.NORAD_CAT_ID : +e.l1.slice(2, 7), nombre: omm ? e.OBJECT_NAME : e.nombre, rec, epoca };
  } catch (err) { return null; }
}

/* ---------- Posición ---------- */
export const enRad = p => ({ latitude: p.lat * RAD, longitude: p.lon * RAD, height: (p.alt || 0) / 1000 });

export function estado(sat, d, obs) {
  const pv = propagate(sat.rec, d);
  if (!pv || !pv.position) return null;
  const g = gstime(d), gd = eciToGeodetic(pv.position, g);
  if (!isFinite(gd.height) || gd.height < 80) return null;
  const st = { lat: gd.latitude * DEG, lon: normLon(gd.longitude * DEG), alt: gd.height, vel: Math.hypot(pv.velocity.x, pv.velocity.y, pv.velocity.z), eci: pv.position };
  if (obs) {
    const la = ecfToLookAngles(enRad(obs), eciToEcf(pv.position, g));
    st.az = la.azimuth * DEG; st.el = la.elevation * DEG; st.dist = la.rangeSat;
  }
  return st;
}
/* Velocidad radial en km/s: negativa si se acerca. */
export function velRadial(sat, d, obs) {
  const a = estado(sat, new Date(+d - 500), obs), b = estado(sat, new Date(+d + 500), obs);
  return a && b ? b.dist - a.dist : 0;
}
export const doppler = (mhz, vr, subida) => mhz * (subida ? 1 + vr / C : 1 - vr / C);
export const radioHuella = alt => Math.acos(RE / (RE + alt)) * DEG;

/* ---------- Sol y Luna ---------- */
const diasJ2000 = d => +d / 86400000 + 2440587.5 - 2451545;
const gmstG = n => (280.46061837 + 360.98564736629 * n) % 360;

export function sol(d) {
  const n = diasJ2000(d), L = 280.460 + .9856474 * n, g = (357.528 + .9856003 * n) * RAD;
  const lam = (L + 1.915 * Math.sin(g) + .020 * Math.sin(2 * g)) * RAD, eps = (23.439 - 4e-7 * n) * RAD;
  const x = Math.cos(lam), y = Math.cos(eps) * Math.sin(lam), z = Math.sin(eps) * Math.sin(lam);
  return { lat: Math.asin(z) * DEG, lon: normLon(Math.atan2(y, x) * DEG - gmstG(n)), eci: [x, y, z] };
}
/* Fórmula de baja precisión del Astronomical Almanac (error de unas décimas de grado). */
export function luna(d) {
  const n = diasJ2000(d), T = n / 36525, s = (a, b) => Math.sin((a + b * T) * RAD), c = (a, b) => Math.cos((a + b * T) * RAD);
  const lam = (218.32 + 481267.881 * T + 6.29 * s(135, 477198.87) - 1.27 * s(259.3, -413335.36) + .66 * s(235.7, 890534.22)
    + .21 * s(269.9, 954397.74) - .19 * s(357.5, 35999.05) - .11 * s(186.5, 966404.03)) * RAD;
  const bet = (5.13 * s(93.3, 483202.02) + .28 * s(228.2, 960400.89) - .28 * s(318.3, 6003.15) - .17 * s(217.6, -407332.21)) * RAD;
  const eps = (23.439 - 4e-7 * n) * RAD;
  const x = Math.cos(bet) * Math.cos(lam), y = Math.cos(eps) * Math.cos(bet) * Math.sin(lam) - Math.sin(eps) * Math.sin(bet), z = Math.sin(eps) * Math.cos(bet) * Math.sin(lam) + Math.cos(eps) * Math.sin(bet);
  const par = .9508 + .0518 * c(135, 477198.87) + .0095 * c(259.3, -413335.36) + .0078 * c(235.7, 890534.22);
  return { lat: Math.asin(z) * DEG, lon: normLon(Math.atan2(y, x) * DEG - gmstG(n)), paralaje: par };
}
/* Acimut y elevación de un astro del que se conoce el punto subastral. */
export function mirar(astro, obs) {
  const f = obs.lat * RAD, h = (obs.lon - astro.lon) * RAD, dec = astro.lat * RAD;
  let el = Math.asin(Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(h));
  const az = (Math.atan2(-Math.cos(dec) * Math.sin(h), Math.sin(dec) * Math.cos(f) - Math.cos(dec) * Math.sin(f) * Math.cos(h)) * DEG + 360) % 360;
  if (astro.paralaje) el -= astro.paralaje * RAD * Math.cos(el);
  return { az, el: el * DEG };
}
export const elevSol = (lat, lon, d) => { const s = sol(d); return 90 - distGrados(lat, lon, s.lat, s.lon); };
export function alSol(eci, d) {
  const s = sol(d).eci, p = eci.x * s[0] + eci.y * s[1] + eci.z * s[2];
  return p > 0 || Math.hypot(eci.x - p * s[0], eci.y - p * s[1], eci.z - p * s[2]) > RE;
}

/* ---------- Pases ---------- */
const elev = (sat, t, obs) => estado(sat, new Date(t), obs)?.el ?? -90;

function* buscaPases(sat, obs, desde, horas) {
  const fin = desde + horas * 3600e3, PASO = 60e3;
  const cruce = (a, b, sube) => { for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if ((elev(sat, m, obs) >= 0) === sube) b = m; else a = m; } return sube ? b : a; };
  let t = desde, e0 = elev(sat, t, obs), aos = e0 >= 0 ? t : null, enCurso = aos !== null, n = 0;
  if (enCurso) { /* el pase ya ha empezado: busca hacia atrás el AOS real (máximo 3 h) */
    let a = t; while (a > desde - 3 * 3600e3 && elev(sat, a, obs) >= 0) a -= PASO;
    aos = elev(sat, a, obs) < 0 ? cruce(a, a + PASO, true) : a;
  }
  while (t < fin || aos !== null) {
    const paso = e0 < -25 ? 3 * PASO : PASO, t1 = t + paso, e1 = elev(sat, t1, obs);
    if (e0 < 0 && e1 >= 0) aos = cruce(t, t1, true);
    if (aos !== null && (e1 < 0 || t1 - aos > 24 * 3600e3)) {
      const abierto = e1 >= 0, los = abierto ? t1 : cruce(t, t1, false);
      yield cierraPase(sat, obs, aos, los, enCurso, abierto);
      aos = null; enCurso = false;
      if (abierto) return;
    }
    t = t1; e0 = e1;
    if (++n % 200 === 0) yield null;
  }
}
function cierraPase(sat, obs, aos, los, enCurso, abierto) {
  let a = aos, b = los;
  for (let i = 0; i < 24; i++) { const m1 = a + (b - a) / 3, m2 = b - (b - a) / 3; if (elev(sat, m1, obs) < elev(sat, m2, obs)) a = m1; else b = m2; }
  const tca = (a + b) / 2, A = estado(sat, new Date(aos), obs), T = estado(sat, new Date(tca), obs), L = estado(sat, new Date(los), obs);
  const p = { sat, aos: new Date(aos), tca: new Date(tca), los: new Date(los), max: T.el, azA: A.az, azT: T.az, azL: L.az, enCurso, abierto };
  p.visible = (sat.id === 25544 || sat.id === 48274) && elevSol(obs.lat, obs.lon, p.tca) < -6 && alSol(T.eci, p.tca);
  return p;
}
export const clavePase = p => p.sat.id + "@" + Math.round(+p.aos / 300e3);

/* Calcula por tramos cortos para no bloquear la página. Devuelve null si «vigente()» deja de cumplirse. */
export async function pasesDe(sats, obs, desde, horas, vigente = () => true, progreso = () => {}) {
  const out = []; let t0 = performance.now();
  for (let i = 0; i < sats.length; i++) {
    for (const p of buscaPases(sats[i], obs, +desde, horas)) {
      if (p) out.push(p);
      if (performance.now() - t0 > 12) { progreso(i / sats.length); await new Promise(r => setTimeout(r)); t0 = performance.now(); if (!vigente()) return null; }
    }
  }
  return out.sort((a, b) => a.aos - b.aos);
}
export function trazaPase(p, obs, n = 60) {
  const out = [];
  for (let i = 0; i <= n; i++) { const t = new Date(+p.aos + (p.los - p.aos) * i / n), s = estado(p.sat, t, obs); if (s) out.push({ t, az: s.az, el: Math.max(0, s.el), dist: s.dist }); }
  return out;
}
/* Tramo del pase en el que las dos estaciones ven el satélite por encima de «min» grados. */
export function ventanaComun(p, a, b, min) {
  let ini = null, fin = null, mejor = -90, tMejor = null;
  for (let t = +p.aos; t <= +p.los; t += 10e3) {
    const e = Math.min(elev(p.sat, t, a), elev(p.sat, t, b));
    if (e >= min) { ini ??= t; fin = t; if (e > mejor) { mejor = e; tMejor = t; } }
  }
  return ini === null || fin - ini < 20e3 ? null : { ini: new Date(ini), fin: new Date(fin), mejor, tMejor: new Date(tMejor) };
}
