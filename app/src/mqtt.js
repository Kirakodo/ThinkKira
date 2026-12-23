// MQTT über das Programm (Meshtastic „MQTT Client Proxy“): Das GAT hat kein WLAN. Es schickt seine MQTT-Meldungen über die
// bestehende Verbindung (Bluetooth oder USB) hierher, das Programm reicht sie an den Server weiter und umgekehrt.
// Was gesendet und geholt wird, entscheidet das Gerät (KiraMqtt.h). Server und Kanäle kommen aus seinen Einstellungen.
// Eigene TCP/TLS-Leitung: PC desktop/main.cjs (tk-mqtt-…), Android MqttPlugin.java. MQTT 3.1.1, nur QoS 0.
import { t } from "./sprache.js";
import { istAndroid } from "./plattform.js";
import { netzErlaubnis } from "./netz.js";
import { beiErkennen } from "./verbindung.js";

const TAKT = 45000; // Lebenszeichen an den Server (vereinbart sind 60 s)
const STANDARD = { host: "mqtt.meshtastic.org", benutzer: "meshdev", passwort: "large4cats" }; // öffentlicher Zugang, wie Default.h der Firmware
const MAX_DATEN = 435, MAX_TOPIC = 59; // Feldgrößen im Gerät (mesh.pb.h)
const PRESETS = ["LongFast", "LongSlow", "Invalid", "MediumSlow", "MediumFast", "ShortSlow", "ShortFast", "LongMod", "ShortTurbo", "LongTurbo", "LiteFast", "LiteSlow", "NarrowFast", "NarrowSlow", "TinyFast", "TinySlow", "MediumTurbo"];

// ---------- MQTT-Pakete ----------
const enc = new TextEncoder();
const dec = new TextDecoder();
const kette = (...t) => {
  const r = new Uint8Array(t.reduce((n, x) => n + x.length, 0));
  let o = 0;
  for (const x of t) r.set(x, o), (o += x.length);
  return r;
};
const feld = (x) => {
  const b = enc.encode(x);
  return kette([b.length >> 8, b.length & 255], b);
};
export function paket(kopf, ...teile) {
  const inhalt = kette(...teile);
  const laenge = [];
  let n = inhalt.length;
  do {
    const b = n % 128;
    n = Math.floor(n / 128);
    laenge.push(n ? b | 128 : b);
  } while (n);
  return kette([kopf], laenge, inhalt);
}
export const pVerbinden = (id, benutzer, passwort) =>
  paket(0x10, feld("MQTT"), [4, 2 | (benutzer ? 0x80 : 0) | (benutzer && passwort ? 0x40 : 0), 0, 60], feld(id), ...(benutzer ? [feld(benutzer), ...(passwort ? [feld(passwort)] : [])] : []));
export const pAbonnieren = (nr, themen) => paket(0x82, [nr >> 8, nr & 255], ...themen.flatMap((x) => [feld(x), [0]]));
export const pSenden = (thema, daten, behalten) => paket(0x30 | (behalten ? 1 : 0), feld(thema), daten);

// Zerlegt den Datenstrom in Pakete: fn(kopf, inhalt). Wirft bei Unsinn (falscher Server, z. B. eine Webseite)
export function zerleger(fn) {
  let puffer = new Uint8Array(0);
  return (neu) => {
    puffer = kette(puffer, neu);
    for (;;) {
      let laenge = 0, i = 1, fertig = false;
      for (; i < 5 && i < puffer.length; i++) {
        laenge += (puffer[i] & 127) * 128 ** (i - 1);
        if (!(puffer[i] & 128)) {
          fertig = true;
          break;
        }
      }
      if ((!fertig && i === 5) || laenge > 1 << 20) throw new Error("mqtt");
      if (!fertig || puffer.length < i + 1 + laenge) return;
      const inhalt = puffer.slice(i + 1, i + 1 + laenge);
      const kopf = puffer[0];
      puffer = puffer.slice(i + 1 + laenge);
      fn(kopf, inhalt);
    }
  };
}
export function nachricht(kopf, inhalt) {
  const n = (inhalt[0] << 8) | inhalt[1];
  return { thema: dec.decode(inhalt.subarray(2, 2 + n)), daten: inhalt.subarray(2 + n + (kopf & 6 ? 2 : 0)), behalten: !!(kopf & 1) };
}

// ---------- Leitung ----------
const leitungen = new Map(); // id -> { daten(bytes), ende() }
let leitungNr = 0;
const zuB64 = (b) => btoa(String.fromCharCode(...b));
const vonB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const plugin = () => istAndroid() && window.Capacitor?.Plugins?.TkMqtt;
export const mqttMoeglich = () => !!(window.thinkkira?.mqttAuf || plugin());
let horcht = false;
async function oeffnen(ziel, ereignisse) {
  const pc = window.thinkkira?.mqttAuf ? window.thinkkira : null;
  const an = plugin();
  if (!horcht) {
    horcht = true;
    const verteilen = (e) => {
      const l = leitungen.get(e.id);
      if (!l) return;
      if (e.daten) return l.daten(typeof e.daten === "string" ? vonB64(e.daten) : new Uint8Array(e.daten));
      leitungen.delete(e.id);
      l.ende();
    };
    if (pc) pc.beiMqtt(verteilen);
    else await an.addListener("mqtt", verteilen);
  }
  const id = Date.now() * 100 + (leitungNr++ % 100); // auch nach dem Neuladen der Oberfläche eindeutig
  leitungen.set(id, ereignisse);
  try {
    await (pc ? pc.mqttAuf({ id, ...ziel }) : an.auf({ id, ...ziel }));
  } catch (e) {
    leitungen.delete(id);
    throw e;
  }
  return {
    senden: (b) => (pc ? pc.mqttSenden(id, b) : an.senden({ id, daten: zuB64(b) })),
    zu: () => {
      leitungen.delete(id);
      return (pc ? pc.mqttZu(id) : an.zu({ id })).catch(() => {});
    },
  };
}

// ---------- Ein Gerät ----------
// Server aus den Einstellungen des Geräts, wie PubSubConfig in MQTT.cpp
export function serverVon(m) {
  const eigen = !!m.address;
  let host = m.address || STANDARD.host;
  let port = m.tlsEnabled ? 8883 : 1883;
  const x = /^(.*):(\d+)$/.exec(host);
  if (x) (host = x[1]), (port = +x[2]);
  return { host, port, tls: !!m.tlsEnabled, benutzer: eigen ? m.username : STANDARD.benutzer, passwort: eigen ? m.password : STANDARD.passwort };
}
// Geholt wird nur von Kanälen, die auf „holen“ stehen
export function themenVon(g) {
  const holen = [...g.kanaele.values()].filter((c) => c.role && c.settings?.downlinkEnabled);
  if (!holen.length) return [];
  const name = (c) => c.settings.name || (g.lora?.usePreset ? PRESETS[g.lora.modemPreset] || "Invalid" : "Custom");
  const wurzel = (g.mqtt.root || "msh") + "/2/e/";
  return [...new Set([...holen.map(name), "PKI"])].map((n) => `${wurzel}${n}/+`);
}
const PRIVAT = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|.*\.local$|[^.]+$)/i;
const uhr = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

class Vermittler {
  constructor(v) {
    this.v = v;
    this.mqtt = this.lora = null;
    this.kanaele = new Map();
    this.nummer = 0;
    this.leitung = null;
    this.bereit = false;
    this.text = "";
    this.zuletzt = "";
    this.versuch = 0;
    this.offen = 0; // Meldungen auf dem Weg zum Gerät
  }
  async starten() {
    const [{ Protobuf: P }, { fromBinary, toBinary, create }] = await Promise.all([import("@meshtastic/core"), import("@bufbuild/protobuf")]);
    this.zuGeraet = ({ thema, daten, behalten }) =>
      this.v.senden(toBinary(P.Mesh.ToRadioSchema, create(P.Mesh.ToRadioSchema, { payloadVariant: { case: "mqttClientProxyMessage", value: { topic: thema, payloadVariant: { case: "data", value: daten }, retained: behalten } } })));
    this.lesen = (b) => fromBinary(P.Mesh.FromRadioSchema, b).payloadVariant;
  }
  async horchen(transport) {
    const r = transport.fromDevice.getReader();
    try {
      for (;;) {
        const { value, done } = await r.read();
        if (done || (value.type === "status" && value.data.status === 2)) break;
        if (value.type !== "packet") continue;
        let x;
        try {
          x = this.lesen(value.data);
        } catch {
          continue; // unvollständiges Paket
        }
        this.vomGeraet(x);
      }
    } finally {
      this.weg = true;
      clearTimeout(this.gleich);
      this.trennen();
    }
  }
  vomGeraet({ case: art, value: x }) {
    const c = x?.payloadVariant;
    if (art === "mqttClientProxyMessage") return this.zumServer(x);
    if (art === "myInfo") this.nummer = x.myNodeNum;
    else if (art === "channel") this.kanaele.set(x.index, x);
    else if (art === "config" && c.case === "lora") this.lora = c.value;
    else if (art === "moduleConfig" && c.case === "mqtt") this.mqtt = c.value;
    else return;
    clearTimeout(this.gleich);
    this.gleich = setTimeout(() => this.abgleichen(), 1000);
  }
  // Einstellungen neu oder geändert: verbinden, neu verbinden oder trennen
  abgleichen() {
    if (this.weg || !this.mqtt || !this.nummer) return;
    const an = this.mqtt.enabled && this.mqtt.proxyToClientEnabled;
    const soll = an ? JSON.stringify([serverVon(this.mqtt), themenVon(this)]) : "";
    if (soll === (this.soll ?? "")) return;
    this.soll = soll;
    this.versuch = 0;
    this.trennen();
    if (an) this.verbinden();
  }
  async verbinden() {
    const lauf = (this.lauf = {}); // ein neuer Versuch macht ältere ungültig
    const gilt = () => this.lauf === lauf && !this.weg;
    const s = serverVon(this.mqtt);
    const themen = themenVon(this);
    const schluss = (text) => {
      if (!gilt()) return;
      this.trennen();
      this.text = text;
      this.wieder = setTimeout(() => this.verbinden(), Math.min(5000 * 2 ** this.versuch++, 120000));
    };
    if (!mqttMoeglich()) return void (this.text = t("mqNurProgramm"));
    this.text = t("mqVerbinde");
    if (PRIVAT.test(s.host)) await netzErlaubnis();
    if (!gilt()) return;
    const zerlegen = zerleger((kopf, inhalt) => {
      this.lebt = Date.now();
      const art = kopf >> 4;
      if (art === 2) {
        if (inhalt[1]) return schluss(inhalt[1] === 4 || inhalt[1] === 5 ? t("mqAnmeldung") : t("mqAbgelehnt"));
        this.bereit = true;
        this.versuch = 0;
        this.text = t("mqVerbunden");
        if (themen.length) this.leitung.senden(pAbonnieren(1, themen)).catch(() => {});
      } else if (art === 3) this.vomServer(nachricht(kopf, inhalt));
    });
    try {
      const l = await oeffnen(
        { host: s.host, port: s.port, tls: s.tls },
        {
          daten: (b) => {
            if (!gilt()) return;
            try {
              zerlegen(b);
            } catch {
              schluss(t("mqKeinMqtt"));
            }
          },
          ende: () => schluss(this.bereit ? t("mqGetrennt") : t("mqAbgelehnt")),
        },
      );
      if (!gilt()) return void l.zu();
      this.leitung = l;
      this.lebt = Date.now();
      this.puls = setInterval(() => {
        if (!this.bereit || Date.now() - this.lebt > 2 * TAKT + 5000) return schluss(t("mqNichtErreichbar"));
        l.senden(new Uint8Array([0xc0, 0])).catch(() => {});
      }, TAKT);
      await l.senden(pVerbinden("!" + (this.nummer >>> 0).toString(16).padStart(8, "0"), s.benutzer, s.passwort));
    } catch (e) {
      schluss(/cert|trust|ssl|tls/i.test(String(e?.message)) ? t("mqZertifikat") : t("mqNichtErreichbar"));
    }
  }
  trennen() {
    this.lauf = null;
    clearInterval(this.puls);
    clearTimeout(this.wieder);
    const l = this.leitung;
    this.leitung = null;
    this.bereit = false;
    this.text = "";
    l?.zu();
  }
  zumServer(m) {
    if (!this.bereit || !m.topic || /[+#]/.test(m.topic)) return;
    const d = m.payloadVariant;
    const daten = d.case === "data" ? d.value : enc.encode(d.value ?? "");
    this.leitung.senden(pSenden(m.topic, daten, m.retained)).then(() => (this.zuletzt = uhr()), () => {});
  }
  vomServer(m) {
    if (!m.daten.length || m.daten.length > MAX_DATEN || enc.encode(m.thema).length > MAX_TOPIC) return;
    if (this.offen > 20) return; // Bluetooth kommt nicht nach: verwerfen statt stauen
    this.offen++;
    this.zuGeraet(m).catch(() => {}).finally(() => this.offen--);
  }
  stand() {
    return this.text + (this.bereit && this.zuletzt ? `, ${t("mqZuletzt")} ${this.zuletzt}` : "");
  }
}

const vermittler = new WeakMap(); // Verbindung -> Vermittler
export const mqttStand = (v) => (v && vermittler.get(v)?.stand()) || "";
export function mqttEinrichten() {
  beiErkennen.add(async (v) => {
    if (vermittler.has(v)) return;
    const x = new Vermittler(v);
    vermittler.set(v, x);
    const transport = v.virtuell(); // sofort anmelden, damit nichts verloren geht
    try {
      await x.starten();
      await x.horchen(transport);
    } catch (e) {
      console.warn("MQTT:", e);
    } finally {
      vermittler.delete(v);
      transport.disconnect();
    }
  });
}
