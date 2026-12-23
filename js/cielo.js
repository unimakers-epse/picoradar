/* Diagrama polar del cielo: norte arriba, este a la derecha, vertical en el centro. */
import { RAD, esc } from "./util.js";

const R = 134, C0 = 160;
export const xyPolar = (az, el) => { const r = R * (90 - Math.max(0, el)) / 90; return [C0 + r * Math.sin(az * RAD), C0 - r * Math.cos(az * RAD)]; };
const d = pts => pts.map((p, i) => (i ? "L" : "M") + xyPolar(p.az, p.el).map(v => v.toFixed(1)).join(" ")).join("");

/* trazas: [{pts, clase, id}], puntos: [{az, el, etq, clase, id}], marcas: [{az, el, etq}] */
export function polar({ trazas = [], puntos = [], marcas = [], sol, luna, titulo = "Vista del cielo" }) {
  let s = `<svg class="polar" viewBox="0 0 320 320" role="img" aria-label="${esc(titulo)}"><circle class="suelo" cx="160" cy="160" r="${R}"/>`;
  for (const e of [30, 60]) s += `<circle class="aro" cx="160" cy="160" r="${R * (90 - e) / 90}"/><text class="halo" x="163" y="${160 - R * (90 - e) / 90 + 12}">${e}°</text>`;
  s += `<path class="aro" d="M160 ${C0 - R}V${C0 + R}M${C0 - R} 160H${C0 + R}"/>`;
  for (const [t, x, y] of [["N", 160, 18], ["E", 308, 165], ["S", 160, 312], ["O", 12, 165]]) s += `<text class="card" x="${x}" y="${y}" text-anchor="middle">${t}</text>`;
  const astro = (a, c, n) => { if (!a || a.el < -1) return ""; const [x, y] = xyPolar(a.az, a.el); return `<circle class="${c}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6"/><text class="halo" x="${(x + 9).toFixed(1)}" y="${(y + 4).toFixed(1)}">${n}</text>`; };
  s += astro(sol, "sol", "Sol") + astro(luna, "luna", "Luna");
  for (const t of trazas) if (t.pts.length > 1) s += `<path class="traza ${t.clase || ""}" d="${d(t.pts)}"/>`;
  for (const m of marcas) { const [x, y] = xyPolar(m.az, m.el), izq = x > 215; s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3" fill="var(--sat)"/><text class="halo" x="${(x + (izq ? -7 : 7)).toFixed(1)}" y="${(y + (y > 160 ? -6 : 13)).toFixed(1)}" text-anchor="${izq ? "end" : "start"}">${esc(m.etq)}</text>`; }
  for (const p of puntos) {
    const [x, y] = xyPolar(p.az, p.el), izq = x > 225;
    s += `<g${p.id != null ? ` data-id="${p.id}"` : ""}><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="16" fill="transparent"/><circle class="yo ${p.clase || ""}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${p.clase ? 7 : 5.5}"/>${p.etq ? `<text class="halo" style="fill:var(--ink)" x="${(x + (izq ? -10 : 10)).toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="${izq ? "end" : "start"}">${esc(p.etq)}</text>` : ""}</g>`;
  }
  return s + "</svg>";
}
