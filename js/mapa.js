/* Mapa: plano (equirectangular) o globo 3D (ortográfico).
   Tres lienzos apilados: fondo con texturas en WebGL, costas y rejilla, y objetos en movimiento. */
import { geoEquirectangular, geoOrthographic, geoPath, geoGraticule10, geoCircle, feature, mesh } from "./vendor/libs.js";
import { RAD, DEG, normLon } from "./util.js";
import { sol, radioHuella } from "./orbita.js";

const COL = { globo: "#ffb547", sat: "#5fd4ff", yo: "#5ee39a", tinta: "#dfe7f5", fondo: "#070d18" };
const quieto = matchMedia("(prefers-reduced-motion: reduce)");

/* ---------- Fondo WebGL: por cada píxel se deshace la proyección y se mezcla día y noche ---------- */
const FRAG = `#version 300 es
precision highp float;
uniform vec2 res; uniform float s, lod; uniform vec2 cen, sun; uniform bool globo; uniform sampler2D dia, noche;
out vec4 o;
const float PI = 3.14159265359;
void main(){
  vec2 p = (gl_FragCoord.xy - res * .5) / s;
  vec3 fondo = vec3(.027,.051,.094);
  float lat, lon, luz = 1.;
  if (globo) {
    float r2 = dot(p, p);
    if (r2 > 1.) {
      float r = sqrt(r2), h = exp(-(r - 1.) * 16.);
      vec3 v = vec3(p / r, 0.);
      float y = v.y * cos(cen.y), z = -v.y * sin(cen.y);
      float la = asin(clamp(y, -1., 1.)), lo = cen.x + atan(v.x, z);
      float e = sin(la) * sin(sun.y) + cos(la) * cos(sun.y) * cos(lo - sun.x);
      o = vec4(fondo + vec3(.16,.42,.72) * h * (.10 + .75 * smoothstep(-.35, .5, e)), 1.);
      return;
    }
    float z = sqrt(1. - r2);
    lat = asin(clamp(p.y * cos(cen.y) + z * sin(cen.y), -1., 1.));
    lon = cen.x + atan(p.x, z * cos(cen.y) - p.y * sin(cen.y));
    luz = .55 + .45 * smoothstep(0., .5, z);
  } else {
    lat = cen.y + p.y; lon = cen.x + p.x;
    if (abs(lat) > PI * .5 || abs(p.x) > PI + .001) { o = vec4(fondo, 1.); return; }
  }
  vec2 uv = vec2(fract(lon / (2. * PI) + .5), .5 - lat / PI);
  vec3 d = textureLod(dia, uv, lod).rgb, n = textureLod(noche, uv, lod).rgb;
  float gris = dot(d, vec3(.3,.59,.11));
  float e = sin(lat) * sin(sun.y) + cos(lat) * cos(sun.y) * cos(lon - sun.x);
  float cla = smoothstep(-.21, .10, e);
  vec3 cd = mix(gris * vec3(.62,.80,1.06), d, .62);
  cd = cd / (1. + .75 * gris) * .92 + vec3(.012,.022,.045);
  vec3 cn = gris * vec3(.10,.15,.26) + vec3(.016,.028,.058) + pow(n, vec3(1.15)) * vec3(1.15,.86,.52) * 1.25;
  vec3 c = mix(cn, cd, cla);
  if (globo) { float b = 1. - luz; c = c * luz + vec3(.12,.32,.56) * b * b * 2.2 * (.15 + cla); }
  o = vec4(c, 1.);
}`;

function crearFondo(cv) {
  const gl = cv.getContext("webgl2", { antialias: false, alpha: false });
  if (!gl) return null;
  const sh = (t, src) => { const x = gl.createShader(t); gl.shaderSource(x, src); gl.compileShader(x); return x; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, "#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0.,1.);}"));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(pr, "a"); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  const u = Object.fromEntries(["res", "s", "lod", "cen", "sun", "globo", "dia", "noche"].map(n => [n, gl.getUniformLocation(pr, n)]));
  gl.uniform1i(u.dia, 0); gl.uniform1i(u.noche, 1);
  const maxT = gl.getParameter(gl.MAX_TEXTURE_SIZE); let ancho = 0, pidiendo = false;
  const sube = (i, img) => {
    gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  };
  const imagen = src => new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = src; });
  return {
    get listo() { return ancho > 0; },
    async carga(sufijo) {
      const [d, n] = await Promise.all([imagen(`img/dia${sufijo}.jpg`), imagen(`img/noche${sufijo}.jpg`)]);
      if (d.width > maxT) return;
      sube(0, d); sube(1, n); ancho = d.width;
    },
    pideDetalle(s, dpr, fin) {
      const ahorro = navigator.connection?.saveData || (navigator.deviceMemory || 8) < 4;
      if (pidiendo || !ancho || ahorro || s * dpr * 2 * Math.PI < 3000) return;
      pidiendo = true; this.carga("-4k").then(fin, () => {});
    },
    pinta(v, W, H, dpr, sun) {
      gl.viewport(0, 0, cv.width, cv.height);
      gl.uniform2f(u.res, cv.width, cv.height); gl.uniform1f(u.s, v.s * dpr);
      gl.uniform1f(u.lod, Math.max(0, Math.log2(ancho / (2 * Math.PI * v.s * dpr))));
      gl.uniform2f(u.cen, v.lon * RAD, v.lat * RAD); gl.uniform2f(u.sun, sun.lon * RAD, sun.lat * RAD); gl.uniform1i(u.globo, v.modo === "globo" ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  };
}

/* ---------- Mapa ---------- */
export function crearMapa(caja, { escena, alElegir, alVacio, alMover }) {
  const lienzo = c => { const x = document.createElement("canvas"); x.className = c; caja.prepend(x); return x; };
  const cvT = lienzo("capa"), cvB = lienzo("capa"), cvF = lienzo("capa");
  cvT.tabIndex = 0; cvT.setAttribute("role", "img"); cvT.setAttribute("aria-label", "Mapa con globos y satélites. Flechas para moverte, + y − para el zoom. Los mismos datos están en las listas.");
  const T = cvT.getContext("2d"), B = cvB.getContext("2d");
  let fondo = null; try { fondo = crearFondo(cvF); } catch (e) { /* sin WebGL2: mapa vectorial */ }
  if (!fondo) cvF.remove();

  const v = { modo: "plano", lon: 0, lat: 0, s: 100 };
  let W = 0, H = 0, dpr = 1, sucio = true, moviendo = false, anim = null, blancos = [], tierra = null, fina = null, pideFina = false, solT = 0;
  const equi = geoEquirectangular().precision(.4), orto = geoOrthographic().clipAngle(90).precision(.4);
  let proy = equi;

  /* lon, lat y altura en radios terrestres -> [x, y, visible] */
  function P(lon, lat, r = 1) {
    if (v.modo === "plano") return [W / 2 + normLon(lon - v.lon) * RAD * v.s, H / 2 - (lat - v.lat) * RAD * v.s, true];
    const l = (lon - v.lon) * RAD, f = lat * RAD, f0 = v.lat * RAD, cf = Math.cos(f);
    const x = r * cf * Math.sin(l), y = r * (Math.cos(f0) * Math.sin(f) - Math.sin(f0) * cf * Math.cos(l)), z = r * (Math.sin(f0) * Math.sin(f) + Math.cos(f0) * cf * Math.cos(l));
    return [W / 2 + x * v.s, H / 2 - y * v.s, z > 0 || x * x + y * y > 1];
  }
  const radioSat = alt => v.modo === "globo" ? 1 + alt / 6371 : 1;
  const sMin = () => v.modo === "globo" ? Math.min(W, H) * .22 : W / (2 * Math.PI);
  const sMax = () => Math.max(W, H) * 7;

  function limita() {
    v.s = Math.min(sMax(), Math.max(sMin(), v.s)); v.lon = normLon(v.lon);
    if (v.modo === "globo") v.lat = Math.min(89, Math.max(-89, v.lat));
    else { const m = Math.max(0, 90 - H / 2 / v.s * DEG); v.lat = Math.min(m, Math.max(-m, v.lat)); }
    if (v.modo === "globo") proy = orto.rotate([-v.lon, -v.lat]).scale(v.s).translate([W / 2, H / 2]);
    else proy = equi.rotate([-v.lon, 0]).center([0, v.lat]).scale(v.s).translate([W / 2, H / 2]);
  }
  const base0 = () => v.modo === "globo" ? Math.min(W, H) * .42 : Math.max(W / (2 * Math.PI), H / Math.PI);

  /* ---------- Capa de costas ---------- */
  const abre = (w, cla) => ({ costa: mesh(w, w.objects.land), fronteras: mesh(w, w.objects.countries, (a, b) => a !== b), masa: cla ? feature(w, w.objects.land) : null });
  fetch("datos/countries-110m.json").then(r => r.json()).then(w => { tierra = abre(w, !fondo); sucio = true; }).catch(() => {});
  function pintaBase(capas, ahora) {
    const g = geoPath(proy, B); B.setTransform(dpr, 0, 0, dpr, 0, 0); B.clearRect(0, 0, W, H); B.lineJoin = "round";
    const trazo = (o, c, w) => { B.beginPath(); g(o); B.strokeStyle = c; B.lineWidth = w; B.stroke(); };
    if (!fondo?.listo) {
      B.fillStyle = COL.fondo; B.fillRect(0, 0, W, H);
      B.beginPath(); g({ type: "Sphere" }); B.fillStyle = "#0d1729"; B.fill();
      if (tierra?.masa) { B.beginPath(); g(tierra.masa); B.fillStyle = "#1a2a45"; B.fill(); }
      const s = sol(ahora), anti = [normLon(s.lon + 180), -s.lat];
      for (const r of [90, 84]) { B.beginPath(); g(geoCircle().center(anti).radius(r)()); B.fillStyle = "rgba(0,6,18,.32)"; B.fill(); }
    }
    if (capas.rejilla) trazo(geoGraticule10(), "rgba(140,170,220,.13)", .6);
    const cerca = v.s > 420;
    if (cerca && !pideFina) { pideFina = true; fetch("datos/countries-50m.json").then(r => r.json()).then(w => { fina = abre(w); sucio = true; }).catch(() => {}); }
    const t = cerca && fina && !moviendo ? fina : tierra;
    if (t) { trazo(t.costa, "rgba(170,205,250,.42)", .8); if (capas.fronteras) trazo(t.fronteras, "rgba(170,205,250,.22)", .6); }
    if (v.modo === "globo") trazo({ type: "Sphere" }, "rgba(95,212,255,.25)", 1);
  }

  /* ---------- Capa de objetos ---------- */
  const punto = (x, y, r, c, borde) => { T.beginPath(); T.arc(x, y, r, 0, 7); T.fillStyle = c; T.fill(); if (borde) { T.strokeStyle = borde; T.lineWidth = 1.5; T.stroke(); } };
  function linea(pts, c, w, dash) { /* pts: [lon, lat, radio] */
    T.beginPath(); let ant = null;
    for (const p of pts) {
      const q = P(p[0], p[1], p[2] || 1), corta = !ant || !q[2] || !ant[2] || (v.modo === "plano" && Math.abs(q[0] - ant[0]) > Math.PI * v.s);
      if (corta) T.moveTo(q[0], q[1]); else T.lineTo(q[0], q[1]); ant = q;
    }
    T.strokeStyle = c; T.lineWidth = w; T.setLineDash(dash || []); T.stroke(); T.setLineDash([]);
  }
  function dibujaSat(x, y, c, k, elegido) {
    T.save(); T.translate(x, y); T.rotate(-.5); T.scale(k, k);
    T.strokeStyle = "rgba(3,10,20,.85)"; T.lineWidth = 2.4; T.fillStyle = c;
    for (const r of [[-9, -2, 6, 4], [3, -2, 6, 4], [-2.6, -3.4, 5.2, 6.8]]) { T.beginPath(); T.rect(...r); T.stroke(); T.fill(); }
    T.restore();
    if (elegido) { T.beginPath(); T.arc(x, y, 15, 0, 7); T.strokeStyle = COL.sat; T.lineWidth = 1.6; T.stroke(); }
  }
  function dibujaGlobo(x, y, c, k, elegido) {
    T.beginPath(); T.moveTo(x, y); T.lineTo(x, y + 9 * k); T.strokeStyle = c; T.lineWidth = 1.2; T.stroke();
    T.fillStyle = c; T.fillRect(x - 1.6 * k, y + 8 * k, 3.2 * k, 3.2 * k);
    punto(x, y, 5 * k, c, "rgba(20,10,0,.85)");
    if (elegido) { T.beginPath(); T.arc(x, y, 13, 0, 7); T.strokeStyle = COL.globo; T.lineWidth = 1.6; T.stroke(); }
  }

  function pintaObjetos(E) {
    T.setTransform(dpr, 0, 0, dpr, 0, 0); T.clearRect(0, 0, W, H); blancos = [];
    const g = geoPath(proy, T), etq = [];
    const s = sol(E.ahora), anti = [normLon(s.lon + 180), -s.lat];
    if (E.capas.gris) {
      T.beginPath(); g(geoCircle().center(anti).radius(90)()); g(geoCircle().center(anti).radius(84)()); T.fillStyle = "rgba(255,190,110,.10)"; T.fill("evenodd");
      T.beginPath(); g(geoCircle().center(anti).radius(90)()); T.strokeStyle = "rgba(255,190,110,.5)"; T.lineWidth = 1; T.stroke();
    }
    const ps = P(s.lon, s.lat); if (ps[2]) { punto(ps[0], ps[1], 5, "#ffe9a8"); T.beginPath(); T.arc(ps[0], ps[1], 9, 0, 7); T.strokeStyle = "rgba(255,233,168,.5)"; T.lineWidth = 1; T.stroke(); }

    const sel = E.sat;
    if (sel?.now && E.capas.huella) {
      T.beginPath(); g(geoCircle().center([sel.now.lon, sel.now.lat]).radius(radioHuella(sel.now.alt))());
      T.fillStyle = "rgba(95,212,255,.09)"; T.fill(); T.strokeStyle = "rgba(95,212,255,.75)"; T.lineWidth = 1.1; T.stroke();
    }
    if (E.orbita?.length) {
      const t = +E.ahora, pre = E.orbita.filter(p => p.t <= t), post = E.orbita.filter(p => p.t >= t), f = p => [p.lon, p.lat, radioSat(p.alt)];
      if (sel?.now) { const y = { lon: sel.now.lon, lat: sel.now.lat, alt: sel.now.alt }; pre.push(y); post.unshift(y); }
      linea(pre.map(f), "rgba(95,212,255,.35)", 1.2, [2, 4]); linea(post.map(f), "rgba(95,212,255,.9)", 1.6);
      T.font = "600 10px 'IBM Plex Mono',monospace"; T.textAlign = "center";
      for (const p of E.orbita) if (p.marca && p.t > t) { const q = P(...f(p)); if (q[2]) { punto(q[0], q[1], 2.4, COL.sat); etq.push({ x: q[0], y: q[1] - 13, t: p.marca, c: "#a9e6ff", pr: 1, centro: true }); } }
    }
    if (sel?.now && v.modo === "globo") linea([[sel.now.lon, sel.now.lat, 1], [sel.now.lon, sel.now.lat, radioSat(sel.now.alt)]], "rgba(95,212,255,.6)", 1);

    if (E.corr) { T.beginPath(); g({ type: "LineString", coordinates: [[E.obs.lon, E.obs.lat], [E.corr.lon, E.corr.lat]] }); T.strokeStyle = "rgba(94,227,154,.8)"; T.lineWidth = 1.4; T.setLineDash([5, 4]); T.stroke(); T.setLineDash([]); }
    for (const [o, n] of [[E.obs, ""], [E.corr, E.corr?.nombre]]) if (o) {
      const q = P(o.lon, o.lat); if (!q[2]) continue;
      punto(q[0], q[1], 5, n ? "#0b1220" : COL.yo, n ? COL.yo : "#04110a"); T.beginPath(); T.arc(q[0], q[1], 10, 0, 7); T.strokeStyle = "rgba(94,227,154,.55)"; T.lineWidth = 1; T.stroke();
      if (n) etq.push({ x: q[0] + 9, y: q[1], t: n, c: COL.yo, pr: 0 });
    }

    if (E.capas.globos) {
      for (const b of E.globos) { const tr = E.trazas[b.id]; if (tr?.length > 1) { const el = E.globo?.id === b.id; linea(tr, el ? "rgba(255,181,71,.95)" : "rgba(255,181,71,.38)", el ? 2 : 1.1); } }
      if (E.deriva) { linea(E.deriva.map(p => [p.lon, p.lat]), "#ffe0ad", 1.8, [6, 5]); for (const p of E.deriva) if (p.marca) { const q = P(p.lon, p.lat); if (q[2]) { punto(q[0], q[1], 3, "#ffe0ad"); etq.push({ x: q[0], y: q[1] - 13, t: p.marca, c: "#ffe0ad", pr: 1, centro: true }); } } }
      const nombres = v.s > base0() * 1.9 || E.globos.length < 12;
      for (const b of E.globos) {
        const q = P(b.lon, b.lat); if (!q[2] || q[0] < -20 || q[0] > W + 20 || q[1] < -20 || q[1] > H + 20) continue;
        const el = E.globo?.id === b.id, viejo = E.real - b.t > 6 * 3600e3;
        dibujaGlobo(q[0], q[1], viejo ? "#a88a5c" : COL.globo, el ? 1.25 : 1, el);
        blancos.push({ x: q[0], y: q[1], tipo: "globo", id: b.id });
        if (nombres || el) etq.push({ x: q[0] + 9, y: q[1], t: b.id, c: "#ffcf87", pr: el ? 0 : 5 });
      }
    }
    if (E.capas.sats) for (const x of E.sats) {
      const n = x.now; if (!n) continue;
      const q = P(n.lon, n.lat, radioSat(n.alt)); if (!q[2] || q[0] < -20 || q[0] > W + 20 || q[1] < -20 || q[1] > H + 20) continue;
      const el = sel?.id === x.id, arriba = n.el > 0;
      dibujaSat(q[0], q[1], el ? "#fff" : arriba ? COL.yo : COL.sat, el || x.id === 25544 ? 1.15 : .85, el);
      blancos.push({ x: q[0], y: q[1], tipo: "sat", id: x.id });
      etq.push({ x: q[0] + (el ? 19 : 12), y: q[1], t: x.nombre, c: el ? "#fff" : arriba ? COL.yo : "#a9e6ff", pr: el ? 0 : arriba ? 2 : x.fav ? 3 : 4 });
    }
    if (E.capas.nombres) rotula(etq);
  }
  /* Coloca las etiquetas por prioridad y descarta las que chocan. */
  function rotula(etq) {
    T.font = "600 11px 'IBM Plex Mono',monospace"; T.textBaseline = "middle"; T.lineJoin = "round";
    const puestas = [];
    for (const e of etq.sort((a, b) => a.pr - b.pr)) {
      const w = T.measureText(e.t).width, x = e.centro ? e.x - w / 2 : e.x, r = [x - 2, e.y - 7, x + w + 2, e.y + 7];
      if (e.pr > 0 && puestas.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) continue;
      puestas.push(r); T.textAlign = "left"; T.strokeStyle = "rgba(6,12,24,.85)"; T.lineWidth = 3.5; T.strokeText(e.t, x, e.y); T.fillStyle = e.c; T.fillText(e.t, x, e.y);
    }
  }

  /* ---------- Bucle: solo pinta cuando hace falta ---------- */
  let pedido = false, vista = false;
  function pide(conFondo) { if (conFondo) vista = true; if (!pedido) { pedido = true; requestAnimationFrame(cuadro); } }
  function cuadro(t) {
    pedido = false; if (!W) return;
    if (anim) {
      const k = Math.min(1, (t - (anim.t0 ??= t)) / anim.ms), e = k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
      v.lon = anim.a.lon + anim.dl * e; v.lat = anim.a.lat + (anim.b.lat - anim.a.lat) * e; v.s = Math.exp(Math.log(anim.a.s) + (Math.log(anim.b.s) - Math.log(anim.a.s)) * e);
      if (k >= 1) { anim = null; moviendo = false; } vista = true;
    }
    const E = escena();
    if (vista || sucio || Math.abs(E.ahora - solT) > 30e3) {
      limita(); vista = sucio = false; solT = +E.ahora;
      if (fondo?.listo) { fondo.pinta(v, W, H, dpr, sol(E.ahora)); fondo.pideDetalle(v.s, dpr, () => pide(true)); }
      pintaBase(E.capas, E.ahora);
    }
    pintaObjetos(E);
    if (anim) pide(true);
  }
  function finMovimiento() { moviendo = false; pide(true); }

  /* ---------- Gestos ---------- */
  const dedos = new Map(); let ini = null, reposo;
  const zoomEn = (f, x, y) => {
    anim = null; const s0 = v.s; v.s *= f; limita(); const k = v.s / s0;
    const q = 1 - 1 / k; v.lon += (x - W / 2) / s0 * DEG * q; v.lat -= (y - H / 2) / s0 * DEG * q;
    moviendo = true; clearTimeout(reposo); reposo = setTimeout(finMovimiento, 160); pide(true);
  };
  const xy = e => { const r = cvT.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const cercano = (x, y, d) => { let m = null, dm = d; for (const b of blancos) { const q = Math.hypot(b.x - x, b.y - y); if (q < dm) { dm = q; m = b; } } return m; };
  cvT.addEventListener("pointerdown", e => { cvT.setPointerCapture(e.pointerId); dedos.set(e.pointerId, xy(e)); ini = { p: xy(e), arrastra: dedos.size > 1 }; anim = null; });
  cvT.addEventListener("pointermove", e => {
    const p = xy(e);
    if (!dedos.has(e.pointerId)) { cvT.style.cursor = cercano(...p, 16) ? "pointer" : ""; return; }
    const a = dedos.get(e.pointerId);
    if (!ini.arrastra && Math.hypot(p[0] - ini.p[0], p[1] - ini.p[1]) < 5) return;
    if (!ini.arrastra) { ini.arrastra = true; alMover?.(); }
    moviendo = true;
    if (dedos.size === 1) {
      const c = v.modo === "globo" ? Math.max(.25, Math.cos(v.lat * RAD)) : 1;
      v.lon -= (p[0] - a[0]) / v.s * DEG / c; v.lat += (p[1] - a[1]) / v.s * DEG;
    } else {
      const otro = [...dedos].find(([k]) => k !== e.pointerId)[1], d0 = Math.hypot(a[0] - otro[0], a[1] - otro[1]), d1 = Math.hypot(p[0] - otro[0], p[1] - otro[1]);
      if (d0 > 0) zoomEn(d1 / d0, (p[0] + otro[0]) / 2, (p[1] + otro[1]) / 2);
      v.lon -= (p[0] - a[0]) / 2 / v.s * DEG; v.lat += (p[1] - a[1]) / 2 / v.s * DEG;
    }
    dedos.set(e.pointerId, p); pide(true);
  });
  const suelta = e => {
    if (!dedos.delete(e.pointerId)) return;
    if (e.type === "pointerup" && ini && !ini.arrastra) { const b = cercano(...xy(e), 24); if (b) alElegir(b.tipo, b.id); else alVacio(); }
    if (!dedos.size) finMovimiento();
  };
  cvT.addEventListener("pointerup", suelta); cvT.addEventListener("pointercancel", suelta);
  cvT.addEventListener("wheel", e => { e.preventDefault(); alMover?.(); zoomEn(Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0016)), ...xy(e)); }, { passive: false });
  cvT.addEventListener("dblclick", e => zoomEn(1.8, ...xy(e)));
  cvT.addEventListener("keydown", e => {
    const d = 60 / v.s * DEG, m = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] }[e.key];
    if (m) { v.lon += m[0]; v.lat += m[1]; alMover?.(); } else if (e.key === "+") v.s *= 1.3; else if (e.key === "-") v.s /= 1.3; else return;
    e.preventDefault(); anim = null; pide(true);
  });

  const api = {
    vista: v, repinta: pide, get conTextura() { return !!fondo; },
    irA(lon, lat, s = v.s, ms = 650) {
      s = Math.min(sMax(), Math.max(sMin(), s));
      if (quieto.matches || !ms) { anim = null; Object.assign(v, { lon, lat, s }); pide(true); return; }
      const m = v.modo === "plano" ? Math.max(0, 90 - H / 2 / s * DEG) : 89;
      anim = { a: { ...v }, b: { lat: Math.min(m, Math.max(-m, lat)), s }, dl: normLon(lon - v.lon), ms }; moviendo = true; pide(true);
    },
    acercar(f) { api.irA(v.lon, v.lat, v.s * f, 250); },
    base: base0,
    mundo() { api.irA(v.modo === "plano" ? 0 : v.lon, v.modo === "plano" ? 0 : 20, v.modo === "plano" ? sMin() : base0()); },
    modo(m, lon, lat) { v.modo = m; Object.assign(v, { lon, lat }); v.s = base0(); anim = null; sucio = true; pide(true); }
  };
  new ResizeObserver(() => {
    const r = caja.getBoundingClientRect(); if (!r.width || !r.height) return;
    const k = W ? v.s / base0() : 1; W = r.width; H = r.height; dpr = Math.min(2, devicePixelRatio || 1);
    for (const c of [cvT, cvB, cvF]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    v.s = base0() * k; sucio = true; pide(true);
  }).observe(caja);
  fondo?.carga("").then(() => { sucio = true; pide(true); }, () => {});
  return api;
}
