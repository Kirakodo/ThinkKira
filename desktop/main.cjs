// ThinkKira – PC-Programm (Electron). Lädt die gemeinsame Oberfläche aus dist/.
// Web Serial und Web Bluetooth laufen in Chromium mit; die Geräteauswahl leiten wir an die Oberfläche weiter.
const { app, BrowserWindow, ipcMain, net, shell } = require("electron");
const path = require("node:path");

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
    },
  });
  const ses = win.webContents.session;

  // USB: Liste an die Oberfläche, Antwort kommt über "tk-wahl"
  ses.on("select-serial-port", (event, ports, _wc, callback) => {
    event.preventDefault();
    waehle(win, "usb", ports.map((p) => ({ id: p.portId, name: p.displayName || p.portName })), callback);
  });
  // Bluetooth: Chromium meldet die Liste mehrfach, die Oberfläche zeigt immer die neueste
  win.webContents.on("select-bluetooth-device", (event, geraete, callback) => {
    event.preventDefault();
    waehle(win, "bluetooth", geraete.map((d) => ({ id: d.deviceId, name: d.deviceName || d.deviceId })), callback);
  });
  ses.setPermissionCheckHandler((_wc, recht) => ["serial", "bluetooth"].includes(recht));
  ses.setDevicePermissionHandler((d) => ["serial", "bluetooth"].includes(d.deviceType));

  // Fremde Links im normalen Browser öffnen, nie im Programm
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) shell.openExternal(url);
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

let offen = null;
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
  const r = await net.fetch(url, { headers: { "User-Agent": "ThinkKira-PC" } });
  if (!r.ok) throw new Error(`Status ${r.status}`);
  return r;
}
ipcMain.handle("tk-json", async (_e, url) => (await hole(url)).json());
ipcMain.handle("tk-datei", async (_e, url) => (await hole(url)).arrayBuffer());

app.whenReady().then(fenster);
app.on("window-all-closed", () => app.quit());
