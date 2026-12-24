// Schmale Brücke zwischen Oberfläche und Hauptprogramm. Kein Node-Zugriff für die Oberfläche.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("thinkkira", {
  holeJson: (url) => ipcRenderer.invoke("tk-json", url),
  holeDatei: (url) => ipcRenderer.invoke("tk-datei", url),
  beiGeraeteliste: (fn) => ipcRenderer.on("tk-liste", (_e, daten) => fn(daten)),
  waehle: (id) => ipcRenderer.send("tk-wahl", id),
  beiKopplung: (fn) => ipcRenderer.on("tk-kopplung", (_e, daten) => fn(daten)),
  koppeln: (ok, pin) => ipcRenderer.send("tk-kopplung-antwort", { ok, pin }),
  // WLAN: Geräte im Netz suchen (mDNS) und HTTP-Anfragen an Geräte im lokalen Netz
  sucheGeraete: (dauer) => ipcRenderer.invoke("tk-suche", dauer),
  lan: (anfrage) => ipcRenderer.invoke("tk-lan", anfrage),
  // Live-Standort des GAT an die eingetragene Webhook-Adresse senden
  live: (url, daten) => ipcRenderer.invoke("tk-live", url, daten),
  // Wetter für das GAT vom eigenen WeatherNow-Server
  wetter: (anfrage) => ipcRenderer.invoke("tk-wetter", anfrage),
  // Update ohne Internet: Firmware im Heimnetz bereitstellen
  bereitstellen: (a) => ipcRenderer.invoke("tk-bereitstellen", a),
  bereitstellung: () => ipcRenderer.invoke("tk-bereitstellung"),
  // Protokoll für USB und Firmware: %APPDATA%\\ThinkKira\\firmware.log
  protokoll: (text) => ipcRenderer.send("tk-protokoll", text),
  programm: () => ipcRenderer.invoke("tk-programm"),
  pcUpdate: () => ipcRenderer.invoke("tk-pc-update"),
  bleSuche: (dauer) => ipcRenderer.invoke("tk-ble-suche", dauer),
  bleVorwahl: (id) => ipcRenderer.send("tk-ble-vorwahl", id),
  bleGeste: (id) => ipcRenderer.invoke("tk-ble-geste", id),
  bleGewaehlt: () => ipcRenderer.invoke("tk-ble-gewaehlt"),
  beiPcUpdate: (fn) => ipcRenderer.on("tk-pc-update-fortschritt", (_e, d) => fn(d)),
  bereitstellenEnde: () => ipcRenderer.invoke("tk-bereitstellen-ende"),
  // Unterwegs über Home Assistant (haus.cjs)
  haus: {
    stand: () => ipcRenderer.invoke("tk-haus-stand"),
    anmelden: (a) => ipcRenderer.invoke("tk-haus-anmelden", a),
    abmelden: () => ipcRenderer.invoke("tk-haus-abmelden"),
    anfrage: (a) => ipcRenderer.invoke("tk-haus-anfrage", a),
  },
  // MQTT des GAT: Leitung zum eingetragenen Server
  mqttAuf: (ziel) => ipcRenderer.invoke("tk-mqtt-auf", ziel),
  mqttSenden: (id, daten) => ipcRenderer.invoke("tk-mqtt-senden", id, daten),
  mqttZu: (id) => ipcRenderer.invoke("tk-mqtt-zu", id),
  beiMqtt: (fn) => ipcRenderer.on("tk-mqtt", (_e, d) => fn(d)),
});
