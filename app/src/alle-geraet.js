// „Alle Geräte“: ein Gerät über die bestehende Verbindung lesen und beschreiben, ohne die anderen Werkzeuge zu stören.
// Jede Sitzung ist kurz: anmelden, Einstellungen holen, ThinkKira-Werte fragen, eventuell schreiben, wieder lösen.
import { create } from "@bufbuild/protobuf";
import { leitungFuer, NUR_EINSTELLUNGEN } from "./verbindung.js";
import { ab, antwort, FRAGEN, passend, plan } from "./alle-felder.js";
import { t } from "./sprache.js";

const PORT = 287;
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const fehler = (k, mehr = "") => new Error(t(k) + mehr);

let kern = null;
export const kernLaden = async () => (kern ??= await import("@meshtastic/core"));

class Sitzung {
  constructor(key) {
    this.key = key;
    this.warten = null; // { bis, ok }: Befehl, auf dessen Antwort gerade gewartet wird
    this.weg = false;
  }
  async oeffnen() {
    const { MeshDevice } = await kernLaden();
    const v = leitungFuer(this.key);
    if (!v) throw fehler("xWeg");
    this.S = { typ: v.geraet, version: v.version, c: {}, m: {}, ch: [], k: {} };
    this.transport = v.virtuell();
    const d = (this.device = new MeshDevice(this.transport, NUR_EINSTELLUNGEN));
    d.myNodeInfo.myNodeNum = v.num;
    const { S } = this;
    d.events.onMyNodeInfo.subscribe((i) => (d.myNodeInfo.myNodeNum = i.myNodeNum));
    d.events.onConfigPacket.subscribe((x) => x.payloadVariant.case && (S.c[x.payloadVariant.case] = x.payloadVariant.value));
    d.events.onModuleConfigPacket.subscribe((x) => x.payloadVariant.case && (S.m[x.payloadVariant.case] = x.payloadVariant.value));
    d.events.onChannelPacket.subscribe((x) => (S.ch[x.index] = x));
    d.events.onDeviceStatus.subscribe((s) => {
      if (s === 7) this.fertig?.(true);
      if (s !== 2) return;
      this.weg = true;
      this.fertig?.(false);
      this.warten?.ok("weg");
    });
    d.events.onMeshPacket.subscribe((p) => {
      const x = p?.payloadVariant?.case === "decoded" ? p.payloadVariant.value : null;
      if (x?.portnum !== PORT) return;
      const zeile = new TextDecoder().decode(x.payload);
      antwort(S, zeile);
      if (this.warten && (this.warten.bis.test(zeile) || zeile.startsWith("err|"))) this.warten.ok(zeile);
    });
  }
  // Einstellungen holen. Startet das Gerät gerade, geht die erste Anfrage verloren: noch einmal fragen
  async einstellungen() {
    for (const zeit of [15000, 25000]) {
      const da = await new Promise((ok) => {
        this.fertig = ok;
        this.device.configure().catch(() => {});
        setTimeout(() => ok(null), zeit);
      });
      if (da) return;
      if (this.weg) throw fehler("xWeg");
    }
    throw fehler("uKeineAntwort");
  }
  // Ein Befehl nach dem anderen: So läuft die kleine Warteschlange im Gerät nicht über. Rückgabe: letzte Zeile, null = keine Antwort
  async frage(cmd, bis, zeit = 3000) {
    for (let i = 0; i < 2 && !this.weg; i++) {
      const zeile = await new Promise((ok) => {
        this.warten = { bis, ok };
        this.device.sendPacket(new TextEncoder().encode(cmd), PORT, "self", 0, false, false).catch(() => {}); // Bestätigung kommt nie
        setTimeout(() => ok(null), zeit * (i + 1));
      });
      this.warten = null;
      if (zeile) return zeile;
    }
    return null;
  }
  async lesen() {
    await this.einstellungen();
    for (const [cmd, bis, seit] of FRAGEN[this.S.typ] ?? []) {
      if (seit && !ab(this.S, seit)) continue; // ältere Firmware kennt den Befehl nicht
      await this.frage(cmd, bis);
      if (this.weg) throw fehler("xWeg");
    }
    return this.S;
  }
  async befehl({ cmd, bis, setzt }) {
    const zeile = await this.frage(cmd, bis, 5000);
    if (this.weg || zeile === "weg") throw fehler("xWeg");
    if (!zeile) throw fehler("uKeineAntwort");
    if (zeile.startsWith("err|")) throw new Error(zeile.slice(4));
    Object.assign(this.S.k, setzt);
  }
  // Wie im Konfigurator: nicht auf Bestätigungen warten, sondern bis alles zum Gerät geschrieben ist
  async abschnitte(P, { c, m, ch }) {
    const d = this.device;
    let schlecht = null;
    const leise = (pr) => pr?.catch?.((e) => e instanceof Error && (schlecht ??= e));
    leise(d.beginEditSettings());
    for (const [a, value] of Object.entries(c)) leise(d.setConfig(create(P.Config.ConfigSchema, { payloadVariant: { case: a, value } })));
    for (const [a, value] of Object.entries(m)) leise(d.setModuleConfig(create(P.ModuleConfig.ModuleConfigSchema, { payloadVariant: { case: a, value } })));
    for (const x of ch) leise(d.setChannel(x));
    leise(d.commitEditSettings());
    const ende = Date.now() + 30000;
    await warte(50);
    while (d.queue.queue?.some((x) => !x.sent)) {
      if (this.weg) throw fehler("xWeg");
      if (Date.now() > ende) throw fehler("uKeineAntwort");
      await warte(100);
    }
    if (schlecht) throw schlecht;
    Object.assign(this.S.c, c);
    Object.assign(this.S.m, m);
    for (const x of ch) this.S.ch[x.index] = x;
  }
  schliessen() {
    this.weg = true;
    this.device?.complete?.();
    this.transport?.disconnect().catch(() => {});
  }
}

// Zwei Sitzungen am selben Gerät kämen sich in die Quere: nacheinander
const reihe = new Map(); // key -> Promise
function nacheinander(key, fn) {
  const lauf = (reihe.get(key) ?? Promise.resolve()).catch(() => {}).then(fn);
  reihe.set(key, lauf);
  return lauf;
}
async function mit(key, fn) {
  const s = new Sitzung(key);
  try {
    await s.oeffnen();
    return await fn(s);
  } finally {
    s.schliessen();
  }
}

export const geraetLesen = (key) => nacheinander(key, () => mit(key, (s) => s.lesen()));

// Werte (id → Wert) an ein Gerät senden: { S, gehen, fehlt, neustart }. Vorher frisch lesen, damit nichts Älteres zurückgeschrieben wird
export const geraetSchreiben = (key, werte) =>
  nacheinander(key, () =>
    mit(key, async (s) => {
      const { Protobuf: P } = await kernLaden();
      await s.lesen();
      const { gehen, fehlt } = passend(P, s.S, werte);
      if (!Object.keys(gehen).length) return { S: s.S, gehen, fehlt, neustart: false };
      const p = plan(P, s.S, gehen);
      for (const b of p.vorher) await s.befehl(b);
      p.programm?.();
      const abschnitte = Object.keys(p.c).length + Object.keys(p.m).length + p.ch.length > 0;
      // „Gerät“ enthält auch die Lebenszeichen-LED, die eben per Befehl geändert wurde
      if (p.c.device && s.S.c.device) p.c.device.ledHeartbeatDisabled = s.S.c.device.ledHeartbeatDisabled;
      if (abschnitte) await s.abschnitte(P, p);
      for (const b of p.nachher) await s.befehl(b);
      return { S: s.S, gehen, fehlt, neustart: abschnitte || p.nachher.length > 0 };
    }),
  );
