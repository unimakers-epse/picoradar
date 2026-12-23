/* Satélites con uso de aficionado. Frecuencias en MHz.
   Fuentes: listas de AMSAT de satélites FM (17-12-2026) y lineales (21-2-2026), y SatNOGS DB (23-12-2026) para los marcados con «verificar».
   ul/dl: número o [mín, máx]. inv: transpondedor inversor. tono: CTCSS de subida en Hz.
   amsat: cómo empieza su nombre en status.amsat.org, si es distinto. */
const R = (nombre, ul, dl, extra = {}) => ({ nombre, ul, dl, modo: "FM", ...extra });
const L = (nombre, ul, dl, extra = {}) => ({ nombre, ul, dl, inv: true, modo: "LSB ↑ / USB ↓", ...extra });
const B = (nombre, dl, modo) => ({ nombre, dl, modo });

export const TIPOS = { fm: "FM", lin: "Lineal", dig: "Digital", tlm: "Telemetría" };

const TEVEL = [63217, 63219, 63218, 63213, 63214, 63215, 63238, 63239, 63237].map((id, i) => ({
  id, n: "TEVEL2-" + (i + 1), tipo: "fm", tr: [R("Repetidor FM", 145.970, 436.400), B("Baliza", 436.400, "BPSK 9600")],
  nota: "Los nueve TEVEL2 comparten frecuencias. Sus responsables avisan de reinicios que apagan el repetidor."
}));

export const CATALOGO = [
  { id: 25544, n: "ISS", tipo: "fm", tr: [R("Repetidor FM", 145.990, 437.800, { tono: 67 }), { nombre: "APRS / digipeater", ul: 145.825, dl: 145.825, modo: "AFSK 1200" }, B("Voz y SSTV", 145.800, "FM")], nota: "La voz de la tripulación y el SSTV son ocasionales. El repetidor se apaga en atraques y paseos espaciales." },
  { id: 27607, n: "SO-50", tipo: "fm", tr: [R("Repetidor FM", 145.850, 436.795, { tono: 67 })], nota: "Antes de usarlo hay que armar su temporizador de 10 minutos: portadora de 2 segundos con tono de 74,4 Hz." },
  { id: 61781, n: "AO-123", tipo: "fm", tr: [R("Repetidor FM", 145.850, 435.400, { tono: 67 })] },
  { id: 43017, n: "AO-91", tipo: "fm", tr: [R("Repetidor FM", 435.250, 145.960)], nota: "Batería muy degradada: AMSAT pide no transmitirle cuando está en eclipse. Ya no necesita tono." },
  { id: 101101, n: "SO-131", tipo: "fm", tr: [R("Repetidor FM", 145.925, 436.888)], nota: "Los miércoles sus responsables piden solo señales digitales, sin voz analógica." },
  { id: 101102, n: "SO-132", tipo: "fm", tr: [R("Repetidor FM", 29.472, 436.665)], nota: "HADES-L. Subida en 10 metros y bajada en 70 centímetros." },
  { id: 67291, n: "RS95S", tipo: "fm", tr: [R("Repetidor FM", 145.920, 436.950, { tono: 67 }), B("SSTV", 436.950, "FM")], nota: "QMR-KWT-2. En pruebas: se activa por temporadas." },
  { id: 40908, n: "LilacSat-2", amsat: ["CAS-3H", "LILACSAT-2"], tipo: "fm", tr: [R("Repetidor FM", 144.350, 437.200)], nota: "Sin horario fijo. Con el repetidor apagado emite telemetría en 437,200." },
  { id: 43678, n: "PO-101", tipo: "fm", tr: [R("Repetidor FM", 437.500, 145.900, { tono: 141.3 })], nota: "Se activa por horario. AMSAT avisa de que parece estar fallando." },
  { id: 22825, n: "AO-27", tipo: "fm", verificar: true, tr: [R("Repetidor FM", 145.850, 436.795)], nota: "No figura en la lista FM de AMSAT. Solo se enciende unos minutos por órbita." },
  ...TEVEL,
  { id: 44909, n: "RS-44", tipo: "lin", tr: [L("Transpondedor V/U", [145.935, 145.995], [435.610, 435.670]), B("Baliza", 435.605, "CW")], nota: "Órbita alta: pases largos y una huella enorme, ideal para DX." },
  { id: 7530, n: "AO-7", tipo: "lin", tr: [L("Modo B (U/V)", [432.125, 432.175], [145.925, 145.975]), { nombre: "Modo A (V/A)", ul: [145.850, 145.950], dl: [29.400, 29.500], modo: "USB ↑ / USB ↓" }, B("Baliza modo A", 29.502, "CW")], nota: "Lanzado en 1974. Solo funciona al sol y alterna entre los modos A y B." },
  { id: 24278, n: "FO-29", tipo: "lin", tr: [L("Transpondedor V/U", [145.900, 146.000], [435.800, 435.900]), B("Baliza", 435.795, "CW")], nota: "Se activa por horario y se apaga si baja la tensión." },
  { id: 39444, n: "AO-73", tipo: "lin", tr: [L("Transpondedor U/V", [435.130, 435.150], [145.950, 145.970]), B("Telemetría", 145.935, "BPSK 1200")], nota: "FUNcube-1. Transpondedor activo en eclipse." },
  { id: 43803, n: "JO-97", tipo: "lin", tr: [L("Transpondedor U/V", [435.100, 435.120], [145.855, 145.875])], nota: "La telemetría ya no funciona." },
  { id: 44881, n: "TO-108", tipo: "lin", tr: [L("Transpondedor U/V", [435.270, 435.290], [145.915, 145.935]), B("Baliza", 145.910, "CW")], nota: "Transpondedor intermitente: unos 2 s encendido y 5 s apagado." },
  { id: 43700, n: "QO-100", tipo: "lin", tr: [{ nombre: "Banda estrecha (S/X)", ul: [2400.000, 2400.500], dl: [10489.500, 10490.000], modo: "USB ↑ / USB ↓" }], nota: "Geoestacionario en 25,9° E: siempre visible desde España y sin Doppler apreciable. Hace falta parabólica." },
  { id: 59112, n: "SONATE-2", tipo: "dig", verificar: true, tr: [{ nombre: "APRS / digipeater", ul: 145.825, dl: 145.825, modo: "AFSK 1200" }, B("SSTV", 145.880, "FM")], nota: "Órbita muy baja: actualiza los elementos a menudo." },
  { id: 67683, n: "KNACKSAT-2", tipo: "dig", verificar: true, tr: [{ nombre: "Digipeater", ul: 145.825, dl: 145.825, modo: "FSK 9600" }] },
  { id: 26931, n: "NO-44", tipo: "dig", verificar: true, tr: [{ nombre: "APRS / digipeater", ul: 145.825, dl: 145.825, modo: "AFSK 1200" }], nota: "PCSAT, en órbita desde 2001. Sin batería: solo funciona al sol." },
  { id: 62394, n: "CroCube", tipo: "dig", verificar: true, tr: [{ nombre: "Digipeater", ul: 436.775, dl: 436.775, modo: "GFSK 9600" }, B("Baliza", 436.775, "CW")] },
  { id: 60237, n: "GRBBeta", tipo: "dig", verificar: true, tr: [{ nombre: "Digipeater UHF", ul: 436.785, dl: 436.785, modo: "GFSK 9600" }, { nombre: "Digipeater VHF", ul: 145.935, dl: 145.935, modo: "GFSK 9600" }] },
  { id: 62391, n: "LASARsat", tipo: "dig", verificar: true, tr: [{ nombre: "Digipeater", ul: 436.925, dl: 436.925, modo: "GFSK 9600" }, B("Baliza", 436.925, "CW")] },
  { id: 69935, n: "KOSTKA", tipo: "dig", verificar: true, tr: [{ nombre: "Digipeater", ul: 436.870, dl: 436.870, modo: "GFSK 9600" }, B("Baliza", 436.870, "CW")] },
  { id: 101098, n: "AO-129", tipo: "dig", verificar: true, tr: [{ nombre: "Digipeater", ul: 435.900, dl: 435.900, modo: "FSK 9600" }], nota: "ERMINAZ-2U." },
  { id: 101095, n: "AO-130", tipo: "dig", verificar: true, tr: [{ nombre: "Digipeater", ul: 145.920, dl: 145.920, modo: "FSK 9600" }], nota: "ERMINAZ-2V." },
  { id: 53109, n: "IO-117", tipo: "dig", verificar: true, tr: [{ nombre: "Digipeater", ul: 435.310, dl: 435.310, modo: "GMSK 1200" }], nota: "Órbita media, a unos 6000 km: contactos transoceánicos." },
  { id: 48274, n: "CSS Tianhe", amsat: ["CSS"], tipo: "dig", verificar: true, tr: [{ nombre: "APRS", ul: 145.825, dl: 145.825, modo: "AFSK 1200" }], nota: "Estación espacial china. Se ve a simple vista." },
  { id: 100470, n: "JAMX01", tipo: "fm", verificar: true, tr: [R("Repetidor FM", 145.950, 435.500), B("SSTV y baliza de voz", 435.175, "FM")] },
  { id: 57180, n: "Monitor-3", amsat: ["RS58S"], tipo: "tlm", verificar: true, tr: [B("SSTV (Robot 36)", 435.290, "FM")], nota: "Emite imágenes SSTV por temporadas." },
  { id: 57172, n: "UMKA-1", amsat: ["RS40S"], tipo: "tlm", verificar: true, tr: [B("SSTV y telemetría", 437.625, "FM")] },
  { id: 43770, n: "AO-95", tipo: "tlm", tr: [], nota: "Receptor averiado: sin repetidor útil." }
];
const porId = new Map(CATALOGO.map(c => [c.id, c]));

/* Ficha propia o, si no la hay, una hecha con los transmisores de SatNOGS. */
export function fichaDe(id, tx) {
  if (porId.has(id)) return porId.get(id);
  if (!tx?.length) return null;
  const tr = tx.slice().sort((a, b) => (b.ul != null) - (a.ul != null)), doble = tr.filter(t => t.ul != null && t.dl != null);
  return { id, tr, auto: true, tipo: doble.some(t => t.inv) ? "lin" : doble.some(t => /^FM/.test(t.modo)) ? "fm" : doble.length ? "dig" : "tlm" };
}
/* «DOSAAF-85 (RS-44)» se queda en RS-44; «ISS (ZARYA)» viene ya resuelto en la ficha. */
export function nombreCorto(n) {
  const m = n.match(/\(([^)]+)\)\s*$/);
  return m && /^[A-Z]+-?\d/.test(m[1]) ? m[1] : n.replace(/\s*\(.*$/, "");
}
