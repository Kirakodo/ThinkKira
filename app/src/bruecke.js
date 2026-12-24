// ThinkKira-Brücke: Geräte, die per USB an einem Jarvis-Knoten (Raspberry Pi) stecken, wie eigene Geräte im Programm und
// in der App (Sven 24.12.2026: zuerst das GAT). Die Brücke meldet sich im WLAN als „_thinkkira._tcp“ und spricht HTTP
// (Gegenstück: _tkb_* in server/hud/hud_server.py im Repo Jarvis_AMP). Einmal koppeln mit dem Code aus Jarvis, danach
// weist sich das Programm mit einem eigenen Schlüssel aus. Nur im Heimnetz. Läuft die Oberfläche in Jarvis, ist Jarvis selbst
// die Brücke „jarvis“ zu allen Geräten (unten, ohne Koppeln). Unterwegs ist Home Assistant genauso die Brücke „ha“ (unterwegs.js).
import { t } from "./sprache.js";
import { plattformName, istJarvis, hausFetch } from "./plattform.js";
import { fernFetch } from "./unterwegs.js";

export const BRUECKE_PORT = 8287;
const KEY = "tk-bruecken"; // { <Kennung der Brücke>: { token, host, name } }
const lesen = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}");
  } catch {
    return {};
  }
};
const schreiben = (id, x) => {
  const alle = lesen();
  if (x) alle[id] = { ...alle[id], ...x };
  else delete alle[id];
  localStorage.setItem(KEY, JSON.stringify(alle));
};
export const gekoppelt = (id) => (istJarvis() ? id === "jarvis" : !!lesen()[id]?.token);

const fehlerVon = (text, x = {}) => Object.assign(new Error(text), x);

async function ruf(host, pfad, { token = "", daten, zeit = 15000, abbruch } = {}) {
  const { lanFetch } = await import("./geraet/live.js");
  const uhr = AbortSignal.timeout(zeit);
  const r = await lanFetch(`http://${host}:${BRUECKE_PORT}/tk/${pfad}`, {
    method: daten ? "POST" : "GET",
    headers: { ...(daten && { "Content-Type": "application/json" }), ...(token && { Authorization: `Bearer ${token}` }) },
    ...(daten && { body: JSON.stringify(daten) }),
    signal: abbruch ? AbortSignal.any([abbruch, uhr]) : uhr,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw fehlerVon(d.fehler || `HTTP ${r.status}`, { code: r.status });
  return d;
}
// Anfrage an eine gekoppelte Brücke. 401 = in Jarvis entfernt: Schlüssel vergessen, der Aufrufer fragt nach einem neuen Code
async function rufMit(id, pfad, opt) {
  const b = lesen()[id];
  if (!b?.token) throw fehlerVon(t("bNeuKoppeln"), { koppeln: id });
  try {
    return await ruf(b.host, pfad, { ...opt, token: b.token });
  } catch (e) {
    if (e?.code !== 401) throw e;
    schreiben(id, { token: "" });
    throw fehlerVon(t("bNeuKoppeln"), { koppeln: id });
  }
}

// ---------- In Jarvis und in Home Assistant, oder unterwegs über Home Assistant ----------
const imHaus = (id) => id === "jarvis" || id === "ha";
const jarvisInfo = new Map(); // Gerät -> { weg: wlan|usb|ble, ueber, online, version }
export const jarvisGeraet = (id) => jarvisInfo.get(id);
async function jarvisRuf(pfad, daten, zeit = 40000, abbruch) {
  const uhr = AbortSignal.timeout(zeit);
  const r = await (istJarvis() ? hausFetch : fernFetch)(pfad, {
    zeit,
    method: daten ? "POST" : "GET",
    cache: "no-store",
    ...(daten && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(daten) }),
    signal: abbruch ? AbortSignal.any([abbruch, uhr]) : uhr,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw fehlerVon(d.fehler || d.text || `HTTP ${r.status}`, { code: r.status });
  return d;
}
// Geräte, die Home Assistant kennt: [{ id: Chip-Nummer, modell, name, kurz, version, weg, online }]
export async function fernGeraete() {
  try {
    return (await jarvisRuf("geraete", undefined, 12000)).geraete || [];
  } catch (e) {
    if (e?.code === 404) throw fehlerVon(t("f_alt"), { code: 404 }); // Integration fehlt oder ist älter als 0.2.0
    throw e;
  }
}
function jarvisListe({ geraete }) {
  jarvisInfo.clear();
  for (const g of geraete || []) jarvisInfo.set(g.id, g);
  return { id: "jarvis", name: plattformName(), host: "jarvis", gekoppelt: true, geraete: geraete || [] };
}
export const jarvisSuchen = async () => {
  const d = await jarvisRuf("suchen", {}, 80000);
  return { ...jarvisListe(d), hinweis: d.hinweis || "" };
};
export const jarvisAdresse = async (adresse) => {
  const d = await jarvisRuf("adresse", { adresse }, 60000);
  return { bruecke: jarvisListe(d), id: d.id };
};
export const jarvisLive = async (url, daten) => (await jarvisRuf("live", { url, daten }, 25000)).status;
// Ein gemeinsamer Abruf für alle offenen Geräte: Der Browser erlaubt je Server nur wenige Verbindungen gleichzeitig
const jarvisOffen = new Map(); // Sitzung -> { rahmen(liste), ende(grund) }
let jarvisLiest = false;
async function jarvisLesen() {
  if (jarvisLiest) return;
  jarvisLiest = true;
  let stumm = 0;
  while (jarvisOffen.size) {
    try {
      const { rahmen, zu } = await jarvisRuf("lesen", { sitzungen: [...jarvisOffen.keys()] }, 20000);
      stumm = 0;
      for (const [s, l] of Object.entries(rahmen || {})) jarvisOffen.get(s)?.rahmen(l);
      for (const s of zu || []) jarvisOffen.get(s)?.ende("verloren");
    } catch (e) {
      if (++stumm > 8) for (const x of [...jarvisOffen.values()]) x.ende(e?.message || "verloren");
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  jarvisLiest = false;
}

// Ist die gekoppelte Brücke im selben Netz zu erreichen, und steckt das Gerät dort?
export const brueckeNah = async (id, chip, zeit) => gekoppelt(id) && !!(await rufMit(id, "geraete", { zeit }).catch(() => null))?.geraete?.some((g) => g.id === chip);

// Steht unter dieser Adresse eine Brücke? Dann mit Namen und, falls gekoppelt, mit den angesteckten Geräten; sonst null
export async function brueckeAnsehen(host, zeit = 5000) {
  if (istJarvis()) return jarvisListe(await jarvisRuf("geraete"));
  const i = await ruf(host, "info", { zeit }).catch(() => null);
  if (i?.art !== "thinkkira-bruecke" || !i.id) return null;
  const b = { id: i.id, name: i.name || host, host, ha: i.ort === "ha", geraete: [] };
  if (!gekoppelt(i.id)) return b;
  schreiben(i.id, { host, name: b.name }); // Adresse kann sich geändert haben
  b.geraete = (await rufMit(i.id, "geraete", { zeit }).catch(() => ({}))).geraete || [];
  return { ...b, gekoppelt: gekoppelt(i.id) };
}
export const brueckenAnsehen = async (hosts) => (await Promise.all([...new Set(hosts)].map((h) => brueckeAnsehen(h)))).filter(Boolean);
export const brueckeName = (id) => lesen()[id]?.name || "";
export const brueckeHost = (id) => lesen()[id]?.host || "";

export async function koppeln(b, code) {
  const { token, id } = await ruf(b.host, "koppeln", { daten: { code, name: `ThinkKira ${plattformName()}` } });
  schreiben(id, { token, host: b.host, name: b.name });
}

// Verbindung zu einem Gerät an der Brücke, gleiche Form wie die Transporte von Meshtastic
export async function brueckeOeffnen({ bruecke, chip }) {
  const sitzung = [...crypto.getRandomValues(new Uint8Array(12))].map((x) => x.toString(16).padStart(2, "0")).join("");
  const jarvis = imHaus(bruecke);
  const g = `g/${encodeURIComponent(chip)}`;
  const senden = (rahmen) => (jarvis ? jarvisRuf(`${g}/senden`, { sitzung, rahmen }) : rufMit(bruecke, `${g}/senden`, { daten: { sitzung, rahmen }, zeit: 30000 }));
  await (jarvis ? jarvisRuf(`${g}/auf`, { sitzung }) : senden([])).catch((e) => {
    throw e?.code || e?.koppeln ? e : fehlerVon(t(bruecke === "ha" ? "h_bWeg" : "bWeg"));
  });
  const ende = new AbortController();
  let raus = null;
  const schluss = (grund) => {
    if (ende.signal.aborted) return;
    ende.abort();
    jarvisOffen.delete(sitzung);
    try {
      raus.enqueue({ type: "status", data: { status: 2, reason: grund } });
      raus.close();
    } catch {}
  };
  const fromDevice = new ReadableStream({ start: (c) => (raus = c), cancel: () => ende.abort() });
  const rein = (liste) => {
    if (!ende.signal.aborted) for (const r of liste || []) raus.enqueue({ type: "packet", data: Uint8Array.from(atob(r), (c) => c.charCodeAt(0)) });
  };
  if (jarvis) jarvisOffen.set(sitzung, { rahmen: rein, ende: schluss }), jarvisLesen();
  else (async () => {
    while (!ende.signal.aborted) {
      try {
        rein((await rufMit(bruecke, `${g}/lesen`, { daten: { sitzung }, abbruch: ende.signal })).rahmen);
      } catch (e) {
        schluss(e?.message || "verloren"); // auch bei 410 (Update oder Jarvis hatte den Anschluss): das Programm verbindet sich neu
      }
    }
  })();
  const toDevice = new WritableStream({
    write: async (d) => {
      try {
        await senden([btoa(String.fromCharCode(...d))]);
      } catch (e) {
        schluss(e?.message || "verloren");
      }
    },
  });
  return {
    fromDevice,
    toDevice,
    async disconnect() {
      schluss("user");
      await (jarvis ? jarvisRuf(`${g}/zu`, { sitzung }, 4000) : rufMit(bruecke, `${g}/zu`, { daten: { sitzung }, zeit: 4000 })).catch(() => {});
    },
  };
}

// Neueste Firmware aufspielen lassen. Die Brücke lädt sie selbst; mehrere Programme sehen denselben Auftrag.
export async function brueckeUpdate(bruecke, chip, stand) {
  const jarvis = imHaus(bruecke);
  const { job } = await (jarvis ? jarvisRuf(`g/${encodeURIComponent(chip)}/update`, {}, 80000) : rufMit(bruecke, `g/${chip}/update`, { daten: {} }));
  let stumm = 0;
  for (;;) {
    await new Promise((r) => setTimeout(r, 1000));
    try {
      const j = await (jarvis ? jarvisRuf(`job/${job}`) : rufMit(bruecke, `job/${job}`));
      stumm = 0;
      if (j.fertig && !j.ok) throw fehlerVon(j.meldung || t("uKeineAntwort"), { fest: true });
      if (j.fertig) return;
      stand(j);
    } catch (e) {
      if (e?.fest || (e?.code && !jarvis) || e?.koppeln || ++stumm > 20) throw e; // WLAN kurz weg: weiter fragen, der Auftrag läuft auf dem Pi
    }
  }
}
