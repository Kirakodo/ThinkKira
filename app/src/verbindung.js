// Zentrale Geräte-Verbindungen des Programms (Sven 20.12.: einmal verbinden, Geräte merken, im Hintergrund neu verbinden;
// später am 20.12.: alle Geräte gleichzeitig verbunden, oben umschalten, „Für alle übernehmen“).
// Das Programm hält je Gerät EINE echte Verbindung (WLAN, Bluetooth oder USB). Eines davon ist „aktiv“: das zeigen
// die Werkzeugseiten. Seit 23.12.2026 hat jedes Gerät seine eigenen Werkzeuge (werkzeuge.js) mit eigenem Host
// (hostFuer): Beim Umschalten bleibt alles offen. Jedes Werkzeug bekommt über transport() einen eigenen „virtuellen“
// Meshtastic-Transport (gleiche Form wie @meshtastic/transport-*: toDevice, fromDevice, disconnect). Pakete vom Gerät
// gehen an alle virtuellen Transporte dieses Geräts, Pakete der Werkzeuge gehen über seine Verbindung raus.
import "./geraet/shim.js"; // process/Buffer für die Meshtastic-Bibliothek, vor deren Laden
import { istAndroid, istJarvis } from "./plattform.js";
import { t } from "./sprache.js";
import { sicherSchliessen } from "./geraet/anschluss.js";
import { brueckeOeffnen, brueckenAnsehen, brueckeNah, fernGeraete, gekoppelt } from "./bruecke.js";
import { beiFern, fernAn } from "./unterwegs.js";

// Kennung eines gemerkten Geräts an seiner Brücke: an der Pi-Brücke die Chip-Nummer, in Jarvis die Nummer in der Geräteliste
export const anBruecke = (e) => (e?.art === "bruecke" ? e.id.slice("bruecke:".length) : "");
// Verbindung über Home Assistant (Art „fern“): Kennung „fern:<Chip-Nummer>“. Sie steht nie in den gemerkten Geräten.
const FERN = "fern:";
import { geraeteSuchen, netzSuchen, ohneApiPort, wlanHost, wlanHostSetzen, netzErlaubnis, ERLAUBNIS_FEHLT } from "./netz.js";

const KEY = "tk-gemerkt";
const KEY_AKTIV = "tk-aktiv";
const S = { GETRENNT: 2, VERBINDE: 3, VERBUNDEN: 5, KONFIGURIERT: 7 };

const verbindungen = new Map(); // id -> Verbindung (verbunden oder gerade verbindend)
const hoerer = new Set();
export const beiErkennen = new Set(); // fn(verbindung), sobald eine Leitung steht und bevor das Gerät seine Einstellungen schickt (mqtt.js)
let aktivId = localStorage.getItem(KEY_AKTIV) || null;
let aktivKey = ""; // Gerät (siehe keyVon) zu aktivId; bleibt aktiv, solange es neu startet oder Firmware bekommt
let usbZaehler = 0;
let verbindetGerade = null; // laufender Verbindungsaufbau ohne bekannte id (Auswahlfenster)
let letzterFehler = "";
const getrenntVomNutzer = new Set(); // ids, die Sven selbst getrennt hat (kein Neu-Verbinden)

// ---------- Gemerkte Geräte ----------
export const gemerkt = () => {
  try {
    // Bluetooth-Eintrag, bei dem das Gerät nie geantwortet hat: Sein Typ war bis 0.1.99 nur der unter Start gewählte, also geraten
    return JSON.parse(localStorage.getItem(KEY) || "[]").map((x) => (x.art === "ble" && !x.hw && !x.num && istAdresse(x.bleId) ? { ...x, geraet: null } : x));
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

// ---------- Geräte ----------
// Kennung eines Geräts über alle Verbindungsarten: Chip-Nummer, sonst die Verbindungs-id
export const keyVon = (x) => x?.hw || x?.id || "";
const keyVonId = (id) => (id?.startsWith(FERN) ? id.slice(FERN.length) : keyVon(gemerkt().find((x) => x.id === id)));
const HALTEN = 60000; // so lange bleibt ein Gerät nach dem Abbruch sichtbar (Neustart nach Speichern oder Update)
const bekannt = new Map(); // key -> letzter Zustand der Geräte dieser Sitzung (Reihenfolge = erste Verbindung)
const reserviert = new Map(); // key -> { typ, port, auto, fehlt }: Firmware wird aufgespielt, Verbindung ruht
const haelt = (key) => !!key && (reserviert.has(key) || Date.now() - (bekannt.get(key)?.weg || 0) < HALTEN);
const verbVon = (key) => {
  const l = [...verbindungen.values()].filter((v) => v.key === key && v.physisch);
  return l.find((v) => v.bereit && v.id === aktivId) || l.find((v) => v.bereit) || l[0];
};
// Bereite Leitung zum Gerät (konsole.js), undefined = nicht verbunden
export const leitungFuer = (key) => [verbVon(key)].find((v) => v?.bereit);
// Alle Geräte: verbunden, gerade im Neustart oder beim Aufspielen. Feste Reihenfolge.
export function geraeteStand() {
  const liste = [];
  for (const [key, b] of bekannt) {
    const v = verbVon(key);
    if (v) liste.push({ ...zustandVon(v), key, aktiv: key === aktivKey, reserviert: reserviert.has(key) });
    else if (haelt(key)) liste.push({ ...b, key, verbunden: false, verbindet: true, aktiv: key === aktivKey, reserviert: reserviert.has(key) });
  }
  return liste;
}
export const geraetStand = (key) => geraeteStand().find((x) => x.key === key);
export const istReserviert = (key) => reserviert.has(key);
// Nach dem Aufspielen: neue Version zeigen, auch bevor das Gerät wieder antwortet
export function versionMerken(key, version) {
  const v = verbVon(key);
  if (v) v.version = version;
  if (bekannt.has(key)) bekannt.get(key).version = version;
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
  key: v.key,
  mac: v.mac,
  kurz: v.kurz,
});
// So heißt ein Gerät bei der Bluetooth-Suche: Kurzname + letzte 4 Stellen seiner MAC-Adresse (getDeviceName() in der Firmware)
export const bleName = (x) => (x.mac && x.kurz ? `${x.kurz}_${x.mac.slice(-4)}`.toLowerCase() : "");
export const alle = () => [...verbindungen.values()].filter((v) => v.physisch).map(zustandVon);
// Status des aktiven Geräts (wie früher) + Anzahl und Liste aller Verbindungen
export function status() {
  const a = verbindungen.get(aktivId);
  const liste = alle();
  const b = !a && haelt(aktivKey) ? bekannt.get(aktivKey) : null; // startet neu oder bekommt Firmware
  const s = a ? zustandVon(a) : b ? { ...b, verbunden: false, verbindet: true } : { verbunden: false, verbindet: false, art: null, name: "", geraet: null, version: "" };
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
const bytes = (text) => new TextEncoder().encode(text);
const UNBEKANNT = bytes("err|unbekannter Befehl");
const LEBENSZEICHEN = [2, ...bytes("hb")]; // „hb“ schicken Werkzeuge von selbst, das kennt jede Firmware
const enthaelt = (d, muster) => {
  for (let i = 0; i + muster.length <= (d?.length || 0); i++) if (muster.every((x, k) => d[i + k] === x)) return true;
  return false;
};
// ThinkKira-Befehl in einem Paket ans Gerät: Data.portnum = 287 (08 9f 02), dann payload (12)
const kiraBefehl = (d) => enthaelt(d, [0x08, 0x9f, 0x02, 0x12]) && !enthaelt(d, [0x08, 0x9f, 0x02, 0x12, ...LEBENSZEICHEN]);
class Verbindung {
  constructor(art) {
    this.id = null;
    this.key = ""; // Gerät (keyVon), sobald es erkannt ist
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
    this.mac = ""; // feste Adresse des Geräts (NodeInfo.user.macaddr)
    this.num = 0; // Knotennummer des Geräts (0 = hat nicht geantwortet)
    this.wunschGetrennt = false;
    this.fertig = false; // war schon einmal bereit
    this.angemeldet = new Promise((ok) => (this.anmeldung = ok)); // Bluetooth: true = gekoppelt und bereit, false = abgelehnt oder weg
  }

  // Virtueller Transport (für ein Werkzeug oder die Erkennung)
  virtuell() {
    // ReadableStream ruft start() sofort im Konstruktor auf: v deshalb vorher anlegen
    const v = { ctrl: null };
    v.fromDevice = new ReadableStream({
      start: (c) => (v.ctrl = c),
      cancel: () => this.virtuelle.delete(v),
    });
    v.toDevice = new WritableStream({
      write: (daten) => {
        if (kiraBefehl(daten)) v.gefragt = Date.now();
        return this.senden(daten);
      },
    });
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
    // Antworten gehen an alle, auch an Werkzeuge im Hintergrund, und M5/SX haben im WLAN eine Warteschlange für alle
    // Programme (Jarvis, Home Assistant). „unbekannter Befehl“ deshalb nur an den, der gerade selbst etwas gefragt hat.
    const fremd = ausgabe?.type === "packet" && enthaelt(ausgabe.data, UNBEKANNT);
    for (const v of this.virtuelle) {
      if (fremd && !(Date.now() - v.gefragt < 30000)) continue;
      try {
        v.ctrl?.enqueue(ausgabe);
      } catch {
        this.virtuelle.delete(v);
      }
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
        if (value?.type === "status" && value.data?.status === S.VERBUNDEN) this.anmeldung(true);
        this.verteilen(value);
      }
    } catch (e) {
      console.warn("Verbindung:", e);
    } finally {
      this.anmeldung(false);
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
    wegMerken(this.key);
    if (imHeimnetz(this)) lokalWeg.set(this.key, Date.now());
    melden();
    // Bluetooth-Versuch, der nie zustande kam (PIN abgebrochen): nicht von selbst wieder anfangen
    if (!this.wunschGetrennt && (this.fertig || this.art !== "ble")) {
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
  // Gerätetyp aus der hwModel-Nummer: M5 = THINKNODE_M5 (107), SX = HELTEC_V4 (110, R8 = 132), GAT = RAK4631 (9), siehe MODELL
  // Rückgabe: true, wenn das Gerät vollständig geantwortet hat
  async erkennen() {
    let geantwortet = false;
    for (const fn of beiErkennen) fn(this);
    const { MeshDevice } = await import("@meshtastic/core");
    const v = this.virtuell();
    const device = new MeshDevice(v, NUR_EINSTELLUNGEN);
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
    const frage = () => device.sendPacket(new TextEncoder().encode("get"), 287, "self", 0, false, false).catch(() => {});
    frage();
    if (this.geraet === "gat") uhrStellen(device).catch(() => {});
    await new Promise((r) => setTimeout(r, 2500));
    this.num = ich;
    this.hw = hw;
    const n = knoten.get(ich);
    if (n?.user?.longName) this.name = n.user.longName;
    this.kurz = n?.user?.shortName || "";
    const mac = [...(n?.user?.macaddr || [])];
    if (mac.length === 6 && mac.some(Boolean)) this.mac = mac.map((x) => x.toString(16).padStart(2, "0")).join("");
    const zu = async () => (device.complete?.(), v.disconnect());
    if (this.version || !(ich || geantwortet)) await zu();
    else this.versionNachholen(frage).finally(zu); // läuft im Hintergrund weiter, das Gerät ist schon bedienbar
    return geantwortet;
  }

  // Das Gerät antwortet auf „get“ erst, wenn es alles andere geschickt hat (holt ein Werkzeug gerade die Knotenliste, dauert
  // das über WLAN), und Antworten können verloren gehen. Ohne Version gäbe es kein Update: weiter zuhören und neu fragen.
  async versionNachholen(frage) {
    const p = this.physisch;
    let naechste = Date.now() + 3000;
    let abstand = 5000;
    while (this.physisch === p && !this.version) {
      await new Promise((r) => setTimeout(r, 500));
      if (this.version || this.physisch !== p || Date.now() < naechste) continue;
      frage();
      naechste = Date.now() + abstand;
      abstand = Math.min(abstand * 1.5, 60000);
    }
    if (this.version && this.physisch === p) melden();
  }
}

// Das GAT hat kein WLAN und ohne GPS-Fix keine Uhrzeit: bei jedem Verbinden die Uhr des PCs oder Handys übernehmen
async function uhrStellen(device) {
  const [{ Protobuf }, { create, toBinary }] = await Promise.all([import("@meshtastic/core"), import("@bufbuild/protobuf")]);
  const msg = create(Protobuf.Admin.AdminMessageSchema, { payloadVariant: { case: "setTimeOnly", value: Math.floor(Date.now() / 1000) } });
  await device.sendPacket(toBinary(Protobuf.Admin.AdminMessageSchema, msg), Protobuf.Portnums.PortNum.ADMIN_APP, "self", 0, false, false);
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

// Kennung bei Meshtastic für „nur Einstellungen, ohne Knotenliste“: Die Liste holt das Gerät über WLAN Knoten für Knoten,
// das dauert bei vielen Knoten länger als eine halbe Minute.
export const NUR_EINSTELLUNGEN = 69420;

// Das GAT meldet sich als RAK4631 (9): seine variant.h setzt RAK4630, das zählt in architecture.h vor PRIVATE_HW (255)
const MODELL = { 107: "m5", 110: "sx", 132: "sx", 9: "gat", 255: "gat" };

// Bluetooth: Gerät, das nicht gekoppelt ist, fragt nach einer PIN. Das darf nur passieren, wenn Sven es selbst antippt.
// Am PC lehnt das Hauptprogramm solche Fragen im Hintergrund ab (desktop/main.cjs).
const bleGekoppelt = async (id) => !navigator.bluetooth?.tkGekoppelt || navigator.bluetooth.tkGekoppelt(id).catch(() => false);
const bleOhnePin = (id) => gemerkt().some((x) => x.bleId === id && x.ohnePin);
const BLE_WARTEN = 60000; // so lange darf das Eintippen der PIN dauern

async function transportOeffnen(art, ziel, hintergrund) {
  const live = await import("./geraet/live.js");
  if (art === "wlan") return live.openWlan(ziel.host);
  if (art === "bruecke" || art === "fern") return brueckeOeffnen(ziel);
  if (art === "serial") {
    const { TransportSerial } = await import("./geraet/serial.js");
    return ziel.port ? TransportSerial.createFromPort(ziel.port, 115200) : TransportSerial.create(115200);
  }
  const { TransportWebBluetooth } = await import("@meshtastic/transport-web-bluetooth");
  const d = ziel.ble || (await navigator.bluetooth.requestDevice({ filters: [{ services: [TransportWebBluetooth.ServiceUuid] }] }));
  // Android zeigt beim Koppeln nur „0000 oder 1234“: vorher erklären, wo die richtige PIN steht
  if (!hintergrund && !bleOhnePin(d.id) && !(await bleGekoppelt(d.id)) && !(await (await import("./waehler.js")).pinHinweis(d.name))) throw new DOMException("User cancelled", "NotFoundError");
  if (ziel.ble) return TransportWebBluetooth.createFromDevice(d);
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
const usbPorts = async () => (navigator.serial && !istJarvis() ? await navigator.serial.getPorts() : []);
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
    return x.typ && usbFrei(x.port) && portErlaubt(x.port) && !(g && gemerkt().some((e) => gleich(g, e)));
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
        neu = (await usbPorts()).find((p) => chip(p) === c && usbFrei(p) && portErlaubt(p) && !usbGeraet.has(p) && !usbBelegt.has(p));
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
  const ports = alle.filter((p) => usbFrei(p) && usbPasst(p) && portErlaubt(p));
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
function aktivSpeichern(id, key) {
  aktivId = id;
  aktivKey = key;
  if (id) localStorage.setItem(KEY_AKTIV, id);
}
function naechstesAktiv() {
  const naechste = [...verbindungen.values()].find((v) => v.key !== aktivKey && v.bereit);
  if (naechste) (aktivId = naechste.id), (aktivKey = naechste.key); // sonst bleibt es gemerkt: kommt es zurück, ist es wieder aktiv
}
// Gerät ist weg: erst nach einer Weile auf ein anderes umschalten, meist startet es nur neu
function wegMerken(key) {
  if (!bekannt.has(key)) return;
  bekannt.get(key).weg = Date.now();
  setTimeout(() => {
    if (haelt(key) || verbVon(key)) return;
    if (aktivKey === key) naechstesAktiv();
    melden();
  }, HALTEN + 200);
}

// Ein anderes Gerät bearbeiten (id einer Verbindung oder key eines Geräts, auch wenn es gerade Firmware bekommt)
export function aktivSetzen(x) {
  const v = verbindungen.get(x) || verbVon(x);
  const b = bekannt.get(x);
  if (v ? !v.key : !b) return;
  const id = v ? v.id : b.id;
  const key = v ? v.key : x;
  if (id === aktivId && key === aktivKey) return;
  aktivSpeichern(id, key);
  melden();
}

// ---------- Verbinden / Trennen ----------
// art: "wlan" | "ble" | "serial" | "bruecke" | "fern"; ziel: { host } | { port } | { ble } | { bruecke, chip } | {} (Auswahlfenster)
// Andere verbundene Geräte bleiben verbunden. Das neue Gerät wird aktiv, wenn noch keins aktiv ist oder aktiv = true.
export async function verbinden(art, ziel = {}, geraetId = null, { aktiv = true, hintergrund = false, nur = null } = {}) {
  if (art === "wlan") {
    ziel = { host: ohneApiPort(ziel.host || wlanHost()) };
    if (!ziel.host) throw new Error(t("uKeineAdresse"));
    if (!(await netzErlaubnis())) throw new Error(ERLAUBNIS_FEHLT);
    const id = "wlan:" + ziel.host;
    if (reserviert.has(keyVon(gemerkt().find((x) => x.id === id)))) throw new Error(t("pBelegt"));
    if (verbindungen.get(id)?.physisch) {
      if (aktiv) aktivSetzen(id);
      return;
    }
    if (!hintergrund) wlanHostSetzen(ziel.host);
  }
  if (art === "bruecke" || art === "fern") {
    const id = `${art}:${ziel.chip}`;
    if (art === "bruecke" && !(await netzErlaubnis())) throw new Error(ERLAUBNIS_FEHLT);
    if (reserviert.has(ziel.chip) || reserviert.has(keyVonId(id))) throw new Error(t("pBelegt"));
    if (verbindungen.get(id)?.physisch) {
      if (aktiv) aktivSetzen(id);
      return;
    }
  }
  // Das Gerät gibt jede Antwort nur einmal heraus: die Verbindung über Home Assistant beenden, bevor eine direkte aufgeht
  if (art === "wlan") await fernSchliessen(keyVonId("wlan:" + ziel.host));
  if (art === "bruecke") await fernSchliessen(ziel.chip);
  const v = new Verbindung(art);
  if (!hintergrund) {
    letzterFehler = "";
    verbindetGerade = v;
    melden();
  }
  try {
    const p = await transportOeffnen(art, ziel, hintergrund);
    const bleId = art === "ble" ? p.tkAdresse || p.gattServer?.device?.id || ziel.ble?.id || "" : "";
    let id = art === "wlan" ? "wlan:" + ziel.host : art === "bruecke" || art === "fern" ? `${art}:${ziel.chip}` : art === "ble" ? "ble:" + bleId : `usb:${usbKennung(p)}:${++usbZaehler}`; // USB: vorläufig, bis die Knotennummer da ist
    // Schon verbunden (z. B. gleiches Gerät noch einmal gewählt): alte Verbindung ersetzen
    const alt = verbindungen.get(id);
    if (alt) await alt.schliessen();
    v.id = id;
    v.physisch = p;
    if (art === "serial" && !portErlaubt(p.connection)) throw new Error(t("pBelegt")); // Werkzeug hat ihn in der Zwischenzeit bekommen
    verbindungen.set(id, v);
    v.lesen(p);
    if (art === "ble") {
      const ende = Date.now() + BLE_WARTEN;
      const zeit = new Promise((ok) => setTimeout(ok, BLE_WARTEN, false));
      if (await Promise.race([v.angemeldet, zeit])) await v.erkennen();
      while (!hintergrund && v.physisch && !v.num && Date.now() < ende) await v.erkennen(); // PC: die PIN-Frage kommt erst hier
      if (!v.physisch || !v.num) throw new Error(t("gBtFehler")); // nicht gekoppelt oder keine Antwort: nicht merken
    } else await v.erkennen();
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
    // Fremdes WLAN mit denselben Adressen wie zu Hause: Dort antwortet etwas anderes
    if (art === "wlan" && nur && (!v.num || anderes(v, nur))) throw Object.assign(new Error("anderes Gerät"), { anderes: true });
    // Brücke: Die Chip-Nummer kennt sie selbst. Antwortet ein anderes Gerät, wurde gerade umgesteckt
    if (art === "bruecke" || art === "fern") {
      if (!v.physisch) throw new Error(t(art === "fern" ? "h_bWeg" : "bWeg"));
      if (ziel.bruecke !== "jarvis") {
        if (v.hw && v.hw !== ziel.chip) throw new Error(t("bWeg"));
        v.hw = ziel.chip;
      } else if (!v.hw && !v.num) throw new Error(t("uKeineAntwort"));
    }
    const gm = gemerkt().find((x) => (art === "fern" ? keyVon(x) === ziel.chip : x.id === id && !anderes(x, v)));
    // Antwortet das Gerät beim Erkennen nicht vollständig: Angaben vom letzten Mal nehmen
    v.name = v.name || gm?.name || (art === "wlan" ? ziel.host : "");
    v.geraet = v.geraet || (art === "serial" && USB_CHIPS[chip(p.connection)]) || gm?.geraet || geraetId;
    v.key = v.hw || keyVon(gm) || id;
    if (reserviert.has(v.key)) throw new Error(t("pBelegt")); // bekommt inzwischen Firmware
    if (art !== "fern") await fernSchliessen(v.key);
    else if (verbVon(v.key)?.bereit || !fernAn()) throw new Error(t("h_bWeg")); // inzwischen direkt verbunden oder abgemeldet
    v.bereit = v.fertig = true;
    bekannt.set(v.key, { ...(bekannt.get(v.key) || {}), ...zustandVon(v), weg: 0 });
    v.pulsStarten();
    getrenntVomNutzer.delete(id);
    fernMerker(v, (x) => getrenntVomNutzer.delete(x));
    const vorher = gemerkt().find((x) => ersetzt(x, { art, num: v.num, name: v.name, geraet: v.geraet }) && x.id !== id);
    if (vorher && localStorage.getItem(KEY_AKTIV) === vorher.id) {
      localStorage.setItem(KEY_AKTIV, id); // Eintrag bekommt eine neue Kennung: Wahl des aktiven Geräts mitnehmen
      if (aktivId === vorher.id) (aktivId = id), (aktivKey = v.key);
    }
    if (art !== "fern") merken({
      id,
      hw: v.hw || gm?.hw || "",
      kurz: v.kurz || gm?.kurz || "",
      mac: v.mac || gm?.mac || "",
      num: v.num || gm?.num || 0,
      art,
      host: ziel.host || "",
      bruecke: ziel.bruecke || "",
      bleId,
      ...(art === "ble" && !(await bleGekoppelt(bleId)) ? { ohnePin: true } : {}), // verbunden, obwohl nicht gekoppelt
      usb: art === "serial" ? usbInfo(p) : null,
      name: v.name,
      ip: v.ip || (art === "wlan" ? ziel.host : ""),
      geraet: v.geraet,
    });
    const bevorzugt = localStorage.getItem(KEY_AKTIV); // zuletzt gewähltes Gerät
    const istBevorzugt = id === bevorzugt || (!!v.hw && keyVonId(bevorzugt) === v.hw);
    if (aktivKey === v.key || (aktiv && !hintergrund) || (hintergrund && istBevorzugt)) aktivSpeichern(id, v.key);
    else if (!verbVon(aktivKey) && !haelt(aktivKey)) {
      if (hintergrund && bevorzugt) (aktivId = id), (aktivKey = v.key); // nur vorläufig, Wahl bleibt gemerkt
      else aktivSpeichern(id, v.key);
    }
  } catch (e) {
    if (hintergrund || art === "serial" || art === "ble") v.wunschGetrennt = true; // neuVerbinden() plant den nächsten Versuch selbst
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
  fernMerker(v, (x) => getrenntVomNutzer.add(x));
  verbindungen.delete(id);
  await v.schliessen();
  if (!verbVon(v.key)) bekannt.delete(v.key);
  if (aktivId === id) naechstesAktiv();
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

// ---------- Gerät für das Aufspielen reservieren ----------
// Nur dieses eine Gerät gibt seine Verbindung ab, alle anderen bleiben verbunden. Kein „Trennen“: Es bleibt gemerkt
// und verbindet sich nach freigeben() von selbst wieder. Für ein neues Gerät ist key „neu:<typ>“.
export async function reservieren(key, typ, { auto = false } = {}) {
  const r = reserviert.get(key) || { typ, port: null };
  Object.assign(r, { auto, fehlt: false });
  reserviert.set(key, r);
  if (bekannt.has(key)) bekannt.get(key).weg = 0;
  const eigene = [...verbindungen.values()].filter((v) => v.key === key);
  r.port ||= eigene.find((v) => v.art === "serial")?.physisch?.connection || null;
  for (const v of eigene) {
    verbindungen.delete(v.id);
    await v.schliessen();
  }
  r.port ||= (await usbPorts()).find((p) => usbGeraet.get(p)?.hw === key) || null;
  // Das Programm verbindet sich dort vielleicht gerade selbst neu (noch ohne Kennung): auch diese Leitung schließen
  if (r.port) await portLeeren(r.port);
  melden();
  return r;
}
export function freigeben(key) {
  if (!reserviert.delete(key)) return;
  versuche = 0;
  wegMerken(key);
  melden();
  planeNeuVerbinden(2500); // Loader gibt den Anschluss vorher frei
}
// Anschlüsse, die das Werkzeug dieses Geräts sehen darf: der eigene zuerst, dann noch nicht erkannte. Nie die anderer
// Geräte, sonst landet die Firmware bei zwei gleichen Geräten nach einem Neustart im falschen.
export async function usbPortsFuer(key) {
  const eigener = reserviert.get(key)?.port;
  const fremd = new Set([...reserviert].filter(([k, r]) => k !== key && r.port).map(([, r]) => r.port));
  for (const v of verbindungen.values()) if (v.physisch?.connection) fremd.add(v.physisch.connection);
  const anderes = (p) => !key.startsWith("neu:") && usbGeraet.has(p) && usbGeraet.get(p).hw !== key;
  const ports = (await usbPorts()).filter((p) => p === eigener || (!fremd.has(p) && !anderes(p)));
  return ports.sort((a, b) => (b === eigener) - (a === eigener));
}
export const reservierung = (key) => reserviert.get(key);
// Gewählter Anschluss gehört jetzt dem Werkzeug; hält ihn noch eine Verbindung des Programms, diese zuerst schließen
export async function portNehmen(key, port) {
  if (reserviert.has(key)) reserviert.get(key).port = port;
  await portLeeren(port);
  melden();
  return port;
}
async function portLeeren(port) {
  for (const v of [...verbindungen.values()]) {
    if (v.physisch?.connection !== port) continue;
    verbindungen.delete(v.id);
    await v.schliessen();
    wegMerken(v.key);
  }
  await sicherSchliessen(port);
}
// An diesem Anschluss steckt ein anderes Gerät als gedacht: Zuordnung vergessen, beim nächsten Verbinden neu erkennen
export const portVergessen = (port) => void usbGeraet.delete(port);
// Darf das Programm den Anschluss selbst öffnen? Nicht, wenn dort vielleicht gerade Firmware aufgespielt wird
const portErlaubt = (p) => ![...reserviert.values()].some((r) => r.port === p || (!usbGeraet.has(p) && r.typ === USB_CHIPS[chip(p)]));

// ---------- Im Hintergrund neu verbinden (alle gemerkten Geräte) ----------
let neuTimer = null;
let versuche = 0;
let laeuft = false;
function planeNeuVerbinden(ms) {
  clearTimeout(neuTimer);
  neuTimer = setTimeout(neuVerbinden, ms);
}

// Im WLAN gefundenes Gerät d ist wohl das gemerkte e
const passtZu = (d, e) => d.kurzname && ((e.kurz && d.kurzname === e.kurz && (!d.model || d.model === e.geraet)) || (e.name && (d.kurzname === e.name || d.name === e.name)));

async function einVersuch(e) {
  if (e.art === "bruecke") {
    if (!gekoppelt(e.bruecke)) throw new Error("nicht gekoppelt"); // in Jarvis entfernt: erst wieder mit neuem Code
    if (versuche % 3 === 2) await netzSuchen(3000).then((r) => brueckenAnsehen(r.bruecken), () => {}); // neue Adresse der Brücke übernehmen
    return verbinden("bruecke", { bruecke: e.bruecke, chip: anBruecke(e) }, e.geraet, { hintergrund: true });
  }
  if (e.art === "wlan") {
    // Adresse kann sich geändert haben: per Suche den gleichen Namen finden
    let host = e.host;
    if (versuche % 3 === 2) {
      const f = (await geraeteSuchen(3000).catch(() => [])).find((d) => passtZu(d, e));
      if (f) host = f.host;
    }
    return verbinden("wlan", { host }, e.geraet, { hintergrund: true });
  }
  if (e.ip && versuche % 2 === 1 && (!fernAn() || (await wlanDa(e.ip)))) {
    try {
      return await verbinden("wlan", { host: e.ip }, e.geraet, { hintergrund: true });
    } catch {}
  }
  if (e.art === "serial") {
    // Belegte Anschlüsse („Mit Kabel“ oder schon verbunden) sind nicht dabei
    for (const p of (await usbPorts()).filter(usbPasst)) {
      if (!usbFrei(p) || !portErlaubt(p) || (usbStumm.get(p) || 0) >= 6 || (usbGeraet.has(p) && !gleich(usbGeraet.get(p), e))) continue;
      await verbinden("serial", { port: p }, null, { hintergrund: true }).catch(() => {});
      if (istVerbunden(e)) return;
    }
  }
  if (e.art === "ble" && e.bleId && istAndroid() && navigator.bluetooth?.tkGeraet) {
    if (!e.ohnePin && !(await bleGekoppelt(e.bleId))) throw new Error("nicht gekoppelt"); // sonst käme die PIN-Abfrage immer wieder
    return verbinden("ble", { ble: navigator.bluetooth.tkGeraet(e.bleId, e.name) }, e.geraet, { hintergrund: true });
  }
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
    let liste = gemerkt();
    if (fernAn()) {
      offen += await mitHome(liste.filter(imHeimnetz));
      liste = liste.filter((e) => !imHeimnetz(e));
    }
    for (const e of liste) {
      if (istVerbunden(e) || getrenntVomNutzer.has(e.id) || reserviert.has(keyVon(e))) continue;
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

// ---------- Über Home Assistant (unterwegs.js) ----------
// Direkt geht vor: Was im selben Netz antwortet, verbindet das Programm selbst. Alles andere, was Home Assistant erreicht,
// läuft darüber: unterwegs alle Geräte, zu Hause die am USB von Home Assistant (GAT am Pi, ohne Pi-Brücke und Code).
const fern = { geraete: [], weg: false, fehler: "" };
const lokalWeg = new Map(); // key -> wann die direkte Verbindung abgebrochen ist
const heimPause = new Map(); // key -> bis dahin nicht wieder auf die direkte Verbindung wechseln
let netzWechsel = 0;
let runde = 0;
let darfWechseln = () => true;
const imHeimnetz = (x) => x.art === "wlan" || x.art === "bruecke";
const direktDa = () => [...verbindungen.values()].some((v) => v.bereit && imHeimnetz(v));
const fernVon = (key) => verbindungen.get(FERN + key);
// Trennt Sven ein Gerät selbst, soll es nicht über den anderen Weg gleich wiederkommen
const fernMerker = (v, fn) => {
  if (v.key) fn(FERN + v.key);
  if (v.art === "fern") for (const x of gemerkt()) if (keyVon(x) === v.key && imHeimnetz(x)) fn(x.id);
};
// fn(key): darf das Gerät jetzt von Home Assistant auf die direkte Verbindung wechseln? (Werkzeuge laden dabei neu)
export const wechselPruefer = (fn) => (darfWechseln = fn);
// unterwegs: kein Gerät ist direkt im Netz zu erreichen, geraete: was Home Assistant kennt
export const fernStand = () => ({ unterwegs: fernAn() && fern.weg && !direktDa(), geraete: fernAn() ? fern.geraete : [], fehler: fern.fehler });
export const fernWeg = (key) => fern.geraete.find((g) => g.id === key)?.weg;

async function fernSchliessen(key) {
  const v = key && fernVon(key);
  if (!v) return;
  verbindungen.delete(v.id);
  await v.schliessen();
  wegMerken(key);
}
const wlanDa = async (host) => {
  const { lanFetch } = await import("./geraet/live.js");
  return (await lanFetch(`http://${host}/api/v1/toradio`, { method: "OPTIONS", signal: AbortSignal.timeout(2500) }).catch(() => null))?.ok === true;
};

// Eine Runde: nachsehen, was im selben Netz antwortet, das direkt verbinden, den Rest über Home Assistant
async function mitHome(eintraege) {
  let offen = 0;
  const suchen = ++runde % 4 === 0;
  eintraege = eintraege.filter((e) => !getrenntVomNutzer.has(e.id) && !reserviert.has(keyVon(e)) && (!istVerbunden(e) || fernVon(keyVon(e))));
  const erlaubt = !eintraege.length || (await netzErlaubnis().catch(() => false));
  const nah = new Map(); // id -> Adresse
  const pruefen = async (e, host) => {
    if (erlaubt && (e.art === "bruecke" ? await brueckeNah(e.bruecke, anBruecke(e), 2500) : await wlanDa(host))) nah.set(e.id, host);
  };
  await Promise.all(eintraege.map((e) => pruefen(e, e.host)));
  const fehlt = eintraege.filter((e) => !nah.has(e.id));
  if (suchen && erlaubt && fehlt.length) {
    // Der Router kann neue Adressen verteilt haben
    const f = await netzSuchen(3000).catch(() => ({ geraete: [], bruecken: [] }));
    await brueckenAnsehen(f.bruecken).catch(() => {});
    await Promise.all(fehlt.map((e) => (e.art === "bruecke" ? pruefen(e) : pruefen(e, f.geraete.find((d) => passtZu(d, e))?.host || e.host))));
  }
  for (const e of eintraege) {
    const key = keyVon(e);
    if (!nah.has(e.id)) {
      if (!istVerbunden(e)) offen++;
      continue;
    }
    const wechsel = fernVon(key);
    if (istVerbunden(e) && !wechsel) continue; // eben über einen anderen Eintrag verbunden
    if (wechsel && (!darfWechseln(key) || Date.now() < (heimPause.get(key) || 0))) continue;
    try {
      if (e.art === "bruecke") await verbinden("bruecke", { bruecke: e.bruecke, chip: anBruecke(e) }, e.geraet, { hintergrund: true });
      else await verbinden("wlan", { host: nah.get(e.id) }, e.geraet, { hintergrund: true, nur: e });
      heimPause.delete(key);
    } catch {
      offen++;
      if (wechsel) heimPause.set(key, Date.now() + 5 * 60000), nah.delete(e.id);
    }
  }
  fern.weg = !nah.size;
  return offen + (await fernRunde(new Set(eintraege.filter((e) => nah.has(e.id)).map(keyVon))));
}

async function fernRunde(nah) {
  try {
    fern.geraete = await fernGeraete();
    fern.fehler = "";
  } catch (e) {
    fern.fehler = e?.message || String(e);
    fern.geraete = fern.geraete.map((g) => ({ ...g, online: false }));
    melden();
    return 1;
  }
  const kennt = new Set(gemerkt().map(keyVon));
  let offen = 0;
  await Promise.all(
    fern.geraete.map(async (g) => {
      if (!g.online || reserviert.has(g.id) || getrenntVomNutzer.has(FERN + g.id) || istVerbunden({ id: FERN + g.id, hw: g.id, name: g.name, geraet: g.modell })) return;
      // Zu Hause: M5 und SX nur als Ersatz, wenn die direkte Verbindung mehrmals nicht ging
      if ((direktDa() || nah.has(g.id)) && versuche < 3 && (g.weg !== "usb" || nah.has(g.id))) return void (kennt.has(g.id) && offen++);
      if (direktDa() && g.weg !== "usb" && !kennt.has(g.id)) return;
      // Eben noch direkt verbunden: meist nur ein Neustart nach dem Speichern, außer das Netz hat gewechselt
      if (Date.now() - (lokalWeg.get(g.id) || 0) < 25000 && Date.now() - netzWechsel > 60000) return void offen++;
      await verbinden("fern", { bruecke: "ha", chip: g.id }, g.modell, { hintergrund: true }).catch(() => offen++);
    }),
  );
  melden();
  return offen;
}

function fernEinrichten() {
  const neu = () => {
    netzWechsel = Date.now();
    versuche = 0;
    if (fernAn()) planeNeuVerbinden(1500);
  };
  window.addEventListener("online", neu);
  navigator.connection?.addEventListener?.("change", neu);
  beiFern(() => {
    versuche = 0;
    if (fernAn()) return planeNeuVerbinden(100);
    Object.assign(fern, { geraete: [], weg: false, fehler: "" });
    for (const v of [...verbindungen.values()].filter((x) => x.art === "fern")) {
      verbindungen.delete(v.id);
      v.schliessen().catch(() => {});
      bekannt.delete(v.key);
      if (aktivId === v.id) naechstesAktiv();
    }
    melden();
    planeNeuVerbinden(1000);
  });
}

// ---------- Schnittstelle für die Werkzeuge ----------
let appZeilenVon = null;
let verbindenZeigenVon = null;
// Host für die Werkzeuge genau eines Geräts (key; "" = kein Gerät). version 0: Loader verbindet selbst per USB
export function hostFuer(key, version = 1) {
  const eigen = () => (key ? [verbVon(key)].find((v) => v?.bereit) : undefined);
  return hostBauen(eigen, version, (fn) =>
    // Etwas später melden: Bricht die Verbindung ab, hat das Werkzeug es dann schon selbst gemerkt und fragt nicht erst,
    // ob es ungespeicherte Änderungen verwerfen soll
    beiAenderung(() => setTimeout(() => {
      const v = eigen();
      fn({ verbunden: !!v, art: v?.art ?? null, name: v?.name ?? "", geraet: v?.geraet ?? null, id: v?.id ?? null, anzahl: alle().length });
    }, 300)),
  );
}
function hostBauen(eigen, version, melde) {
  return {
    version,
    get verbunden() {
      return !!eigen()?.physisch;
    },
    get art() {
      return eigen()?.art ?? null;
    },
    get name() {
      return eigen()?.name ?? "";
    },
    // Werkzeug hat den Gerätenamen geändert: Kopfzeile und gemerkte Geräte gleich mitziehen
    nameGeaendert(name) {
      const v = eigen();
      if (!v || !name) return;
      v.name = name;
      if (bekannt.has(v.key)) bekannt.get(v.key).name = name;
      if (v.physisch?.connection && usbGeraet.has(v.physisch.connection)) usbGeraet.get(v.physisch.connection).name = name;
      localStorage.setItem(KEY, JSON.stringify(gemerkt().map((x) => (x.id === v.id ? { ...x, name } : x))));
      melden();
    },
    get geraet() {
      return eigen()?.geraet ?? null;
    },
    get id() {
      return eigen()?.id ?? null;
    },
    // Alle verbundenen Geräte (für Ortung und „Für alle übernehmen“)
    alle: () => alle().filter((x) => x.verbunden),
    // Transport zum eigenen Gerät, oder mit id zu einem bestimmten verbundenen Gerät
    async transport(id) {
      const v = id ? verbindungen.get(id) : eigen();
      if (!v?.physisch) throw new Error(t("gBitteVerbinden"));
      return v.virtuell();
    },
    beiAenderung: melde,
    verbindenZeigen: () => verbindenZeigenVon?.(),
    aktivSetzen,
    neuAnmelden: (id) => neuAnmelden(id ?? eigen()?.id),
    // Zeilen der Gruppe „App“ in den Einstellungen (Aufbau: einstellungen.js in den Firmware-Repos)
    appZeilen: () => appZeilenVon?.(eigen()) ?? [],
    // Stand der MQTT-Verbindung über das Programm als Text, leer = läuft nicht hierüber (mqtt.js)
    mqttStand: () => mqttStandVon?.(eigen()) ?? "",
    freigeben: async () => {}, // macht firmware.js je Gerät (reservieren)
  };
}
let mqttStandVon = null;
export function hostEinrichten(zeigeVerbinden, appZeilen, mqttStand) {
  mqttStandVon = mqttStand;
  verbindenZeigenVon = zeigeVerbinden;
  appZeilenVon = appZeilen;
  aktivKey = keyVonId(aktivId) || aktivId || "";
  // Fenster-weiter Host = aktives Gerät (Ortung; Werkzeuge bekommen ihren eigenen, siehe werkzeuge.js)
  window.ThinkKiraHost = hostBauen(
    () => [verbindungen.get(aktivId)].find((v) => v?.bereit),
    1,
    (fn) => beiAenderung((s) => fn({ verbunden: s.verbunden, art: s.art, name: s.name, geraet: s.geraet, id: s.id, anzahl: s.anzahl })),
  );
  fernEinrichten();
  if (gemerkt().length || fernAn()) planeNeuVerbinden(500);
  document.addEventListener("visibilitychange", () => !document.hidden && planeNeuVerbinden(500));
}

export const S_KONST = S;
