/* Pantalla de seguimiento: acimut, elevación y Doppler en grande, y apuntado con los sensores del móvil. */
import { $, esc, cuenta, hora, dia, num, rumboTxt, aviso, DEG, RAD } from "./util.js";
import { S, satsGrupo, ico, satSel } from "./estado.js";
import { estado, velRadial, doppler, pasesDe, trazaPase, mirar, sol } from "./orbita.js";
import { polar } from "./cielo.js";

const dlg = $("#seg");
let sat = null, pase = null, traza = null, tx = 0, pos = .5, bloqueo = null, apuntando = false, brujula = null, ultimaAlta = false, alElegir = () => {}, pita = () => {};
export const configura = o => { alElegir = o.alElegir; pita = o.pita; };
export const abierto = () => dlg.open;

const mhz = (f, d = 4) => num(f, d);
const medio = (r, k) => Array.isArray(r) ? r[0] + (r[1] - r[0]) * k : r;
/* Subida y bajada nominales en el punto elegido de la banda. */
export function nominal(t, k = .5) { return { dl: t.dl != null ? medio(t.dl, k) : null, ul: t.ul != null ? medio(t.ul, t.inv ? 1 - k : k) : null }; }

export async function abre(id) {
  sat = S.sats.find(s => s.id === id) || satSel(); if (!sat) return;
  pase = traza = null; tx = 0; pos = .5; apuntando = false; ultimaAlta = false;
  pinta(); if (!dlg.open) dlg.showModal();
  try { bloqueo = await navigator.wakeLock?.request("screen"); } catch (e) { /* el navegador no lo permite */ }
  buscaPase();
}
async function buscaPase() {
  const s = sat, l = await pasesDe([s], S.obs, Date.now(), 72, () => sat === s); if (!l || sat !== s) return;
  pase = l.find(p => +p.los > Date.now()) || { nada: true }; traza = pase.nada ? null : trazaPase(pase, S.obs); tic();
}
dlg.addEventListener("close", () => { bloqueo?.release?.(); bloqueo = null; paraBrujula(); sat = null; });
document.addEventListener("visibilitychange", async () => { if (!document.hidden && dlg.open) try { bloqueo = await navigator.wakeLock?.request("screen"); } catch (e) { /* sin bloqueo */ } });

function pinta() {
  const trs = sat.ficha?.tr || [], lista = satsGrupo(); if (!lista.includes(sat)) lista.unshift(sat);
  const t = trs[tx], banda = t && Array.isArray(t.dl);
  dlg.innerHTML = `<div class="seg">
    <div class="barra"><select id="sg-sat" aria-label="Satélite">${lista.map(s => `<option value="${s.id}"${s === sat ? " selected" : ""}>${esc(s.nombre)}</option>`).join("")}</select>
      <button class="btn hueco" type="button" id="sg-dia" aria-label="Colores para pleno sol" aria-pressed="${dlg.classList.contains("dia")}">${ico("sol")}</button>
      <button class="btn hueco" type="button" id="sg-x" aria-label="Cerrar seguimiento">${ico("cerrar")}</button></div>
    <div class="fase"><span id="sg-fase">Buscando el próximo pase…</span><b id="sg-cta">--:--</b></div>
    <div class="izq"><div id="sg-cielo"></div></div>
    <div class="apunta"><div><b id="sg-az">–</b><span id="sg-azt">Acimut</span></div><div><b id="sg-el">–</b><span id="sg-elt">Elevación</span></div></div>
    <div>
      ${trs.length > 1 ? `<label class="nota">Transmisor<select id="sg-tx">${trs.map((x, i) => `<option value="${i}"${i === tx ? " selected" : ""}>${esc(x.nombre)}</option>`).join("")}</select></label>` : ""}
      <dl class="dopp" id="sg-dopp"></dl>
      ${banda ? `<label class="nota">Tu sitio en la banda de bajada<input type="range" id="sg-pos" min="0" max="1" step="0.005" value="${pos}"></label>` : ""}
      <div class="acciones"><button class="btn" type="button" id="sg-apunta" aria-pressed="false">${ico("antena")}Apuntar con el móvil</button></div>
      <p class="nota" id="sg-nota">${t?.tono ? `Subida con CTCSS de ${num(t.tono, 1)} Hz. ` : ""}${esc(t?.modo || "")}</p>
    </div></div>`;
  $("#sg-x").onclick = () => dlg.close();
  $("#sg-dia").onclick = e => { const on = dlg.classList.toggle("dia"); e.currentTarget.setAttribute("aria-pressed", on); };
  $("#sg-sat").onchange = e => { sat = S.sats.find(s => s.id === +e.target.value); alElegir(sat.id); pase = traza = null; tx = 0; ultimaAlta = false; pinta(); buscaPase(); };
  if ($("#sg-tx")) $("#sg-tx").onchange = e => { tx = +e.target.value; pinta(); };
  if ($("#sg-pos")) $("#sg-pos").oninput = e => { pos = +e.target.value; tic(); };
  $("#sg-apunta").onclick = () => apuntando ? (paraBrujula(), pinta()) : empiezaBrujula();
  if (apuntando) { $("#sg-apunta").setAttribute("aria-pressed", "true"); $("#sg-apunta").lastChild.textContent = "Dejar de apuntar"; }
  tic();
}

/* Se llama una vez por segundo. Usa siempre la hora real, nunca la simulada. */
export function tic() {
  if (!sat || !dlg.open && !dlg.innerHTML) return;
  const ya = new Date(), n = estado(sat, ya, S.obs), f = estado(sat, new Date(+ya + 5000), S.obs); if (!n || !f) return;
  const alta = n.el > 0, flecha = (a, b, m, mas, menos) => Math.abs(b - a) < m ? "" : b > a ? mas : menos;
  if (alta && !ultimaAlta && pase) pita(); ultimaAlta = alta;
  if (pase && !pase.nada && +pase.los < +ya) { pase = traza = null; buscaPase(); }
  const fase = $("#sg-fase"), cta = $("#sg-cta"); fase.parentElement.classList.toggle("arriba", alta);
  if (pase?.nada) { fase.textContent = alta ? "Siempre sobre el horizonte" : "Sin pases en 3 días desde tu estación"; cta.textContent = ""; }
  else if (pase) {
    const abiertoP = pase.abierto && alta; fase.textContent = abiertoP ? "Siempre sobre el horizonte" : alta ? `Se pone a las ${hora(pase.los)} · máx. ${pase.max.toFixed(0)}°` : `Sale ${dia(pase.aos)} a las ${hora(pase.aos)} por el ${rumboTxt(pase.azA)} · máx. ${pase.max.toFixed(0)}°`;
    cta.textContent = abiertoP ? "" : cuenta((alta ? pase.los : pase.aos) - ya);
  }
  const mirando = alta || !pase || pase.nada ? n : { az: pase.azA, el: 0 };
  $("#sg-az").textContent = mirando.az.toFixed(0).padStart(3, "0") + "°"; $("#sg-el").textContent = alta ? n.el.toFixed(0) + "°" : n.el.toFixed(0) + "°";
  const giro = ((f.az - n.az + 540) % 360) - 180;
  $("#sg-azt").textContent = alta ? `Acimut, ${rumboTxt(n.az)}${flecha(0, giro, .05, " ▶", " ◀")}` : `Acimut de salida, ${rumboTxt(mirando.az)}`;
  $("#sg-elt").textContent = alta ? `Elevación${flecha(n.el, f.el, .02, " ▲", " ▼")}` : "Elevación, bajo el horizonte";

  const t = sat.ficha?.tr?.[tx], d = $("#sg-dopp");
  if (t) {
    const vr = alta ? velRadial(sat, ya, S.obs) : 0, q = nominal(t, pos);
    const fila = (e, base, sube) => { if (base == null) return ""; const c = doppler(base, vr, sube), k = (c - base) * 1000; return `<dt>${e}</dt><dd>${mhz(c)}<small>${alta ? `${k > -.05 ? "+" : "−"}${num(Math.abs(k), 1)} kHz sobre ${mhz(base, 3)}` : "sin corregir: aún no ha salido"}</small></dd>`; };
    d.innerHTML = fila("Recibe en", q.dl, false) + fila("Transmite en", q.ul, true);
  } else d.innerHTML = "<dt>Sin frecuencias en la ficha</dt><dd></dd>";

  if (apuntando) return;
  $("#sg-cielo").innerHTML = polar({
    titulo: "Trayectoria del pase de " + sat.nombre, trazas: traza ? [{ pts: traza }] : [], sol: mirar(sol(ya), S.obs),
    marcas: traza ? [{ ...traza[0], etq: hora(pase.aos) }, { ...traza[traza.length - 1], etq: hora(pase.los) }] : [], puntos: alta ? [{ az: n.az, el: n.el, clase: "sel" }] : []
  });
}

/* ---------- Apuntar con el móvil ----------
   Se usa el eje de la cámara trasera: el móvil va paralelo al boom de la antena, con la pantalla hacia el operador. */
let ajuste = null;
export function ejeCamara(alfa, beta, gamma) {
  const a = alfa * RAD, b = beta * RAD, g = gamma * RAD;
  const e = -(Math.cos(a) * Math.sin(g) + Math.sin(a) * Math.sin(b) * Math.cos(g)), n = -(Math.sin(a) * Math.sin(g) - Math.cos(a) * Math.sin(b) * Math.cos(g)), u = -Math.cos(b) * Math.cos(g);
  return { az: (Math.atan2(e, n) * DEG + 360) % 360, el: Math.asin(Math.max(-1, Math.min(1, u))) * DEG };
}
function alGirar(ev) {
  if (ev.beta == null) return;
  let alfa = ev.alpha;
  if (ev.webkitCompassHeading != null) { /* iPhone: alpha no mira al norte; se calibra mientras el móvil está bajo, que es cuando su brújula es fiable */
    const dif = ((360 - ev.webkitCompassHeading - ev.alpha) % 360 + 360) % 360;
    if (ajuste === null || (Math.abs(ev.beta) < 55 && Math.abs(ev.gamma) < 40)) ajuste = dif; alfa = ev.alpha + ajuste;
  } else if (ev.type === "deviceorientation" && !ev.absolute) return;
  brujula = ejeCamara(alfa, ev.beta, ev.gamma); mira();
}
async function empiezaBrujula() {
  const D = window.DeviceOrientationEvent;
  if (!D) return aviso("Este dispositivo no tiene sensores de orientación.", "mal");
  try { if (D.requestPermission && await D.requestPermission() !== "granted") return aviso("Hace falta permiso para usar los sensores.", "mal"); } catch (e) { return aviso("No se pudo activar la brújula.", "mal"); }
  apuntando = true; ajuste = null; brujula = null; pinta();
  $("#sg-cielo").innerHTML = `<div class="mira"><i hidden></i><span class="centro"></span></div><p class="ordena" id="sg-orden">Mueve el móvil para calibrar…</p>`;
  $("#sg-nota").textContent = "Mira por la cámara trasera, con el móvil paralelo a la antena. La brújula puede desviarse 10° o más cerca de metal.";
  addEventListener("deviceorientationabsolute", alGirar); addEventListener("deviceorientation", alGirar);
  setTimeout(() => { if (apuntando && !brujula) { paraBrujula(); pinta(); aviso("No llegan datos de la brújula. Prueba desde el móvil.", "mal"); } }, 4000);
}
function paraBrujula() { apuntando = false; removeEventListener("deviceorientationabsolute", alGirar); removeEventListener("deviceorientation", alGirar); }
function mira() {
  if (!apuntando || !sat || !brujula) return;
  const n = estado(sat, new Date(), S.obs), o = n.el > 0 || !pase || pase.nada ? n : { az: pase.azA, el: 0 };
  const da = ((o.az - brujula.az + 540) % 360) - 180, de = o.el - brujula.el, err = Math.hypot(da * Math.cos(o.el * RAD), de), ok = err < 8;
  const p = $(".mira", dlg), i = p?.firstElementChild; if (!i) return;
  const k = Math.min(1, 45 / Math.max(45, Math.hypot(da, de))); i.hidden = false; i.style.transform = `translate(${da * k / 45 * p.clientWidth * .45}px,${-de * k / 45 * p.clientWidth * .45}px)`;
  p.classList.toggle("ok", ok);
  $("#sg-orden").textContent = ok ? (n.el > 0 ? "En la mira" : "Aquí saldrá") : [Math.abs(da) > 6 ? `${Math.abs(da).toFixed(0)}° a la ${da > 0 ? "derecha" : "izquierda"}` : "", Math.abs(de) > 6 ? `${Math.abs(de).toFixed(0)}° ${de > 0 ? "arriba" : "abajo"}` : ""].filter(Boolean).join(", ");
}
