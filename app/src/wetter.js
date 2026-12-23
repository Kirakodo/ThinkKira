// Wetter für das GAT: Die Seite „Wetter“ im Konfigurator fragt …/firmware.php?weather=1 (POST mit Server, Token und Position
// oder Ort). Auf devsven.de beantwortet das firmware.php, hier das Programm selbst: WeatherNow-Server, Antwort „W1|…“.
// Der Server hat ein eigenes Zertifikat. Beim ersten Abruf wird es gemerkt, danach muss es dasselbe sein, sonst geht der
// Token nicht raus. Nach „Speichern“ (neue zeit) wird wieder neu gemerkt.
import { istAndroid } from "./plattform.js";
import { netzErlaubnis, ERLAUBNIS_FEHLT } from "./netz.js";

const KEY = "tk-wetter-zertifikat"; // { fuer: "server|zeit", wert }
const PRIVAT = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|\.(local|lan|home|box)$/i;
const antwort = (text, status = 200) => new Response(text, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

// Angaben prüfen und die Adresse bauen. { url, token } oder { fehler }
export function wetterAdresse({ server, token, lat, lon, ort } = {}) {
  if (!/^https?:\/\/[A-Za-z0-9.-]+(:\d{1,5})?$/.test(server || "")) return { fehler: "Server-Adresse ungültig" };
  if (!/^[\w-]{8,100}$/.test(token || "")) return { fehler: "API-Token ungültig" };
  const q = new URLSearchParams({ format: "kira" });
  if (ort) q.set("ort", String(ort).slice(0, 80));
  else if (Number.isFinite(lat) && Number.isFinite(lon) && (lat || lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
    q.set("lat", lat.toFixed(4));
    q.set("lon", lon.toFixed(4));
  } else return { fehler: "Position oder Ort fehlt" };
  return { url: `${server}/api/v1/weather?${q}`, token };
}

export async function wetterHolen(body) {
  let ein;
  try {
    ein = JSON.parse(body);
  } catch {
    return antwort("Anfrage ungültig", 400);
  }
  const a = wetterAdresse(ein);
  if (a.fehler) return antwort(a.fehler, 400);
  const fuer = `${ein.server}|${ein.zeit || 0}`;
  let merk = null;
  try {
    merk = JSON.parse(localStorage.getItem(KEY));
  } catch {}
  const frage = { ...a, zertifikat: merk?.fuer === fuer ? merk.wert : "" };
  let r;
  try {
    if (window.thinkkira?.wetter) r = await window.thinkkira.wetter(frage);
    else if (istAndroid()) {
      if (PRIVAT.test(new URL(ein.server).hostname) && !(await netzErlaubnis())) return antwort(ERLAUBNIS_FEHLT, 502);
      r = await window.Capacitor.Plugins.TkNetz.wetter(frage);
    } else {
      const x = await fetch(a.url, { headers: { Authorization: `Bearer ${a.token}` } });
      r = { status: x.status, text: await x.text() };
    }
  } catch {
    return antwort("WeatherNow-Server nicht erreichbar", 502);
  }
  if (r.fremd) return antwort("Der Server hat ein anderes Zertifikat als beim letzten Mal. Hast du ihn neu eingerichtet, drücke hier „Speichern“ und versuche es noch einmal.", 502);
  if (r.zertifikat) localStorage.setItem(KEY, JSON.stringify({ fuer, wert: r.zertifikat }));
  if (r.status === 401) return antwort("API-Token falsch", 403);
  if (r.status === 429) return antwort("Zu viele Fehlversuche, später noch einmal", 403);
  if (r.status === 404 && ein.ort) return antwort("Ort nicht gefunden", 404);
  const text = String(r.text || "").trim();
  if (r.status !== 200 || !text.startsWith("W1|")) return antwort(`Antwort ungültig (HTTP ${r.status}), WeatherNow-Server ab 1.3.1 nötig`, 502);
  return antwort(text.slice(0, 300));
}
