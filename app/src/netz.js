// WLAN: ThinkKira-Geräte im eigenen Netz finden (mDNS „_meshtastic._tcp“, TXT tk_model + thinkkira) und die Pi-Brücke
// von Jarvis („_thinkkira._tcp“, siehe bruecke.js).
// PC: Hauptprogramm (multicast-dns). Android: eigenes Plugin „TkNetz“ (NsdManager). Browser: keine Suche.
import { istAndroid, istJarvis } from "./plattform.js";

const KEY = "tk-wlan-host";
export const ERLAUBNIS_FEHLT = "Erlaubnis „Geräte in der Nähe“ fehlt (Einstellungen → Apps → ThinkKira → Berechtigungen).";
export const wlanHost = () => localStorage.getItem(KEY) ?? "";
export const sucheMoeglich = () => istJarvis() || !!window.thinkkira?.sucheGeraete || (istAndroid() && !!window.Capacitor?.Plugins?.TkNetz);

// Die Geräte melden in der Suche Port 4403 (Meshtastic-TCP). Das Programm spricht HTTP, das läuft immer auf Port 80:
// mit „:4403“ schlug jedes Verbinden aus der Suche fehl (Sven 23.12.2026)
export const ohneApiPort = (h) => String(h || "").replace(/:4403$/, "");

export function wlanHostSetzen(host) {
  const h = String(host || "")
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "");
  const alt = wlanHost();
  localStorage.setItem(KEY, h);
  return h !== alt;
}

export const geraeteSuchen = async (dauer) => (await netzSuchen(dauer)).geraete;
export async function netzSuchen(dauer = 4000) {
  if (istJarvis()) return { geraete: [], bruecken: ["jarvis"] };
  let liste = [];
  if (window.thinkkira?.sucheGeraete) liste = await window.thinkkira.sucheGeraete(dauer);
  else if (istAndroid() && window.Capacitor?.Plugins?.TkNetz) {
    if (!(await netzErlaubnis())) throw new Error(ERLAUBNIS_FEHLT);
    liste = (await window.Capacitor.Plugins.TkNetz.suche({ dauer })).geraete || [];
  }
  const gesehen = new Set();
  const bruecken = liste.filter((g) => g.bruecke && g.host).map((g) => g.host);
  const geraete = liste
    .filter((g) => !g.bruecke)
    .map((g) => ({ ...g, host: ohneApiPort(g.host) }))
    .filter((g) => g.host && !gesehen.has(g.host) && gesehen.add(g.host))
    .map((g) => ({ ...g, model: String(g.model || "").toLowerCase(), version: g.version ? "v" + String(g.version).replace(/^v/, "") : "" }));
  return { geraete, bruecken };
}

// Android 17: Zugriff aufs lokale Netz (Suche und HTTP zu Geräten) braucht einmal die Erlaubnis „Geräte in der Nähe“.
// Ohne sie zeigt Android bei jeder Suche ein Auswahlfenster. Einmal pro Start fragen, Ergebnis merken.
let erlaubt = null;
export function netzErlaubnis() {
  const p = istAndroid() && window.Capacitor?.Plugins?.TkNetz?.erlaubnis;
  if (!p) return Promise.resolve(true);
  return (erlaubt ??= window.Capacitor.Plugins.TkNetz.erlaubnis()
    .then((r) => !!r?.erlaubt)
    .catch(() => true)); // alte App ohne diese Funktion
}
