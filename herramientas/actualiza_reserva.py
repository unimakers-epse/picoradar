#!/usr/bin/env python3
"""Regenera los dos archivos de reserva de datos/:

  orbitas.csv   elementos orbitales de CelesTrak, por si el navegador no puede descargarlos
  satnogs.json  transmisores de SatNOGS DB (su API no admite peticiones desde otras webs)

Uso, desde la carpeta del proyecto:  python3 herramientas/actualiza_reserva.py
No lo ejecutes más de una vez cada 2 horas: CelesTrak bloquea a quien insiste.
"""
import csv, datetime, io, json, pathlib, re, time, urllib.error, urllib.request

RAIZ = pathlib.Path(__file__).resolve().parent.parent
GP = "https://celestrak.org/NORAD/elements/gp.php?{}&FORMAT=csv"
TX = "https://db.satnogs.org/api/transmitters/?format=json"
# Bandas de aficionado por satélite, en MHz
BANDAS = [(28, 29.7), (144, 146), (430, 440), (1240, 1300), (2300, 2450), (5650, 5850), (10450, 10500), (24000, 24250)]


def baja(url):
    pet = urllib.request.Request(url, headers={"User-Agent": "PicoRadar"})
    with urllib.request.urlopen(pet, timeout=120) as r:
        return r.read().decode()


def extras():
    """Los satélites que js/datos.js pide aparte porque no están en el grupo de aficionados."""
    m = re.search(r"EXTRAS = \[([\d, ]+)\]", (RAIZ / "js/datos.js").read_text())
    return [int(x) for x in m[1].split(",")]


def mhz(a, b):
    if not a:
        return None
    return [a / 1e6, b / 1e6] if b and b != a else a / 1e6


def en_banda(v):
    x = v[0] if isinstance(v, list) else v
    return x is not None and any(a <= x <= b for a, b in BANDAS)


def main():
    texto = baja(GP.format("GROUP=amateur")).strip().splitlines()
    for n in extras():
        time.sleep(1)
        try:
            texto += baja(GP.format(f"CATNR={n}")).strip().splitlines()[1:]
        except urllib.error.HTTPError as e:
            if e.code != 404:
                raise
            print("CelesTrak ya no tiene datos de", n)
    filas = list(csv.DictReader(io.StringIO("\n".join(texto))))
    if len(filas) < 50:
        raise SystemExit("CelesTrak ha devuelto muy pocos satélites; no se cambia nada.")
    (RAIZ / "datos/orbitas.csv").write_text("\n".join(texto) + "\n")

    ids, sats = {int(f["NORAD_CAT_ID"]) for f in filas}, {}
    for t in json.loads(baja(TX)):
        if t["norad_cat_id"] not in ids or not t["alive"] or t["status"] != "active":
            continue
        x = {"nombre": t["description"], "ul": mhz(t["uplink_low"], t["uplink_high"]), "dl": mhz(t["downlink_low"], t["downlink_high"]), "modo": t["mode"] or ""}
        if t["invert"]:
            x["inv"] = True
        if en_banda(x["dl"]) or en_banda(x["ul"]):
            sats.setdefault(t["norad_cat_id"], []).append({k: v for k, v in x.items() if v is not None})
    hoy = datetime.date.today().isoformat()
    (RAIZ / "datos/satnogs.json").write_text(json.dumps({"fecha": hoy, "sats": sats}, ensure_ascii=False, separators=(",", ":")))
    print(len(filas), "satélites,", len(sats), "con transmisores")


if __name__ == "__main__":
    main()
