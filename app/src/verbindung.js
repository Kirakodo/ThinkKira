// Zentrale Geräte-Verbindung des Programms (Sven 20.12.: einmal verbinden, Geräte merken, im Hintergrund neu verbinden).
// Das Programm hält EINE echte Verbindung (WLAN, Bluetooth oder USB) und verteilt sie an die Werkzeuge:
// Jedes Werkzeug bekommt über window.ThinkKiraHost.transport() einen eigenen „virtuellen“ Meshtastic-Transport
// (gleiche Form wie @meshtastic/transport-*: toDevice, fromDevice, disconnect). Pakete vom Gerät gehen an alle,
// Pakete der Werkzeuge gehen über die eine Verbindung raus. Trennen eines Werkzeugs trennt nur seinen Anteil.
import "./geraet/shim.js"; // process/Buffer für die Meshtastic-Bibliothek, vor deren Laden
import { istAndroid } from "./plattform.js";
import { t } from "./sprache.js";
import { geraeteSuchen, wlanHost, wlanHostSetzen } from "./netz.js";

const KEY = "tk-gemerkt";
const S = { GETRENNT: 2, VERBINDE: 3, VERBUNDEN: 5, KONFIGURIERT: 7 };

const zustand = {
  verbunden: false,
  verbindet: false,
  art: null, // "wlan" | "ble" | "serial"
  name: "",
  geraet: null, // "m5" | "sx" | "gat" (aus der Firmware-Meldung, sonst gewähltes Gerät)
  version: "",
  fehler: "",
};
let physisch = null; // echter Transport
let leser = null;
let schreiber = Promise.resolve();
const virtuelle = new Set();
const hoerer = new Set();
let eintrag = null; // gemerktes Gerät der aktuellen Verbindung
let wunschGetrennt = false;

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
  melden();
}

export const status = () => ({ ...zustand });
export function beiAenderung(fn) {
  hoerer.add(fn);
  return () => hoerer.delete(fn);
}
function melden() {
  for (const fn of hoerer) {
    try {
      fn(status());
    } catch (e) {
      console.error(e);
    }
  }
}

// ---------- Virtueller Transport je Werkzeug ----------
function virtuell() {
  // ReadableStream ruft start() sofort im Konstruktor auf: v deshalb vorher anlegen
  const v = { ctrl: null };
  v.fromDevice = new ReadableStream({
    start: (c) => (v.ctrl = c),
    cancel: () => virtuelle.delete(v),
  });
  v.toDevice = new WritableStream({ write: (daten) => senden(daten) });
  v.disconnect = async () => {
    virtuelle.delete(v);
    try {
      v.ctrl.enqueue({ type: "status", data: { status: S.GETRENNT, reason: "user" } });
      v.ctrl.close();
    } catch {}
  };
  virtuelle.add(v);
  queueMicrotask(() => {
    try {
      v.ctrl.enqueue({ type: "status", data: { status: S.VERBUNDEN } });
    } catch {}
  });
  return v;
}

function verteilen(ausgabe) {
  for (const v of virtuelle) {
    try {
      v.ctrl?.enqueue(ausgabe);
    } catch {
      virtuelle.delete(v);
    }
  }
}

// Schreiben in die eine Verbindung, nacheinander
function senden(daten) {
  const t = physisch;
  if (!t) return Promise.reject(Object.assign(new Error(t("gNicht")), { code: "ERR_INVALID_STATE" }));
  schreiber = schreiber.then(async () => {
    const w = t.toDevice.getWriter();
    try {
      await w.write(daten);
    } finally {
      w.releaseLock();
    }
  });
  return schreiber;
}

// ---------- Echte Verbindung ----------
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

// Name, Gerätetyp, Firmware-Version und WLAN-Adresse über eine eigene kleine Sitzung lesen
// Gerätetyp aus der hwModel-Nummer der Firmware (Meshtastic HardwareModel):
// M5 = THINKNODE_M5 (107), SX = HELTEC_V4 (110, R8 = 132), GAT = PRIVATE_HW (255, Variante ThinkKira-GAT562)
const MODELL = { 107: "m5", 110: "sx", 132: "sx", 255: "gat" };
async function erkennen() {
  const { MeshDevice } = await import("@meshtastic/core");
  const v = virtuell();
  const device = new MeshDevice(v);
  let ich = 0;
  const knoten = new Map();
  device.events.onMyNodeInfo.subscribe((i) => (ich = i.myNodeNum));
  device.events.onNodeInfoPacket.subscribe((n) => knoten.set(n.num, n));
  device.events.onDeviceMetadataPacket.subscribe((m) => {
    const g = MODELL[m.data?.hwModel];
    if (g && !zustand.geraet) zustand.geraet = g;
  });
  device.events.onMeshPacket.subscribe((p) => {
    const d = p?.payloadVariant?.case === "decoded" ? p.payloadVariant.value : null;
    if (!d || d.portnum !== 287) return;
    const text = new TextDecoder().decode(d.payload);
    if (text.startsWith("m|")) zustand.version = text.split("|")[2] || zustand.version;
    if (text.startsWith("W|")) {
      const [, , up, ip] = text.split("|");
      if (up === "1" && ip) zustand.ip = ip;
    }
  });
  const fertig = new Promise((ok) => {
    device.events.onDeviceStatus.subscribe((s) => s === S.KONFIGURIERT && ok());
    setTimeout(ok, 15000);
  });
  device.configure().catch(() => {});
  await fertig;
  device.sendPacket(new TextEncoder().encode("get"), 287, "self", 0, false, false).catch(() => {});
  await new Promise((r) => setTimeout(r, 2500));
  const n = knoten.get(ich);
  if (n?.user?.longName) zustand.name = n.user.longName;
  device.complete?.();
  await v.disconnect();
}

async function lesen(t) {
  const r = t.fromDevice.getReader();
  leser = r;
  try {
    for (;;) {
      const { value, done } = await r.read();
      if (done) break;
      if (value?.type === "status" && value.data?.status === S.GETRENNT) {
        verteilen(value);
        break;
      }
      if (value?.type === "status" && value.data?.status === S.VERBINDE) continue;
      verteilen(value);
    }
  } catch (e) {
    console.warn("Verbindung:", e);
  } finally {
    try {
      r.releaseLock();
    } catch {}
    if (physisch === t) verloren();
  }
}

function verloren() {
  physisch = null;
  leser = null;
  verteilen({ type: "status", data: { status: S.GETRENNT, reason: "verloren" } });
  virtuelle.clear();
  zustand.verbunden = false;
  zustand.verbindet = false;
  melden();
  if (!wunschGetrennt) planeNeuVerbinden(3000);
}

// art: "wlan" | "ble" | "serial"; ziel: { host } | { port } | { ble } | {} (fragt Gerät ab)
export async function verbinden(art, ziel = {}, geraetId = null) {
  if (zustand.verbindet) return;
  await trennen(true);
  wunschGetrennt = false;
  Object.assign(zustand, { verbindet: true, fehler: "", art, name: "", version: "", ip: "", geraet: null });
  melden();
  try {
    if (art === "wlan") {
      ziel = { host: ziel.host || wlanHost() };
      if (!ziel.host) throw new Error(t("uKeineAdresse"));
      wlanHostSetzen(ziel.host);
    }
    const t = await transportOeffnen(art, ziel);
    physisch = t;
    schreiber = Promise.resolve();
    lesen(t);
    Object.assign(zustand, { verbunden: true, verbindet: false });
    melden();
    await erkennen();
    const id = art === "wlan" ? "wlan:" + ziel.host : art === "ble" ? "ble:" + (t.gattServer?.device?.id || zustand.name) : "usb:" + usbKennung(t);
    const alt = gemerkt().find((x) => x.id === id);
    // Antwortet das Gerät beim Erkennen nicht vollständig: Angaben vom letzten Mal nehmen
    zustand.name = zustand.name || alt?.name || "";
    zustand.geraet = zustand.geraet || alt?.geraet || geraetId;
    eintrag = {
      id,
      art,
      host: ziel.host || "",
      bleId: art === "ble" ? t.gattServer?.device?.id || "" : "",
      usb: art === "serial" ? usbInfo(t) : null,
      name: zustand.name || (art === "wlan" ? ziel.host : ""),
      ip: zustand.ip || (art === "wlan" ? ziel.host : ""),
      geraet: zustand.geraet,
    };
    merken(eintrag);
    melden();
  } catch (e) {
    physisch = null;
    Object.assign(zustand, { verbunden: false, verbindet: false, fehler: e?.message || String(e) });
    melden();
    throw e;
  }
}

const usbInfo = (t) => {
  try {
    const i = t.port?.getInfo?.() || {};
    return { vendorId: i.usbVendorId, productId: i.usbProductId };
  } catch {
    return null;
  }
};
const usbKennung = (t) => {
  const i = usbInfo(t);
  return i ? `${i.vendorId}-${i.productId}` : "port";
};

export async function trennen(intern = false) {
  if (!intern) wunschGetrennt = true;
  clearTimeout(neuTimer);
  const t = physisch;
  physisch = null;
  verteilen({ type: "status", data: { status: S.GETRENNT, reason: "user" } });
  virtuelle.clear();
  try {
    await leser?.cancel();
  } catch {}
  try {
    await t?.disconnect();
  } catch {}
  if (zustand.verbunden || !intern) {
    zustand.verbunden = false;
    melden();
  }
}

// ---------- Im Hintergrund neu verbinden ----------
let neuTimer = null;
let versuche = 0;
function planeNeuVerbinden(ms) {
  clearTimeout(neuTimer);
  neuTimer = setTimeout(neuVerbinden, ms);
}

async function neuVerbinden() {
  if (physisch || zustand.verbindet || wunschGetrennt || document.hidden) return planeNeuVerbinden(15000);
  const liste = gemerkt();
  for (const e of liste) {
    try {
      if (e.art === "wlan") {
        // Adresse kann sich geändert haben: per Suche den gleichen Namen finden
        let host = e.host;
        if (versuche % 3 === 2) {
          const f = (await geraeteSuchen(3000).catch(() => [])).find((d) => d.kurzname && e.name && (d.kurzname === e.name || d.name === e.name));
          if (f) host = f.host;
        }
        await verbinden("wlan", { host }, e.geraet);
        versuche = 0;
        return;
      }
      if (e.art !== "wlan" && e.ip && versuche % 2 === 1) {
        try {
          await verbinden("wlan", { host: e.ip }, e.geraet);
          versuche = 0;
          return;
        } catch {}
      }
      if (e.art === "serial" && "serial" in navigator) {
        const ports = await navigator.serial.getPorts();
        const p = ports.find((x) => {
          const i = x.getInfo?.() || {};
          return e.usb && i.usbVendorId === e.usb.vendorId && i.usbProductId === e.usb.productId;
        });
        if (p) {
          await verbinden("serial", { port: p }, e.geraet);
          versuche = 0;
          return;
        }
      }
      if (e.art === "ble" && e.bleId && istAndroid() && navigator.bluetooth?.tkGeraet) {
        await verbinden("ble", { ble: navigator.bluetooth.tkGeraet(e.bleId, e.name) }, e.geraet);
        versuche = 0;
        return;
      }
    } catch {
      // nächstes gemerktes Gerät
    }
  }
  versuche++;
  planeNeuVerbinden(Math.min(60000, 10000 + versuche * 5000));
}

// ---------- Schnittstelle für die Werkzeuge ----------
export function hostEinrichten(zeigeVerbinden) {
  window.ThinkKiraHost = {
    // Auf der Seite Firmware 0: Loader (Firmware ≤ M5 0.9.5 / SX 0.8.3 / GAT 0.9.7) soll selbst per USB verbinden
    get version() {
      return document.body.dataset.seite === "loader" ? 0 : 1;
    },
    get verbunden() {
      return zustand.verbunden && !!physisch;
    },
    get art() {
      return zustand.art;
    },
    get name() {
      return zustand.name;
    },
    get geraet() {
      return zustand.geraet;
    },
    async transport() {
      if (!physisch) throw new Error(t("gBitteVerbinden"));
      return virtuell();
    },
    beiAenderung: (fn) => beiAenderung((s) => fn({ verbunden: s.verbunden, art: s.art, name: s.name, geraet: s.geraet })),
    verbindenZeigen: () => zeigeVerbinden?.(),
    // Loader braucht den USB-Anschluss für sich: Verbindung freigeben (nur wenn per USB verbunden)
    async freigeben() {
      if (zustand.art === "serial") await trennen();
    },
  };
  if (gemerkt().length) planeNeuVerbinden(500);
  document.addEventListener("visibilitychange", () => !document.hidden && !physisch && !wunschGetrennt && planeNeuVerbinden(500));
}

export const S_KONST = S;
