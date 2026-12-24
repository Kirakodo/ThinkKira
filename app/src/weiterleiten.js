// Live-Standort für das GAT: Es hat kein WLAN, deshalb holt das Programm die Position über die bestehende Verbindung
// (Bluetooth oder USB) und schickt sie an die Webhook-Adresse. Gleiches JSON wie bei M5 und SX (KiraLive.cpp, positionJson).
// Ab GAT 0.9.16 stehen an/aus, Adresse, Name und Abstand im Gerät (Befehl „live“): PC und Handy lesen sie von dort, und das
// Gerät gibt jede fällige Meldung nur einmal aus, auch wenn beide verbunden sind. Es bleibt an, bis man es ausschaltet (ab 0.9.18 auch nach einem Neustart des GAT).
// Ältere GAT: Die Angaben stehen nur in diesem Programm, geholt wird mit „pos“.
import { t } from "./sprache.js";
import { istAndroid, istJarvis } from "./plattform.js";
import { jarvisLive } from "./bruecke.js";
import { alle, beiAenderung, beiErkennen, istReserviert } from "./verbindung.js";

const KEY = "tk-live-weiter";
const AB = [0, 9, 16];
export const ZEITEN = [15, 30, 60, 120, 300, 600, 1800]; // wie im Konfigurator des M5
export const kannWeiterleiten = (geraet) => geraet === "gat";
export const adresseGueltig = (u) => /^https?:\/\/[^\s|]+$/.test(u) && URL.canParse(u);
// „devsven.de/…“ ohne https:// ist beim Eintippen normal: ergänzen
export const adresseErgaenzen = (u) => (u && !/^[a-z]+:\/\//i.test(u) && /^[^\s/]+\.[^\s/]+/.test(u) ? "https://" + u : u);

const laden = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}") || {};
  } catch {
    return {};
  }
};
const an = new Set(); // ältere GAT (key), für die gerade gesendet wird
const boten = new Map(); // Verbindung -> Bote
const staende = new Map(); // key -> Text „Letzter Versuch“
const hoerer = new Set();

const imGeraet = (version) => {
  const v = String(version || "").replace(/^v/, "").split(".").map(Number);
  if (v.length < 3 || v.some(Number.isNaN)) return false;
  const i = [0, 1, 2].find((n) => v[n] !== AB[n]);
  return i === undefined || v[i] > AB[i];
};
const bote = (key) => [...boten.values()].find((b) => b.v.key === key && b.da());
const VORGABE = { url: "", name: "", every: 60 };
export const einstellung = (key) => bote(key)?.werte ?? { ...VORGABE, ...laden()[key], an: an.has(key) };
export const imGeraetGespeichert = (key) => !!bote(key)?.neu();
export const stand = (key) => staende.get(key) || "";
export function beiStand(fn) {
  hoerer.add(fn);
  return () => hoerer.delete(fn);
}
function melden(key, text) {
  if (staende.get(key) === text) return;
  staende.set(key, text);
  for (const fn of hoerer) fn(key);
}

// Liefert true, sobald gespeichert ist (neue GAT: vom Gerät bestätigt)
export async function speichern(key, { url, name, every, an: ein }) {
  const b = bote(key);
  if (b?.neu()) {
    if (!(await b.speichern({ url, name, every, an: ein && !!url }))) return false;
  } else {
    localStorage.setItem(KEY, JSON.stringify({ ...laden(), [key]: { url, name, every } }));
    if (ein && url) an.add(key);
    else an.delete(key);
  }
  if (b) b.faellig = 0;
  melden(key, ein && url ? t("lWartet") : "");
  takt();
  return true;
}

// ---------- Senden ----------
// Über das Hauptprogramm (PC) bzw. nativ (Android): Die Oberfläche selbst dürfte nur an Seiten mit CORS-Freigabe senden
async function post(url, daten) {
  if (window.thinkkira?.live) return window.thinkkira.live(url, daten);
  if (istJarvis()) return jarvisLive(url, daten);
  const http = istAndroid() && window.Capacitor?.Plugins?.CapacitorHttp;
  if (http) {
    const r = await http.request({ method: "POST", url, headers: { "Content-Type": "application/json" }, data: daten, connectTimeout: 15000, readTimeout: 15000 });
    return r.status;
  }
  return (await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(daten), signal: AbortSignal.timeout(15000) })).status;
}

// „LP|lat|lon|fix|sats|zeit|akku“ oder „P|lat|lon|fix|sats|zeit“ + eigener Knoten → Meldung wie vom M5. null: noch keine Position.
// ohneOrt: Meldung nach dem Einschalten, ohne Position (GAT ab 0.9.18, „|1“ am Ende)
export function meldung(text, { nummer, name, every, version, akku, ohneOrt }) {
  const [lat, lon, fix, sats, zeit, bat] = text.split("|").slice(1).map(Number);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || !nummer) return null;
  const ort = !!(lat || lon);
  if (!ort && !ohneOrt) return null;
  return {
    id: "!" + (nummer >>> 0).toString(16).padStart(8, "0"),
    name,
    ...(ort && { lat: lat / 1e7, lon: lon / 1e7 }),
    sats: sats || 0,
    fix: !!fix,
    bat: bat ?? akku ?? -1,
    time: zeit || 0,
    every,
    fw: String(version || "").replace(/^v/, ""),
  };
}
// Passt der Name nicht ins Gerät (39 Bytes) oder stört er den Befehl: kürzen und säubern
const nameSauber = (n) => {
  n = n.replace(/[|"\\\p{Cc}]/gu, " ").replace(/\s+/g, " ").trim();
  while (new TextEncoder().encode(n).length > 39) n = [...n].slice(0, -1).join("");
  return n;
};

// Hört bei einem GAT mit, ohne es noch einmal komplett auszulesen: Die Erkennung (verbindung.js) fragt ohnehin alles ab
class Bote {
  constructor(v) {
    this.v = v;
    this.werte = null; // aus dem Gerät, null: noch nicht gelesen oder älteres GAT
    this.faellig = 0;
    this.wartet = false;
    this.sendet = false;
    this.erstmeldung = true; // seit dem Verbinden noch nicht gemeldet (das GAT kennt nur „seit dem Einschalten“, die Meldung kann verloren gehen)
    this.gemeldet = false; // zuletzt ohne Position gemeldet
    this.nummer = 0;
    this.akku = undefined;
  }
  starten(transport, MeshDevice) {
    this.transport = transport;
    const d = (this.device = new MeshDevice(transport));
    d.events.onMyNodeInfo.subscribe((i) => (this.nummer = i.myNodeNum));
    d.events.onNodeInfoPacket.subscribe((n) => n.num === this.nummer && (this.akku = n.deviceMetrics?.batteryLevel ?? this.akku));
    d.events.onDeviceStatus.subscribe((s) => s === 2 && this.weg());
    d.events.onMeshPacket.subscribe((p) => {
      const x = p?.payloadVariant?.case === "decoded" ? p.payloadVariant.value : null;
      if (x?.portnum === 287) this.vomGeraet(new TextDecoder().decode(x.payload));
    });
  }
  weg() {
    if (boten.get(this.v) !== this) return;
    boten.delete(this.v);
    this.bestaetigt?.(false);
    this.device.complete?.();
    this.transport.disconnect().catch(() => {});
    if (this.werte?.an || an.has(this.v.key)) melden(this.v.key, t("lNichtVerbunden"));
  }
  da() {
    return !!this.v.physisch && this.v.bereit && !!this.nummer && kannWeiterleiten(this.v.geraet) && !istReserviert(this.v.key);
  }
  neu() {
    return !!this.werte || imGeraet(this.v.version);
  }
  senden(cmd) {
    this.device.sendPacket(new TextEncoder().encode(cmd), 287, "self", 0, false, false).catch(() => {}); // eine Bestätigung kommt nicht immer
  }
  async speichern(w) {
    w = { ...w, name: nameSauber(w.name) };
    this.bestaetigt?.(false);
    const ok = new Promise((r) => {
      this.bestaetigt = (l) => l === false ? r(false) : l.url === w.url && l.name === w.name && l.an === w.an && l.every === w.every && r(true);
      setTimeout(() => r(false), 6000);
    });
    this.senden(`live|${w.an ? 1 : 0}|${w.every}|${w.name}|${w.url}`);
    const r = await ok;
    this.bestaetigt = null;
    return r;
  }
  vomGeraet(text) {
    if (text.startsWith("lv|") && kannWeiterleiten(this.v.geraet)) {
      const [, ein, every, , name, ...url] = text.split("|");
      const war = this.werte;
      this.werte = { an: ein === "1", every: Number(every) || 60, name, url: url.join("|") };
      this.bestaetigt?.(this.werte);
      if (!war) this.uebernehmen();
      if (JSON.stringify(war) !== JSON.stringify(this.werte)) {
        if (this.werte.an && !war?.an) this.faellig = 0;
        if (!this.werte.an) staende.delete(this.v.key);
        for (const fn of hoerer) fn(this.v.key);
      }
    } else if (text.startsWith("LP|") && this.werte?.an) this.weiter(text);
    else if (text.startsWith("P|") && this.wartet && !this.neu() && an.has(this.v.key)) this.weiter(text);
  }
  // Früher nur im Programm eingetragen: einmal ins Gerät schreiben, wenn dort noch nichts steht. Senden bleibt aus.
  async uebernehmen() {
    const { [this.v.key]: alt, ...andere } = laden();
    if (!alt) return;
    if (!alt.url || this.werte.url || (await this.speichern({ ...VORGABE, ...alt, an: an.has(this.v.key) }))) {
      localStorage.setItem(KEY, JSON.stringify(andere));
      an.delete(this.v.key);
    }
  }
  async weiter(text) {
    this.wartet = false;
    const key = this.v.key;
    const e = einstellung(key);
    const ort = !/^L?P\|0\|0\|/.test(text);
    if (ort) this.erstmeldung = false;
    else if (text.split("|")[7] === "1") this.erstmeldung = true;
    const m = meldung(text, { ohneOrt: this.erstmeldung, nummer: this.nummer, name: e.name || this.v.name || "", every: e.every, version: this.v.version, akku: this.akku });
    if (!m) return melden(key, t(this.gemeldet ? "lOhnePos" : "lKeinePos"));
    if (this.sendet) return;
    this.sendet = true;
    try {
      const code = await post(e.url, m);
      const zeit = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      const gut = code >= 200 && code < 300;
      if (gut && !ort) this.erstmeldung = false;
      this.gemeldet = gut && !ort;
      melden(key, this.gemeldet ? t("lOhnePos") : gut ? `${t("lGesendet")} ${zeit}` : code === 403 ? `${t("lFreigeben")} ${zeit}` : `${t("lAbgelehnt")} (${code}) ${zeit}`);
    } catch {
      melden(key, t("lNichtErreichbar"));
    } finally {
      this.sendet = false;
    }
  }
  takt() {
    if (!this.da() || Date.now() < this.faellig) return;
    if (this.neu()) {
      // aus: ab und zu nachsehen, ob es am anderen Programm eingeschaltet wurde
      this.faellig = Date.now() + (!this.werte ? 5 : this.werte.an ? this.werte.every : 60) * 1000;
      this.senden(this.werte?.an ? "live|pos" : "live");
    } else if (an.has(this.v.key)) {
      this.faellig = Date.now() + einstellung(this.v.key).every * 1000;
      this.wartet = true;
      this.senden("pos");
    }
  }
}

function takt() {
  for (const b of boten.values()) if (bote(b.v.key) === b) b.takt(); // per Kabel und Bluetooth zugleich: nur eine Leitung
  const da = new Set(alle().filter((x) => x.verbunden).map((x) => x.key));
  for (const key of an) if (!da.has(key)) melden(key, t("lNichtVerbunden"));
}

export function weiterleitenEinrichten() {
  beiErkennen.add(async (v) => {
    const alt = boten.get(v);
    if (alt && (!alt.transport || v.virtuelle.has(alt.transport))) return;
    alt?.weg(); // Gerät hat neu gestartet, das Ende kam hier noch nicht an
    const b = new Bote(v);
    boten.set(v, b);
    const transport = v.virtuell(); // sofort anmelden, damit nichts verloren geht
    const { MeshDevice } = await import("@meshtastic/core");
    b.starten(transport, MeshDevice);
  });
  beiAenderung(takt);
  setInterval(takt, 1000);
}
