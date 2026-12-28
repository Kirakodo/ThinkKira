// ThinkKira – PC-Programm (Electron). Lädt die gemeinsame Oberfläche aus dist/.
// Web Serial und Web Bluetooth laufen in Chromium mit; die Geräteauswahl leiten wir an die Oberfläche weiter.
const { app, BrowserWindow, ipcMain, net, session, shell } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
require("./haus.cjs"); // Unterwegs über Home Assistant

const ERLAUBT = /^https:\/\/(api\.github\.com|github\.com|objects\.githubusercontent\.com|release-assets\.githubusercontent\.com)\//;

function fenster() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    title: "ThinkKira",
    icon: path.join(__dirname, "..", "assets", "icon.png"),
    backgroundColor: "#0E1116",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      backgroundThrottling: false, // minimiert oder im Hintergrund: Verbindungen, Aufspielen und Neu-Verbinden laufen weiter
    },
  });
  const ses = win.webContents.session;

  // USB: Liste an die Oberfläche, Antwort kommt über "tk-wahl"
  ses.on("select-serial-port", (event, ports, _wc, callback) => {
    event.preventDefault();
    waehle(win, "usb", ports.map((p) => ({ id: p.portId, name: [p.portName, p.displayName].filter(Boolean).join(" · ") })), callback);
  });
  // Bluetooth: Chromium meldet die Liste mehrfach, die Oberfläche zeigt immer die neueste
  win.webContents.on("select-bluetooth-device", (event, geraete, callback) => {
    event.preventDefault();
    const liste = geraete.map((d) => ({ id: d.deviceId, name: d.deviceName || d.deviceId }));
    // Suche für die Geräteliste unter Start: nur sammeln, kein Auswahlfenster; am Ende abbrechen
    if (bleSuche) {
      bleSuche.liste = liste;
      bleSuche.callback = callback;
      return;
    }
    // Gerät in der Liste angetippt: dieses Gerät ohne Auswahlfenster nehmen, sobald Chromium es sieht
    if (bleVorwahl && Date.now() < bleVorwahl.bis) {
      if (liste.some((d) => d.id === bleVorwahl.id)) {
        const id = bleVorwahl.id;
        bleVorwahl = null;
        clearTimeout(bleVorwahlZeit);
        bleNehmen(id);
        return callback(id);
      }
      clearTimeout(bleVorwahlZeit);
      bleVorwahlZeit = setTimeout(() => {
        bleVorwahl = null;
        callback("");
      }, Math.max(0, bleVorwahl.bis - Date.now()));
      return;
    }
    // Auswahlfenster nur, wenn es jemand selbst geöffnet hat („Gerät manuell hinzufügen“). Meldet Chromium sich erst nach
    // dem Ende einer Suche oder eines Neuverbindens, still abbrechen (Sven 23.12.2026: Fenster ging unter „WLAN“ auf)
    if (Date.now() > bleFenster && offen?.art !== "bluetooth") {
      if (Date.now() - bleGewaehltZeit > 3000) callback(""); // eben gewählt: nicht wieder abbrechen
      return;
    }
    waehle(win, "bluetooth", liste, (id) => {
      bleFenster = 0;
      bleNehmen(id);
      callback(id);
    });
  });
  // Bluetooth-Kopplung mit PIN (Meshtastic-Geräte verlangen sie): Abfrage in der Oberfläche
  ses.setBluetoothPairingHandler?.((details, callback) => {
    // Beim Neu-Verbinden im Hintergrund nie nach der PIN fragen, sonst käme das Fenster trotz „Abbrechen“ immer wieder
    if (bleHintergrund) {
      bleOhneKopplung.add(bleHintergrund);
      return callback({ confirmed: false });
    }
    kopplung = callback;
    win.webContents.send("tk-kopplung", { art: details.pairingKind, pin: details.pin || "" });
  });
  ses.setPermissionCheckHandler((_wc, recht) => ["serial", "bluetooth"].includes(recht));
  ses.setDevicePermissionHandler((d) => ["serial", "bluetooth"].includes(d.deviceType));

  // Fremde Links im normalen Browser öffnen, nie im Programm
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://") || url === "mailto:contact@devsven.de") shell.openExternal(url);
    return { action: "deny" };
  });

  // Download-Links der Werkzeuge (…/firmware.php?asset=…&download=1) zeigen auf die Proxy-Adresse der Oberfläche:
  // im normalen Browser direkt von GitHub öffnen, das Programm selbst bleibt auf seiner Seite.
  win.webContents.on("will-navigate", (event, url) => {
    if (url.startsWith("file:")) return;
    event.preventDefault();
    const gh = githubAdresse(url);
    if (gh) shell.openExternal(gh);
    else if (url.startsWith("https://")) shell.openExternal(url);
  });

  win.loadFile(path.join(__dirname, "..", "dist", "index.html"));
}

// https://tkfw.invalid/<gerät>/firmware.php?asset=X[&tag=vA.B.C] -> GitHub-Release-Datei (nur für Download-Links)
const REPOS = { m5: "Kirakodo/ThinkKiraM5", sx: "Kirakodo/ThinkKiraSX", gat: "Kirakodo/ThinkKiraGAT" };
function githubAdresse(url) {
  try {
    const u = new URL(url);
    const repo = u.hostname === "tkfw.invalid" && REPOS[u.pathname.split("/")[1]];
    const asset = u.searchParams.get("asset") || "";
    if (!repo || !/^[a-z0-9._-]{1,80}$/i.test(asset)) return null;
    const tag = u.searchParams.get("tag");
    const rel = tag && /^v\d+\.\d+\.\d+$/.test(tag) ? `download/${tag}` : "latest/download";
    return `https://github.com/${repo}/releases/${rel}/${asset}`;
  } catch {
    return null;
  }
}

let kopplung = null;
ipcMain.on("tk-kopplung-antwort", (_e, { ok, pin }) => {
  if (!kopplung) return;
  kopplung(ok ? { confirmed: true, ...(pin ? { pin: String(pin) } : {}) } : { confirmed: false });
  kopplung = null;
});

let offen = null;
let bleSuche = null; // { liste, callback, ende } während einer Suche
let bleFenster = 0; // bis dahin darf das Auswahlfenster aufgehen
let bleVorwahl = null; // { id, bis }
let bleVorwahlZeit = null;
let bleHintergrund = ""; // Gerät, das sich gerade von selbst verbindet (leer = Sven hat geklickt)
const bleOhneKopplung = new Set(); // nicht mehr gekoppelt: erst wieder nach einem Klick versuchen
ipcMain.handle("tk-ble-suche", (_e, dauer) => {
  bleSucheBeenden();
  return new Promise((ok) => {
    const s = (bleSuche = { liste: [], callback: null });
    s.ende = () => {
      clearTimeout(zeit);
      if (bleSuche === s) bleSuche = null;
      s.callback?.("");
      ok(s.liste);
    };
    const zeit = setTimeout(s.ende, Math.min(Number(dauer) || 5000, 15000));
  });
});
const bleSucheBeenden = () => bleSuche?.ende();
const bleVorwaehlen = (id) => {
  clearTimeout(bleVorwahlZeit);
  bleVorwahl = id ? { id: String(id), bis: Date.now() + 12000 } : null;
};
// Klick in der Oberfläche: Gerät aus der Liste (id) oder Auswahlfenster (ohne id). Eine laufende Suche endet dafür
ipcMain.on("tk-ble-vorwahl", (_e, id) => {
  bleSucheBeenden();
  bleHintergrund = "";
  bleOhneKopplung.delete(String(id));
  bleVorwaehlen(id);
  bleFenster = id ? 0 : Date.now() + 15000;
});
// Bluetooth-Adresse des zuletzt gewählten Geräts (Chromium gibt der Oberfläche nur eine id, die bei jedem Start anders ist)
let bleGewaehlt = "";
let bleGewaehltZeit = 0;
const bleNehmen = (id) => {
  bleGewaehlt = id;
  if (id) bleGewaehltZeit = Date.now();
  if (!bleHintergrund) bleOhneKopplung.delete(id); // selbst gewählt: darf wieder nach der PIN fragen
};
ipcMain.handle("tk-ble-gewaehlt", () => bleGewaehlt);
// Gemerktes Gerät im Hintergrund neu verbinden: requestDevice() verlangt einen Klick, userGesture ersetzt ihn.
// Läuft gerade eine Suche, ist das Auswahlfenster offen oder wird schon verbunden: nicht dazwischenfunken.
ipcMain.handle("tk-ble-geste", async (e, id) => {
  if (!id || bleOhneKopplung.has(String(id)) || bleSuche || (bleVorwahl && Date.now() < bleVorwahl.bis) || Date.now() < bleFenster || offen?.art === "bluetooth") return false;
  bleHintergrund = String(id);
  bleVorwaehlen(id);
  await e.sender.executeJavaScript("0", true);
  return true;
});

function waehle(win, art, liste, callback) {
  if (offen && offen.art === art) offen.callback = callback;
  else offen = { art, callback };
  win.webContents.send("tk-liste", { art, liste });
}
ipcMain.on("tk-wahl", (_e, id) => {
  if (!offen) return;
  offen.callback(id || "");
  offen = null;
});

async function hole(url) {
  if (!ERLAUBT.test(url)) throw new Error("Adresse nicht erlaubt");
  const r = await net.fetch(url, { cache: "no-cache", headers: { "User-Agent": "ThinkKira-PC" } });
  if (!r.ok) throw new Error(`Status ${r.status}`);
  return r;
}
ipcMain.handle("tk-json", async (_e, url) => (await hole(url)).json());

// ---------- WLAN ----------
// Geräte im Netz: nur http:// zu privaten Adressen oder *.local (Meshtastic-HTTP-API der Geräte).
// Läuft über das Hauptprogramm, damit Chromium die Anfragen an das lokale Netz nicht sperrt.
const PRIVAT = /^(10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|169\.254\.\d+\.\d+|[a-z0-9-]+\.local)$/i;
function lanErlaubt(url) {
  try {
    const u = new URL(url);
    return u.protocol === "http:" && PRIVAT.test(u.hostname);
  } catch {
    return false;
  }
}
ipcMain.handle("tk-lan", async (_e, { url, method, headers, body, zeit }) => {
  if (!lanErlaubt(url)) throw new Error("Adresse nicht erlaubt");
  const r = await net.fetch(url, { method: method || "GET", headers: headers || {}, body: body ?? undefined, signal: AbortSignal.timeout(Math.min(zeit || 30000, 60000)) });
  return { status: r.status, headers: Object.fromEntries(r.headers), body: method === "OPTIONS" || method === "HEAD" ? null : await r.arrayBuffer() };
});

// Live-Standort des GAT: nur POST mit JSON an die vom Nutzer eingetragene Adresse, zurück kommt nur der Status
ipcMain.handle("tk-live", async (_e, url, daten) => {
  if (!/^https?:$/.test(new URL(url).protocol)) throw new Error("Adresse nicht erlaubt");
  const r = await net.fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "User-Agent": "ThinkKira-PC" }, body: JSON.stringify(daten), credentials: "omit", signal: AbortSignal.timeout(15000) });
  return r.status;
});

// Wetter für das GAT: nur GET an /api/v1/weather des eingetragenen WeatherNow-Servers. Der hat ein eigenes Zertifikat:
// zertifikat = Fingerabdruck vom letzten Mal (leer: beim ersten Mal annehmen). Passt er nicht, geht keine Anfrage raus.
ipcMain.handle("tk-wetter", async (_e, { url, token, zertifikat }) => {
  const u = new URL(url);
  if (!/^https?:$/.test(u.protocol) || u.pathname !== "/api/v1/weather" || !/^[\w-]{8,100}$/.test(token || "")) throw new Error("Adresse nicht erlaubt");
  // eigene, leere Sitzung je Abruf: Chromium merkt sich die Zertifikatsprüfung sonst
  const ses = session.fromPartition(`tk-wetter-${require("crypto").randomUUID()}`);
  let gesehen = "",
    fremd = false;
  ses.setCertificateVerifyProc((frage, fertig) => {
    if (frage.hostname !== u.hostname) return fertig(-2);
    if (frage.verificationResult === "net::OK") return fertig(0);
    gesehen = frage.certificate.fingerprint;
    fremd = !!zertifikat && zertifikat !== gesehen;
    fertig(fremd ? -2 : 0);
  });
  try {
    const r = await ses.fetch(u.href, { headers: { Authorization: `Bearer ${token}`, "User-Agent": "ThinkKira-PC" }, redirect: "error", credentials: "omit", signal: AbortSignal.timeout(30000) });
    return { status: r.status, text: (await r.text()).slice(0, 2000), zertifikat: gesehen };
  } catch (e) {
    if (fremd) return { fremd: true };
    throw e;
  }
});

// mDNS-Suche nach „_meshtastic._tcp“ (die ThinkKira-Firmware meldet tk_model und thinkkira-Version) und nach der
// Pi-Brücke von Jarvis („_thinkkira._tcp“)
const DIENSTE = ["_meshtastic._tcp.local", "_thinkkira._tcp.local"];
ipcMain.handle("tk-suche", async (_e, dauer = 4000) => {
  const mdns = require("multicast-dns")();
  const geraete = new Map(); // Dienstname -> Eintrag
  const adressen = new Map(); // Hostname -> IPv4
  const fertig = new Promise((ok) => setTimeout(ok, Math.max(1500, Math.min(dauer, 15000))));
  const txt = (daten) => Object.fromEntries((daten || []).map((b) => String(b).split("=")).map(([k, ...v]) => [k, v.join("=")]));
  const eintrag = (name, dienst) => geraete.get(name) || geraete.set(name, { name: name.slice(0, -dienst.length - 1), ...(dienst === DIENSTE[1] && { bruecke: true }) }).get(name);
  mdns.on("response", (antwort) => {
    for (const r of [...antwort.answers, ...antwort.additionals]) {
      if (r.type === "A") adressen.set(r.name, r.data);
      if (r.type === "PTR" && DIENSTE.includes(r.name)) eintrag(r.data, r.name);
      const dienst = DIENSTE.find((d) => r.name.endsWith("." + d));
      if (r.type === "SRV" && dienst) Object.assign(eintrag(r.name, dienst), { ziel: r.data.target, port: r.data.port });
      if (r.type === "TXT" && dienst) {
        const t = txt(r.data);
        Object.assign(eintrag(r.name, dienst), { model: t.tk_model || "", version: t.thinkkira || "", kurzname: t.shortname || "" });
      }
    }
  });
  const frage = () => mdns.query({ questions: DIENSTE.map((name) => ({ name, type: "PTR" })) });
  frage();
  const wieder = setInterval(frage, 1200);
  await fertig;
  clearInterval(wieder);
  mdns.destroy();
  return [...geraete.values()].map((g) => ({ ...g, host: adressen.get(g.ziel) || g.ziel || "" })).filter((g) => g.host);
});
// Update ohne Internet am Gerät: Firmware aus GitHub laden und kurz im Heimnetz bereitstellen.
// Das Gerät holt sie per http://<PC-Adresse>:<Port>/<zufall>/<name>.bin (Firmware prüft: nur private Adressen).
let bereitstellung = null;
function lanAdresse(geraet) {
  const os = require("os");
  const alle = Object.values(os.networkInterfaces())
    .flat()
    .filter((a) => a && a.family === "IPv4" && !a.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address))
    .map((a) => a.address);
  const netz = /^(\d+\.\d+\.\d+)\./.exec(geraet || "")?.[1];
  return alle.find((a) => netz && a.startsWith(netz + ".")) || alle[0] || null;
}
ipcMain.handle("tk-bereitstellen", async (_e, { quelle, name, geraet }) => {
  if (!/^[a-z0-9._-]{1,60}\.bin$/i.test(name || "")) throw new Error("Dateiname ungültig");
  const ip = lanAdresse(geraet);
  if (!ip) throw new Error("Kein Heimnetz gefunden (PC nicht im WLAN/LAN?)");
  const daten = Buffer.from(await (await hole(quelle)).arrayBuffer());
  bereitstellung?.server.close();
  const http = require("http");
  const pfad = `/${require("crypto").randomBytes(8).toString("hex")}/${name}`;
  const status = { abrufe: 0, fertig: 0 };
  const server = http.createServer((q, r) => {
    if (q.url !== pfad || !["GET", "HEAD"].includes(q.method)) {
      r.writeHead(404);
      return r.end();
    }
    r.writeHead(200, { "Content-Type": "application/octet-stream", "Content-Length": daten.length });
    if (q.method === "HEAD") return r.end();
    status.abrufe++;
    r.end(daten, () => status.fertig++);
  });
  await new Promise((ok, nein) => server.once("error", nein).listen(0, "0.0.0.0", ok));
  const zeit = setTimeout(() => server.close(), 15 * 60 * 1000);
  server.on("close", () => clearTimeout(zeit));
  bereitstellung = { server, status };
  return { url: `http://${ip}:${server.address().port}${pfad}`, groesse: daten.length };
});
ipcMain.handle("tk-bereitstellung", () => (bereitstellung ? { ...bereitstellung.status } : null));
ipcMain.handle("tk-bereitstellen-ende", () => {
  bereitstellung?.server.close();
  bereitstellung = null;
});
// Selbst-Update (nur installierte Windows-Version): thinkkira-setup.exe laden, still starten, Programm beenden.
// Der Installer startet ThinkKira danach wieder (thinkkira-setup.iss, [Run] mit WizardSilent).
const programmArt = () => (process.platform !== "win32" || !app.isPackaged ? "dev" : process.env.PORTABLE_EXECUTABLE_FILE ? "portable" : "installiert");
// Protokoll für USB und Firmware, höchstens 512 KB plus eine ältere Datei
ipcMain.on("tk-protokoll", (_e, text) => {
  const datei = path.join(app.getPath("userData"), "firmware.log");
  try {
    if (fs.existsSync(datei) && fs.statSync(datei).size > 512 * 1024) fs.renameSync(datei, `${datei}.alt`);
    fs.appendFileSync(datei, `${new Date().toISOString()} ${app.getVersion()} ${String(text).replace(/[\r\n]+/g, " ").slice(0, 500)}\n`);
  } catch {}
});
ipcMain.handle("tk-programm", () => ({ art: programmArt(), version: app.getVersion() }));
// Datei mit Fortschritt laden (Anzeige oben im Programm)
async function ladeMitFortschritt(url, sender) {
  const r = await hole(url);
  const gesamt = Number(r.headers.get("content-length")) || 0;
  const teile = [];
  let da = 0,
    zuletzt = -1;
  const leser = r.body.getReader();
  for (;;) {
    const { done, value } = await leser.read();
    if (done) break;
    teile.push(Buffer.from(value));
    da += value.length;
    const pct = gesamt ? Math.floor((da * 100) / gesamt) : 0;
    if (pct !== zuletzt) sender.send("tk-pc-update-fortschritt", { pct }), (zuletzt = pct);
  }
  return Buffer.concat(teile);
}
// Installiert: neuen Installer still starten (startet ThinkKira danach wieder).
// Portable: neue thinkkira-portable.exe laden, kleines Skript ersetzt die alte Datei nach dem Beenden und startet neu.
ipcMain.handle("tk-pc-update", async (e) => {
  const art = programmArt();
  if (art === "dev") throw new Error("Nur in der Windows-Version.");
  const { spawn } = require("child_process");
  const tmp = app.getPath("temp");
  if (art === "installiert") {
    const ziel = path.join(tmp, "thinkkira-setup-update.exe");
    fs.writeFileSync(ziel, await ladeMitFortschritt("https://github.com/Kirakodo/ThinkKira/releases/download/pc-programm/thinkkira-setup.exe", e.sender));
    spawn(ziel, ["/SILENT", "/SUPPRESSMSGBOXES", "/NORESTART", "/CLOSEAPPLICATIONS", `/LOG=${path.join(tmp, "thinkkira-update.log")}`], { detached: true, stdio: "ignore" }).unref();
  } else {
    const alt = process.env.PORTABLE_EXECUTABLE_FILE;
    const neu = path.join(tmp, "thinkkira-portable-update.exe");
    fs.writeFileSync(neu, await ladeMitFortschritt("https://github.com/Kirakodo/ThinkKira/releases/download/pc-programm/thinkkira-portable.exe", e.sender));
    const skript = path.join(tmp, "thinkkira-update.cmd");
    // bis zu 60 s warten, bis die alte Datei frei ist, dann ersetzen und starten
    fs.writeFileSync(
      skript,
      ["@echo off", "set n=0", ":warte", "ping -n 2 127.0.0.1 >nul", "set /a n+=1", `copy /y "${neu}" "${alt}" >nul 2>&1`, "if not errorlevel 1 goto fertig", "if %n% lss 60 goto warte", ":fertig", `start "" "${alt}"`, `del "${neu}"`, '(goto) 2>nul & del "%~f0"', ""].join("\r\n"),
    );
    spawn("cmd.exe", ["/c", skript], { detached: true, stdio: "ignore", windowsHide: true }).unref();
  }
  setTimeout(() => app.quit(), 300); // Installer beendet ThinkKira sonst selbst (PrepareToInstall)
  return true;
});
ipcMain.handle("tk-datei", async (_e, url) => (await hole(url)).arrayBuffer());

// MQTT des GAT (app/src/mqtt.js): Leitung zum Server aus den Geräte-Einstellungen. Nur für MQTT: Die ersten Daten müssen
// ein MQTT-Anmeldepaket sein. TLS immer mit Prüfung des Zertifikats.
const mqttLeitungen = new Map(); // id -> { socket, angemeldet }
ipcMain.handle("tk-mqtt-auf", (e, { id, host, port, tls }) => {
  if (typeof host !== "string" || !/^[\w.:-]{1,63}$/.test(host) || !(port > 0 && port < 65536)) throw new Error("Adresse nicht erlaubt");
  if (mqttLeitungen.size >= 16) throw new Error("zu viele Verbindungen");
  const nodeNet = require("node:net");
  return new Promise((ok, fehler) => {
    const s = tls ? require("node:tls").connect({ host, port, servername: nodeNet.isIP(host) ? undefined : host }) : nodeNet.connect({ host, port });
    const melden = (d) => !e.sender.isDestroyed() && e.sender.send("tk-mqtt", { id, ...d });
    let offen = false;
    let grund = "";
    mqttLeitungen.set(id, { socket: s, angemeldet: false });
    s.setNoDelay(true);
    s.setTimeout(15000, () => !offen && s.destroy(new Error("Zeit abgelaufen")));
    s.once(tls ? "secureConnect" : "connect", () => ((offen = true), ok(true)));
    s.on("data", (d) => melden({ daten: d }));
    s.on("error", (x) => (grund = `${x.code || ""} ${x.message}`));
    s.on("close", () => {
      mqttLeitungen.delete(id);
      if (offen) melden({ ende: true });
      else fehler(new Error(grund || "geschlossen"));
    });
  });
});
ipcMain.handle("tk-mqtt-senden", (_e, id, daten) => {
  const l = mqttLeitungen.get(id);
  if (!l) throw new Error("nicht verbunden");
  const b = Buffer.from(daten);
  if (!l.angemeldet && b[0] !== 0x10) throw new Error("nur MQTT");
  l.angemeldet = true;
  l.socket.write(b);
});
ipcMain.handle("tk-mqtt-zu", (_e, id) => void mqttLeitungen.get(id)?.socket.destroy());

app.whenReady().then(fenster);
app.on("window-all-closed", () => app.quit());
