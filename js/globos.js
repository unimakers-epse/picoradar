/* Panel de globos: lista, ficha con gráfica de altitud, deriva prevista y búsqueda WSPR. */
import { $, esc, num, hace, hora, dia, locator, latTxt, lonTxt, rumbo, rumboTxt, distKm, aviso, memoria } from "./util.js";
import { S, ico } from "./estado.js";
import { fuentes, marcha, tipoGlobo, historialGlobo, une, deriva, buscaWSPR } from "./datos.js";

let mapa, alSel, tope = 40, pedidos = new Set(), cargandoHist = null;
const ultimo = id => { const h = S.hist[id]; return h && { id, ...h[h.length - 1], tipo: tipoGlobo(h[h.length - 1]), m: marcha(h) || (h[h.length - 1].vh ? { vel: h[h.length - 1].vh, rumbo: null, asc: 0 } : null) }; };
export function lista() {
  const bajos = $("#g-bajos").checked;
  return Object.keys(S.hist).map(ultimo).filter(b => bajos || b.alt >= 2500 || (b.m && b.m.asc > 1) || b.id === S.globo).sort((a, b) => b.t - a.t);
}
const dist = b => distKm(S.obs.lat, S.obs.lon, b.lat, b.lon);
export const trazas = () => Object.fromEntries(Object.entries(S.hist).map(([k, v]) => [k, v.map(r => [r.lon, r.lat])]));

export function configura(o) {
  mapa = o.mapa; alSel = o.alSel;
  $("#g-busca").oninput = () => { tope = 40; pintaLista(); };
  $("#g-bajos").onchange = () => { pintaLista(); mapa.repinta(); };
  $("#g-lista").onclick = e => { const f = e.target.closest("[data-id]"); if (f) alSel(f.dataset.id); else if (e.target.closest(".mas")) { tope += 60; pintaLista(); } };
  $("#w-form").onsubmit = buscar;
  const w = memoria.get("wspr"); if (w) { $("#w-call").value = w.call; $("#w-canal").value = w.canal; $("#w-dias").value = w.dias; }
}

export function pintaLista() {
  const l = lista(), vuelo = l.filter(b => b.alt >= 2500 && Date.now() - b.t < 24 * 3600e3), q = $("#g-busca").value.trim().toUpperCase(), f = fuentes.globos;
  $("#k-vuelo").textContent = l.length ? vuelo.length : "–";
  $("#k-alt").textContent = vuelo.length ? num(vuelo.reduce((a, b) => a + b.alt, 0) / vuelo.length / 1000, 1) + " km" : "–";
  $("#k-lejos").textContent = vuelo.length ? num(Math.min(...vuelo.map(dist))) + " km" : "–";
  const v = q ? l.filter(b => b.id.toUpperCase().includes(q)) : l;
  $("#g-lista").innerHTML = v.slice(0, tope).map(b => `<button type="button" class="fila${b.id === S.globo ? " sel" : ""}" data-id="${esc(b.id)}"><span class="n">${esc(b.id)}<span class="et globo">${esc(b.tipo)}</span></span><span class="v">${num(b.alt)} m</span>
    <span class="d">${hace(Date.now() - b.t)} · ${locator(b.lat, b.lon)} · a ${num(dist(b))} km${b.m && b.m.vel > 2 ? ` · ${num(b.m.vel)} km/h${b.m.rumbo != null ? ` al ${rumboTxt(b.m.rumbo)}` : ""}` : ""}</span></button>`).join("")
    + (v.length > tope ? `<button type="button" class="btn hueco mas">Ver más (${v.length - tope})</button>` : "")
    || `<p class="vacio">${q ? "Ningún globo coincide con esa búsqueda." : f.estado === "cargando" ? "Descargando globos de SondeHub…" : f.estado === "vivo" ? "Ahora mismo no hay globos en vuelo con datos de las últimas horas." : `No se han podido descargar los globos: ${esc(f.error)}. Se reintenta solo cada 2 minutos.`}</p>`;
}

export function pintaFicha() {
  const caja = $("#g-ficha"), b = S.globo && S.hist[S.globo] ? ultimo(S.globo) : null; if (!b) { caja.innerHTML = ""; return; }
  const km = dist(b), alcance = 4.12 * (Math.sqrt(Math.max(0, b.alt)) + Math.sqrt(Math.max(2, S.obs.alt || 2))), m = b.m, dt = (t, d) => d == null || d === "" ? "" : `<dt>${t}</dt><dd>${d}</dd>`;
  caja.innerHTML = `<article class="ficha"><header><h2>${esc(b.id)}<small>${esc(b.tipo)}, último dato ${hace(Date.now() - b.t)}</small></h2><button type="button" id="gf-x" aria-label="Cerrar ficha">${ico("cerrar")}</button></header>
    <div class="grandes"><div><b>${num(b.alt)}</b><span>metros</span></div><div><b>${m ? num(m.vel) : "–"}</b><span>km/h</span></div><div><b>${m?.rumbo != null && m.vel > 2 ? num(m.rumbo) + "°" : "–"}</b><span>${m?.rumbo != null && m.vel > 2 ? "rumbo " + rumboTxt(m.rumbo) : "rumbo"}</span></div></div>
    <dl class="datos">${dt("Posición", `<span class="m">${locator(b.lat, b.lon)}</span>, ${latTxt(b.lat)} ${lonTxt(b.lon)}`)}
    ${dt("Desde ti", `${num(km)} km al ${rumboTxt(rumbo(S.obs.lat, S.obs.lon, b.lat, b.lon))}. ${km < alcance ? "Dentro de tu horizonte de radio" : `Fuera de tu horizonte de radio (${num(alcance)} km)`}`)}
    ${m && Math.abs(m.asc) > .3 ? dt("Vertical", `${m.asc > 0 ? "sube" : "baja"} a ${num(Math.abs(m.asc), 1)} m/s`) : ""}${b.bat ? dt("Batería", num(b.bat, 2) + " V") : ""}${b.temp != null && isFinite(b.temp) ? dt("Temperatura", num(b.temp) + " °C") : ""}${dt("Tracker", esc(b.tracker))}${dt("Comentario", esc(b.com))}${dt("Recibido por", esc(b.rec || b.sw))}</dl>
    <div id="gf-graf"></div>
    <div class="acciones"><button class="btn" type="button" id="gf-mapa">Centrar</button><button class="btn hueco" type="button" id="gf-der">Prever deriva 24 h</button>
    ${b.id.startsWith("WSPR ") ? "" : `<a class="btn hueco" href="https://amateur.sondehub.org/${encodeURIComponent(b.id)}" target="_blank" rel="noopener">SondeHub</a>`}
    <a class="btn hueco" href="https://www.qrz.com/db/${encodeURIComponent(b.id.replace("WSPR ", "").split("-")[0])}" target="_blank" rel="noopener">QRZ</a></div>
    <p class="nota" id="gf-nota" hidden></p></article>`;
  $("#gf-x").onclick = () => alSel(null);
  $("#gf-mapa").onclick = () => mapa.irA(b.lon, b.lat, Math.max(mapa.vista.s, mapa.base() * 3));
  $("#gf-der").onclick = () => prever(b);
  if (S.deriva?.id === b.id) notaDeriva();
  grafica($("#gf-graf"), S.hist[b.id].map(r => ({ t: r.t, v: r.alt / 1000 })), cargandoHist === b.id);
  if (!pedidos.has(b.id) && !b.id.startsWith("WSPR ")) {
    pedidos.add(b.id); cargandoHist = b.id;
    historialGlobo(b.id).then(h => { if (h.length) une(S.hist, { [b.id]: h }); }, () => {}).finally(() => { if (cargandoHist === b.id) cargandoHist = null; if (S.globo === b.id) { pintaFicha(); mapa.repinta(); } });
  }
}

async function prever(b) {
  const bt = $("#gf-der"); bt.disabled = true;
  try {
    const p = await deriva(b, 24, 2, f => { bt.textContent = `Calculando ${Math.round(f * 100)} %`; });
    const ya = Date.now(); let i = 0;
    for (const h of [0, 6, 12, 18, 24]) { while (i < p.length - 1 && p[i].t < ya + h * 3600e3 - 3600e3) i++; if (p[i].t > b.t) p[i].marca = h ? `+${h} h` : "ahora"; }
    S.deriva = { id: b.id, p }; mapa.repinta(); notaDeriva();
  } catch (e) { aviso(/429/.test(e.message) ? "Open-Meteo ha llegado a su límite de consultas de hoy desde tu conexión. Prueba mañana." : "No se pudo calcular la deriva: el servicio de viento no responde.", "mal"); }
  if (bt.isConnected) { bt.disabled = false; bt.textContent = "Prever deriva 24 h"; }
}
function notaDeriva() {
  const n = $("#gf-nota"), f = S.deriva.p[S.deriva.p.length - 1]; if (!n) return; n.hidden = false;
  n.textContent = `${dia(new Date(f.t))} a las ${hora(new Date(f.t))} estaría cerca de ${locator(f.lat, f.lon)}. Es una estimación con el viento previsto por Open-Meteo a su altitud; el error crece con las horas.`;
}

/* ---------- Gráfica de altitud, con lectura al pasar el dedo o el ratón ---------- */
export function grafica(caja, pts, cargando) {
  if (pts.length < 3) { caja.innerHTML = cargando ? `<p class="nota">Descargando el historial…</p>` : ""; return; }
  const W = 400, H = 150, iz = 34, de = 8, ar = 10, ab = 22, t0 = pts[0].t, t1 = pts[pts.length - 1].t;
  let a = Math.min(...pts.map(p => p.v)), b = Math.max(...pts.map(p => p.v)); if (b - a < 2) { const c = (a + b) / 2; a = Math.max(0, c - 1); b = a + 2; }
  const paso = [.5, 1, 2, 5, 10].find(p => (b - a) / p <= 4) || 10; a = Math.floor(a / paso) * paso; b = Math.ceil(b / paso) * paso;
  const x = t => iz + (W - iz - de) * (t - t0) / (t1 - t0 || 1), y = v => ar + (H - ar - ab) * (1 - (v - a) / (b - a));
  let s = ""; for (let v = a; v <= b + 1e-9; v += paso) s += `<path d="M${iz} ${y(v)}H${W - de}" stroke="var(--line)"/><text x="${iz - 6}" y="${y(v) + 4}" text-anchor="end">${num(v, paso < 1 ? 1 : 0)}</text>`;
  const larga = t1 - t0 > 20 * 3600e3, et = t => larga ? new Date(t).toLocaleDateString("es-ES", { weekday: "short" }) + " " + hora(new Date(t)) : hora(new Date(t));
  s += `<text x="${iz}" y="${H - 5}">${et(t0)}</text><text x="${W - de}" y="${H - 5}" text-anchor="end">${et(t1)}</text>`;
  let d = "", ant = null; for (const p of pts) { d += (ant && p.t - ant < 12 * 3600e3 ? "L" : "M") + x(p.t).toFixed(1) + " " + y(p.v).toFixed(1); ant = p.t; }
  caja.innerHTML = `<div class="graf"><div class="nota" style="margin:0 0 2px">Altitud en km</div><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Altitud entre ${num(Math.min(...pts.map(p => p.v)), 1)} y ${num(Math.max(...pts.map(p => p.v)), 1)} km">${s}<path d="${d}" fill="none" stroke="var(--globo)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><g hidden><path stroke="var(--muted)" d="M0 ${ar}V${H - ab}"/><circle r="4.5" fill="var(--globo)" stroke="var(--bg)" stroke-width="2"/></g></svg><div class="bocadillo" hidden></div></div>`;
  const svg = caja.querySelector("svg"), cur = svg.querySelector("g"), boc = caja.querySelector(".bocadillo");
  svg.onpointermove = svg.onpointerdown = e => {
    const r = svg.getBoundingClientRect(), t = t0 + ((e.clientX - r.left) / r.width * W - iz) / (W - iz - de) * (t1 - t0), p = pts.reduce((m, q) => Math.abs(q.t - t) < Math.abs(m.t - t) ? q : m);
    cur.removeAttribute("hidden"); boc.hidden = false; cur.firstChild.setAttribute("transform", `translate(${x(p.t)})`); cur.lastChild.setAttribute("cx", x(p.t)); cur.lastChild.setAttribute("cy", y(p.v));
    boc.textContent = `${num(p.v, 2)} km · ${et(p.t)}`; boc.style.left = Math.min(r.width - 70, Math.max(70, x(p.t) / W * r.width)) + "px";
  };
  svg.onpointerleave = () => { cur.setAttribute("hidden", ""); boc.hidden = true; };
}

/* ---------- WSPR ---------- */
async function buscar(e) {
  e.preventDefault(); const call = $("#w-call").value.trim().toUpperCase(), canal = $("#w-canal").value.trim(), dias = $("#w-dias").value, res = $("#w-res"), bt = $("#w-form .btn");
  bt.disabled = true; res.innerHTML = `<p class="nota">Consultando wspr.live…</p>`;
  try {
    const l = await buscaWSPR(call, canal, dias); memoria.set("wspr", { call, canal, dias });
    if (!l.length) { res.innerHTML = `<p class="nota">Sin recepciones de ${esc(call)} en 20 metros en ese periodo.${canal ? " Comprueba también el canal." : ""}</p>`; return; }
    const id = "WSPR " + call, tele = l.filter(r => r.alt != null).length;
    S.hist[id] = l.map(r => ({ t: r.t, lat: r.lat, lon: r.lon, alt: r.alt ?? 0, com: r.volt ? `${num(r.volt, 2)} V, ${r.temp} °C` : "", sw: "wspr.live", mod: "WSPR", bat: r.volt, temp: r.temp, rec: `${r.n} estaciones, la más lejana a ${num(r.km)} km` }));
    res.innerHTML = `<p class="nota">${num(l.length)} posiciones, ${num(tele)} con telemetría. Ya está dibujado en el mapa.</p><div class="corre"><table class="tabla"><thead><tr><th>Hora UTC</th><th>Locator</th><th>Altitud</th><th>km/h</th><th>V</th><th>°C</th></tr></thead><tbody>${l.slice(-60).reverse().map(r => `<tr><td>${new Date(r.t).toISOString().slice(5, 16).replace("T", " ")}</td><td>${r.loc}</td><td>${r.alt == null ? "–" : num(r.alt)}</td><td>${r.vel == null ? "–" : num(r.vel)}</td><td>${r.volt == null ? "–" : num(r.volt, 2)}</td><td>${r.temp ?? "–"}</td></tr>`).join("")}</tbody></table></div>`;
    $("#g-bajos").checked ||= tele === 0; alSel(id);
  } catch (err) { res.innerHTML = `<p class="nota">${esc(/indicativo|canal/.test(err.message) ? err.message : "No se pudo consultar wspr.live. Prueba dentro de un rato.")}</p>`; }
  finally { bt.disabled = false; }
}
