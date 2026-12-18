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

  win.loadFile(path.join(__dirname, "..", "dist", "index.html"));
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
