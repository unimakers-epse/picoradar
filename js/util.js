/* Utilidades compartidas: formato, locator, almacenamiento y CSV. */
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const RAD = Math.PI / 180, DEG = 180 / Math.PI, RE = 6378.137, C = 299792.458;

export const memoria = {
  get(k) { try { return JSON.parse(localStorage.getItem("picoradar." + k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem("picoradar." + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  quitar(k) { try { localStorage.removeItem("picoradar." + k); } catch (e) { /* sin almacenamiento */ } }
};

export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const pad = n => String(n).padStart(2, "0");
export const num = (n, d = 0) => Number(n).toLocaleString("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: "always" });
export const hmsUTC = d => pad(d.getUTCHours()) + ":" + pad(d.getUTCMinutes()) + ":" + pad(d.getUTCSeconds());
export const hora = (d, seg) => d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit", ...(seg ? { second: "2-digit" } : {}) });
export function dia(d) {
  const hoy = new Date(), man = new Date(); man.setDate(hoy.getDate() + 1);
  if (d.toDateString() === hoy.toDateString()) return "hoy";
  if (d.toDateString() === man.toDateString()) return "mañana";
  return d.toLocaleDateString("es-ES", { weekday: "short", day: "numeric" });
}
export function hace(ms) {
  const m = Math.round(ms / 60000);
  if (m < 1) return "ahora mismo";
  if (m < 60) return `hace ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 48) return `hace ${h} h`;
  return `hace ${Math.round(h / 24)} días`;
}
export function dentroDe(ms) {
  const m = Math.round(ms / 60000);
  if (m < 1) return "ya";
  if (m < 60) return `en ${m} min`;
  return `en ${Math.floor(m / 60)} h ${pad(m % 60)} min`;
}
export function cuenta(ms) {
  const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600);
  return (h ? h + ":" : "") + pad(Math.floor(s / 60) % 60) + ":" + pad(s % 60);
}

export const latTxt = v => num(Math.abs(v), 2) + "° " + (v >= 0 ? "N" : "S");
export const lonTxt = v => num(Math.abs(v), 2) + "° " + (v >= 0 ? "E" : "O");
const ROSA = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSO", "SO", "OSO", "O", "ONO", "NO", "NNO"];
export const rumboTxt = az => ROSA[Math.round((((az % 360) + 360) % 360) / 22.5) % 16];
export const normLon = l => ((l + 540) % 360 + 360) % 360 - 180;

export function locator(lat, lon) {
  lon = Math.min(359.9999, Math.max(0, lon + 180)); lat = Math.min(179.9999, Math.max(0, lat + 90));
  const A = i => String.fromCharCode(65 + i), a = i => String.fromCharCode(97 + i);
  return A(Math.floor(lon / 20)) + A(Math.floor(lat / 10)) + Math.floor((lon % 20) / 2) + Math.floor(lat % 10)
    + a(Math.floor((lon % 2) * 12)) + a(Math.floor((lat % 1) * 24));
}
export function deLocator(s) {
  s = s.trim().toUpperCase();
  if (!/^[A-R]{2}\d{2}([A-X]{2})?$/.test(s)) return null;
  const c = i => s.charCodeAt(i) - 65;
  let lon = c(0) * 20 - 180 + (+s[2]) * 2, lat = c(1) * 10 - 90 + (+s[3]);
  if (s.length === 6) { lon += c(4) / 12 + 1 / 24; lat += c(5) / 24 + 1 / 48; } else { lon += 1; lat += .5; }
  return { lat, lon };
}
/* Acepta locator de 4 o 6 caracteres, o «lat, lon» en grados. */
export function leerPosicion(txt) {
  const g = deLocator(txt);
  if (g) { const t = txt.trim(); return { ...g, nombre: t.slice(0, 4).toUpperCase() + t.slice(4).toLowerCase() }; }
  const m = txt.trim().match(/^(-?\d+(?:\.\d+)?)\s*[,; ]\s*(-?\d+(?:\.\d+)?)$/);
  if (m && Math.abs(+m[1]) <= 90 && Math.abs(+m[2]) <= 180) return { lat: +m[1], lon: +m[2], nombre: locator(+m[1], +m[2]) };
  return null;
}

export function distGrados(la1, lo1, la2, lo2) {
  const a = la1 * RAD, b = la2 * RAD, dl = (lo2 - lo1) * RAD;
  return Math.acos(Math.min(1, Math.max(-1, Math.sin(a) * Math.sin(b) + Math.cos(a) * Math.cos(b) * Math.cos(dl)))) * DEG;
}
export const distKm = (la1, lo1, la2, lo2) => distGrados(la1, lo1, la2, lo2) * 111.195;
export function rumbo(la1, lo1, la2, lo2) {
  const a = la1 * RAD, b = la2 * RAD, dl = (lo2 - lo1) * RAD;
  return (Math.atan2(Math.sin(dl) * Math.cos(b), Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(dl)) * DEG + 360) % 360;
}
/* Punto a «km» de distancia siguiendo un rumbo inicial. */
export function avanza(lat, lon, rumboG, km) {
  const d = km / 6371, a = lat * RAD, t = rumboG * RAD;
  const b = Math.asin(Math.sin(a) * Math.cos(d) + Math.cos(a) * Math.sin(d) * Math.cos(t));
  const l = lon * RAD + Math.atan2(Math.sin(t) * Math.sin(d) * Math.cos(a), Math.cos(d) - Math.sin(a) * Math.sin(b));
  return { lat: b * DEG, lon: normLon(l * DEG) };
}

export function leerCSV(txt) {
  const filas = txt.trim().split(/\r?\n/), cab = filas.shift().split(",").map(s => s.trim());
  return filas.map(f => {
    const v = f.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map(x => x.replace(/,$/, "").replace(/^"|"$/g, "").replace(/""/g, '"').trim());
    return Object.fromEntries(cab.map((c, i) => [c, v[i] ?? ""]));
  });
}

let avisoT;
export function aviso(txt, tipo = "") {
  const el = $("#aviso"); el.textContent = txt; el.className = "on " + tipo;
  clearTimeout(avisoT); avisoT = setTimeout(() => { el.className = ""; }, 6000);
}
