// Unterwegs über Home Assistant: anmelden, Schlüssel verschlüsselt aufheben, Abrufe an die Integration ThinkKira.
// Der Zugang gilt für das ganze Home Assistant. Deshalb bleibt er hier im Hauptprogramm, und die Oberfläche kann damit nur
// /api/thinkkira/app/ abrufen. Gegenstück für Android: HausPlugin.java (gleiche Aufrufe, gleiche Fehler „tk-…“).
const { app, BrowserWindow, ipcMain, safeStorage, session } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const { randomUUID } = require("node:crypto");

// Home Assistant verlangt, dass beide Adressen auf demselben Server liegen. Die zweite wird nie geladen: Das Fenster fängt sie ab
const KENNUNG = "https://devsven.de/ThinkKira";
const ZURUECK = `${KENNUNG}/angemeldet`;
const PFAD = /^(geraete|suchen|lesen|job\/[A-Za-z0-9]{1,40}|g\/[A-Za-z0-9%._-]{1,80}\/(auf|senden|zu|update))$/;

const datei = () => path.join(app.getPath("userData"), "haus.dat");
let zugang; // { adresse, schluessel }, null = nicht angemeldet, undefined = noch nicht gelesen
let kurz = { token: "", bis: 0 }; // Zugriff für etwa 30 Minuten, nur im Speicher
let holt = null;

function lesen() {
  if (zugang !== undefined) return zugang;
  try {
    zugang = JSON.parse(safeStorage.decryptString(fs.readFileSync(datei())));
  } catch {
    zugang = null;
  }
  return zugang;
}
function merken(x) {
  zugang = x;
  kurz = { token: "", bis: 0 };
  if (!x) return fs.rmSync(datei(), { force: true });
  // Ohne Verschlüsselung (nur manche Linux-Rechner) bleibt der Zugang bis zum Beenden im Speicher
  if (safeStorage.isEncryptionAvailable()) fs.writeFileSync(datei(), safeStorage.encryptString(JSON.stringify(x)), { mode: 0o600 });
}

function sauber(a) {
  const u = new URL(String(a));
  const hier = u.protocol === "http:" && /^(127\.0\.0\.1|localhost)$/.test(u.hostname);
  if ((u.protocol !== "https:" && !hier) || u.username) throw new Error("Adresse nicht erlaubt");
  return u.origin;
}

const netz = () => session.fromPartition("tk-haus"); // eigene Sitzung ohne Cookies, nur im Speicher
async function senden(url, opt, zeit = 30000) {
  try {
    return await netz().fetch(url, { cache: "no-store", credentials: "omit", redirect: "error", signal: AbortSignal.timeout(Math.min(Math.max(zeit, 1000), 120000)), ...opt });
  } catch (e) {
    throw new Error(/ERR_CERT/.test(String(e?.message)) ? "tk-zertifikat" : `tk-weg ${e?.message || e}`);
  }
}
const formular = (adresse, was, daten) => senden(`${adresse}/auth/${was}`, { method: "POST", body: new URLSearchParams(daten).toString(), headers: { "Content-Type": "application/x-www-form-urlencoded" } });

function anmeldeSeite(adresse, eltern) {
  return new Promise((ok, nein) => {
    const state = randomUUID();
    const win = new BrowserWindow({
      parent: eltern || undefined,
      width: 480,
      height: 740,
      title: new URL(adresse).host,
      autoHideMenuBar: true,
      webPreferences: { partition: `tk-anmeldung-${state}`, contextIsolation: true, sandbox: true, nodeIntegration: false },
    });
    const wc = win.webContents;
    let fertig = false;
    const ende = (fehler, code) => {
      if (fertig) return;
      fertig = true;
      if (fehler) nein(new Error(fehler));
      else ok(code);
      setImmediate(() => !win.isDestroyed() && win.destroy());
    };
    const pruefen = (e, url) => {
      if (url.startsWith(`${ZURUECK}?`)) {
        e.preventDefault();
        const q = new URL(url).searchParams;
        return q.get("state") === state && q.get("code") ? ende("", q.get("code")) : ende("tk-abgebrochen");
      }
      if (!url.startsWith("https://") && !url.startsWith(`${adresse}/`)) e.preventDefault();
    };
    wc.session.setPermissionRequestHandler((_w, _r, antwort) => antwort(false));
    wc.on("will-navigate", pruefen);
    wc.on("will-redirect", pruefen);
    wc.setWindowOpenHandler(() => ({ action: "deny" }));
    win.on("page-title-updated", (e) => e.preventDefault()); // oben steht immer, bei welchem Server man sich anmeldet
    win.on("closed", () => ende("tk-abgebrochen"));
    wc.on("did-fail-load", (_e, nr, _t, _url, haupt) => haupt && nr !== -3 && ende(nr <= -200 && nr > -300 ? "tk-zertifikat" : "tk-weg"));
    wc.on("did-navigate", (_e, _url, status) => status >= 400 && ende(status === 404 ? "tk-keinha" : "tk-weg"));
    wc.loadURL(`${adresse}/auth/authorize?${new URLSearchParams({ response_type: "code", client_id: KENNUNG, redirect_uri: ZURUECK, state })}`).catch(() => {});
  });
}

const kurzSetzen = (d) => (kurz = { token: d.access_token, bis: Date.now() + (Number(d.expires_in) || 1800) * 1000 - 60000 });

let laeuft = false;
async function anmelden(e, { adresse }) {
  if (laeuft) throw new Error("tk-abgebrochen");
  laeuft = true;
  try {
    const a = sauber(adresse);
    const code = await anmeldeSeite(a, BrowserWindow.fromWebContents(e.sender));
    const r = await formular(a, "token", { grant_type: "authorization_code", code, client_id: KENNUNG });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.refresh_token) throw new Error(r.status === 403 ? "tk-verboten" : "tk-keinha");
    if (lesen()) await abmelden();
    merken({ adresse: a, schluessel: d.refresh_token });
    kurzSetzen(d);
    return { adresse: a };
  } finally {
    laeuft = false;
  }
}

async function abmelden() {
  const z = lesen();
  merken(null);
  if (z) await formular(z.adresse, "revoke", { token: z.schluessel }).catch(() => {}); // Home Assistant vergisst den Zugang
}

async function zugriff() {
  if (kurz.token && Date.now() < kurz.bis) return kurz.token;
  return (holt ??= (async () => {
    const z = lesen();
    if (!z) throw new Error("tk-abgemeldet");
    const r = await formular(z.adresse, "token", { grant_type: "refresh_token", refresh_token: z.schluessel, client_id: KENNUNG });
    const d = await r.json().catch(() => ({}));
    if (z !== zugang) throw new Error("tk-abgemeldet");
    if (r.status === 400 && d.error === "invalid_grant") {
      merken(null); // in Home Assistant gesperrt oder gelöscht
      throw new Error("tk-abgemeldet");
    }
    if (r.status === 403) throw new Error("tk-verboten");
    if (!r.ok || !d.access_token) throw new Error("tk-weg");
    kurzSetzen(d);
    return d.access_token;
  })().finally(() => (holt = null)));
}

async function anfrage(_e, { pfad, daten, zeit }) {
  if (!PFAD.test(String(pfad))) throw new Error("Adresse nicht erlaubt");
  for (let versuch = 0; ; versuch++) {
    const token = await zugriff();
    const z = lesen();
    if (!z) throw new Error("tk-abgemeldet");
    const r = await senden(
      `${z.adresse}/api/thinkkira/app/${pfad}`,
      { method: daten ? "POST" : "GET", headers: { Authorization: `Bearer ${token}`, ...(daten && { "Content-Type": "application/json" }) }, ...(daten && { body: String(daten) }) },
      Number(zeit) || 30000,
    );
    if (r.status === 401 && !versuch) {
      if (kurz.token === token) kurz.token = "";
      continue;
    }
    return { status: r.status, text: await r.text() };
  }
}

ipcMain.handle("tk-haus-stand", () => ({ adresse: lesen()?.adresse || "" }));
ipcMain.handle("tk-haus-anmelden", anmelden);
ipcMain.handle("tk-haus-abmelden", abmelden);
ipcMain.handle("tk-haus-anfrage", anfrage);
