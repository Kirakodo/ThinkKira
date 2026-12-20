// Alle Geräte, die das ThinkKira-Programm kennt. Neues Gerät = neuer Eintrag.
// KiraWT32 gehört bewusst nicht dazu.
//
// werkzeuge: die fertigen Web-Werkzeuge aus dem neuesten Release des Firmware-Repos (web/config, Release-Assets).
//   id  = <div id="…">, in das sich das Werkzeug selbst einbaut (wie auf devsven.de, siehe web/EINBAU.md im Firmware-Repo)
//   js  = ES-Modul, css = Stylesheet (optional). Fehlt ein Werkzeug, zeigt das Programm einen Hinweis.
export const GERAETE = [
  {
    id: "m5",
    name: "ThinkKira M5",
    kurz: "M5",
    board: "Elecrow ThinkNode M5",
    chip: "ESP32-S3",
    repo: "Kirakodo/ThinkKiraM5",
    verbindung: ["wlan", "bluetooth", "usb"],
    dateien: { komplett: "thinkkira-m5.factory.bin", update: "thinkkira-m5.bin" },
    flashen: "esptool",
    werkzeuge: {
      loader: { id: "tk-loader", js: "thinkkira-loader.js", css: "thinkkira-loader.css" },
      config: { id: "tk-config", js: "thinkkira-config.js", css: "thinkkira-config.css" },
      designer: { id: "tk-designer", js: "thinkkira-designer.js" },
      karte: { id: "tk-map", js: "thinkkira-map.js" },
    },
  },
  {
    id: "sx",
    name: "ThinkKira SX",
    kurz: "SX",
    board: "LoRa V4 Kit (SX1262)",
    chip: "ESP32-S3",
    repo: "Kirakodo/ThinkKiraSX",
    verbindung: ["wlan", "bluetooth", "usb"],
    dateien: { komplett: "thinkkira-sx.factory.bin", update: "thinkkira-sx.bin" },
    flashen: "esptool",
    werkzeuge: {
      loader: { id: "tk-loader", js: "thinkkira-loader.js", css: "thinkkira-loader.css" },
      config: { id: "tk-config", js: "thinkkira-config.js", css: "thinkkira-config.css" },
      designer: { id: "tk-designer", js: "thinkkira-designer.js", css: "thinkkira-designer.css" },
      // Karte gibt es für das SX noch nicht im Firmware-Repo
    },
  },
  {
    id: "gat",
    name: "ThinkKira GAT",
    kurz: "GAT",
    board: "GAT562 30S T9",
    chip: "nRF52840",
    repo: "Kirakodo/ThinkKiraGAT",
    verbindung: ["bluetooth", "usb"], // kein WLAN im nRF52840
    dateien: { komplett: "thinkkira-gat.uf2", update: "thinkkira-gat-ota.zip", loeschen: "thinkkira-gat-erase.uf2" },
    flashen: "dfu",
    werkzeuge: {
      loader: { id: "tk-gat-loader", js: "thinkkira-gat-loader.js", css: "thinkkira-gat-loader.css" },
      config: { id: "tk-gat-config", js: "thinkkira-gat-config.js", css: "thinkkira-gat-config.css" },
      designer: { id: "tk-gat-designer", js: "thinkkira-gat-designer.js" },
      karte: { id: "tk-gat-map", js: "thinkkira-gat-map.js" },
    },
  },
];

export const geraet = (id) => GERAETE.find((g) => g.id === id);
