// ThinkKira-Brücke: Geräte, die per USB an einem Jarvis-Knoten (Raspberry Pi) stecken, wie eigene Geräte im Programm und
// in der App (Sven 24.12.2026: zuerst das GAT). Die Brücke meldet sich im WLAN als „_thinkkira._tcp“ und spricht HTTP
// (Gegenstück: _tkb_* in server/hud/hud_server.py im Repo Jarvis_AMP). Einmal koppeln mit dem Code aus Jarvis, danach
// weist sich das Programm mit einem eigenen Schlüssel aus. Nur im Heimnetz, von unterwegs geht der Weg über Jarvis.
import { t } from "./sprache.js";
import { plattformName } from "./plattform.js";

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
export const gekoppelt = (id) => !!lesen()[id]?.token;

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

// Steht unter dieser Adresse eine Brücke? Dann mit Namen und, falls gekoppelt, mit den angesteckten Geräten; sonst null
export async function brueckeAnsehen(host, zeit = 5000) {
  const i = await ruf(host, "info", { zeit }).catch(() => null);
  if (i?.art !== "thinkkira-bruecke" || !i.id) return null;
  const b = { id: i.id, name: i.name || host, host, geraete: [] };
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
  const senden = (rahmen) => rufMit(bruecke, `g/${chip}/senden`, { daten: { sitzung, rahmen }, zeit: 30000 });
  await senden([]).catch((e) => {
    throw e?.code || e?.koppeln ? e : fehlerVon(t("bWeg"));
  });
  const ende = new AbortController();
  let raus = null;
  const schluss = (grund) => {
    if (ende.signal.aborted) return;
    ende.abort();
    try {
      raus.enqueue({ type: "status", data: { status: 2, reason: grund } });
      raus.close();
    } catch {}
  };
  const fromDevice = new ReadableStream({ start: (c) => (raus = c), cancel: () => ende.abort() });
  (async () => {
    while (!ende.signal.aborted) {
      try {
        const { rahmen } = await rufMit(bruecke, `g/${chip}/lesen`, { daten: { sitzung }, abbruch: ende.signal });
        for (const r of rahmen || []) raus.enqueue({ type: "packet", data: Uint8Array.from(atob(r), (c) => c.charCodeAt(0)) });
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
      await rufMit(bruecke, `g/${chip}/zu`, { daten: { sitzung }, zeit: 4000 }).catch(() => {});
    },
  };
}

// Neueste Firmware aufspielen lassen. Die Brücke lädt sie selbst; mehrere Programme sehen denselben Auftrag.
export async function brueckeUpdate(bruecke, chip, stand) {
  const { job } = await rufMit(bruecke, `g/${chip}/update`, { daten: {} });
  let stumm = 0;
  for (;;) {
    await new Promise((r) => setTimeout(r, 1000));
    try {
      const j = await rufMit(bruecke, `job/${job}`);
      stumm = 0;
      if (j.fertig && !j.ok) throw fehlerVon(j.meldung || t("uKeineAntwort"), { fest: true });
      if (j.fertig) return;
      stand(j);
    } catch (e) {
      if (e?.fest || e?.code || e?.koppeln || ++stumm > 20) throw e; // WLAN kurz weg: weiter fragen, der Auftrag läuft auf dem Pi
    }
  }
}
