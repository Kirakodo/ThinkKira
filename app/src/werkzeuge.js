// Baut die Web-Werkzeuge der Firmware-Repos ins Programm ein, genau wie auf devsven.de:
//   <link rel="stylesheet" href="…?asset=thinkkira-config.css"> <div id="tk-config" data-firmware="…"></div> <script type="module" src="…">
// Die Werkzeuge werden nicht neu geschrieben: JS und CSS kommen aus dem neuesten Release.
// Seit 23.12.2026 hat jedes Gerät seine eigenen Werkzeuge (Sven: alle Geräte gleichzeitig bearbeiten). Jede Ausgabe
// bekommt ihren eigenen Host, USB-Zugriff und Suchbereich (instanz): Umschalten verliert nichts, und mehrere Loader
// können gleichzeitig aufspielen.
import { firmwareAdresse, werkzeugText } from "./quelle.js";
import { hostFuer } from "./verbindung.js";
import { serialFuer } from "./waehler.js";
import { t } from "./sprache.js";
import { protokoll } from "./protokoll.js";

const offen = new Map(); // "<gerät>|m5:config" -> Eintrag { g, art, key, box, fertig, bereit, fehler, veraltet }
const instanzen = (window.__tkInstanz = {});
let nr = 0;

// ---------- Eine Ausgabe eines Werkzeugs ----------
const ENTWURF = /^thinkkira-(sx-|gat-)?design$/; // je Gerät ein eigener Entwurf
const KARTE = /^thinkkira-(waypoints|tracks?|routes?)$/; // Wegpunkte, Tracks, Routen: für alle Geräte gemeinsam

function speicherFuer(e) {
  const eigen = (k) => (ENTWURF.test(k) && e.key ? `${k}@${e.key}` : null);
  return {
    getItem: (k) => (eigen(k) && localStorage.getItem(eigen(k))) ?? localStorage.getItem(k),
    setItem(k, v) {
      const alt = localStorage.getItem(k);
      if (eigen(k)) localStorage.setItem(eigen(k), v);
      localStorage.setItem(k, v); // Entwurf: Vorlage für ein Gerät, das noch keinen eigenen hat
      // Andere offene Karten kennen die Änderung nicht und würden sie überschreiben: beim nächsten Zeigen neu laden
      if (KARTE.test(k) && alt !== String(v)) for (const x of offen.values()) if (x.art === "karte" && x !== e) x.veraltet = true;
    },
    removeItem: (k) => localStorage.removeItem(k),
  };
}

function instanz(e) {
  const fremd = (x) => x?.closest?.(".tk-werkzeug") && !e.box.contains(x);
  const qsa = (s) => [...new Set([...e.box.querySelectorAll(s), ...document.querySelectorAll(s)])].filter((x) => !fremd(x));
  return {
    host: hostFuer(e.key, e.art === "loader" ? 0 : 1),
    serial: serialFuer(e.key, e.g.id),
    speicher: speicherFuer(e),
    byId: (id) => qsa("#" + CSS.escape(id))[0] ?? null,
    qs: (s) => qsa(s)[0] ?? null,
    qsa,
    teile: flashTeile,
    // M5: 460800 statt 921600, sein USB-Chip (CH340) verliert bei vollem Tempo offenbar Daten. SX hängt direkt am USB
    tempo: () => e.tempo || (e.g.id === "m5" ? 460800 : 921600),
    verbinden: (lader) => laderVerbinden(e, lader),
    pruefen: (lader) => geraetPruefen(e, lader),
    ablage(x) {
      if (x.classList?.contains("tk-toast")) (e.meldung = x), (x.hidden = !!e.leise);
      document.body.append(x);
    },
  };
}

// Loader-Werkzeug mit dem Gerät verbinden. Beim automatischen Aufspielen nicht aus dem Flash lesen: Dabei kam am M5
// (CH340, 921600 Baud) nichts mehr an, und esptool wartet 100 s (Svens M5, 24.12.2026). Es wären nur Infos zur Anzeige.
function laderVerbinden(e, lader) {
  lader.FLASH_READ_TIMEOUT = 8000;
  const zeile = (x) => /baud|stub|chip is|unable|warning|reset|error/i.test(x) && protokoll("esptool:", x);
  lader.terminal = { clean() {}, write() {}, writeLine: zeile };
  if (e.auto) lader.readFlash = async (_adresse, laenge) => new Uint8Array(laenge).fill(255);
  return lader.main();
}

// Letzte Prüfung direkt vor dem Löschen oder Schreiben: Ist das wirklich das Gerät aus der Liste? Verglichen wird die
// Chip-Nummer (ESP32-S3: eFuse BLOCK2, 16 Bytes), die auch die Firmware als device_id meldet. Reihenfolge der Bytes egal.
const EFUSE_ID = 0x6000705c;
async function geraetPruefen(e, lader) {
  if (!/^[0-9a-f]{32}$/.test(e.key)) return lader; // neues Gerät oder Chip-Nummer unbekannt
  const ist = [];
  for (let i = 0; i < 4; i++) {
    const w = await lader.readReg(EFUSE_ID + 4 * i);
    for (let k = 0; k < 4; k++) ist.push(((w >>> (8 * k)) & 255).toString(16).padStart(2, "0"));
  }
  if (ist.every((x) => x === ist[0])) return lader; // nicht gebrannt
  if (ist.sort().join() === e.key.match(/../g).sort().join()) return lader;
  e.falsch = true;
  protokoll("Falsches Gerät am Anschluss, nichts geschrieben:", e.key.slice(0, 8));
  throw Object.assign(new Error(t("pFalsch")), { de: true });
}

// Das komplette Abbild füllt auch den Bereich der gemerkten Werte (NVS: Bluetooth-Kopplung, SX-Design) mit 0xFF.
// Ist er leer, diese Lücke auslassen, dann bleiben die Werte beim Aktualisieren erhalten. Sicherungen haben dort Inhalt.
const NVS = [0x9000, 0xe000];
export function flashTeile(data, address) {
  if (address !== 0 || data.length < 0x10000 || data.subarray(...NVS).some((b) => b !== 0xff)) return [{ data, address }];
  return [{ data: data.slice(0, NVS[0]), address: 0 }, { data: data.slice(NVS[1]), address: NVS[1] }];
}

// Zugriffe auf Fenster-weite Dinge auf die eigene Ausgabe umlenken
export function umlenken(js, id) {
  const i = "__tkEigen";
  return (
    `const ${i}=window.__tkInstanz[${JSON.stringify(id)}];` +
    js
      .replace(/\bwindow\.ThinkKiraHost\b/g, `${i}.host`)
      .replace(/\bnavigator\.serial\b/g, `${i}.serial`)
      .replace(/\bdocument\.getElementById\(/g, `${i}.byId(`)
      .replace(/\bdocument\.querySelector\(/g, `${i}.qs(`)
      .replace(/\bdocument\.querySelectorAll\(/g, `${i}.qsa(`)
      .replace(/(\bwindow\.)?\blocalStorage\.(getItem|setItem|removeItem)\(/g, `${i}.speicher.$2(`)
      .replace(/\bdocument\.body\.append\(/g, `${i}.ablage(`)
      .replace(/\bawait\s+(?!this\b)([\w$]+)\.(eraseFlash\(\)|writeFlash\(\{)/g, `await (await ${i}.pruefen($1)).$2`)
      .replace(/\bawait\s+(?!this\b)([\w$]+)\.main\(\)/g, `await ${i}.verbinden($1)`)
      .replace(/\bbaudrate:\s*(?:921600|921_600|921600\.0|9216e2)\b/g, `baudrate:${i}.tempo()`)
      .replace(/fileArray:\s*\[\s*\{\s*data(?::\s*([\w$]+))?,\s*address(?::\s*([\w$]+))?\s*\}\s*\]/g, (_, d, a) => `fileArray:${i}.teile(${d || "data"},${a || "address"})`)
  );
}

const texte = new Map(); // Adresse -> { zeit, text }: weitere Geräte des gleichen Typs laden nicht noch einmal
function text(g, name) {
  const k = `${g.id}/${name}`;
  const da = texte.get(k);
  if (da && Date.now() - da.zeit < 10 * 60000) return da.text;
  const p = werkzeugText(g, name);
  texte.set(k, { zeit: Date.now(), text: p });
  p.catch(() => texte.delete(k));
  return p;
}

async function laden(e) {
  const { g, art } = e;
  const w = g.werkzeuge[art];
  const stil = `${g.id}:${w.css}`;
  if (w.css && !document.querySelector(`style[data-tk-werkzeug="${stil}"]`)) {
    const css = await text(g, w.css);
    if (!document.querySelector(`style[data-tk-werkzeug="${stil}"]`)) {
      const st = document.createElement("style");
      st.dataset.tkWerkzeug = stil;
      st.media = g.id === stilTyp ? "all" : "not all";
      st.textContent = css;
      document.head.append(st);
    }
  }
  let js = await text(g, w.js);
  if (art === "loader" && !js.includes("tk-devbar")) js = js.replace('"card card-body mb-3"', '"tk-devbar card card-body mb-3"'); // SX: Geräte-Leiste ohne eigene Klasse
  const id = String(++nr);
  instanzen[id] = instanz(e);
  e.serial = instanzen[id].serial;
  const url = URL.createObjectURL(new Blob([umlenken(js, id)], { type: "text/javascript" }));
  try {
    await import(/* @vite-ignore */ url);
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
}

// Stylesheets nur vom gezeigten Gerätetyp benutzen (M5, SX und GAT haben gleiche Klassennamen)
let stilTyp = "";
export function stil(typ) {
  stilTyp = typ;
  document.querySelectorAll("style[data-tk-werkzeug]").forEach((s) => (s.media = s.dataset.tkWerkzeug.startsWith(typ + ":") ? "all" : "not all"));
}

// Werkzeug `art` von Gerät `key` (Typ g) holen, beim ersten Mal laden. key "" = ohne Gerät. null, wenn es fehlt.
export function werkzeug(g, art, key, wohin) {
  const w = g.werkzeuge[art];
  if (!w) return null;
  const k = `${key}|${g.id}:${art}`;
  if (offen.has(k)) return offen.get(k);
  const box = document.createElement("div");
  box.className = "tk-werkzeug";
  box.hidden = true;
  const ziel = document.createElement("div");
  ziel.id = w.id;
  ziel.dataset.firmware = firmwareAdresse(g);
  const lade = document.createElement("p");
  lade.className = "tk-laden";
  lade.textContent = t("laden");
  box.append(lade, ziel);
  wohin.append(box);
  const e = { g, art, key, box, bereit: false, fehler: "", veraltet: false };
  offen.set(k, e);
  if (art === "config") ungespeichertMerken(e);
  e.fertig = laden(e)
    .then(() => {
      e.bereit = true;
      lade.remove();
    })
    .catch((f) => {
      e.fehler = `${t("fehler")} ${f.message}`;
      lade.className = "alert alert-danger";
      lade.textContent = e.fehler;
      offen.delete(k); // beim nächsten Öffnen neu versuchen
      setTimeout(() => box.remove(), 8000);
    });
  return e;
}

// Überträgt die Karte gerade etwas?
const kartLaeuft = (e) => [...e.box.querySelectorAll("button:disabled")].some((b) => /^(Lädt|Wird gelesen|Loading|Reading)/i.test(b.textContent.trim())) || !!e.box.querySelector(".progress-bar-animated");

// Zeigt das Werkzeug und versteckt die anderen. Gibt false zurück, wenn es fehlt.
let wartet = null;
export function zeigen(g, art, bereich, key) {
  clearInterval(wartet);
  stil(g.id);
  let e = werkzeug(g, art, key, bereich);
  if (e?.veraltet) {
    if (kartLaeuft(e)) {
      wartet = setInterval(() => !e.box.hidden && !kartLaeuft(e) && zeigen(g, art, bereich, key), 1500);
    } else {
      offen.delete(`${key}|${g.id}:${art}`);
      e.box.remove();
      e = werkzeug(g, art, key, bereich);
    }
  }
  for (const x of offen.values()) if (x.art !== "loader") x.box.hidden = x !== e;
  if (e) e.box.inert = e.veraltet; // überträgt noch und kennt neue Wegpunkte nicht: gleich neu geladen
  return !!e;
}

export function alleVerstecken() {
  clearInterval(wartet);
  for (const x of offen.values()) if (x.art !== "loader") x.box.hidden = true;
}

// Meldungen des Werkzeugs unten rechts aus- und einschalten (automatisches Aufspielen: Der Stand steht in der Liste)
export function leise(e, an) {
  e.leise = an;
  if (!e.meldung) return;
  if (!an) e.meldung.replaceChildren();
  e.meldung.hidden = an;
}

// Hängendes Werkzeug aufgeben: Es verliert seinen Anschluss, das Gerät startet neu. Beim nächsten Mal wird es frisch geladen.
export async function verwerfen(e, wecken = true) {
  for (const [k, x] of offen) if (x === e) offen.delete(k);
  e.box.remove();
  e.meldung?.remove();
  await e.serial?.aufraeumen({ aufgeben: true, wecken });
}

// Einstellungen eines Geräts wurden woanders geändert („Alle Geräte“): beim nächsten Öffnen neu lesen
export function einstellungenVeraltet(key) {
  for (const e of offen.values()) if (e.art === "config" && e.key === key && !dirty.has(key)) e.veraltet = true;
}

export const loaderListe = () => [...offen.values()].filter((e) => e.art === "loader");

// ---------- Nicht gespeicherte Eingaben in den Einstellungen ----------
const dirty = new Set(); // key
const dirtyHoerer = new Set();
export const ungespeichert = (key) => dirty.has(key);
export const beiUngespeichert = (fn) => dirtyHoerer.add(fn);
export function setzeUngespeichert(key, an) {
  if (dirty.has(key) === an) return;
  if (an) dirty.add(key);
  else dirty.delete(key);
  dirtyHoerer.forEach((fn) => fn());
}
const SPEICHERN = "button:has(> .fa-save)";
function ungespeichertMerken(e) {
  if (!e.key) return;
  const geaendert = (ev) => {
    if (!ev.isTrusted || ev.target.matches("[type=search],[type=file]")) return;
    const seite = ev.target.closest(".tk-e-inhalt") || e.box;
    if (seite.contains(ev.target) && seite.querySelector(SPEICHERN)) setzeUngespeichert(e.key, true);
  };
  e.box.addEventListener("input", geaendert);
  e.box.addEventListener("change", geaendert);
  e.box.addEventListener("click", (ev) => ev.target.closest(SPEICHERN) && setTimeout(() => !e.box.querySelector(".is-invalid") && setzeUngespeichert(e.key, false)), true); // vor dem Werkzeug: Es tauscht beim Speichern das Symbol im Knopf
}

// Gleiche Werkzeuge haben gleiche ids: Tipp auf eine Beschriftung immer im eigenen Werkzeug auslösen
document.addEventListener(
  "click",
  (ev) => {
    const l = ev.target.closest?.(".tk-werkzeug label[for]");
    if (!l || ev.target.closest("input,select,button,a")) return;
    const feld = l.closest(".tk-werkzeug").querySelector("#" + CSS.escape(l.htmlFor));
    if (!feld || feld === l.control) return;
    ev.preventDefault();
    if (/^(checkbox|radio)$/.test(feld.type)) feld.click();
    else feld.focus();
  },
  true,
);
