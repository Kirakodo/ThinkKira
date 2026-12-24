// Unterwegs über Home Assistant (Sven 24.12.2026): PC-Programm und Android-App melden sich einmal bei Home Assistant an und
// erreichen darüber alle Geräte der Integration ThinkKira (Repo ThinkKiraHA ab 0.2.0, dieselbe Schnittstelle /api/thinkkira/app/
// wie die Oberfläche in Home Assistant). Anmeldung, Schlüssel und Abrufe liegen im Hauptprogramm (desktop/haus.cjs) und im
// Android-Plugin (HausPlugin.java): Die Oberfläche sieht den Schlüssel nie, und Home Assistant erlaubt ihr fremde Abrufe nicht.
import { t } from "./sprache.js";
import { istAndroid } from "./plattform.js";

const haus = () => window.thinkkira?.haus || (istAndroid() && window.Capacitor?.Plugins?.TkHaus) || null;
let adresse = "";
let grund = ""; // warum nicht mehr angemeldet, wenn Sven es nicht selbst war
const hoerer = new Set();
export const beiFern = (fn) => hoerer.add(fn);
const setzen = (a) => {
  if (a === adresse) return;
  adresse = a;
  hoerer.forEach((fn) => fn());
};

export const fernMoeglich = () => !!haus();
export const fernAn = () => !!adresse;
export const fernGrund = () => grund;
export const fernAdresse = () => adresse;
export const fernLaden = async () => setzen((await haus()?.stand().catch(() => null))?.adresse || "");

// „home.example.de/lovelace/0“ → „https://home.example.de“; "" = so geht es nicht. http:// nur am eigenen Gerät (Tests)
export function adresseSaeubern(a) {
  try {
    const roh = a.trim();
    const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(roh) ? roh : `https://${roh}`);
    return u.protocol === "https:" || (u.protocol === "http:" && /^(127\.0\.0\.1|localhost)$/.test(u.hostname)) ? u.origin : "";
  } catch {
    return "";
  }
}

const meldung = (e) => {
  const m = String(e?.message || e);
  const k = ["abgebrochen", "abgemeldet", "zertifikat", "verboten", "keinha"].find((x) => m.includes(`tk-${x}`));
  return Object.assign(new Error(t(k ? `f_${k}` : "f_weg")), { art: k || "weg" });
};

export async function fernAnmelden(a) {
  try {
    const neu = (await haus().anmelden({ adresse: a })).adresse;
    grund = "";
    setzen(neu);
  } catch (e) {
    throw meldung(e);
  }
}
export async function fernAbmelden() {
  await haus().abmelden().catch(() => {});
  setzen("");
}

// Wie fetch() für /api/thinkkira/app/<pfad>, aber nur JSON
export async function fernFetch(pfad, { body = "", signal, zeit = 60000 } = {}) {
  signal?.throwIfAborted();
  const arbeit = haus().anfrage({ pfad, daten: body || "", zeit });
  const abbruch = signal && new Promise((_, nein) => signal.addEventListener("abort", () => nein(signal.reason), { once: true }));
  let r;
  try {
    r = await (abbruch ? Promise.race([arbeit, abbruch]) : arbeit);
  } catch (e) {
    if (signal?.aborted) throw e;
    const f = meldung(e);
    if (f.art === "abgemeldet" && adresse) (grund = f.message), setzen("");
    throw f;
  }
  return { ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => JSON.parse(r.text) };
}
