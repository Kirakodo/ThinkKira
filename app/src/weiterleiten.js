// Live-Standort für das GAT: Es hat kein WLAN, deshalb holt das Programm die Position über die bestehende Verbindung
// (Bluetooth oder USB, Befehl „pos“) und schickt sie an die eingetragene Webhook-Adresse. Gleiches JSON wie bei M5 und SX
// (KiraLive.cpp, positionJson). M5 und SX senden selbst per WLAN und laufen nicht hierüber.
// Wie am M5: Nach einem Neustart des Programms ist das Senden aus, Adresse und Name bleiben.
import { t } from "./sprache.js";
import { istAndroid } from "./plattform.js";
import { alle, beiAenderung, istReserviert } from "./verbindung.js";

const KEY = "tk-live-weiter";
export const ZEITEN = [15, 30, 60, 120, 300, 600, 1800]; // wie im Konfigurator des M5
export const kannWeiterleiten = (geraet) => geraet === "gat";
export const adresseGueltig = (u) => /^https?:\/\/[^\s|]+$/.test(u) && URL.canParse(u);
// „devsven.de/…“ ohne https:// ist beim Eintippen normal: ergänzen
export const adresseErgaenzen = (u) => (u && !/^[a-z]+:\/\//i.test(u) && /^[^\s/]+\.[^\s/]+/.test(u) ? "https://" + u : u);
// Die Live-Seite nimmt nur Meldungen mit dem geheimen Teil ?k=… an, die Adresse aus der Browserzeile hat ihn nicht
export const ohneSchluessel = (u) => {
  if (!URL.canParse(u)) return false;
  const x = new URL(u);
  return /(^|\.)devsven\.de$/i.test(x.hostname) && /\/live\/?$/i.test(x.pathname) && !x.searchParams.get("k");
};

const laden = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}") || {};
  } catch {
    return {};
  }
};
const an = new Set(); // Geräte (key), für die gerade gesendet wird
const laeufer = new Map(); // key -> { link, id, faellig, wartet, sendet }
const staende = new Map(); // key -> Text „Letzter Versuch“
const hoerer = new Set();

export const einstellung = (key) => ({ url: "", name: "", every: 60, ...laden()[key], an: an.has(key) });
export const stand = (key) => staende.get(key) || "";
export function beiStand(fn) {
  hoerer.add(fn);
  return () => hoerer.delete(fn);
}
function melden(key, text) {
  staende.set(key, text);
  for (const fn of hoerer) fn(key);
}

export function speichern(key, { url, name, every, an: ein }) {
  localStorage.setItem(KEY, JSON.stringify({ ...laden(), [key]: { url, name, every } }));
  if (ein && url) an.add(key);
  else an.delete(key);
  const l = laeufer.get(key);
  if (l) l.faellig = 0;
  melden(key, an.has(key) ? t("lWartet") : "");
  pruefen();
}

// ---------- Senden ----------
// Über das Hauptprogramm (PC) bzw. nativ (Android): Die Oberfläche selbst dürfte nur an Seiten mit CORS-Freigabe senden
async function post(url, daten) {
  if (window.thinkkira?.live) return window.thinkkira.live(url, daten);
  const http = istAndroid() && window.Capacitor?.Plugins?.CapacitorHttp;
  if (http) {
    const r = await http.request({ method: "POST", url, headers: { "Content-Type": "application/json" }, data: daten, connectTimeout: 15000, readTimeout: 15000 });
    return r.status;
  }
  return (await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(daten), signal: AbortSignal.timeout(15000) })).status;
}

// Antwort „P|lat|lon|fix|sats|zeit“ + eigener Knoten → Meldung wie vom M5. null: noch keine Position
export function meldung(text, { nummer, name, every, version, akku }) {
  const [lat, lon, fix, sats, zeit] = text.split("|").slice(1).map(Number);
  if ((!lat && !lon) || !Number.isFinite(lat) || !Number.isFinite(lon) || !nummer) return null;
  return {
    id: "!" + (nummer >>> 0).toString(16).padStart(8, "0"),
    name,
    lat: lat / 1e7,
    lon: lon / 1e7,
    sats: sats || 0,
    fix: !!fix,
    bat: akku ?? -1,
    time: zeit || 0,
    every,
    fw: String(version || "").replace(/^v/, ""),
  };
}

async function antwort(key, l, text) {
  if (!text.startsWith("P|") || !l.wartet || !an.has(key)) return;
  l.wartet = false;
  const e = einstellung(key);
  const v = alle().find((x) => x.key === key);
  const nummer = l.link?.myNode;
  const m = meldung(text, { nummer, name: e.name || v?.name || "", every: e.every, version: v?.version, akku: l.link?.nodes?.get(nummer)?.deviceMetrics?.batteryLevel });
  if (!m) return melden(key, t("lKeinePos"));
  l.sendet = true;
  try {
    const code = await post(e.url, m);
    const zeit = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    melden(key, code >= 200 && code < 300 ? `${t("lGesendet")} ${zeit}` : `${t("lAbgelehnt")} (${code}) ${zeit}`);
  } catch {
    melden(key, t("lNichtErreichbar"));
  } finally {
    l.sendet = false;
  }
}

async function verbinden(key, id) {
  const l = { id, link: null, faellig: 0, wartet: false, sendet: false };
  laeufer.set(key, l);
  try {
    const { KiraLink } = await import("./geraet/live.js");
    if (laeufer.get(key) !== l) return;
    l.link = new KiraLink((text) => antwort(key, l, text), (_txt, ok) => {
      if (ok) pruefen();
      else if (l.link && !l.link.device && laeufer.get(key) === l && l.war) laeufer.delete(key);
      l.war ||= ok;
    });
    await l.link.connect("host", id);
  } catch {
    if (laeufer.get(key) === l) laeufer.delete(key); // nächster Takt versucht es wieder
  }
}
function beenden(key) {
  const l = laeufer.get(key);
  laeufer.delete(key);
  l?.link?.disconnect().catch(() => {});
}

function pruefen() {
  const da = new Map(alle().filter((x) => x.verbunden && kannWeiterleiten(x.geraet) && !istReserviert(x.key)).map((x) => [x.key, x.id]));
  for (const [key, l] of laeufer) if (!an.has(key) || da.get(key) !== l.id) beenden(key);
  for (const key of an) {
    if (!da.has(key)) {
      if (stand(key) !== t("lNichtVerbunden")) melden(key, t("lNichtVerbunden"));
      continue;
    }
    const l = laeufer.get(key);
    if (!l) verbinden(key, da.get(key));
    else if (l.link?.connected && !l.sendet && Date.now() >= l.faellig) {
      l.faellig = Date.now() + einstellung(key).every * 1000;
      l.wartet = true;
      l.link.send("pos");
    }
  }
}

export function weiterleitenEinrichten() {
  beiAenderung(pruefen);
  setInterval(pruefen, 1000);
}
