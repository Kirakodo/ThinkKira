// Baut die Web-Werkzeuge der Firmware-Repos ins Programm ein, genau wie auf devsven.de:
//   <link rel="stylesheet" href="…?asset=thinkkira-config.css"> <div id="tk-config" data-firmware="…"></div> <script type="module" src="…">
// Die Werkzeuge werden nicht neu geschrieben: JS und CSS kommen unverändert aus dem neuesten Release.
// Jedes Werkzeug bleibt nach dem ersten Öffnen im Speicher (Verbindung und Eingaben bleiben erhalten).
// Beim Wechsel des Geräts werden die Werkzeuge des alten Geräts entfernt (M5 und SX benutzen dieselben ids).
import { firmwareAdresse, werkzeugText } from "./quelle.js";

const offen = new Map(); // "m5:config" -> { box, fertig: Promise }
let aktivesGeraet = null;

export function geraetWechseln(g) {
  if (aktivesGeraet === g.id) return;
  for (const { box } of offen.values()) box.remove();
  offen.clear();
  document.querySelectorAll("style[data-tk-werkzeug]").forEach((s) => s.remove());
  aktivesGeraet = g.id;
}

async function laden(g, w, box) {
  if (w.css) {
    const css = await werkzeugText(g, w.css);
    const st = document.createElement("style");
    st.dataset.tkWerkzeug = `${g.id}:${w.css}`;
    st.textContent = css;
    document.head.append(st);
  }
  const js = await werkzeugText(g, w.js);
  const url = URL.createObjectURL(new Blob([js], { type: "text/javascript" }));
  try {
    await import(/* @vite-ignore */ url);
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
}

// Zeigt das Werkzeug `art` (loader, config, designer, karte) von Gerät g in `bereich`. Gibt false zurück, wenn es fehlt.
export function zeigen(g, art, bereich, meldung) {
  geraetWechseln(g);
  for (const [k, { box }] of offen) box.hidden = k !== `${g.id}:${art}`;
  const w = g.werkzeuge[art];
  if (!w) return false;
  const key = `${g.id}:${art}`;
  if (!offen.has(key)) {
    const box = document.createElement("div");
    box.className = "tk-werkzeug";
    const ziel = document.createElement("div");
    ziel.id = w.id;
    ziel.dataset.firmware = firmwareAdresse(g);
    const lade = document.createElement("p");
    lade.className = "tk-laden";
    lade.textContent = meldung.laden;
    box.append(lade, ziel);
    bereich.append(box);
    const fertig = laden(g, w, box)
      .then(() => lade.remove())
      .catch((e) => {
        lade.className = "alert alert-danger";
        lade.textContent = `${meldung.fehler} ${e.message}`;
        offen.delete(key); // beim nächsten Öffnen neu versuchen
        setTimeout(() => box.remove(), 8000);
      });
    offen.set(key, { box, fertig });
  }
  offen.get(key).box.hidden = false;
  return true;
}

export function alleVerstecken() {
  for (const { box } of offen.values()) box.hidden = true;
}

// Alle geladenen Werkzeuge schließen (z. B. neue WLAN-Adresse: die Werkzeuge lesen sie beim Laden)
export function alleSchliessen() {
  for (const { box } of offen.values()) box.remove();
  offen.clear();
  document.querySelectorAll("style[data-tk-werkzeug]").forEach((s) => s.remove());
  aktivesGeraet = null;
}
