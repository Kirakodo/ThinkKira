// Zentrale Geräte-Verbindungen des Programms (Sven 20.12.: einmal verbinden, Geräte merken, im Hintergrund neu verbinden;
// später am 20.12.: alle Geräte gleichzeitig verbunden, oben umschalten, „Für alle übernehmen“).
// Das Programm hält je Gerät EINE echte Verbindung (WLAN, Bluetooth oder USB). Eines davon ist „aktiv“: das bearbeiten
// die Werkzeuge. Jedes Werkzeug bekommt über window.ThinkKiraHost.transport() einen eigenen „virtuellen“
// Meshtastic-Transport (gleiche Form wie @meshtastic/transport-*: toDevice, fromDevice, disconnect). Pakete vom Gerät
// gehen an alle virtuellen Transporte dieses Geräts, Pakete der Werkzeuge gehen über seine Verbindung raus.
import "./geraet/shim.js"; // process/Buffer für die Meshtastic-Bibliothek, vor deren Laden
import { istAndroid } from "./plattform.js";
import { t } from "./sprache.js";
import { geraeteSuchen, wlanHost, wlanHostSetzen, netzErlaubnis, ERLAUBNIS_FEHLT } from "./netz.js";

const KEY = "tk-gemerkt";
const KEY_AKTIV = "tk-aktiv";
const S = { GETRENNT: 2, VERBINDE: 3, VERBUNDEN: 5, KONFIGURIERT: 7 };

const verbindungen = new Map(); // id -> Verbindung (verbunden oder gerade verbindend)
const hoerer = new Set();
let aktivId = localStorage.getItem(KEY_AKTIV) || null;
let wechselt = false; // beim Umschalten kurz „nicht verbunden“ melden, damit die Werkzeuge neu verbinden
let verbindetGerade = null; // laufender Verbindungsaufbau ohne bekannte id (Auswahlfenster)
let letzterFehler = "";
const getrenntVomNutzer = new Set(); // ids, die Sven selbst getrennt hat (kein Neu-Verbinden)

// ---------- Gemerkte Geräte ----------
export const gemerkt = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {
    return [];
  }
};
function merken(e) {
  const liste = gemerkt().filter((x) => x.id !== e.id);
  liste.unshift({ ...e, zuletzt: Date.now() });
  localStorage.setItem(KEY, JSON.stringify(liste.slice(0, 10)));
}
export function vergessen(id) {
  localStorage.setItem(KEY, JSON.stringify(gemerkt().filter((x) => x.id !== id)));
  trennen(id).catch(() => {});
  melden();
}

// ---------- Zustand ----------
const zustandVon = (v) => ({
  id: v.id,
  verbunden: !!v.physisch && v.bereit,
  verbindet: !v.bereit,
  art: v.art,
  name: v.name,
  geraet: v.geraet,
  version: v.version,
  ip: v.ip,
  aktiv: v.id === aktivId,
});
export const alle = () => [...verbindungen.values()].filter((v) => v.physisch).map(zustandVon);
// Status des aktiven Geräts (wie früher) + Anzahl und Liste aller Verbindungen
export function status() {
  const a = verbindungen.get(aktivId);
  const liste = alle();
  const s = a ? zustandVon(a) : { verbunden: false, verbindet: false, art: null, name: "", geraet: null, version: "" };
  if (wechselt) s.verbunden = false;
  s.verbindet = s.verbindet || !!verbindetGerade;
  s.anzahl = liste.filter((x) => x.verbunden).length;
  s.liste = liste;
  s.fehler = letzterFehler;
  return s;
}
export function beiAenderung(fn) {
  hoerer.add(fn);
  return () => hoerer.delete(fn);
}
// Android: Hintergrund-Dienst mit Benachrichtigung, solange etwas verbunden ist (App läuft dann weiter)
let dienstText = "";
function dienstMelden() {
  const plug = istAndroid() && window.Capacitor?.Plugins?.TkNetz;
  if (!plug?.dienst) return;
  const verb = [...verbindungen.values()].filter((v) => v.physisch && v.bereit);
  const text = verb.length ? (verb.length === 1 ? `${verb[0].name || t("gVerbunden")} ${t("gDienstVerbunden")}` : t("gAnzahl").replace("{n}", verb.length)) : "";
  if (text === dienstText) return;
  dienstText = text;
  plug.dienst({ an: !!text, text }).catch(() => {});
}

function melden() {
  dienstMelden();
  const s = status();
  for (const fn of hoerer) {
    try {
      fn(s);
    } catch (e) {
      console.error(e);
    }
  }
}

// ---------- Eine Verbindung ----------
class Verbindung {
  constructor(art) {
    this.id = null;
    this.art = art;
    this.physisch = null;
    this.leser = null;
    this.schreiber = Promise.resolve();
    this.virtuelle = new Set();
    this.bereit = false;
    this.name = "";
    this.geraet = null;
    this.version = "";
    this.ip = "";
    this.wunschGetrennt = false;
  }

  // Virtueller Transport (für ein Werkzeug oder die Erkennung)
  virtuell(werkzeug = true) {
    // ReadableStream ruft start() sofort im Konstruktor auf: v deshalb vorher anlegen
    const v = { ctrl: null, werkzeug };
    v.fromDevice = new ReadableStream({
      start: (c) => (v.ctrl = c),
      cancel: () => this.virtuelle.delete(v),
    });
    v.toDevice = new WritableStream({ write: (daten) => this.senden(daten) });
    v.disconnect = async () => {
      this.virtuelle.delete(v);
      try {
        v.ctrl.enqueue({ type: "status", data: { status: S.GETRENNT, reason: "user" } });
        v.ctrl.close();
      } catch {}
    };
    this.virtuelle.add(v);
    queueMicrotask(() => {
      try {
        v.ctrl.enqueue({ type: "status", data: { status: S.VERBUNDEN } });
      } catch {}
    });
    return v;
  }

  verteilen(ausgabe) {
    for (const v of this.virtuelle) {
      try {
        v.ctrl?.enqueue(ausgabe);
      } catch {
        this.virtuelle.delete(v);
      }
    }
  }

  // Werkzeug-Transporte schließen (beim Umschalten auf ein anderes Gerät)
  werkzeugeLoesen() {
    for (const v of [...this.virtuelle]) {
      if (!v.werkzeug) continue;
      this.virtuelle.delete(v);
      try {
        v.ctrl.enqueue({ type: "status", data: { status: S.GETRENNT, reason: "wechsel" } });
        v.ctrl.close();
      } catch {}
    }
  }

  // Alle virtuellen Transporte lösen (Gerät weg oder neu gestartet)
  alleLoesen() {
    this.verteilen({ type: "status", data: { status: S.GETRENNT, reason: "verloren" } });
    this.virtuelle.clear();
  }

  // Schreiben in die eine Verbindung, nacheinander
  senden(daten) {
    const p = this.physisch;
    if (!p) return Promise.reject(Object.assign(new Error(t("gNicht")), { code: "ERR_INVALID_STATE" }));
    this.schreiber = this.schreiber.then(async () => {
      const w = p.toDevice.getWriter();
      try {
        await w.write(daten);
      } finally {
        w.releaseLock();
      }
    });
    return this.schreiber;
  }

  async lesen(p) {
    const r = p.fromDevice.getReader();
    this.leser = r;
    try {
      for (;;) {
        const { value, done } = await r.read();
        if (done) break;
        if (value?.type === "status" && value.data?.status === S.GETRENNT) {
          this.verteilen(value);
          break;
        }
        if (value?.type === "status" && value.data?.status === S.VERBINDE) continue;
        this.verteilen(value);
      }
    } catch (e) {
      console.warn("Verbindung:", e);
    } finally {
      try {
        r.releaseLock();
      } catch {}
      if (this.physisch === p) this.verloren();
    }
  }

  // Lebenszeichen an das Gerät: Meshtastic beendet die Verbindung (vor allem USB) nach 15 Min. ohne Kontakt,
  // auch wenn gerade kein Werkzeug offen ist. ToRadio.heartbeat = Feld 7, leere Nachricht.
  pulsStarten() {
    clearInterval(this.puls);
    this.puls = setInterval(() => this.physisch && this.senden(new Uint8Array([0x3a, 0x00])).catch(() => {}), 60000);
  }

  verloren() {
    clearInterval(this.puls);
    // Alten Transport beenden: die WLAN-Abfrage liefe sonst weiter und nähme der neuen Verbindung die Antworten weg
    const alt = this.physisch;
    (async () => alt?.disconnect())().catch(() => {});
    this.physisch = null;
    this.leser = null;
    this.bereit = false;
    this.alleLoesen();
    if (verbindungen.get(this.id) === this) verbindungen.delete(this.id);
    if (aktivId === this.id) naechstesAktiv(this.id);
    melden();
    if (!this.wunschGetrennt) {
      versuche = 0; // meist nur ein Neustart nach dem Speichern: zuerst in kurzen Abständen versuchen
      planeNeuVerbinden(3000);
    }
  }

  async schliessen() {
    this.wunschGetrennt = true;
    clearInterval(this.puls);
    const p = this.physisch;
    this.physisch = null;
    this.bereit = false;
    this.verteilen({ type: "status", data: { status: S.GETRENNT, reason: "user" } });
    this.virtuelle.clear();
    try {
      await this.leser?.cancel();
    } catch {}
    try {
      await p?.disconnect();
    } catch {}
  }

  // Name, Gerätetyp, Firmware-Version und WLAN-Adresse über eine eigene kleine Sitzung lesen.
  // Gerätetyp aus der hwModel-Nummer: M5 = THINKNODE_M5 (107), SX = HELTEC_V4 (110, R8 = 132), GAT = PRIVATE_HW (255)
  // Rückgabe: true, wenn das Gerät vollständig geantwortet hat
  async erkennen() {
    let geantwortet = false;
    const { MeshDevice } = await import("@meshtastic/core");
    const v = this.virtuell(false);
    const device = new MeshDevice(v);
    let ich = 0;
    const knoten = new Map();
    device.events.onMyNodeInfo.subscribe((i) => (ich = i.myNodeNum));
    device.events.onNodeInfoPacket.subscribe((n) => knoten.set(n.num, n));
    device.events.onDeviceMetadataPacket.subscribe((m) => {
      const g = MODELL[m.data?.hwModel];
      if (g && !this.geraet) this.geraet = g;
    });
    device.events.onMeshPacket.subscribe((p) => {
      const d = p?.payloadVariant?.case === "decoded" ? p.payloadVariant.value : null;
      if (!d || d.portnum !== 287) return;
      const text = new TextDecoder().decode(d.payload);
      if (text.startsWith("m|")) this.version = text.split("|")[2] || this.version;
      if (text.startsWith("W|")) {
        const [, , up, ip] = text.split("|");
        if (up === "1" && ip) this.ip = ip;
      }
    });
    const fertig = new Promise((ok) => {
      device.events.onDeviceStatus.subscribe((s) => s === S.KONFIGURIERT && ((geantwortet = true), ok()));
      setTimeout(ok, 15000);
    });
    device.configure().catch(() => {});
    await fertig;
    device.sendPacket(new TextEncoder().encode("get"), 287, "self", 0, false, false).catch(() => {});
    await new Promise((r) => setTimeout(r, 2500));
    const n = knoten.get(ich);
    if (n?.user?.longName) this.name = n.user.longName;
    device.complete?.();
    await v.disconnect();
    return geantwortet;
  }
}

const MODELL = { 107: "m5", 110: "sx", 132: "sx", 255: "gat" };

async function transportOeffnen(art, ziel) {
  const live = await import("./geraet/live.js");
  if (art === "wlan") return live.openWlan(ziel.host);
  if (art === "serial") {
    const { TransportSerial } = await import("./geraet/serial.js");
    return ziel.port ? TransportSerial.createFromPort(ziel.port, 115200) : TransportSerial.create(115200);
  }
  const { TransportWebBluetooth } = await import("@meshtastic/transport-web-bluetooth");
  return ziel.ble ? TransportWebBluetooth.createFromDevice(ziel.ble) : TransportWebBluetooth.create();
}

const usbInfo = (p) => {
  try {
    const i = p.port?.getInfo?.() || {};
    return { vendorId: i.usbVendorId, productId: i.usbProductId };
  } catch {
    return null;
  }
};
const usbKennung = (p) => {
  const i = usbInfo(p);
  return i ? `${i.vendorId}-${i.productId}` : "port";
};

// ---------- Aktives Gerät ----------
function aktivSpeichern(id) {
  aktivId = id;
  if (id) localStorage.setItem(KEY_AKTIV, id);
}
function naechstesAktiv(altId) {
  const naechste = [...verbindungen.values()].find((v) => v.id !== altId && v.bereit);
  aktivId = naechste ? naechste.id : altId; // altId bleibt gemerkt: kommt es zurück, ist es wieder aktiv
}

// Auf ein anderes verbundenes Gerät umschalten: Werkzeuge lösen sich vom alten und verbinden neu
export function aktivSetzen(id) {
  if (id === aktivId || !verbindungen.get(id)?.bereit) return;
  verbindungen.get(aktivId)?.werkzeugeLoesen();
  wechselt = true;
  melden(); // Werkzeuge sehen „nicht verbunden“ und trennen
  aktivSpeichern(id);
  setTimeout(() => {
    wechselt = false;
    melden(); // … und verbinden mit dem neuen aktiven Gerät
  }, 300);
}

// ---------- Verbinden / Trennen ----------
// art: "wlan" | "ble" | "serial"; ziel: { host } | { port } | { ble } | {} (Auswahlfenster)
// Andere verbundene Geräte bleiben verbunden. Das neue Gerät wird aktiv, wenn noch keins aktiv ist oder aktiv = true.
export async function verbinden(art, ziel = {}, geraetId = null, { aktiv = true, hintergrund = false } = {}) {
  if (art === "wlan") {
    ziel = { host: ziel.host || wlanHost() };
    if (!ziel.host) throw new Error(t("uKeineAdresse"));
    if (!(await netzErlaubnis())) throw new Error(ERLAUBNIS_FEHLT);
    const id = "wlan:" + ziel.host;
    if (verbindungen.get(id)?.physisch) {
      if (aktiv) aktivSetzen(id);
      return;
    }
    if (!hintergrund) wlanHostSetzen(ziel.host);
  }
  const v = new Verbindung(art);
  if (!hintergrund) {
    letzterFehler = "";
    verbindetGerade = v;
    melden();
  }
  try {
    const p = await transportOeffnen(art, ziel);
    const id = art === "wlan" ? "wlan:" + ziel.host : art === "ble" ? "ble:" + (p.gattServer?.device?.id || ziel.ble?.id || "") : "usb:" + usbKennung(p);
    // Schon verbunden (z. B. gleiches Gerät noch einmal gewählt): alte Verbindung ersetzen
    const alt = verbindungen.get(id);
    if (alt) await alt.schliessen();
    v.id = id;
    v.physisch = p;
    verbindungen.set(id, v);
    v.lesen(p);
    await v.erkennen();
    const gm = gemerkt().find((x) => x.id === id);
    // Antwortet das Gerät beim Erkennen nicht vollständig: Angaben vom letzten Mal nehmen
    v.name = v.name || gm?.name || (art === "wlan" ? ziel.host : "");
    v.geraet = v.geraet || gm?.geraet || geraetId;
    v.bereit = true;
    v.pulsStarten();
    getrenntVomNutzer.delete(id);
    merken({
      id,
      art,
      host: ziel.host || "",
      bleId: art === "ble" ? p.gattServer?.device?.id || "" : "",
      usb: art === "serial" ? usbInfo(p) : null,
      name: v.name,
      ip: v.ip || (art === "wlan" ? ziel.host : ""),
      geraet: v.geraet,
    });
    const aktuell = verbindungen.get(aktivId);
    const bevorzugt = localStorage.getItem(KEY_AKTIV); // zuletzt gewähltes Gerät
    if (aktiv && !hintergrund && aktivId !== id && aktuell?.bereit) aktivSetzen(id);
    else if (hintergrund && id === bevorzugt && aktivId !== id && aktuell?.bereit) aktivSetzen(id); // kommt später dazu: wieder aktiv
    else if (!aktuell?.bereit || aktivId === id) {
      if (hintergrund && bevorzugt && id !== bevorzugt) aktivId = id; // nur vorläufig, Wahl bleibt gemerkt
      else aktivSpeichern(id);
    }
  } catch (e) {
    if (v.id && verbindungen.get(v.id) === v) verbindungen.delete(v.id);
    try {
      await v.physisch?.disconnect();
    } catch {}
    if (!hintergrund) letzterFehler = e?.message || String(e);
    throw e;
  } finally {
    if (verbindetGerade === v) verbindetGerade = null;
    melden();
  }
}

// Ein Gerät trennen (ohne id: das aktive). Getrennte Geräte verbindet das Programm nicht von selbst neu.
export async function trennen(id = aktivId) {
  if (typeof id !== "string") id = aktivId; // alter Aufruf trennen(true/false)
  const v = verbindungen.get(id);
  if (!v) return;
  getrenntVomNutzer.add(id);
  verbindungen.delete(id);
  await v.schliessen();
  if (aktivId === id) naechstesAktiv(id);
  melden();
}

// Gerät hat neu gestartet, ohne dass die Verbindung abgebrochen ist (USB-Chip des M5 bleibt am PC angemeldet):
// über dieselbe Leitung neu anmelden, bis es wieder antwortet. Der Anschluss bleibt offen, damit ein Update nicht gestört wird.
export async function neuAnmelden(id = aktivId, dauer = 10 * 60 * 1000) {
  const v = verbindungen.get(id);
  if (!v?.physisch || !v.bereit) return;
  const p = v.physisch;
  v.bereit = false;
  v.alleLoesen();
  melden();
  const ende = Date.now() + dauer;
  while (v.physisch === p) {
    const da = await v.erkennen().catch(() => false);
    if (v.physisch !== p) return; // inzwischen getrennt oder verloren: läuft über neuVerbinden
    if (da) {
      v.bereit = true;
      return melden();
    }
    if (Date.now() > ende) return trennen(id);
    await new Promise((r) => setTimeout(r, 2000));
  }
}

// ---------- USB kurz freigeben (Aufspielen mit Kabel) ----------
// Kein „Trennen“: das Gerät bleibt gemerkt und verbindet sich nach usbZurueck() von selbst wieder.
let usbPause = false;
export async function usbFreigeben() {
  usbPause = true;
  for (const v of [...verbindungen.values()]) {
    if (v.art !== "serial") continue;
    verbindungen.delete(v.id);
    await v.schliessen();
    if (aktivId === v.id) naechstesAktiv(v.id); // vorläufig; die Wahl (tk-aktiv) bleibt gemerkt
  }
  melden();
}
export function usbZurueck() {
  if (!usbPause) return;
  usbPause = false;
  planeNeuVerbinden(2500); // Loader gibt den Anschluss vorher frei (main.js kabelLoesen)
}

// ---------- Im Hintergrund neu verbinden (alle gemerkten Geräte) ----------
let neuTimer = null;
let versuche = 0;
let laeuft = false;
function planeNeuVerbinden(ms) {
  clearTimeout(neuTimer);
  neuTimer = setTimeout(neuVerbinden, ms);
}

async function einVersuch(e) {
  if (e.art === "wlan") {
    // Adresse kann sich geändert haben: per Suche den gleichen Namen finden
    let host = e.host;
    if (versuche % 3 === 2) {
      const f = (await geraeteSuchen(3000).catch(() => [])).find((d) => d.kurzname && e.name && (d.kurzname === e.name || d.name === e.name));
      if (f) host = f.host;
    }
    return verbinden("wlan", { host }, e.geraet, { hintergrund: true });
  }
  if (e.ip && versuche % 2 === 1) {
    try {
      return await verbinden("wlan", { host: e.ip }, e.geraet, { hintergrund: true });
    } catch {}
  }
  if (e.art === "serial" && "serial" in navigator) {
    const ports = await navigator.serial.getPorts();
    const p = ports.find((x) => {
      const i = x.getInfo?.() || {};
      return e.usb && i.usbVendorId === e.usb.vendorId && i.usbProductId === e.usb.productId;
    });
    if (p && (p.readable || p.writable)) throw new Error("belegt"); // gerade von „Mit Kabel“ benutzt: später wieder
    if (p) return verbinden("serial", { port: p }, e.geraet, { hintergrund: true });
  }
  if (e.art === "ble" && e.bleId && istAndroid() && navigator.bluetooth?.tkGeraet) return verbinden("ble", { ble: navigator.bluetooth.tkGeraet(e.bleId, e.name) }, e.geraet, { hintergrund: true });
  throw new Error("nicht erreichbar");
}

const istVerbunden = (e) => verbindungen.has(e.id) || (e.ip && verbindungen.has("wlan:" + e.ip)) || [...verbindungen.values()].some((v) => v.name && v.name === e.name && v.geraet === e.geraet);

async function neuVerbinden() {
  if (laeuft) return planeNeuVerbinden(15000); // auch im Hintergrund (Sven 22.12.: Verbindungen laufen weiter)
  laeuft = true;
  let offen = 0;
  try {
    for (const e of gemerkt()) {
      if (istVerbunden(e) || getrenntVomNutzer.has(e.id) || (usbPause && e.art === "serial")) continue;
      try {
        await einVersuch(e);
      } catch {
        offen++;
      }
    }
  } finally {
    laeuft = false;
  }
  if (offen) {
    versuche++;
    planeNeuVerbinden(versuche <= 4 ? 4000 : Math.min(60000, 10000 + versuche * 5000));
  } else {
    versuche = 0;
    planeNeuVerbinden(30000); // ab und zu nachsehen, ob ein gemerktes Gerät wieder da ist
  }
}

// ---------- Schnittstelle für die Werkzeuge ----------
export function hostEinrichten(zeigeVerbinden, appZeilen) {
  const aktiv = () => (wechselt ? null : verbindungen.get(aktivId));
  window.ThinkKiraHost = {
    // Auf der Seite Firmware 0: Loader (Firmware ≤ M5 0.9.5 / SX 0.8.3 / GAT 0.9.7) soll selbst per USB verbinden
    get version() {
      return document.body.dataset.seite === "loader" ? 0 : 1;
    },
    get verbunden() {
      return !!aktiv()?.physisch && !!aktiv()?.bereit;
    },
    get art() {
      return aktiv()?.art ?? null;
    },
    get name() {
      return aktiv()?.name ?? "";
    },
    // Werkzeug hat den Gerätenamen geändert: Kopfzeile und gemerkte Geräte gleich mitziehen
    nameGeaendert(name) {
      const v = aktiv();
      if (!v || !name) return;
      v.name = name;
      localStorage.setItem(KEY, JSON.stringify(gemerkt().map((x) => (x.id === v.id ? { ...x, name } : x))));
      melden();
    },
    get geraet() {
      return aktiv()?.geraet ?? null;
    },
    get id() {
      return aktiv()?.id ?? null;
    },
    // Alle verbundenen Geräte (für Ortung und „Für alle übernehmen“)
    alle: () => alle().filter((x) => x.verbunden),
    // Transport zum aktiven Gerät, oder mit id zu einem bestimmten verbundenen Gerät
    async transport(id) {
      const v = id ? verbindungen.get(id) : aktiv();
      if (!v?.physisch) throw new Error(t("gBitteVerbinden"));
      return v.virtuell(!id); // mit id: bleibt beim Umschalten bestehen (Ortung, „Für alle“)
    },
    beiAenderung: (fn) => beiAenderung((s) => fn({ verbunden: s.verbunden, art: s.art, name: s.name, geraet: s.geraet, id: s.id, anzahl: s.anzahl })),
    verbindenZeigen: () => zeigeVerbinden?.(),
    aktivSetzen,
    neuAnmelden,
    // Zeilen der Gruppe „App“ in den Einstellungen (Aufbau: einstellungen.js in den Firmware-Repos)
    appZeilen: () => appZeilen?.() ?? [],
    // Loader braucht den USB-Anschluss für sich (nur „Mit Kabel“): USB kurz freigeben, danach von selbst neu verbinden
    freigeben: usbFreigeben,
  };
  if (gemerkt().length) planeNeuVerbinden(500);
  document.addEventListener("visibilitychange", () => !document.hidden && planeNeuVerbinden(500));
}

export const S_KONST = S;
