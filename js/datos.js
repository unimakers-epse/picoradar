/* Descargas en directo, con copia en el navegador para cuando no hay cobertura. */
import { memoria, leerCSV, distKm, rumbo, avanza, deLocator } from "./util.js";
import { leerTLE } from "./orbita.js";

const MIN = 60e3, H = 3600e3;
const API = {
  gp: g => `https://celestrak.org/NORAD/elements/gp.php?${g}&FORMAT=csv`,
  globosHist: "https://api.v2.sondehub.org/amateur/telemetry?duration=1d",
  globosUltimo: "https://api.v2.sondehub.org/amateur?last=10800",
  globo: id => `https://api.v2.sondehub.org/amateur/telemetry/${encodeURIComponent(id)}?last=259200`,
  amsat: "https://status.amsat.org/api/v1/summary.php?hours=24",
  wspr: "https://db1.wspr.live/?query=",
  viento: "https://api.open-meteo.com/v1/forecast"
};

/* estado: "cargando" | "vivo" | "copia" | "error" */
export const fuentes = {
  globos: { nombre: "Globos", de: "SondeHub Amateur", estado: "cargando", t: 0 },
  orbitas: { nombre: "Órbitas", de: "CelesTrak", estado: "cargando", t: 0 },
  actividad: { nombre: "Actividad", de: "AMSAT", estado: "cargando", t: 0 }
};
let alCambiar = () => {};
export const siCambia = f => { alCambiar = f; };
const marca = (k, estado, t, error = "") => { Object.assign(fuentes[k], { estado, error }, t ? { t } : {}); alCambiar(k); };

async function pide(url, tipo = "json", ms = 25000) {
  const r = await fetch(url, { signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error("respuesta " + r.status);
  return r[tipo]();
}
const motivo = e => !navigator.onLine ? "sin conexión" : e.name === "TimeoutError" ? "tarda demasiado" : e.message.startsWith("respuesta") ? e.message : "no responde";

/* ---------- Órbitas ---------- */
/* Con uso de aficionado pero fuera del grupo de CelesTrak: CSS, RS95S, JAMX01, SO-131 y SO-132. Se piden uno a uno, una vez al día. */
const EXTRAS = [48274, 67291, 100470, 101101, 101102];
async function extras() {
  const c = memoria.get("gpx"); if (c && Date.now() - c.t < 24 * H) return c.sats;
  const sats = [];
  for (const id of EXTRAS) try { sats.push(...leerElementos(await pide(API.gp("CATNR=" + id), "text")).sats); }
  catch (e) { if (e.message !== "respuesta 404") return c ? c.sats : sats; /* 404: ya no hay datos de ese satélite */ }
  if (sats.length) memoria.set("gpx", { t: Date.now(), sats });
  return sats;
}
const CAMPOS = ["OBJECT_NAME", "NORAD_CAT_ID", "EPOCH", "MEAN_MOTION", "ECCENTRICITY", "INCLINATION", "RA_OF_ASC_NODE", "ARG_OF_PERICENTER", "MEAN_ANOMALY", "BSTAR", "MEAN_MOTION_DOT", "MEAN_MOTION_DDOT"];
const limpia = o => Object.fromEntries(CAMPOS.map(c => [c, o[c]]));

/* Entiende CSV o JSON de CelesTrak (formato OMM) y TLE clásicos. */
export function leerElementos(txt) {
  const t = txt.trim();
  if (t[0] === "[" || t[0] === "{") { const j = [].concat(JSON.parse(t)).filter(o => o.MEAN_MOTION); return { sats: j.map(limpia), malos: [] }; }
  if (/^OBJECT_NAME,/.test(t)) return { sats: leerCSV(t).filter(o => o.MEAN_MOTION).map(limpia), malos: [] };
  return leerTLE(t);
}
export async function cargaOrbitas(forzar) {
  const c = memoria.get("gp"), edad = c ? Date.now() - c.t : Infinity;
  /* CelesTrak publica cada 2 h y bloquea a quien insiste: nunca se pide más a menudo, ni se reintenta enseguida tras un fallo. */
  if (c && edad < (forzar ? 2 : 6) * H) { marca("orbitas", "vivo", c.t); return c.sats; }
  const fallo = memoria.get("gpFallo");
  if (!fallo || Date.now() - fallo > H) try {
    const sats = leerElementos(await pide(API.gp("GROUP=amateur"), "text")).sats;
    if (sats.length < 5) throw new Error("respuesta vacía");
    sats.push(...await extras());
    memoria.set("gp", { t: Date.now(), sats }); memoria.quitar("gpFallo"); marca("orbitas", "vivo", Date.now()); return sats;
  } catch (e) { if (navigator.onLine) memoria.set("gpFallo", Date.now()); marca("orbitas", c ? "copia" : "error", c?.t, motivo(e)); }
  else marca("orbitas", c ? "copia" : "error", c?.t, "CelesTrak no respondió; se reintenta en una hora");
  if (c) return c.sats;
  /* Último recurso: la copia que viene con la web, que se queda antigua. */
  try { const l = leerElementos(await pide("datos/orbitas.csv", "text")).sats; marca("orbitas", "copia", 0, fuentes.orbitas.error); return l; } catch (e) { return []; }
}

/* ---------- Globos ---------- */
const reg = r => {
  const t = Date.parse(r.datetime || r.time_received), lat = +r.lat, lon = +r.lon;
  if (!t || !isFinite(lat) || !isFinite(lon) || r.lat == null || (lat === 0 && lon === 0) || Math.abs(lat) > 90 || t > Date.now() + H) return null;
  return { t, lat, lon, alt: +r.alt || 0, com: r.comment || "", sw: r.software_name || r.uploader_callsign || "", mod: r.modulation || "", bat: r.batt, temp: r.temp, sats: r.sats, rec: r.uploader_callsign || "", tracker: r.type || "", vh: +r.vel_h > 0 ? r.vel_h * 3.6 : null };
};
export function leerGlobos(j) {
  const h = {};
  for (const [id, v] of Object.entries(j)) {
    if (!v || typeof v !== "object") continue;
    const rs = ("lat" in v ? [v] : Object.values(v)).map(r => r && reg(r)).filter(Boolean).sort((a, b) => a.t - b.t);
    if (rs.length) h[id] = rs;
  }
  return h;
}
/* Une los puntos nuevos al historial, sin repetir y con un máximo de 3 días. */
export function une(hist, nuevo) {
  for (const [id, rs] of Object.entries(nuevo)) {
    const m = new Map((hist[id] || []).map(r => [r.t, r])); for (const r of rs) m.set(r.t, r);
    hist[id] = [...m.values()].sort((a, b) => a.t - b.t).filter(r => Date.now() - r.t < 72 * H);
    if (!hist[id].length) delete hist[id];
  }
  return hist;
}
let conHist = false;
export async function cargaGlobos(hist) {
  try {
    const j = await pide(conHist ? API.globosUltimo : API.globosHist);
    const n = leerGlobos(j); if (!conHist && !Object.keys(n).length) throw new Error("respuesta vacía");
    conHist = true; une(hist, n); marca("globos", "vivo", Date.now());
    memoria.set("globos", { t: Date.now(), h: Object.fromEntries(Object.entries(hist).map(([k, v]) => [k, v.slice(-1)])) });
  } catch (e) {
    const c = memoria.get("globos");
    if (!Object.keys(hist).length && c) une(hist, c.h);
    marca("globos", c || conHist ? "copia" : "error", fuentes.globos.t || c?.t, motivo(e));
  }
}
export async function historialGlobo(id) {
  const j = await pide(API.globo(id)), rs = (Array.isArray(j) ? j : Object.values(j)).map(r => r && reg(r)).filter(Boolean).sort((a, b) => a.t - b.t);
  const out = []; for (const r of rs) if (!out.length || r.t - out[out.length - 1].t > MIN) out.push(r);
  return out;
}
export function tipoGlobo(b) {
  const s = (b.sw + " " + b.mod + " " + b.com).toLowerCase();
  if (/wspr|sp0lnd\.pl|mission control|twits|traquito|lu7aa|goltech/.test(s)) return "WSPR";
  if (/horus|4fsk/.test(s)) return "Horus";
  if (/lora/.test(s)) return "LoRa";
  return /aprs/.test(s) ? "APRS" : b.mod || "Otro";
}
/* Velocidad, rumbo y ascenso a partir de los últimos puntos. */
export function marcha(rs) {
  if (!rs || rs.length < 2) return null;
  const b = rs[rs.length - 1]; let a = null;
  for (let i = rs.length - 2; i >= 0; i--) { const dt = b.t - rs[i].t; if (dt > 6 * H) break; a = rs[i]; if (dt >= 40 * MIN) break; }
  if (!a || b.t - a.t < 3 * MIN) return null;
  const dt = (b.t - a.t) / 1000;
  return { vel: distKm(a.lat, a.lon, b.lat, b.lon) / dt * 3600, rumbo: rumbo(a.lat, a.lon, b.lat, b.lon), asc: (b.alt - a.alt) / dt };
}

/* ---------- Deriva con el viento previsto (Open-Meteo) ---------- */
const NIVELES = [[850, 1500], [700, 3000], [500, 5600], [400, 7200], [300, 9200], [250, 10400], [200, 11800], [150, 13500], [100, 16200], [70, 18500], [50, 20600], [30, 23900]];
export async function deriva(b, horas = 24, paso = 2, avance = () => {}) {
  let i = NIVELES.findIndex(n => n[1] >= b.alt); i = Math.min(NIVELES.length - 1, Math.max(1, i < 0 ? NIVELES.length - 1 : i));
  const nv = [NIVELES[i - 1][0], NIVELES[i][0]], vars = nv.flatMap(n => [`wind_speed_${n}hPa`, `wind_direction_${n}hPa`, `geopotential_height_${n}hPa`]).join(",");
  const viento = async (la, lo, t) => {
    const j = await pide(`${API.viento}?latitude=${la.toFixed(3)}&longitude=${lo.toFixed(3)}&hourly=${vars}&wind_speed_unit=ms&timeformat=unixtime&past_days=2&forecast_days=3`);
    const h = j.hourly, k = Math.min(h.time.length - 1, Math.max(0, Math.round((t / 1000 - h.time[0]) / 3600)));
    const uv = n => { const s = h[`wind_speed_${n}hPa`][k], d = h[`wind_direction_${n}hPa`][k] * Math.PI / 180; if (s == null) throw new Error("sin datos de viento"); return [-s * Math.sin(d), -s * Math.cos(d), h[`geopotential_height_${n}hPa`][k]]; };
    const [A, B] = nv.map(uv), f = Math.min(1, Math.max(0, (b.alt - A[2]) / (B[2] - A[2] || 1)));
    return [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f];
  };
  const pts = [{ t: b.t, lat: b.lat, lon: b.lon }], fin = Math.max(Date.now(), b.t) + horas * H; let p = pts[0], n = 0; const total = Math.ceil((fin - b.t) / (paso * H));
  while (p.t < fin) {
    const [u, w] = await viento(p.lat, p.lon, p.t + paso * H / 2), km = Math.hypot(u, w) * paso * 3.6;
    p = { t: p.t + paso * H, ...avanza(p.lat, p.lon, (Math.atan2(u, w) * 180 / Math.PI + 360) % 360, km), vel: Math.hypot(u, w) * 3.6 }; pts.push(p); avance(++n / total);
  }
  return pts;
}

/* ---------- Actividad comunicada a AMSAT en las últimas 24 h ---------- */
export async function cargaActividad() {
  const c = memoria.get("amsat");
  if (c && Date.now() - c.t < 15 * MIN) { marca("actividad", "vivo", c.t); return c.d; }
  try {
    const j = await pide(API.amsat), d = (j.data || j).map(x => ({ n: x.name, d: x.satellite_display_name || "", r: x.report, c: +x.report_count, t: x.latest_observation_time }));
    memoria.set("amsat", { t: Date.now(), d }); marca("actividad", "vivo", Date.now()); return d;
  } catch (e) { marca("actividad", c ? "copia" : "error", c?.t, motivo(e)); return c && Date.now() - c.t < 24 * H ? c.d : []; }
}

/* ---------- Transmisores de SatNOGS ----------
   Su API no admite peticiones desde otras webs, así que se usa una copia (herramientas/actualiza_reserva.py). */
let copiaTx = null;
export const cargaTx = () => copiaTx ??= pide("datos/satnogs.json").catch(() => { copiaTx = null; return { fecha: "", sats: {} }; });

/* ---------- WSPR: telemetría U4B / Traquito en 20 m ---------- */
const DBM = [0, 3, 7, 10, 13, 17, 20, 23, 27, 30, 33, 37, 40, 43, 47, 50, 53, 57, 60];
export function canal20m(c) {
  const r = c % 20;
  return { id1: "01Q"[Math.floor(c / 200)], id3: String(Math.floor(c / 20) % 10), min: (8 + 2 * (r % 5)) % 10, hz: [14097020, 14097060, 14097140, 14097180][Math.floor(r / 5)] };
}
export function decodificaU4B(call, loc, dbm) {
  if (!/^[01Q][0-9A-Z]\d[A-Z]{3}$/.test(call) || !/^[A-R]{2}\d{2}$/.test(loc) || !DBM.includes(+dbm)) return null;
  const n = c => c <= "9" ? +c : c.charCodeAt(0) - 55, l = c => c.charCodeAt(0) - 65;
  const v = ((n(call[1]) * 26 + l(call[3])) * 26 + l(call[4])) * 26 + l(call[5]), g = Math.floor(v / 1068);
  let w = (((l(loc[0]) * 18 + l(loc[1])) * 10 + +loc[2]) * 10 + +loc[3]) * 19 + DBM.indexOf(+dbm);
  const saca = m => { const x = w % m; w = Math.floor(w / m); return x; };
  const normal = saca(2), gps = saca(2), vel = saca(42) * 2, volt = 3 + ((saca(40) + 20) % 40) * .05, temp = saca(90) - 50;
  if (!normal || g >= 576) return null;
  return { sub: String.fromCharCode(97 + Math.floor(g / 24), 97 + g % 24), alt: v % 1068 * 20, gps: !!gps, vel: vel * 1.852, volt, temp };
}
export async function buscaWSPR(call, canal, dias) {
  call = call.trim().toUpperCase();
  if (!/^[A-Z0-9/]{3,10}$/.test(call)) throw new Error("Escribe un indicativo válido.");
  const conCanal = canal !== "" && canal != null; canal = +canal;
  if (conCanal && !(Number.isInteger(canal) && canal >= 0 && canal < 600)) throw new Error("El canal va de 0 a 599.");
  const sql = filtro => `SELECT toUnixTimestamp(time) AS t, tx_sign AS s, tx_loc AS l, power AS p, avg(frequency) AS f, count() AS n, max(distance) AS km FROM wspr.rx WHERE band = 14 AND time > now() - INTERVAL ${+dias} DAY AND ${filtro} GROUP BY t, s, l, p ORDER BY t LIMIT 5000 FORMAT JSON`;
  const q = async f => (await pide(API.wspr + encodeURIComponent(sql(f)), "json", 40000)).data.map(r => ({ t: +r.t * 1000, s: r.s, l: r.l, p: +r.p, f: +r.f, n: +r.n, km: +r.km }));
  const c = conCanal ? canal20m(canal) : null;
  const [normal, tele] = await Promise.all([q(`tx_sign = '${call}'${c ? ` AND toMinute(time) % 10 = ${c.min}` : ""}`), c ? q(`tx_sign LIKE '${c.id1}_${c.id3}___' AND toMinute(time) % 10 = ${(c.min + 2) % 10}`) : []]);
  const out = [];
  for (const r of normal) {
    if (!/^[A-R]{2}\d{2}/.test(r.l)) continue;
    const cand = tele.filter(x => x.t === r.t + 120e3 && Math.abs(x.f - r.f) <= 12).map(x => ({ x, d: decodificaU4B(x.s, x.l, x.p) })).filter(x => x.d).sort((a, b) => Math.abs(a.x.f - r.f) - Math.abs(b.x.f - r.f))[0];
    const loc = r.l.slice(0, 4) + (cand ? cand.d.sub : ""), pos = deLocator(loc);
    if (pos) out.push({ t: r.t, loc, lat: pos.lat, lon: pos.lon, alt: cand?.d.alt ?? null, vel: cand?.d.vel, volt: cand?.d.volt, temp: cand?.d.temp, n: r.n, km: r.km });
  }
  return out;
}
