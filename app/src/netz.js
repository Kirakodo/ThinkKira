// WLAN: ThinkKira-Geräte im eigenen Netz finden (mDNS „_meshtastic._tcp“, TXT tk_model + thinkkira).
// PC: Hauptprogramm (multicast-dns). Android: eigenes Plugin „TkNetz“ (NsdManager). Browser: keine Suche.
import { istAndroid } from "./plattform.js";

const KEY = "tk-wlan-host";
export const wlanHost = () => localStorage.getItem(KEY) ?? "";
export const sucheMoeglich = () => !!window.thinkkira?.sucheGeraete || (istAndroid() && !!window.Capacitor?.Plugins?.TkNetz);

export function wlanHostSetzen(host) {
  const h = String(host || "")
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "");
  const alt = wlanHost();
  localStorage.setItem(KEY, h);
  return h !== alt;
}

export async function geraeteSuchen(dauer = 4000) {
  let liste = [];
  if (window.thinkkira?.sucheGeraete) liste = await window.thinkkira.sucheGeraete(dauer);
  else if (istAndroid() && window.Capacitor?.Plugins?.TkNetz) liste = (await window.Capacitor.Plugins.TkNetz.suche({ dauer })).geraete || [];
  const gesehen = new Set();
  return liste
    .map((g) => ({ ...g, host: g.port && Number(g.port) !== 80 && g.host ? `${g.host}:${g.port}` : g.host }))
    .filter((g) => g.host && !gesehen.has(g.host) && gesehen.add(g.host))
    .map((g) => ({ ...g, model: String(g.model || "").toLowerCase(), version: g.version ? "v" + String(g.version).replace(/^v/, "") : "" }));
}
