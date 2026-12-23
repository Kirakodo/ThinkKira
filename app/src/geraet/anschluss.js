// USB-Anschluss sicher öffnen, schließen und freigeben (Fehler vom 24.12.2026, zwei M5 am CH340: ein Anschluss blieb
// „belegt“, der andere Vorgang hing, beide Geräte standen danach im Lade-Modus).
// Ursache: Nach dem Abbrechen gibt der Browser die Ströme eines Anschlusses erst etwas später frei. close() schlägt
// bis dahin fehl, und das nächste open() meldet „already open“. Deshalb hier immer mit Warten, Wiederholen und Zeitlimit.
import { protokoll } from "../protokoll.js";

const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const hoechstens = (p, ms) => Promise.race([Promise.resolve(p).catch(() => {}), warte(ms)]);
const schliesst = new WeakMap(); // Anschluss -> laufendes Schließen
const griffe = new WeakMap(); // Anschluss -> Leser und Schreiber, die ein Werkzeug gerade benutzt

export const offen = (port) => !!(port?.readable || port?.writable);
const gesperrt = (port) => !!(port.readable?.locked || port.writable?.locked);
const nummer = (port) => {
  const i = port.getInfo?.() || {};
  return `${(i.usbVendorId || 0).toString(16)}:${(i.usbProductId || 0).toString(16)}`;
};

// Schließt den Anschluss, auch wenn noch Ströme gesperrt sind. true = er ist zu.
export function sicherSchliessen(port, ms = 4000) {
  if (!port) return Promise.resolve(true);
  if (!schliesst.has(port)) {
    const lauf = (async () => {
      for (const ende = Date.now() + ms; offen(port) && gesperrt(port); await warte(25)) {
        const g = griffe.get(port);
        for (const x of g || []) x.cancel ? x.cancel().catch(() => {}) : x.abort().catch(() => {});
        if (Date.now() < ende) continue;
        // Letztes Mittel: Sperren lösen, dann geht close() auf jeden Fall
        for (const x of g || []) {
          try {
            x.releaseLock();
          } catch {}
        }
        break;
      }
      try {
        await port.close();
      } catch (e) {
        if (offen(port)) return protokoll("Anschluss", nummer(port), "schließt nicht:", e?.message);
      }
      griffe.delete(port);
    })();
    schliesst.set(port, lauf);
    lauf.finally(() => schliesst.get(port) === lauf && schliesst.delete(port));
  }
  return hoechstens(schliesst.get(port), ms + 1500).then(() => !offen(port) && !schliesst.has(port));
}

// Öffnet den Anschluss. Windows gibt ihn nach dem Schließen manchmal verspätet frei: bis zu ms lang wiederholen.
export async function sicherOeffnen(port, opt, ms = 8000, abbruch = () => false) {
  const ende = Date.now() + ms;
  for (let n = 1; ; n++) {
    if (schliesst.has(port)) await hoechstens(schliesst.get(port), Math.max(0, ende - Date.now()));
    if (abbruch()) throw new DOMException("The port is already open (abgebrochen).", "InvalidStateError");
    try {
      await port.open(opt);
      if (n > 1) protokoll("Anschluss", nummer(port), "offen nach Versuch", n);
      return;
    } catch (e) {
      if (n === 1) protokoll("Anschluss", nummer(port), "öffnet nicht:", e?.name, e?.message);
      if (!["NetworkError", "InvalidStateError"].includes(e?.name) || Date.now() > ende) throw e;
      if (offen(port)) await sicherSchliessen(port, 1500);
      await warte(300);
    }
  }
}

// ESP32 über die Steuerleitungen neu starten: EN kurz auf Masse, IO0 bleibt frei -> normale Firmware statt Lade-Modus
export async function neustart(port) {
  if (!(await sicherSchliessen(port))) return false;
  try {
    await sicherOeffnen(port, { baudRate: 115200 }, 3000);
    await port.setSignals({ dataTerminalReady: false, requestToSend: true });
    await warte(120);
    await port.setSignals({ dataTerminalReady: false, requestToSend: false });
    await warte(50);
    protokoll("Anschluss", nummer(port), "Gerät neu gestartet");
    return true;
  } catch (e) {
    protokoll("Anschluss", nummer(port), "Neustart ging nicht:", e?.message);
    return false;
  } finally {
    await sicherSchliessen(port);
  }
}

// Anschluss für ein Werkzeug: verhält sich wie der echte, öffnet und schließt aber über die Funktionen oben.
// stand.tot = true: Werkzeug wurde aufgegeben und darf den Anschluss nie wieder anfassen.
// stand.auslassen = true: das nächste Öffnen lehnt der Anschluss ab, ohne das Gerät anzufassen (siehe kabel() in firmware.js)
// stand.lader = Anschluss, dessen Gerät das Werkzeug in den Lade-Modus geschickt hat
export function werkzeugAnschluss(port, stand) {
  const merken = (strom, was) => {
    if (!strom || Object.hasOwn(strom, was)) return strom;
    const echt = strom[was];
    strom[was] = function (...a) {
      const x = echt.apply(strom, a);
      if (!griffe.has(port)) griffe.set(port, new Set());
      griffe.get(port).add(x);
      if (was === "getReader") {
        const lies = x.read;
        x.read = (...b) =>
          lies.apply(x, b).catch((f) => {
            if (f?.name !== "TypeError") protokoll("Anschluss", nummer(port), "Lesefehler:", f?.name, f?.message);
            throw f;
          });
      }
      const los = x.releaseLock;
      x.releaseLock = () => {
        griffe.get(port)?.delete(x);
        return los.call(x);
      };
      return x;
    };
    return strom;
  };
  // pipeThrough sperrt den Lesestrom ohne eigenen Leser: über ein Abbruch-Signal trotzdem lösbar machen
  const rohr = (strom) => {
    if (!strom || Object.hasOwn(strom, "pipeThrough")) return strom;
    strom.pipeThrough = (ziel, o = {}) => {
      const ab = new AbortController();
      if (!griffe.has(port)) griffe.set(port, new Set());
      griffe.get(port).add({ cancel: async () => ab.abort(), releaseLock() {} });
      return ReadableStream.prototype.pipeThrough.call(strom, ziel, { ...o, signal: o.signal ? AbortSignal.any([o.signal, ab.signal]) : ab.signal });
    };
    return strom;
  };
  const eigene = {
    async open(opt) {
      if (stand.auslassen) {
        stand.auslassen = false;
        throw new Error("Auslesen übersprungen");
      }
      await sicherOeffnen(port, opt, 8000, () => stand.tot);
      if (stand.tot) await sicherSchliessen(port);
    },
    async close() {
      if (!stand.tot && !(await sicherSchliessen(port))) throw new DOMException("Failed to close serial port.", "NetworkError");
    },
    async setSignals(s) {
      if (stand.tot) return;
      if (s?.requestToSend) stand.lader = port;
      return port.setSignals(s);
    },
  };
  return new Proxy(port, {
    get(_, k) {
      if (k in eigene) return eigene[k];
      if (stand.tot && (k === "readable" || k === "writable")) return null;
      const w = port[k];
      if (k === "readable") return rohr(merken(w, "getReader"));
      if (k === "writable") return merken(w, "getWriter");
      return typeof w === "function" ? w.bind(port) : w;
    },
  });
}
