// Firmware- und Werkzeug-Quelle: GitHub-Releases der Firmware-Repos.
//
// Die Web-Werkzeuge (Loader, Konfigurator, Designer, Karte) holen ihre Dateien auf devsven.de über firmware.php
// (z. B. firmware.php?asset=manifest.json). Hier gibt es keinen Server: Wir geben den Werkzeugen die Adresse
// https://tkfw.invalid/<gerät>/firmware.php und beantworten diese Abrufe selbst, genau wie firmware.php es tut
// (web/flash/firmware.php in den Firmware-Repos). Geladen wird direkt von GitHub:
//   PC: über das Hauptprogramm (kein CORS), Android: CapacitorHttp (nativ), Browser (Entwicklung): Vite-Proxy /ghdl.
// Erfolgreiche Abrufe von Werkzeugen und manifest.json landen im Zwischenspeicher, damit das Programm auch offline startet.
import { GERAETE } from "./geraete.js";
import { wetterHolen } from "./wetter.js";
import { istJarvis, hausFirmware } from "./plattform.js";

export const PROXY = "https://tkfw.invalid/";
export const firmwareAdresse = (g) => `${PROXY}${g.id}/firmware.php`;

const GH = "https://github.com/";
const CACHE = "tk-werkzeuge-1";
const echtesFetch = window.fetch.bind(window);

// ---------- Rohe Downloads (je Plattform) ----------
function base64ZuBytes(b64) {
  const s = atob(b64);
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u.buffer;
}

export async function holeBytes(url) {
  if (window.thinkkira?.holeDatei) return window.thinkkira.holeDatei(url); // PC: Hauptprogramm
  const http = window.Capacitor?.Plugins?.CapacitorHttp;
  if (http && window.Capacitor.getPlatform() !== "web") {
    const r = await http.request({ url, method: "GET", responseType: "arraybuffer", headers: { "User-Agent": "ThinkKira-App" } });
    if (r.status !== 200) throw new Error(`Download fehlgeschlagen (${r.status})`);
    return typeof r.data === "string" ? base64ZuBytes(r.data) : r.data;
  }
  // Browser (nur Entwicklung mit „npm run dev“): Vite leitet /ghdl/ an github.com weiter
  const r = await echtesFetch(url.startsWith(GH) ? "/ghdl/" + url.slice(GH.length) : url);
  if (!r.ok) throw new Error(`Download fehlgeschlagen (${r.status})`);
  return r.arrayBuffer();
}

const text = (buf) => new TextDecoder().decode(buf);

// ---------- firmware.php nachgebaut ----------
const TAG = /^v\d+\.\d+\.\d+$/;
const MIME = { ".json": "application/json; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8" };
const mimeVon = (name) => MIME[Object.keys(MIME).find((e) => name.endsWith(e))] || "application/octet-stream";

// Versionsliste wie firmware.php ?releases=1 (Atom-Feed, kein API-Limit; ohne „karten“, „meshtastic“ usw.)
function versionsliste(atom) {
  const doc = new DOMParser().parseFromString(atom, "application/xml");
  return [...doc.querySelectorAll("entry")]
    .map((e) => {
      const m = (e.querySelector("link")?.getAttribute("href") || "").match(/\/releases\/tag\/(v\d+\.\d+\.\d+)$/);
      return m && { tag: m[1], date: (e.querySelector("updated")?.textContent || "").slice(0, 10) };
    })
    .filter(Boolean);
}

// Aus einer firmware.php-Anfrage die GitHub-Adresse machen. Liefert { url, mime, umbau?, merken? } oder { fehler }.
export function ziel(repo, q) {
  const rel = (pfad, name) => `${GH}${repo}/releases/${pfad}/${encodeURIComponent(name)}`;
  const asset = q.get("asset") || "";
  if (q.has("releases")) return { url: `${GH}${repo}/releases.atom`, mime: MIME[".json"], umbau: (b) => JSON.stringify(versionsliste(text(b))) };
  if (q.has("mt")) {
    const f = { info: "meshtastic.json", m5: "meshtastic-m5.factory.bin", "m5-inkhud": "meshtastic-m5-inkhud.factory.bin" }[q.get("mt")];
    return f ? { url: rel("download/meshtastic", f), mime: mimeVon(f) } : { fehler: "unbekannte Datei" };
  }
  if (q.has("maps")) return { url: rel("download/karten", "karten.json"), mime: MIME[".json"] };
  if (q.has("map")) {
    const m = q.get("map");
    if (!/^[a-z0-9-]{1,40}$/.test(m)) return { fehler: "unbekannte Karte" };
    return { url: rel(m.startsWith("voll-") ? "download/karten-voll" : "download/karten", m + ".tkm"), mime: "application/octet-stream" };
  }
  if (!/^[a-z0-9._-]{1,80}$/i.test(asset)) return { fehler: "unbekannte Datei" };
  if (q.has("tag")) {
    if (!TAG.test(q.get("tag"))) return { fehler: "unbekannte Version" };
    return { url: rel("download/" + q.get("tag"), asset), mime: mimeVon(asset) };
  }
  return { url: rel("latest/download", asset), mime: mimeVon(asset), merken: /\.(js|css|json)$/.test(asset) };
}

async function ausCache(url) {
  try {
    return await (await caches.open(CACHE)).match(url);
  } catch {
    return undefined;
  }
}
async function inCache(url, antwort) {
  try {
    await (await caches.open(CACHE)).put(url, antwort);
  } catch {
    /* kein Zwischenspeicher verfügbar */
  }
}

const ausSpeicher = new WeakSet(); // Antworten, die mangels Internet aus dem Zwischenspeicher kommen

// Beantwortet eine Anfrage an https://tkfw.invalid/<gerät>/firmware.php?… wie firmware.php
export async function proxyAntwort(adresse) {
  const u = new URL(adresse);
  const g = GERAETE.find((x) => x.id === u.pathname.split("/")[1]);
  if (!g) return new Response("unbekanntes Gerät", { status: 404 });
  if (istJarvis()) return hausFirmware(g.id, u.search, undefined, echtesFetch); // Jarvis holt die Dateien selbst und merkt sie sich
  const z = ziel(g.repo, u.searchParams);
  if (z.fehler) return new Response(z.fehler, { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  try {
    let daten = await holeBytes(z.url);
    if (z.umbau) daten = new TextEncoder().encode(z.umbau(daten));
    const antwort = new Response(daten, { status: 200, headers: { "Content-Type": z.mime } });
    if (z.merken) await inCache(z.url, antwort.clone());
    return antwort;
  } catch (e) {
    const alt = z.merken && (await ausCache(z.url));
    if (alt) return ausSpeicher.add(alt), alt; // offline: letzter bekannter Stand
    return new Response("GitHub-Release nicht erreichbar: " + e.message, { status: 502, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
}

// Alle fetch()-Aufrufe der Werkzeuge an die Proxy-Adresse abfangen
// ---------- Geräte im eigenen Netz (WLAN) ----------
// PC: über das Hauptprogramm (kein CORS, kein gemischter Inhalt). Android: WebView-fetch direkt.
const PRIVAT = /^http:\/\/(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|[^/:]+\.local)/i;

async function lanAnfrage(eingabe, init = {}) {
  const req = eingabe instanceof Request ? eingabe : null;
  const url = req ? req.url : String(eingabe instanceof URL ? eingabe.href : eingabe);
  const method = (init.method || req?.method || "GET").toUpperCase();
  const headers = {};
  new Headers(init.headers || req?.headers || {}).forEach((v, k) => (headers[k] = v));
  let body = init.body ?? null;
  if (body == null && req && method !== "GET" && method !== "HEAD") body = await req.arrayBuffer();
  if (body instanceof Blob) body = await body.arrayBuffer();
  if (ArrayBuffer.isView(body)) body = body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength);
  const signal = init.signal || req?.signal;
  if (signal?.aborted) throw new DOMException("Abgebrochen", "AbortError");
  const arbeit = window.thinkkira.lan({ url, method, headers, body, zeit: 15000 });
  const abbruch = signal
    ? new Promise((_, nein) => signal.addEventListener("abort", () => nein(new DOMException("Abgebrochen", "AbortError")), { once: true }))
    : null;
  const a = await (abbruch ? Promise.race([arbeit, abbruch]) : arbeit);
  if (a.fehler) throw new TypeError(a.fehler);
  const leer = a.status === 204 || a.status === 304 || method === "HEAD";
  return new Response(leer ? null : a.body, { status: a.status, headers: a.headers });
}

export function proxyEinrichten() {
  window.fetch = (eingabe, init) => {
    const url = typeof eingabe === "string" ? eingabe : eingabe instanceof URL ? eingabe.href : eingabe?.url;
    if (url && url.startsWith(PROXY) && istJarvis() && new URL(url).searchParams.has("weather")) return hausFirmware(new URL(url).pathname.split("/")[1], "?weather", init, echtesFetch);
    if (url && url.startsWith(PROXY)) return new URL(url).searchParams.has("weather") ? wetterHolen(init?.body) : proxyAntwort(url);
    if (url && window.thinkkira?.lan && PRIVAT.test(url)) return lanAnfrage(eingabe, init);
    return echtesFetch(eingabe, init);
  };
}

// Neueste Version eines Geräts (aus manifest.json des neuesten Releases). frisch = gerade von GitHub, nicht gespeichert.
// Das ist ein normaler Datei-Abruf, dafür gilt das Abfragelimit der GitHub-API nicht.
export async function neuesteVersion(g) {
  const r = await proxyAntwort(firmwareAdresse(g) + "?asset=manifest.json");
  if (!r.ok) throw new Error(await r.text());
  const m = await r.json();
  return { version: m.version ? "v" + String(m.version).replace(/^v/, "") : "?", frisch: !ausSpeicher.has(r) };
}

// Werkzeug-Datei (JS/CSS) als Text, über denselben Weg wie die Werkzeuge selbst
export async function werkzeugText(g, name) {
  const r = await proxyAntwort(`${firmwareAdresse(g)}?asset=${encodeURIComponent(name)}`);
  if (!r.ok) throw new Error(await r.text());
  return r.text();
}
