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
let usbZaehler = 0;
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
// Einträge verschwinden nur, wenn Sven sie löscht (22.12.2026): keine Obergrenze, nie ein anderes Gerät überschreiben
function merken(e) {
  const liste = gemerkt()
    .filter((x) => !ersetzt(x, e) && (x.id !== e.id || anderes(x, e)))
    // Gleiche WLAN-Adresse, aber anderes Gerät (Router hat neu verteilt): altes Gerät unter seiner Nummer behalten
    .map((x) => (x.id === e.id ? { ...x, id: `${x.art}:nr-${x.hw || x.num.toString(16)}` } : x));
  liste.unshift({ ...e, zuletzt: Date.now() });
  localStorage.setItem(KEY, JSON.stringify(liste));
}
// Dasselbe Gerät? Sicher ist nur die Chip-Nummer (hw). Die Knotennummer kommt aus dem Mesh-Schlüssel, und den können
// zwei Geräte gemeinsam haben (Svens beide M5, 23.12.2026): ohne Chip-Nummer muss deshalb auch der Name passen.
const gleich = (a, b) => (a.hw && b.hw ? a.hw === b.hw : !!a.num && a.num === b.num && (!a.name || !b.name || a.name === b.name));
const anderes = (x, e) => (x.hw && e.hw ? x.hw !== e.hw : !!x.num && !!e.num && x.num !== e.num);
const istAdresse = (id) => /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/i.test(id || "");
// Bis 0.1.x gespeicherte Einträge ohne brauchbare Kennung: USB ohne Hersteller-Nummer, Bluetooth am PC mit Zufalls-id
export const altEintrag = (x) => (x.art === "serial" && !x.usb?.vendorId) || (x.art === "ble" && !!window.thinkkira && !istAdresse(x.bleId));
// Alter Eintrag x ist dasselbe Gerät wie der neue e
const ersetzt = (x, e) => x.art === e.art && (gleich(x, e) || (altEintrag(x) && !!x.name && x.name === e.name && x.geraet === e.geraet));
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
    this.kurz = "";
    this.hw = ""; // Nummer des Chips (MyNodeInfo.device_id), bei jedem Gerät anders
    this.num = 0; // Knotennummer des Geräts (0 = hat nicht geantwortet)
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
    let hw = "";
    let abbruch = () => {};
    const knoten = new Map();
    device.events.onMyNodeInfo.subscribe((i) => {
      ich = i.myNodeNum;
      hw = chipNummer(i);
    });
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
    // Startet das Gerät gerade, geht die erste Anfrage verloren: noch einmal fragen, solange gar nichts kam. Anschluss weg: nicht warten
    let takte = 0;
    const nochmal = setInterval(() => {
      if (!this.physisch) return abbruch();
      if (!ich && ++takte % 8 === 0) device.configure().catch(() => {});
    }, 500);
    await Promise.race([fertig, new Promise((ok) => (abbruch = ok))]);
    clearInterval(nochmal);
    if (!this.physisch) return false;
    device.sendPacket(new TextEncoder().encode("get"), 287, "self", 0, false, false).catch(() => {});
    await new Promise((r) => setTimeout(r, 2500));
    this.num = ich;
    this.hw = hw;
    const n = knoten.get(ich);
    if (n?.user?.longName) this.name = n.user.longName;
    this.kurz = n?.user?.shortName || "";
    device.complete?.();
    await v.disconnect();
    return geantwortet;
  }
}

// MyNodeInfo.device_id (Feld 12). Ältere Meshtastic-Bibliothek kennt das Feld nicht und legt es unter $unknown ab.
function chipNummer(i) {
  let b = i.deviceId;
  if (!b?.length) {
    const u = i.$unknown?.find((x) => x.no === 12)?.data;
    b = u?.length === 17 && u[0] === 16 ? u.subarray(1) : u?.length === 16 ? u : null;
  }
  if (!b?.length || b.every((x) => x === b[0])) return ""; // leer oder nicht gebrannt
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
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
  if (ziel.ble) return TransportWebBluetooth.createFromDevice(ziel.ble);
  const d = await navigator.bluetooth.requestDevice({ filters: [{ services: [TransportWebBluetooth.ServiceUuid] }] });
  // PC: Chromium vergibt d.id bei jedem Start neu, deshalb gleich nach der Auswahl die Adresse vom Hauptprogramm holen
  const adresse = await window.thinkkira?.bleGewaehlt?.();
  return Object.assign(await TransportWebBluetooth.createFromDevice(d), { tkAdresse: adresse || "" });
}

const usbVonPort = (port) => {
  const i = port?.getInfo?.() || {};
  return { vendorId: i.usbVendorId, productId: i.usbProductId };
};
const usbInfo = (p) => usbVonPort(p.connection); // TransportSerial (geraet/serial.js) hält den Port in „connection“
const usbKennung = (p) => {
  const i = usbInfo(p);
  return `${i.vendorId}-${i.productId}`;
};
// USB-Chips der ThinkKira-Geräte. Nur solche Anschlüsse öffnet das Programm von selbst (3D-Drucker usw. in Ruhe lassen).
const USB_CHIPS = { "1a86:7522": "m5", "303a:1001": "sx", "239a:8029": "gat", "239a:0029": "gat", "239a:802a": "gat", "239a:002a": "gat" };
const chip = (port) => {
  const i = usbVonPort(port);
  return i.vendorId ? [i.vendorId, i.productId].map((n) => (n || 0).toString(16).padStart(4, "0")).join(":") : "";
};
// Kein Gerät ist fest einem Anschluss zugeordnet (Sven 23.12.2026). Was gerade wo steckt, weiß das Programm nur, solange
// das Kabel steckt: Beim Abziehen verwirft der Browser das Anschluss-Objekt und damit diesen Eintrag.
const usbGeraet = new WeakMap(); // Anschluss -> { hw, num, name, geraet }
const usbStumm = new WeakMap(); // Anschluss -> Versuche ohne Antwort (fremdes Gerät mit gleichem Chip: nicht ewig öffnen)
const usbPorts = async () => ("serial" in navigator ? await navigator.serial.getPorts() : []);
const usbFrei = (p) => !p.readable && !p.writable;
const usbPasst = (p) => chip(p) in USB_CHIPS || gemerkt().some((e) => e.usb?.vendorId && e.usb.vendorId === usbVonPort(p).vendorId && e.usb.productId === usbVonPort(p).productId);
// Für die Anschluss-Auswahl (waehler.js): alle Anschlüsse mit dem, was gerade dransteckt
export async function usbListe(nurThinkKira, ports) {
  return (ports || (await usbPorts()))
    .filter((p) => chip(p) && (!nurThinkKira || usbPasst(p)))
    .map((port) => ({ port, chip: chip(port), typ: usbGeraet.get(port)?.geraet || USB_CHIPS[chip(port)] || "", name: usbGeraet.get(port)?.name || "", verbunden: [...verbindungen.values()].some((v) => v.bereit && v.physisch?.connection === port) }));
}

// Angesteckt, frei und nicht in der Liste der gemerkten Geräte: zeigt die Geräteliste sofort an, ohne Suche
export const usbNeue = async () =>
  (await usbListe(true)).filter((x) => {
    const g = usbGeraet.get(x.port);
    return x.typ && usbFrei(x.port) && !(g && gemerkt().some((e) => gleich(g, e)));
  });

// SX und GAT hängen direkt am USB: Starten sie neu (auch beim Öffnen möglich), verschwindet der Anschluss und kommt als
// neuer wieder. Dann bis zu 20 s darauf warten und dort weitermachen.
const usbBelegt = new Set();
async function usbOeffnen(port, opt) {
  const c = chip(port);
  const ende = Date.now() + 40000;
  for (;;) {
    usbBelegt.add(port);
    try {
      return await verbinden("serial", { port }, null, opt);
    } catch (e) {
      if (!e?.weg || Date.now() > ende) throw e;
      usbBelegt.delete(port);
      const bis = Date.now() + 20000;
      let neu = null;
      while (!neu && Date.now() < bis) {
        await new Promise((r) => setTimeout(r, 1000));
        neu = (await usbPorts()).find((p) => chip(p) === c && usbFrei(p) && !usbGeraet.has(p) && !usbBelegt.has(p));
      }
      if (!neu) throw e;
      port = neu;
    } finally {
      usbBelegt.delete(port);
    }
  }
}

// Alle angesteckten ThinkKira-Geräte verbinden, oder mit nur = gemerkter Eintrag genau dieses, egal an welchem Anschluss.
export async function usbVerbinden(nur = null, port = null) {
  if (port) return usbOeffnen(port, {});
  const alle = await usbPorts();
  if (!alle.length) return verbinden("serial", {}); // Anschlüsse nicht lesbar: Auswahlfenster
  const ports = alle.filter((p) => usbFrei(p) && usbPasst(p));
  if (nur) {
    const da = (p) => usbGeraet.has(p) && gleich(usbGeraet.get(p), nur);
    for (const p of ports.sort((a, b) => da(b) - da(a))) {
      if (usbGeraet.has(p) && !da(p) && (nur.hw || nur.num)) continue; // dort steckt ein anderes Gerät
      try {
        return await usbOeffnen(p, { nur });
      } catch (e) {
        if (!e?.anderes && !e?.stumm) throw e;
      }
    }
    throw new Error(t("gUsbNichtDa").replace("{name}", nur.name || t("usb")));
  }
  if (!ports.length) {
    const fremd = alle.filter((p) => usbFrei(p) && chip(p)).map(chip); // Kennung nennen, falls ein Board einen unbekannten USB-Chip hat
    throw new Error(t("gUsbKeins") + (fremd.length ? ` ${t("gUsbFremd")} ${fremd.join(", ")}` : ""));
  }
  const erg = await Promise.allSettled(ports.map((port) => usbOeffnen(port, { aktiv: false })));
  const fehler = erg.filter((x) => x.status === "rejected");
  if (fehler.length === erg.length) throw fehler[0].reason;
  if (fehler.length) throw new Error(t("gUsbTeil").replace("{n}", erg.length - fehler.length).replace("{m}", erg.length));
}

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
export async function verbinden(art, ziel = {}, geraetId = null, { aktiv = true, hintergrund = false, nur = null } = {}) {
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
    const bleId = art === "ble" ? p.tkAdresse || p.gattServer?.device?.id || ziel.ble?.id || "" : "";
    let id = art === "wlan" ? "wlan:" + ziel.host : art === "ble" ? "ble:" + bleId : `usb:${usbKennung(p)}:${++usbZaehler}`; // USB: vorläufig, bis die Knotennummer da ist
    // Schon verbunden (z. B. gleiches Gerät noch einmal gewählt): alte Verbindung ersetzen
    const alt = verbindungen.get(id);
    if (alt) await alt.schliessen();
    v.id = id;
    v.physisch = p;
    verbindungen.set(id, v);
    v.lesen(p);
    await v.erkennen();
    if (art === "serial") {
      if (!v.num && !hintergrund && v.physisch) await v.erkennen(); // startet vielleicht gerade: noch einmal fragen
      // Im Hintergrund geöffnet und keine Antwort: startet gerade neu oder ist kein ThinkKira-Gerät → später noch einmal
      if (hintergrund && !v.num) {
        usbStumm.set(ziel.port, (usbStumm.get(ziel.port) || 0) + 1);
        throw new Error("antwortet nicht");
      }
      if (!v.physisch) throw Object.assign(new Error(t("gUsbWeg")), { weg: true }); // beim Erkennen abgezogen oder neu gestartet
      if (!v.num) throw Object.assign(new Error(t("gUsbStumm")), { stumm: true });
      usbStumm.delete(p.connection);
      usbGeraet.set(p.connection, { hw: v.hw, num: v.num, name: v.name, geraet: v.geraet });
      if (nur && (nur.hw || nur.num) && !gleich(v, nur)) throw Object.assign(new Error("anderes Gerät"), { anderes: true });
      id = "usb:" + (v.hw || v.num.toString(16));
      if (hintergrund && getrenntVomNutzer.has(id)) throw new Error("getrennt"); // hat Sven selbst getrennt: so lassen
      const doppelt = verbindungen.get(id);
      if (doppelt) await doppelt.schliessen();
      verbindungen.delete(v.id);
      v.id = id;
      verbindungen.set(id, v);
    }
    const gm = gemerkt().find((x) => x.id === id && !anderes(x, v));
    // Antwortet das Gerät beim Erkennen nicht vollständig: Angaben vom letzten Mal nehmen
    v.name = v.name || gm?.name || (art === "wlan" ? ziel.host : "");
    v.geraet = v.geraet || gm?.geraet || geraetId;
    v.bereit = true;
    v.pulsStarten();
    getrenntVomNutzer.delete(id);
    const vorher = gemerkt().find((x) => ersetzt(x, { art, num: v.num, name: v.name, geraet: v.geraet }) && x.id !== id);
    if (vorher && localStorage.getItem(KEY_AKTIV) === vorher.id) {
      localStorage.setItem(KEY_AKTIV, id); // Eintrag bekommt eine neue Kennung: Wahl des aktiven Geräts mitnehmen
      if (aktivId === vorher.id) aktivId = id;
    }
    merken({
      id,
      hw: v.hw || gm?.hw || "",
      kurz: v.kurz || gm?.kurz || "",
      num: v.num || gm?.num || 0,
      art,
      host: ziel.host || "",
      bleId,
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
    if (hintergrund || art === "serial") v.wunschGetrennt = true; // neuVerbinden() plant den nächsten Versuch selbst
    if (v.id && verbindungen.get(v.id) === v) verbindungen.delete(v.id);
    try {
      await v.physisch?.disconnect();
    } catch {}
    if (!hintergrund && !e?.anderes) letzterFehler = e?.message || String(e);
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
      const f = (await geraeteSuchen(3000).catch(() => [])).find((d) => d.kurzname && ((e.kurz && d.kurzname === e.kurz && (!d.model || d.model === e.geraet)) || (e.name && (d.kurzname === e.name || d.name === e.name))));
      if (f) host = f.host;
    }
    return verbinden("wlan", { host }, e.geraet, { hintergrund: true });
  }
  if (e.ip && versuche % 2 === 1) {
    try {
      return await verbinden("wlan", { host: e.ip }, e.geraet, { hintergrund: true });
    } catch {}
  }
  if (e.art === "serial") {
    // Belegte Anschlüsse („Mit Kabel“ oder schon verbunden) sind nicht dabei
    for (const p of (await usbPorts()).filter(usbPasst)) {
      if (!usbFrei(p) || (usbStumm.get(p) || 0) >= 6 || (usbGeraet.has(p) && !gleich(usbGeraet.get(p), e))) continue;
      await verbinden("serial", { port: p }, null, { hintergrund: true }).catch(() => {});
      if (istVerbunden(e)) return;
    }
  }
  if (e.art === "ble" && e.bleId && istAndroid() && navigator.bluetooth?.tkGeraet) return verbinden("ble", { ble: navigator.bluetooth.tkGeraet(e.bleId, e.name) }, e.geraet, { hintergrund: true });
  if (e.art === "ble" && window.thinkkira?.bleGeste && navigator.bluetooth && !altEintrag(e)) {
    // PC: Chromium verlangt für Bluetooth einen Klick, das Hauptprogramm ersetzt ihn und wählt das gemerkte Gerät aus
    if (await window.thinkkira.bleGeste(e.bleId)) return verbinden("ble", {}, e.geraet, { hintergrund: true });
  }
  throw new Error("nicht erreichbar");
}

const istVerbunden = (e) =>
  [...verbindungen.values()].some((v) => {
    if ((v.hw && e.hw) || (v.num && e.num)) return gleich(v, e);
    return v.id === e.id || (e.ip && v.id === "wlan:" + e.ip) || (v.name && v.name === e.name && v.geraet === e.geraet);
  });

async function neuVerbinden() {
  if (laeuft) return planeNeuVerbinden(15000); // auch im Hintergrund (Sven 22.12.: Verbindungen laufen weiter)
  laeuft = true;
  let offen = 0;
  try {
    for (const e of gemerkt()) {
      if (istVerbunden(e) || getrenntVomNutzer.has(e.id) || (usbPause && e.art === "serial")) continue;
      try {
        await einVersuch(e);
        if (!istVerbunden(e)) offen++; // unter der Adresse war ein anderes Gerät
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
      if (v.physisch?.connection && usbGeraet.has(v.physisch.connection)) usbGeraet.get(v.physisch.connection).name = name;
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
