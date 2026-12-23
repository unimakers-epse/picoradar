/* PicoRadar: arranque, paneles y reloj general. */
import { $, $$, esc, num, memoria, hmsUTC, hora, dia, hace, dentroDe, locator, leerPosicion, latTxt, lonTxt, rumbo, rumboTxt, distKm, aviso } from "./util.js";
import { S, reloj, GRUPOS, enGrupo, satsGrupo, satSel, actividad, ico } from "./estado.js";
import { estado, velRadial, doppler, sol, luna, mirar, alSol, crearSat, pasesDe, trazaPase, ventanaComun, clavePase } from "./orbita.js";
import { TIPOS, nombreCorto, fichaDe } from "./catalogo.js";
import { fuentes, siCambia, cargaOrbitas, cargaGlobos, cargaActividad, cargaTx, leerElementos } from "./datos.js";
import { crearMapa } from "./mapa.js";
import { polar } from "./cielo.js";
import * as Seg from "./seguimiento.js";
import * as Globos from "./globos.js";

/* ===================== Mapa ===================== */
let orbita = [], orbitaDe = "", trazasG = {};
const mapa = crearMapa($("#mapa"), {
  escena: () => ({
    ahora: reloj(), real: Date.now(), obs: S.obs, corr: S.corr, sats: S.sats.filter(s => s.now && (s.id === S.sel || enGrupo(s))), sat: satSel(), orbita,
    globos: Globos.lista(), trazas: trazasG, globo: S.globo ? { id: S.globo } : null, deriva: S.deriva && S.deriva.id === S.globo ? S.deriva.p : null, capas: S.capas
  }),
  alElegir: (tipo, id) => tipo === "sat" ? eligeSat(id, true) : eligeGlobo(id, true),
  alVacio: () => { if (S.globo) eligeGlobo(null); },
  alMover: () => { S.sigue = false; botonSigue(); }
});
function calculaOrbita() {
  const s = satSel(), t0 = +reloj(); if (!s) { orbita = []; return; }
  const clave = s.id + "|" + Math.floor(t0 / 60e3) + "|" + +s.epoca; if (clave === orbitaDe) return; orbitaDe = clave;
  const T = 2 * Math.PI / s.rec.no, fin = Math.min(T * 1.02, 720), paso = Math.max(.5, T / 240); orbita = [];
  for (let m = -Math.min(12, T / 8); m <= fin; m += paso) { const e = estado(s, new Date(t0 + m * 60e3)); if (e) orbita.push({ t: t0 + m * 60e3, lat: e.lat, lon: e.lon, alt: e.alt }); }
  const cada = T > 300 ? 120 : 20;
  for (let m = cada; m < fin - 5 && T < 1200; m += cada) { const p = orbita.find(p => p.t >= t0 + m * 60e3); if (p) p.marca = "+" + (m >= 120 ? m / 60 + " h" : m + " min"); }
}

/* ===================== Navegación ===================== */
let pestana = "";
function abrePestana(p, guardar = true) {
  pestana = p;
  $$(".tabs button").forEach(b => { const on = b.dataset.p === p; b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; });
  $$(".pane").forEach(x => x.classList.toggle("on", x.id === "p-" + p)); document.body.classList.remove("grande"); $("#m-grande").setAttribute("aria-pressed", false);
  $("#cuerpo").scrollTop = 0;
  if (guardar) { memoria.set("tab", p); marcaURL(); }
  pintaPestana();
}
function pintaPestana() {
  if (pestana === "globos") { Globos.pintaLista(); Globos.pintaFicha(); }
  if (pestana === "sats") { fichaSat(); listaSats(true); }
  if (pestana === "pases") { pidePases(); listaPases(); }
  if (pestana === "cielo") { pidePases(); pintaCielo(); }
  if (pestana === "ajustes") pintaAjustes();
}
const marcaURL = () => { try { history.replaceState(null, "", "#" + new URLSearchParams({ ver: pestana, ...(S.globo && !S.globo.startsWith("WSPR") ? { globo: S.globo } : { sat: S.sel }) })); } catch (e) { /* sin historial */ } };
$(".tabs").onclick = e => { const b = e.target.closest("button"); if (b) abrePestana(b.dataset.p); };
$(".tabs").onkeydown = e => { const l = $$(".tabs button"), i = l.indexOf(document.activeElement), d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d && i >= 0) { const b = l[(i + d + l.length) % l.length]; abrePestana(b.dataset.p); b.focus(); } };

function eligeSat(id, abrir) {
  if (id !== S.sel) { S.sigue = false; pedidoProx = ""; } S.sel = id; S.globo = null; memoria.set("sel", id); orbitaDe = ""; propaga(); calculaOrbita();
  if (abrir && pestana !== "cielo" && !document.body.classList.contains("grande")) abrePestana("sats"); else { marcaURL(); fichaSat(); }
  mapa.repinta();
}
function eligeGlobo(id, abrir) {
  S.globo = id; trazasG = Globos.trazas(); mapa.repinta();
  if (id && (abrir || pestana !== "globos") && !document.body.classList.contains("grande")) abrePestana("globos"); else if (pestana === "globos") { Globos.pintaLista(); Globos.pintaFicha(); }
  marcaURL();
}

/* ===================== Satélites ===================== */
function propaga() { const d = reloj(); for (const s of S.sats) if (s.id === S.sel || enGrupo(s) || (pestana === "sats" && $("#s-busca").value)) s.now = estado(s, d, S.obs); }

const f3 = v => Array.isArray(v) ? num(v[0], 3) + "–" + num(v[1], 3) : num(v, 3);
let fichaDeId = null, prox = null, pedidoProx = "", txs = { fecha: "", sats: {} };
const MODOS = { FM: "FM", Crew: "voz de la tripulación", SSTV: "SSTV", "U/v": "modo U/V", "V/u": "modo V/U", "V/a": "modo A", UHF_Digi: "digital UHF", VHF_Digi: "digital VHF", NB: "banda estrecha", WB: "banda ancha", "V/u_FM": "FM", "A/u_FM": "FM" };
function fichaSat() {
  const s = satSel(), caja = $("#s-ficha"); if (!s) { caja.innerHTML = `<p class="vacio">${S.sats.length ? "Elige un satélite de la lista." : "Descargando órbitas de CelesTrak…"}</p>`; fichaDeId = null; return; }
  fichaDeId = s.id; const f = s.ficha, a = actividad(s), trs = f?.tr || [], otros = f?.auto ? [] : txs.sats[s.id] || [];
  const tabla = t => `<table class="tx"><caption>${esc(t.nombre)}</caption><tbody>${t.ul != null ? `<tr><th scope="row">Subida</th><td>${f3(t.ul)}</td><td data-dop="${Array.isArray(t.ul) ? (t.ul[0] + t.ul[1]) / 2 : t.ul}" data-sube="1"></td></tr>` : ""}${t.dl != null ? `<tr><th scope="row">Bajada</th><td>${f3(t.dl)}</td><td data-dop="${Array.isArray(t.dl) ? (t.dl[0] + t.dl[1]) / 2 : t.dl}"></td></tr>` : ""}<tr><th scope="row">Modo</th><td colspan="2" style="text-align:left;color:inherit;font-weight:400">${esc(t.modo || "–")}${t.tono ? `, CTCSS ${num(t.tono, 1)} Hz` : ""}${t.inv ? ", inversor" : ""}</td></tr></tbody></table>`;
  caja.innerHTML = `<article class="ficha"><header><h2>${esc(s.nombre)}<small>${f ? TIPOS[f.tipo] : "Sin ficha"}${a ? `, <span class="et ${a.ok ? "ok" : ""}" style="margin:0;font-size:13px">${a.txt}</span>` : ""}</small></h2>
    <button type="button" id="sf-fav" aria-label="Favorito" aria-pressed="${S.favs.has(s.id)}">${ico("estrella")}</button></header>
    <div class="grandes"><div><b data-c="el"></b><span>elevación</span></div><div><b data-c="az"></b><span data-c="azt">acimut</span></div><div><b data-c="dist"></b><span>km de distancia</span></div></div>
    <dl class="datos"><dt>Próximo pase</dt><dd data-c="prox">Calculando…</dd><dt>Órbita</dt><dd data-c="orb"></dd><dt>Posición</dt><dd data-c="pos"></dd><dt>Elementos</dt><dd data-c="ep"></dd>${a ? `<dt>En AMSAT, 24 h</dt><dd>${Object.entries(a.modos).map(([m, o]) => `${m ? esc(MODOS[m] || m.replace(/_/g, " ")) + ": " : ""}${[o.si && `${o.si} lo ${o.si > 1 ? "han" : "ha"} oído`, o.tlm && `${o.tlm} solo telemetría`, o.no && `${o.no} no lo ${o.no > 1 ? "han" : "ha"} oído`].filter(Boolean).join(", ")}`).join("<br>")}</dd>` : ""}</dl>
    ${trs.map(tabla).join("")}
    ${f?.verificar ? `<p class="alerta">${ico("aviso")}<span>Frecuencias sin confirmar en la lista de AMSAT.</span></p>` : ""}${f?.auto ? `<p class="alerta">${ico("aviso")}<span>Frecuencias de SatNOGS DB (${txs.fecha}), sin confirmar en AMSAT.</span></p>` : ""}${!f ? `<p class="nota">No hay transmisores conocidos en bandas de aficionado. <a href="https://db.satnogs.org/satellite/${s.id}" target="_blank" rel="noopener">Buscar en SatNOGS</a></p>` : ""}${f?.nota ? `<p class="nota">${esc(f.nota)}</p>` : ""}
    <div class="acciones"><button class="btn" type="button" id="sf-seg">${ico("antena")}Seguir el pase</button><button class="btn hueco" type="button" id="sf-map" aria-pressed="${S.sigue}">Seguir en el mapa</button></div>
    ${otros.length ? `<details id="sf-tx"><summary>Todos sus transmisores en SatNOGS (${otros.length})</summary><div>${otros.map(tabla).join("")}<p class="nota">Copia del ${txs.fecha}. <a href="https://db.satnogs.org/satellite/${s.id}" target="_blank" rel="noopener">Ver la base de datos al día</a></p></div></details>` : ""}</article>`;
  $("#sf-fav").onclick = e => { S.favs.has(s.id) ? S.favs.delete(s.id) : S.favs.add(s.id); memoria.set("favs", [...S.favs]); e.currentTarget.setAttribute("aria-pressed", S.favs.has(s.id)); cambiaGrupo(); };
  $("#sf-seg").onclick = () => Seg.abre(s.id);
  $("#sf-map").onclick = () => { S.sigue = !S.sigue; botonSigue(); if (S.sigue && s.now) mapa.irA(s.now.lon, s.now.lat); };
  prox = null; proximo(s); vivaSat();
}
function botonSigue() { $("#sf-map")?.setAttribute("aria-pressed", S.sigue); }
async function proximo(s) {
  const k = s.id + "|" + +s.epoca + "|" + S.obs.lat + "|" + S.obs.lon; pedidoProx = k;
  const l = await pasesDe([s], S.obs, Date.now(), 48, () => pedidoProx === k); if (!l) return;
  prox = l.find(p => +p.los > Date.now()) || { nada: true }; vivaSat();
}
function vivaSat() {
  const s = satSel(), r = $("#s-ficha"); if (!s?.now || fichaDeId !== s.id) return; const n = s.now, pon = (k, v) => { const e = r.querySelector(`[data-c="${k}"]`); if (e && e.textContent !== v) e.textContent = v; };
  pon("el", n.el.toFixed(1).replace(".", ",") + "°"); pon("az", n.az.toFixed(0) + "°"); pon("azt", "acimut, " + rumboTxt(n.az)); pon("dist", num(n.dist));
  r.querySelector('[data-c="el"]').style.color = n.el > 0 ? "var(--ok)" : "";
  pon("orb", `${num(n.alt)} km de altura a ${num(n.vel, 2)} km/s, ${alSol(n.eci, reloj()) ? "al sol" : "en eclipse"}`); pon("pos", `${locator(n.lat, n.lon).slice(0, 4)}, ${latTxt(n.lat)} ${lonTxt(n.lon)}`);
  const ed = (Date.now() - s.epoca) / 864e5; pon("ep", `de ${hace(Math.max(0, Date.now() - s.epoca))}${ed > 10 ? ", ya imprecisos" : ""}`);
  if (prox) { const ya = new Date(); if (!prox.nada && prox.los < ya) { prox = null; proximo(s); } else pon("prox", prox.nada ? "ninguno en 48 h desde tu estación" : prox.abierto && prox.enCurso ? "siempre sobre tu horizonte" : prox.aos <= ya ? `ahora, hasta las ${hora(prox.los)} (máx. ${prox.max.toFixed(0)}°)` : `${dia(prox.aos)} a las ${hora(prox.aos)}, ${dentroDe(prox.aos - ya)} (máx. ${prox.max.toFixed(0)}°)`); }
  const vr = n.el > 0 ? velRadial(s, reloj(), S.obs) : null;
  for (const c of r.querySelectorAll("[data-dop]")) c.textContent = vr === null ? "" : num(doppler(+c.dataset.dop, vr, c.dataset.sube), 4);
}

let ordenT = 0;
function listaSats(fuerza) {
  const caja = $("#s-lista"), q = $("#s-busca").value.trim().toLowerCase();
  if (fuerza || Date.now() - ordenT > 15e3) {
    ordenT = Date.now(); propaga();
    const l = (q ? S.sats.filter(s => s.nombre.toLowerCase().includes(q) || s.largo.toLowerCase().includes(q) || String(s.id).includes(q)) : satsGrupo()).filter(s => s.now).sort((a, b) => b.now.el - a.now.el);
    caja.innerHTML = l.slice(0, 150).map(s => { const a = actividad(s); return `<button type="button" class="fila${s.id === S.sel ? " sel" : ""}" data-id="${s.id}"><span class="n">${esc(s.nombre)}${s.ficha ? `<span class="et sat">${TIPOS[s.ficha.tipo]}</span>` : ""}${a ? `<span class="et${a.ok ? " ok" : ""}">${a.txt}</span>` : ""}</span><span class="v"></span><span class="d"></span></button>`; }).join("")
      || `<p class="vacio">${!S.sats.length ? "Sin órbitas cargadas." : q ? "Ningún satélite coincide. Puedes añadirlo pegando sus elementos en Ajustes." : S.grupo === "favoritos" ? "Marca satélites con la estrella para tenerlos aquí." : "No hay satélites en este grupo."}</p>`;
  }
  for (const f of caja.querySelectorAll(".fila")) { const s = S.sats.find(x => x.id === +f.dataset.id), n = s?.now; if (!n) continue; const v = f.children[1]; v.textContent = n.el.toFixed(0) + "°"; v.classList.toggle("up", n.el > 0); f.children[2].textContent = `${n.el > 0 ? "Sobre ti, al" : "Al"} ${rumboTxt(n.az)} (${n.az.toFixed(0)}°) · a ${num(n.dist)} km`; }
}
$("#s-lista").onclick = e => { const f = e.target.closest("[data-id]"); if (f) { eligeSat(+f.dataset.id, true); const n = satSel()?.now; if (n) mapa.irA(n.lon, n.lat); } };
$("#s-busca").oninput = () => listaSats(true);

/* ===================== Grupos ===================== */
function pintaGrupos() { for (const g of $$("[data-grupos]")) g.innerHTML = Object.entries(GRUPOS).map(([k, t]) => `<button type="button" data-g="${k}" aria-pressed="${S.grupo === k}">${t}</button>`).join(""); }
function cambiaGrupo() { claveP = ""; propaga(); listaSats(true); mapa.repinta(); if (pestana === "pases" || pestana === "cielo") pidePases(); llenaFiltro(); }
document.addEventListener("click", e => { const b = e.target.closest("[data-g]"); if (!b || !b.closest("[data-grupos]")) return; S.grupo = b.dataset.g; memoria.set("grupo", S.grupo); $$("[data-g]").forEach(x => x.setAttribute("aria-pressed", x.dataset.g === S.grupo)); $("#pa-sat").value = ""; $("#s-busca").value = ""; cambiaGrupo(); pintaPestana(); });

/* ===================== Pases ===================== */
let pases = [], claveP = "", calculando = false, abiertoP = null;
const HORAS = () => $("#pa-sat").value ? 120 : 24;
async function pidePases() {
  const uno = $("#pa-sat").value, l = uno ? S.sats.filter(s => s.id === +uno) : satsGrupo(); if (!S.sats.length) return;
  const k = [uno, S.grupo, l.map(s => s.id + "" + +s.epoca).join(), S.obs.lat, S.obs.lon, Math.floor(Date.now() / 18e5)].join("|"); if (k === claveP) return; claveP = k;
  calculando = true; pases = []; listaPases();
  const r = await pasesDe(l, S.obs, Date.now(), HORAS(), () => claveP === k, f => { if (pestana === "pases") $("#pa-info").textContent = `Calculando pases… ${Math.round(f * 100)} %`; });
  if (!r) return; pases = r; calculando = false; if (pestana === "pases") listaPases(); if (pestana === "cielo") pintaCielo();
}
function llenaFiltro() { const s = $("#pa-sat"), v = s.value; s.innerHTML = `<option value="">Todos</option>` + satsGrupo().map(x => `<option value="${x.id}">${esc(x.nombre)}</option>`).join(""); s.value = v; if (s.selectedIndex < 0) s.value = ""; }
const conAviso = p => S.alarmas.some(a => a.k === clavePase(p));
function visibles() {
  const ya = new Date(), min = +$("#pa-min").value;
  let l = pases.filter(p => p.los > ya && !(p.abierto && p.enCurso));
  if (S.corr) return l.map(p => ({ p, v: p.v ??= ventanaComun(p, S.obs, S.corr, 0) || false })).filter(x => x.v && x.v.fin > ya).map(x => x.p);
  return l.filter(p => p.max >= min);
}
let topeP = 40;
function listaPases() {
  const ya = new Date(), l = visibles(), c = S.corr;
  $("#pa-info").textContent = calculando ? "Calculando pases…" : c ? `${c.nombre} está a ${num(distKm(S.obs.lat, S.obs.lon, c.lat, c.lon))} km, al ${rumboTxt(rumbo(S.obs.lat, S.obs.lon, c.lat, c.lon))}. Pases que veis los dos a la vez:` : `Próximas ${HORAS() / 24 > 1 ? HORAS() / 24 + " días" : "24 horas"} desde ${S.obs.nombre}, en tu hora local.`;
  const cab = p => { const cur = p.aos <= ya, v = c && p.v; return `<div class="cab"><button type="button" class="abre" data-abre="${clavePase(p)}" aria-expanded="${abiertoP === clavePase(p)}"><span class="h">${hora(v ? v.ini : p.aos)}<small>${cur ? "en curso" : dia(p.aos)}</small></span>
    <span class="q">${esc(p.sat.nombre)}<small>${v ? `juntos ${Math.max(1, Math.round((v.fin - v.ini) / 60e3))} min, hasta las ${hora(v.fin)}` : `${cur ? `se pone a las ${hora(p.los)}` : dentroDe(p.aos - ya)}, del ${rumboTxt(p.azA)} al ${rumboTxt(p.azL)}, ${Math.max(1, Math.round((p.los - p.aos) / 60e3))} min`}${p.visible ? `, <span style="color:var(--globo)">a simple vista</span>` : ""}</small></span>
    <span class="e">${p.max.toFixed(0)}°<small>máx.</small></span></button><button type="button" class="campana" data-aviso="${clavePase(p)}" aria-label="Avisarme de este pase de ${esc(p.sat.nombre)}" aria-pressed="${conAviso(p)}">${ico("campana")}</button></div>`; };
  $("#pa-lista").innerHTML = l.slice(0, topeP).map(p => `<div class="pase${p.aos <= ya ? " curso" : ""}">${cab(p)}${abiertoP === clavePase(p) ? detalle(p) : ""}</div>`).join("") + (l.length > topeP ? `<button type="button" class="btn hueco mas">Ver más (${l.length - topeP})</button>` : "")
    || (calculando ? "" : `<p class="vacio">${!S.sats.length ? "Sin órbitas cargadas todavía." : c ? "Ningún pase os cubre a los dos en este periodo. Prueba con el grupo Todos o con RS-44." : "Ningún pase supera esa elevación. Prueba a bajarla o a cambiar de grupo."}</p>`);
}
function detalle(p) {
  const tr = trazaPase(p, S.obs), t = p.sat.ficha?.tr?.[0], dl = t?.dl != null ? (Array.isArray(t.dl) ? (t.dl[0] + t.dl[1]) / 2 : t.dl) : null;
  const paso = p.los - p.aos > 30 * 60e3 ? 5 : 1; let filas = "";
  for (let q = Math.ceil(p.aos / 60e3 / paso) * paso * 60e3; q <= +p.los; q += paso * 60e3) { const d = new Date(q), e = estado(p.sat, d, S.obs); if (e) filas += `<tr><td>${hora(d)}</td><td>${e.az.toFixed(0)}° ${rumboTxt(e.az)}</td><td>${Math.max(0, e.el).toFixed(0)}°</td><td>${num(e.dist)}</td>${dl ? `<td>${num(doppler(dl, velRadial(p.sat, d, S.obs)), 4)}</td>` : ""}</tr>`; }
  const suya = S.corr ? trazaPase(p, S.corr).filter(x => x.el > 0) : null;
  return `<div class="det">${polar({ trazas: [{ pts: tr }, ...(suya ? [{ pts: suya, clase: "sua" }] : [])], marcas: [{ ...tr[0], etq: hora(p.aos) }, { ...tr[tr.length - 1], etq: hora(p.los) }], titulo: `Pase de ${p.sat.nombre} por tu cielo` })}
    ${suya ? `<p class="nota">En azul, tu cielo. En verde, el de ${esc(S.corr.nombre)}.</p>` : ""}
    <div class="corre"><table class="tabla"><thead><tr><th>Hora</th><th>Acimut</th><th>Elev.</th><th>km</th>${dl ? "<th>Bajada MHz</th>" : ""}</tr></thead><tbody>${filas}</tbody></table></div>
    <div class="acciones"><button type="button" class="btn" data-seg="${p.sat.id}">${ico("antena")}Seguir el pase</button><button type="button" class="btn hueco" data-ics="${clavePase(p)}">Al calendario</button></div></div>`;
}
$("#pa-lista").onclick = e => {
  const b = e.target.closest("button"); if (!b) return; const busca = k => pases.find(p => clavePase(p) === k);
  if (b.dataset.abre) { abiertoP = abiertoP === b.dataset.abre ? null : b.dataset.abre; listaPases(); $(`[data-abre="${b.dataset.abre}"]`)?.focus(); }
  else if (b.dataset.aviso) ponAviso(busca(b.dataset.aviso));
  else if (b.dataset.seg) { eligeSat(+b.dataset.seg); Seg.abre(+b.dataset.seg); }
  else if (b.dataset.ics) calendario(busca(b.dataset.ics));
  else if (b.classList.contains("mas")) { topeP += 60; listaPases(); }
};
$("#pa-min").value = memoria.get("minel") ?? "10"; $("#pa-min").onchange = e => { memoria.set("minel", e.target.value); listaPases(); };
$("#pa-sat").onchange = () => { topeP = 40; pidePases(); };
$("#qso").onsubmit = e => { e.preventDefault(); const p = leerPosicion($("#qso-loc").value); if (!p) return aviso("Escribe un locator como JO62 o JO62qm.", "mal"); S.corr = { ...p, alt: 0 }; for (const x of pases) delete x.v; $("#qso-quita").hidden = false; listaPases(); mapa.repinta(); };
$("#qso-quita").onclick = () => { S.corr = null; $("#qso-loc").value = ""; $("#qso-quita").hidden = true; listaPases(); mapa.repinta(); };

function calendario(p) {
  const z = d => new Date(d).toISOString().replace(/[-:]|\.\d+/g, "");
  const f = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//PicoRadar//ES", "BEGIN:VEVENT", `UID:${clavePase(p)}@picoradar`, `DTSTAMP:${z(Date.now())}`, `DTSTART:${z(p.aos)}`, `DTEND:${z(p.los)}`, `SUMMARY:Pase de ${p.sat.nombre} (máx. ${p.max.toFixed(0)}°)`, `DESCRIPTION:Sale por el ${rumboTxt(p.azA)} (${p.azA.toFixed(0)}°) y se pone por el ${rumboTxt(p.azL)} (${p.azL.toFixed(0)}°).`, `LOCATION:${S.obs.nombre}`, "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Pase de satélite", `TRIGGER:-PT${S.avisos.min}M`, "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([f], { type: "text/calendar" })); a.download = `pase-${p.sat.nombre.replace(/[^\w-]/g, "")}-${z(p.aos).slice(0, 13)}.ics`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/* ===================== Avisos ===================== */
let audio = null;
const preparaAudio = () => { try { audio ??= new AudioContext(); audio.resume(); } catch (e) { /* sin sonido */ } };
function pita(notas = [660, 880, 1320]) {
  if (!S.avisos.sonido || !audio) return;
  notas.forEach((f, i) => { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * .17; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.25, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + .16); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .17); });
}
async function notifica(titulo, texto) {
  aviso(`${titulo}. ${texto}`, "pase"); pita();
  if (window.Notification?.permission !== "granted") return;
  const o = { body: texto, icon: "img/icono-192.png", tag: titulo };
  try { const r = await navigator.serviceWorker?.getRegistration(); if (r) await r.showNotification(titulo, o); else new Notification(titulo, o); } catch (e) { /* solo aviso en página */ }
}
function ponAviso(p) {
  if (!p) return; preparaAudio(); const k = clavePase(p), i = S.alarmas.findIndex(a => a.k === k);
  if (i >= 0) S.alarmas.splice(i, 1); else { S.alarmas.push({ k, id: p.sat.id, n: p.sat.nombre, aos: +p.aos, max: p.max, az: p.azA }); if (window.Notification?.permission === "default") Notification.requestPermission(); aviso(`Te avisaré ${S.avisos.min} min antes. Deja PicoRadar abierto.`); }
  memoria.set("alarmas", S.alarmas); listaPases();
}
function revisaAvisos() {
  const ya = Date.now(); let cambia = false;
  for (const a of S.alarmas) {
    if (!a.antes && a.aos > ya && a.aos - ya <= S.avisos.min * 60e3) { a.antes = cambia = true; notifica(`${a.n} ${dentroDe(a.aos - ya)}`, `Sale por el ${rumboTxt(a.az)} y sube hasta ${a.max.toFixed(0)}°.`); }
    if (a.aos <= ya) { if (ya - a.aos < 60e3) notifica(`${a.n} ya está saliendo`, `Mira al ${rumboTxt(a.az)}.`); a.fin = cambia = true; }
  }
  if (cambia) { S.alarmas = S.alarmas.filter(a => !a.fin); memoria.set("alarmas", S.alarmas); if (pestana === "ajustes") pintaAvisos(); if (pestana === "pases") listaPases(); }
}

/* ===================== Cielo ===================== */
function pintaCielo() {
  const d = reloj(), l = satsGrupo().filter(s => s.now?.el > 0), c = $("#c-polar");
  c.innerHTML = polar({
    sol: mirar(sol(d), S.obs), luna: mirar(luna(d), S.obs), puntos: l.map(s => ({ az: s.now.az, el: s.now.el, etq: s.nombre, id: s.id, clase: s.id === S.sel ? "sel" : "" })),
    trazas: l.map(s => { const p = []; for (let m = 0; m <= 10; m += .5) { const e = estado(s, new Date(+d + m * 60e3), S.obs); if (!e || e.el < 0) break; p.push({ az: e.az, el: e.el }); } return { pts: p }; })
  });
  const fila = (id, n, v, t) => `<button type="button" class="fila${id === S.sel ? " sel" : ""}" data-id="${id}"><span class="n">${esc(n)}</span><span class="v">${v}</span><span class="d">${t}</span></button>`;
  const pon = (e, h) => { if (e.innerHTML !== h && !e.matches(":active")) e.innerHTML = h; };
  pon($("#c-arriba"), l.sort((a, b) => b.now.el - a.now.el).map(s => fila(s.id, s.nombre, s.now.el.toFixed(0) + "°", `Al ${rumboTxt(s.now.az)} (${s.now.az.toFixed(0)}°), a ${num(Math.round(s.now.dist / 10) * 10)} km`)).join("") || `<p class="vacio">Ningún satélite de este grupo sobre tu horizonte.</p>`);
  const sig = pases.filter(p => p.aos > d && p.max >= 5).slice(0, 6);
  pon($("#c-prox"), sig.map(p => fila(p.sat.id, p.sat.nombre, hora(p.aos), `${dentroDe(p.aos - d)}, por el ${rumboTxt(p.azA)}, máx. ${p.max.toFixed(0)}°`)).join("") || `<p class="vacio">${calculando ? "Calculando…" : "Nada en las próximas horas."}</p>`);
}
$("#p-cielo").onclick = e => { const f = e.target.closest("[data-id]"); if (f) { eligeSat(+f.dataset.id); pintaCielo(); } };

/* ===================== Ajustes ===================== */
function pintaAvisos() { $("#av-lista").innerHTML = S.alarmas.slice().sort((a, b) => a.aos - b.aos).map(a => `<div class="fila"><span class="n">${esc(a.n)}</span><button type="button" class="btn hueco" data-quita="${a.k}">Quitar</button><span class="d">${dia(new Date(a.aos))} a las ${hora(new Date(a.aos))}, máx. ${a.max.toFixed(0)}°</span></div>`).join(""); }
function pintaAjustes() {
  $("#est-pos").value = S.obs.nombre || locator(S.obs.lat, S.obs.lon); $("#est-alt").value = Math.round(S.obs.alt || 0); $("#av-min").value = S.avisos.min; $("#av-son").checked = S.avisos.sonido;
  pintaAvisos(); pintaFuentes();
}
const TXT = { cargando: "descargando", vivo: "al día", copia: "copia guardada", error: "sin datos" };
function pintaFuentes() {
  $("#fuentes").innerHTML = Object.values(fuentes).map(f => `<div class="fila"><span class="n" style="font-family:var(--f)">${f.nombre} <span class="et">${f.de}</span></span><span class="v" style="font-family:var(--f);font-weight:400"><i class="luz ${f.estado}" style="display:inline-block;margin-right:6px"></i>${TXT[f.estado]}</span><span class="d">${f.t ? "Descargado " + hace(Date.now() - f.t) : "Sin descargar"}${f.error ? `. Último intento: ${esc(f.error)}` : ""}</span></div>`).join("");
}
function pintaEnlace() {
  const l = Object.values(fuentes), malas = l.filter(f => f.estado === "error"), copias = l.filter(f => f.estado === "copia"), b = $("#enlace");
  const e = l.some(f => f.estado === "cargando") ? "cargando" : malas.length ? "error" : copias.length ? "copia" : "vivo";
  b.firstElementChild.className = "luz " + e; b.lastElementChild.textContent = { cargando: "Conectando…", vivo: "En vivo", copia: "Datos guardados", error: `Sin ${malas.map(f => f.nombre.toLowerCase()).join(" ni ")}` }[e];
}
siCambia(() => { pintaEnlace(); if (pestana === "ajustes") pintaFuentes(); });
$("#enlace").onclick = () => { abrePestana("ajustes"); $("#fuentes").scrollIntoView({ block: "center" }); };

function ponEstacion(p) {
  S.obs = { ...p, defecto: false }; memoria.set("obs", S.obs); prox = null; claveP = ""; for (const x of pases) delete x.v;
  propaga(); mapa.irA(S.obs.lon, S.obs.lat); if (pestana === "ajustes") pintaAjustes(); aviso(`Estación guardada: ${S.obs.nombre}.`);
}
$("#est").onsubmit = e => { e.preventDefault(); const p = leerPosicion($("#est-pos").value); if (!p) return aviso("No lo entiendo. Usa un locator (IN80dk) o latitud y longitud (40.42, -3.70).", "mal"); ponEstacion({ ...p, alt: +$("#est-alt").value || 0 }); };
$("#est-gps").onclick = e => {
  if (!navigator.geolocation) return aviso("Este navegador no ofrece ubicación.", "mal"); const b = e.currentTarget; b.disabled = true;
  navigator.geolocation.getCurrentPosition(g => { b.disabled = false; const { latitude: lat, longitude: lon, altitude } = g.coords; ponEstacion({ lat, lon, alt: Math.round(altitude ?? S.obs.alt ?? 0), nombre: locator(lat, lon) }); }, err => { b.disabled = false; aviso(err.code === 1 ? "No has dado permiso para usar la ubicación." : "No se pudo obtener la ubicación.", "mal"); }, { enableHighAccuracy: true, timeout: 15000 });
};
$("#av-min").onchange = $("#av-son").onchange = () => { S.avisos = { min: +$("#av-min").value, sonido: $("#av-son").checked }; memoria.set("avisos", S.avisos); };
$("#av-prueba").onclick = async () => { preparaAudio(); if (window.Notification?.permission === "default") await Notification.requestPermission(); notifica("Aviso de prueba", "Así sonará cuando se acerque un pase."); };
$("#av-lista").onclick = e => { const b = e.target.closest("[data-quita]"); if (b) { S.alarmas = S.alarmas.filter(a => a.k !== b.dataset.quita); memoria.set("alarmas", S.alarmas); pintaAvisos(); } };
$("#actualiza").onclick = async e => { const b = e.currentTarget; b.disabled = true; await Promise.all([traeGlobos(), traeOrbitas(true), traeActividad()]); b.disabled = false; aviso("Datos actualizados."); };
$("#man-gp-ok").onclick = () => {
  let r; try { r = leerElementos($("#man-gp").value); } catch (err) { r = { sats: [], malos: [] }; }
  const ok = r.sats.map(crearSat).filter(Boolean); if (!ok.length) return aviso(r.malos.length ? `La suma de control no cuadra en: ${r.malos.slice(0, 3).join(", ")}.` : "No encuentro elementos orbitales en ese texto.", "mal");
  memoria.set("mano", r.sats); traeOrbitas(); $("#man-gp").value = ""; aviso(`${ok.length === 1 ? "1 satélite cargado" : ok.length + " satélites cargados"}.${r.malos.length ? ` Descartados por suma de control: ${r.malos.length}.` : ""}`);
};
$("#man-gp-no").onclick = () => { memoria.quitar("mano"); traeOrbitas(); aviso("Quitados los elementos pegados."); };

/* ===================== Mandos del mapa ===================== */
for (const [id, i, f] of [["m-mas", "mas", () => mapa.acercar(1.6)], ["m-menos", "menos", () => mapa.acercar(1 / 1.6)], ["m-yo", "yo", () => mapa.irA(S.obs.lon, S.obs.lat, Math.max(mapa.vista.s, mapa.base() * 2.2))], ["m-mundo", "mundo", () => mapa.mundo()]]) { $("#" + id).innerHTML = ico(i); $("#" + id).onclick = () => { S.sigue = false; botonSigue(); f(); }; }
$("#m-capas").innerHTML = ico("capas"); $("#m-grande").innerHTML = ico("grande");
$("#capas").innerHTML = Object.entries({ globos: "Globos", sats: "Satélites", huella: "Cobertura del satélite", gris: "Línea gris", nombres: "Nombres", fronteras: "Fronteras", rejilla: "Cuadrícula" }).map(([k, t]) => `<label><input type="checkbox" data-capa="${k}"${S.capas[k] ? " checked" : ""}>${t}</label>`).join("");
const verCapas = on => { $("#capas").hidden = !on; $("#m-capas").setAttribute("aria-expanded", on); };
$("#m-capas").onclick = () => verCapas($("#capas").hidden);
$("#capas").onchange = e => { S.capas[e.target.dataset.capa] = e.target.checked; memoria.set("capas", S.capas); mapa.repinta(true); };
document.addEventListener("pointerdown", e => { if (!e.target.closest("#capas,#m-capas")) verCapas(false); });
document.addEventListener("keydown", e => { if (e.key === "Escape") verCapas(false); });
$("#m-grande").onclick = e => { const on = document.body.classList.toggle("grande"); e.currentTarget.setAttribute("aria-pressed", on); };
function ponModo(m) { mapa.modo(m, S.obs.lon, m === "globo" ? S.obs.lat * .75 : S.obs.lat * .5); $$("[data-modo]").forEach(b => b.setAttribute("aria-pressed", b.dataset.modo === m)); }
$(".vistas").onclick = e => { const b = e.target.closest("[data-modo]"); if (b) { ponModo(b.dataset.modo); memoria.set("modo", b.dataset.modo); } };

/* Adelantar la hora: mueve satélites, noche y cielo. Los pases, avisos y el seguimiento siguen en hora real. */
function ponHora(min) {
  S.dt = min * 60e3; orbitaDe = ""; $("#t-desliza").value = min;
  const a = Math.abs(min); $("#t-dice").textContent = min ? `${min > 0 ? "+" : "−"}${a >= 60 ? Math.floor(a / 60) + " h " : ""}${a % 60 ? a % 60 + " min" : ""}`.trim() : "Ahora"; $(".relojes").classList.toggle("simulada", !!min); tic();
}
const barra = on => { $("#t-barra").hidden = !on; $("#t-abre").hidden = on; $("#t-abre").setAttribute("aria-expanded", on); };
$("#t-abre").onclick = () => { barra(true); $("#t-desliza").focus(); };
$("#t-desliza").oninput = e => ponHora(+e.target.value);
$("#t-ahora").onclick = () => { ponHora(0); barra(false); };

/* ===================== Descargas ===================== */
async function traeOrbitas(forzar) {
  const [l, t] = await Promise.all([cargaOrbitas(forzar === true), cargaTx()]), m = new Map(); txs = t;
  for (const e of [...l, ...(memoria.get("mano") || [])]) { const s = crearSat(e); if (!s) continue; const v = m.get(s.id); if (!v || s.epoca >= v.epoca) m.set(s.id, s); }
  S.sats = [...m.values()].map(s => { s.largo = s.nombre; s.ficha = fichaDe(s.id, t.sats[s.id]); s.nombre = s.ficha?.n || nombreCorto(s.nombre); return s; }).sort((a, b) => a.nombre.localeCompare(b.nombre, "es", { numeric: true }));
  orbitaDe = ""; propaga(); calculaOrbita(); llenaFiltro(); mapa.repinta(); pintaPestana();
}
async function traeGlobos() { ultimoGlobos = Date.now(); await cargaGlobos(S.hist); trazasG = Globos.trazas(); mapa.repinta(); if (pestana === "globos") { Globos.pintaLista(); if (!$("#g-ficha svg.i") || !S.globo) Globos.pintaFicha(); } }
async function traeActividad() { S.act = await cargaActividad(); if (pestana === "sats") { fichaSat(); listaSats(true); } }

/* ===================== Reloj general ===================== */
let ultimoGlobos = 0, n = 0;
function tic() {
  const d = reloj(); $("#utc").textContent = hmsUTC(d); $("#loc").textContent = hora(d, true);
  revisaAvisos(); if (document.hidden) return;
  propaga(); calculaOrbita(); n++;
  if (S.sigue) { const s = satSel()?.now; if (s) mapa.irA(s.lon, s.lat, mapa.vista.s, 0); }
  mapa.repinta(); if (Seg.abierto()) { Seg.tic(); return; }
  if (pestana === "sats") { vivaSat(); listaSats(); }
  if (pestana === "cielo" && (n % 2 === 0 || S.dt)) pintaCielo();
  if (pestana === "pases" && n % 30 === 0) { pidePases(); if (!$("#pa-lista").matches(":hover") || !abiertoP) listaPases(); }
  if (pestana === "globos" && n % 30 === 0) Globos.pintaLista();
  if (Date.now() - ultimoGlobos > 120e3) traeGlobos();
  if (n % 600 === 0) { traeActividad(); if (Date.now() - fuentes.orbitas.t > 6 * 3600e3) traeOrbitas(); }
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) tic(); });

/* ===================== Arranque ===================== */
Globos.configura({ mapa, alSel: id => { eligeGlobo(id); if (id) { $("#cuerpo").scrollTop = 0; const h = S.hist[id], u = h?.[h.length - 1]; if (u) mapa.irA(u.lon, u.lat, Math.max(mapa.vista.s, mapa.base() * 1.6)); } } });
Seg.configura({ alElegir: id => eligeSat(id), pita: () => pita([880, 880]) });
const url = new URLSearchParams(location.hash.slice(1));
if (+url.get("sat")) S.sel = +url.get("sat"); if (url.get("globo")) S.globo = url.get("globo");
pintaGrupos(); pintaEnlace(); ponModo(memoria.get("modo") || "plano");
const inicial = url.get("ver") || memoria.get("tab"); abrePestana($(`[data-p="${CSS.escape(inicial || "")}"]`) ? inicial : "globos", false);
tic(); setInterval(tic, 1000);
traeOrbitas(); traeGlobos(); traeActividad();
if ("serviceWorker" in navigator && isSecureContext) navigator.serviceWorker.register("sw.js").catch(() => {});
