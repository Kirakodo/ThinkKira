// Android: Die WebView kennt kein Web Bluetooth. Diese Brücke baut den Teil von navigator.bluetooth nach,
// den die Werkzeuge (@meshtastic/transport-web-bluetooth) brauchen, über das Capacitor-Plugin bluetooth-le.
import { istAndroid } from "./plattform.js";

const uuid = (u) => String(u).toLowerCase();

class Ereignisse {
  constructor() {
    this._h = new Map();
  }
  addEventListener(typ, fn) {
    if (!this._h.has(typ)) this._h.set(typ, new Set());
    this._h.get(typ).add(fn);
  }
  removeEventListener(typ, fn) {
    this._h.get(typ)?.delete(fn);
  }
  _senden(typ, extra = {}) {
    const e = { type: typ, target: this, currentTarget: this, ...extra };
    for (const fn of this._h.get(typ) || []) {
      try {
        fn.call(this, e);
      } catch (f) {
        console.error(f);
      }
    }
  }
}

function zuDataView(wert) {
  if (wert instanceof DataView) return wert;
  if (ArrayBuffer.isView(wert)) return new DataView(wert.buffer, wert.byteOffset, wert.byteLength);
  return new DataView(wert);
}

export async function bleBrueckeEinrichten() {
  if (!istAndroid() || "bluetooth" in navigator) return;
  const { BleClient } = await import("@capacitor-community/bluetooth-le");
  let bereit = null;
  const start = () => (bereit ??= BleClient.initialize({ androidNeverForLocation: true }).catch((e) => ((bereit = null), Promise.reject(e))));

  class Merkmal extends Ereignisse {
    constructor(dienst, id) {
      super();
      this.service = dienst;
      this.uuid = id;
      this.value = null;
    }
    get _a() {
      return [this.service.device.id, this.service.uuid, this.uuid];
    }
    async readValue() {
      this.value = await BleClient.read(...this._a);
      return this.value;
    }
    async writeValue(wert) {
      await BleClient.write(...this._a, zuDataView(wert));
    }
    writeValueWithResponse(wert) {
      return this.writeValue(wert);
    }
    async writeValueWithoutResponse(wert) {
      await BleClient.writeWithoutResponse(...this._a, zuDataView(wert));
    }
    async startNotifications() {
      await BleClient.startNotifications(...this._a, (v) => {
        this.value = v;
        this._senden("characteristicvaluechanged");
      }, { timeout: 45000 }); // hier fragt Android nach der PIN: Das Plugin bräche sonst nach 5 s ab, mitten im Eintippen
      return this;
    }
    async stopNotifications() {
      await BleClient.stopNotifications(...this._a).catch(() => {});
      return this;
    }
  }

  class Dienst {
    constructor(geraet, id) {
      this.device = geraet;
      this.uuid = id;
      this.isPrimary = true;
    }
    async getCharacteristic(id) {
      const d = (await this.device._dienste()).find((s) => uuid(s.uuid) === this.uuid);
      if (!d?.characteristics.some((c) => uuid(c.uuid) === uuid(id))) throw new DOMException("Merkmal fehlt: " + id, "NotFoundError");
      return new Merkmal(this, uuid(id));
    }
  }

  class Server {
    constructor(geraet) {
      this.device = geraet;
      this.connected = false;
    }
    async connect() {
      await start();
      await BleClient.connect(this.device.id, () => {
        this.connected = false;
        this.device._liste = null;
        this.device._senden("gattserverdisconnected");
      });
      this.connected = true;
      return this;
    }
    disconnect() {
      this.connected = false;
      this.device._liste = null;
      BleClient.disconnect(this.device.id).catch(() => {});
    }
    async getPrimaryService(id) {
      const d = (await this.device._dienste()).find((s) => uuid(s.uuid) === uuid(id));
      if (!d) throw new DOMException("Dienst fehlt: " + id, "NotFoundError");
      return new Dienst(this.device, uuid(id));
    }
  }

  class Geraet extends Ereignisse {
    constructor(b) {
      super();
      this.id = b.deviceId;
      this.name = b.name || b.deviceId;
      this.gatt = new Server(this);
      this._liste = null;
    }
    async _dienste() {
      return (this._liste ??= await BleClient.getServices(this.id));
    }
  }

  const bekannt = new Map();
  navigator.bluetooth = {
    async getAvailability() {
      try {
        await start();
        return await BleClient.isEnabled();
      } catch {
        return false;
      }
    },
    async requestDevice(opt = {}) {
      await start();
      if (!(await BleClient.isEnabled())) await BleClient.requestEnable().catch(() => {});
      const dienste = (opt.filters || []).flatMap((f) => f.services || []).map(uuid);
      const namen = (opt.filters || []).map((f) => f.namePrefix).filter(Boolean);
      let b;
      try {
        b = await BleClient.requestDevice({
          services: dienste.length ? dienste : undefined,
          namePrefix: namen.length === 1 ? namen[0] : undefined,
          optionalServices: (opt.optionalServices || []).map(uuid),
        });
      } catch (e) {
        throw new DOMException(String(e?.message || e), "NotFoundError");
      }
      if (!bekannt.has(b.deviceId)) bekannt.set(b.deviceId, new Geraet(b));
      return bekannt.get(b.deviceId);
    },
    async getDevices() {
      return [...bekannt.values()];
    },
    // Geräteliste unter Start: Meshtastic-Geräte in der Nähe suchen, ohne Auswahlfenster
    async tkSuche(dauer = 5000) {
      await start();
      if (!(await BleClient.isEnabled())) return [];
      const gefunden = new Map();
      await BleClient.requestLEScan({ services: ["6ba1b218-15a8-461f-9fa8-5dcae273eafd"] }, (r) => {
        const d = r.device;
        if (d?.deviceId) gefunden.set(d.deviceId, { id: d.deviceId, name: r.localName || d.name || d.deviceId, rssi: r.rssi });
      });
      await new Promise((ok) => setTimeout(ok, dauer));
      await BleClient.stopLEScan().catch(() => {});
      return [...gefunden.values()];
    },
    // Ist das Handy mit dem Gerät gekoppelt? Sonst fragt Android beim Verbinden nach der PIN
    async tkGekoppelt(id) {
      await start();
      return BleClient.isBonded(id);
    },
    // Gemerktes Gerät ohne Auswahlfenster wieder ansprechen (Neu-Verbinden im Hintergrund)
    tkGeraet(id, name) {
      if (!bekannt.has(id)) bekannt.set(id, new Geraet({ deviceId: id, name }));
      return bekannt.get(id);
    },
  };
}
