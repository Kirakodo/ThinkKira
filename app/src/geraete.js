// Alle Geräte, die das ThinkKira-Programm kennt. Neues Gerät = neuer Eintrag.
// KiraWT32 gehört bewusst nicht dazu.
export const GERAETE = [
  {
    id: "m5",
    name: "ThinkKira M5",
    board: "Elecrow ThinkNode M5",
    chip: "esp32s3",
    repo: "Kirakodo/ThinkKiraM5",
    verbindung: ["usb", "bluetooth"],
    dateien: { komplett: "thinkkira-m5.factory.bin", update: "thinkkira-m5.bin" },
    flashen: "esptool",
  },
  {
    id: "sx",
    name: "ThinkKira SX",
    board: "LoRa V4 Kit (SX1262 + ESP32-S3)",
    chip: "esp32s3",
    repo: "Kirakodo/ThinkKiraSX",
    verbindung: ["usb", "bluetooth", "wlan"],
    dateien: { komplett: "thinkkira-sx.factory.bin", update: "thinkkira-sx.bin" },
    flashen: "esptool",
  },
  {
    id: "gat",
    name: "ThinkKira GAT",
    board: "GAT562 30S T9 (nRF52840)",
    chip: "nrf52840",
    repo: "Kirakodo/ThinkKiraGAT",
    verbindung: ["usb", "bluetooth"],
    dateien: { komplett: "thinkkira-gat.uf2", update: "thinkkira-gat-ota.zip", loeschen: "thinkkira-gat-erase.uf2" },
    flashen: "dfu",
  },
];

export const geraet = (id) => GERAETE.find((g) => g.id === id);
