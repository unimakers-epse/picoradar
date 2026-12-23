/* Estado compartido y piezas pequeñas de interfaz. */
import { memoria } from "./util.js";

const obsV1 = memoria.get("obs");
export const S = {
  obs: { lat: 40.4168, lon: -3.7038, alt: 650, nombre: "IN80dk", defecto: true, ...(obsV1 ? { ...obsV1, nombre: obsV1.nombre || obsV1.label || "", defecto: false } : {}) },
  corr: null, dt: 0, sats: [], hist: {}, act: [],
  sel: memoria.get("sel") || 25544, globo: null, deriva: null, sigue: false,
  grupo: memoria.get("grupo") || "principales", favs: new Set(memoria.get("favs") || []),
  alarmas: memoria.get("alarmas") || [], avisos: { min: 5, sonido: true, ...(memoria.get("avisos") || {}) },
  capas: { globos: true, sats: true, huella: true, gris: true, nombres: true, fronteras: true, rejilla: true, ...(memoria.get("capas") || {}) }
};
export const reloj = () => new Date(Date.now() + S.dt);

export const GRUPOS = { principales: "Principales", favoritos: "Favoritos", fm: "FM", lin: "Lineales", dig: "Digitales", todos: "Todos" };
export function enGrupo(s, g = S.grupo) {
  const t = s.ficha?.tipo;
  if (g === "todos") return true;
  if (g === "favoritos") return S.favs.has(s.id);
  if (g === "principales") return S.favs.has(s.id) || (!!t && !s.ficha.auto && t !== "tlm" && !/^TEVEL/.test(s.nombre));
  return t === g;
}
export const satsGrupo = () => S.sats.filter(s => enGrupo(s));
export const satSel = () => S.sats.find(s => s.id === S.sel) || null;

/* Avisos recibidos en AMSAT en 24 h: cuántos lo oyeron y cuántos no. */
export function actividad(s) {
  const f = s.ficha, nombres = [s.nombre, ...(f?.amsat || [])].map(n => n.toUpperCase());
  const va = S.act.filter(a => { const n = a.n.toUpperCase(); return nombres.some(x => n.startsWith(x) && !/^[0-9A-Z]/.test(n.slice(x.length))); });
  if (!va.length) return null;
  const suma = r => va.filter(a => r.test(a.r)).reduce((t, a) => t + a.c, 0);
  const si = suma(/^(heard|crew)/i), tlm = suma(/^telemetry/i), no = suma(/^not/i);
  const modos = {}; for (const a of va) { const m = a.n.match(/\[(.+)\]/)?.[1] || "", o = modos[m] ??= { si: 0, tlm: 0, no: 0 }; o[/^(heard|crew)/i.test(a.r) ? "si" : /^tele/i.test(a.r) ? "tlm" : "no"] += a.c; }
  return { si, tlm, no, modos, txt: si ? `oído hoy (${si})` : tlm ? `solo telemetría hoy (${tlm})` : `sin oírse hoy (${no})`, ok: si > 0 };
}

const TRAZOS = {
  mas: "M9 3v12M3 9h12", menos: "M3 9h12", yo: "M9 1v3M9 14v3M1 9h3M14 9h3M9 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z",
  mundo: "M9 1.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15ZM1.5 9h15M9 1.5c-4 4-4 11 0 15M9 1.5c4 4 4 11 0 15",
  capas: "m9 2 7 4-7 4-7-4ZM2 9.5l7 4 7-4M2 13l7 4 7-4", grande: "M11 2h5v5M7 16H2v-5M16 2l-6 6M2 16l6-6",
  estrella: "m9 1.8 2.2 4.6 5 .7-3.6 3.5.9 5L9 13.200l-4.500 2.400.9-5L1.800 7.100l5-.7Z", campana: "M4 12.500V8a5 5 0 0 1 10 0v4.500l1.500 1.500h-13ZM7.500 16.500h3",
  antena: "M3 3a8.500 8.500 0 0 0 12 12ZM9 9l4-4M12.500 2.500a3 3 0 0 1 3 3M6 14l-1.500 3h7", aviso: "M9 2 1.500 15.500h15ZM9 7v4M9 13.300v.2", cerrar: "m4 4 10 10M14 4 4 14",
  sol: "M9 5.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7ZM9 1v1.500M9 15.500V17M1 9h1.500M15.500 9H17M3.300 3.300l1 1M13.700 13.700l1 1M3.300 14.700l1-1M13.700 4.300l1-1"
};
export const ico = n => `<svg class="i" viewBox="0 0 18 18" aria-hidden="true"><path d="${TRAZOS[n]}"/></svg>`;
