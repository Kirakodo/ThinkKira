// ThinkKira GAT – Firmware per Bluetooth aufspielen (Nordic-Legacy-DFU, wie die App „nRF Device Firmware Update“).
// Nur in der Android-App: Chrome/Electron sperren den DFU-Dienst für Web Bluetooth, am PC geht das Update per USB.
// Ablauf: Gerät wählen → in der Firmware „Buttonless DFU“ (Adafruit BLEDfu) auslösen → Gerät startet im Bootloader
// → Init-Paket (.dat) und Anwendung (.bin) aus thinkkira-gat-ota.zip senden → prüfen → neu starten.
import { BleClient } from "@capacitor-community/bluetooth-le";
import { readDfuZip } from "./dfuzip.js";

const DFU = "00001530-1212-efde-1523-785feabcd123";
const CP = "00001531-1212-efde-1523-785feabcd123";
const PAKET = "00001532-1212-efde-1523-785feabcd123";
const VERSION = "00001534-1212-efde-1523-785feabcd123";
const MESH = "6ba1b218-15a8-461f-9fa8-5dcae273eafd";
const PRN = 10; // Bestätigung vom Gerät nach je 10 Paketen
const STUECK = 20;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dv = (a) => new DataView(Uint8Array.from(a).buffer);
const u32 = (v) => [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff];
const FEHLER = { 2: "ungültiger Zustand", 3: "nicht unterstützt", 4: "Daten zu groß", 5: "Prüfsumme falsch", 6: "Vorgang fehlgeschlagen" };

class Kanal {
  constructor(id) {
    this.id = id;
    this.post = [];
    this.warten = null;
  }
  async start(beiTrennung) {
    await BleClient.connect(this.id, beiTrennung, { timeout: 15000 });
    await BleClient.startNotifications(this.id, DFU, CP, (v) => {
      this.post.push(new Uint8Array(v.buffer, v.byteOffset, v.byteLength).slice());
      this.warten?.();
    });
  }
  // Auf eine Meldung vom Kontrollpunkt warten, die passt
  async meldung(passt, ms = 20000, was = "Antwort") {
    const ende = Date.now() + ms;
    for (;;) {
      const i = this.post.findIndex(passt);
      if (i >= 0) return this.post.splice(i, 1)[0];
      const rest = ende - Date.now();
      if (rest <= 0) throw new Error(`Keine ${was} vom Gerät (Zeit abgelaufen).`);
      await new Promise((r) => {
        this.warten = r;
        setTimeout(r, Math.min(rest, 1000));
      });
      this.warten = null;
    }
  }
  async antwort(op, ms) {
    const m = await this.meldung((m) => m[0] === 0x10 && m[1] === op, ms, `Antwort auf Schritt ${op}`);
    if (m[2] !== 1) throw new Error(`Gerät meldet Fehler bei Schritt ${op}: ${FEHLER[m[2]] || m[2]}`);
  }
  cp(bytes) {
    return BleClient.write(this.id, DFU, CP, dv(bytes));
  }
  paket(bytes) {
    return BleClient.writeWithoutResponse(this.id, DFU, PAKET, new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength));
  }
  async ende() {
    await BleClient.stopNotifications(this.id, DFU, CP).catch(() => {});
    await BleClient.disconnect(this.id).catch(() => {});
  }
}

async function dfuVersion(id) {
  try {
    const v = await BleClient.read(id, DFU, VERSION);
    return v.byteLength >= 2 ? v.getUint16(0, true) : 0;
  } catch {
    return 0;
  }
}

// Gerät wählen (Android-Liste), normale Firmware oder schon im Bootloader
export async function gatWaehlen() {
  await BleClient.initialize({ androidNeverForLocation: true });
  if (!(await BleClient.isEnabled())) await BleClient.requestEnable().catch(() => {});
  const d = await BleClient.requestDevice({ optionalServices: [DFU, MESH] });
  return { id: d.deviceId, name: d.name || d.deviceId };
}

// fortschritt(schritt, anteil 0..1)
export async function gatUpdate(geraet, zipBytes, fortschritt = () => {}) {
  const { bin, dat } = await readDfuZip(zipBytes);
  if (!bin || !dat) throw new Error("Im Update-Paket fehlt die Firmware (.bin/.dat).");
  let id = geraet.id;

  // 1) Normale Firmware: Bootloader per Bluetooth auslösen (braucht Kopplung mit PIN)
  fortschritt("verbinden", 0);
  await BleClient.connect(id, undefined, { timeout: 15000 });
  const dienste = await BleClient.getServices(id);
  if (!dienste.some((s) => s.uuid.toLowerCase() === DFU)) {
    await BleClient.disconnect(id).catch(() => {});
    throw new Error("Das Gerät bietet kein Bluetooth-Update an. Bitte per USB am PC updaten.");
  }
  if ((await dfuVersion(id)) === 1) {
    fortschritt("koppeln", 0);
    if (!(await BleClient.isBonded(id).catch(() => false))) await BleClient.createBond(id, { timeout: 60000 });
    await BleClient.startNotifications(id, DFU, CP, () => {}).catch(() => {});
    fortschritt("neustart", 0);
    await BleClient.write(id, DFU, CP, dv([0x01, 0x04])).catch(() => {}); // Gerät trennt sofort
    await BleClient.disconnect(id).catch(() => {});
    await sleep(4000);
  } else {
    await BleClient.disconnect(id).catch(() => {});
  }

  // 2) Bootloader: gleiche Adresse (Kopplung wird übergeben), sonst Adresse + 1 (wie die Nordic-App)
  fortschritt("bootloader", 0);
  let k = null;
  let getrennt = false;
  const kandidaten = [id, plusEins(id)].filter(Boolean);
  for (let runde = 0; runde < 4 && !k; runde++) {
    for (const kid of kandidaten) {
      try {
        const versuch = new Kanal(kid);
        await versuch.start(() => (getrennt = true));
        k = versuch;
        id = kid;
        break;
      } catch {
        await BleClient.disconnect(kid).catch(() => {});
      }
    }
    if (!k) await sleep(2500);
  }
  if (!k) throw new Error("Das Gerät meldet sich nicht im Update-Modus. Bitte nochmal versuchen oder per USB updaten.");

  try {
    // 3) Start: Typ Anwendung + Größen (Softdevice, Bootloader, Anwendung)
    fortschritt("start", 0);
    await k.cp([0x01, 0x04]);
    await k.paket(Uint8Array.from([...u32(0), ...u32(0), ...u32(bin.length)]));
    await k.antwort(0x01, 60000); // Gerät löscht dabei den Speicher
    // 4) Init-Paket
    await k.cp([0x02, 0x00]);
    for (let i = 0; i < dat.length; i += STUECK) await k.paket(dat.subarray(i, i + STUECK));
    await k.cp([0x02, 0x01]);
    await k.antwort(0x02);
    // 5) Firmware senden, Bestätigung alle PRN Pakete
    await k.cp([0x08, PRN, 0x00]);
    await k.cp([0x03]);
    let n = 0;
    for (let i = 0; i < bin.length; i += STUECK) {
      if (getrennt) throw new Error("Verbindung verloren.");
      await k.paket(bin.subarray(i, i + STUECK));
      if (++n % PRN === 0) {
        await k.meldung((m) => m[0] === 0x11, 20000, "Empfangsbestätigung");
        fortschritt("senden", Math.min(1, (i + STUECK) / bin.length));
      }
    }
    fortschritt("senden", 1);
    await k.antwort(0x03, 30000);
    // 6) Prüfen und starten
    fortschritt("pruefen", 1);
    await k.cp([0x04]);
    await k.antwort(0x04, 30000);
    await k.cp([0x05]).catch(() => {}); // Gerät startet neu und trennt
    fortschritt("fertig", 1);
  } finally {
    await k.ende();
  }
}

// MAC-Adresse + 1 (manche Bootloader melden sich so)
function plusEins(mac) {
  if (!/^([0-9A-F]{2}:){5}[0-9A-F]{2}$/i.test(mac)) return null;
  const n = (BigInt("0x" + mac.replace(/:/g, "")) + 1n) & 0xffffffffffffn;
  return n.toString(16).padStart(12, "0").toUpperCase().match(/../g).join(":");
}
