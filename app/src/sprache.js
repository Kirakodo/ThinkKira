// Texte des Programms auf Deutsch und Englisch. Die Werkzeuge aus den Firmware-Repos lesen dieselbe Einstellung
// (localStorage „tk-lang“), M5 und SX wechseln dann mit. Der GAT ist bisher nur Deutsch.
const KEY = "tk-lang";

const TEXTE = {
  de: {
    start: "Start",
    firmware: "Firmware",
    config: "Konfigurator",
    designer: "Designer",
    karte: "Karte",
    geraetWaehlen: "Gerät wählen",
    neueste: "Neueste Firmware",
    laedt: "lädt …",
    offline: "nicht erreichbar",
    werkzeuge: "Werkzeuge",
    wFirmware: "Neueste Version aus GitHub aufspielen oder updaten",
    wConfig: "Funk, Kanäle, WLAN und Einstellungen",
    wDesigner: "Bildschirm-Seiten und Menüs gestalten",
    wKarte: "Karten, Wegpunkte und Routen",
    status: "Status",
    plattform: "Programm",
    gewaehlt: "Gewählt",
    verbindungen: "Verbindung",
    wlan: "WLAN",
    bluetooth: "Bluetooth",
    usb: "USB",
    nurPC: "nur am PC",
    verbindenHinweis: "Verbinden geht im Moment direkt im Werkzeug (Knopf „Verbinden“).",
    laden: "Werkzeug wird geladen …",
    fehler: "Werkzeug konnte nicht geladen werden:",
    fehlt: "Dieses Werkzeug gibt es für dieses Gerät noch nicht.",
    flashenNurPC: "Firmware aufspielen per USB geht nur im PC-Programm.",
    sprache: "Sprache",
  },
  en: {
    start: "Home",
    firmware: "Firmware",
    config: "Configurator",
    designer: "Designer",
    karte: "Map",
    geraetWaehlen: "Choose device",
    neueste: "Latest firmware",
    laedt: "loading …",
    offline: "not reachable",
    werkzeuge: "Tools",
    wFirmware: "Install or update the latest version from GitHub",
    wConfig: "Radio, channels, Wi-Fi and settings",
    wDesigner: "Design screen pages and menus",
    wKarte: "Maps, waypoints and routes",
    status: "Status",
    plattform: "Program",
    gewaehlt: "Selected",
    verbindungen: "Connection",
    wlan: "Wi-Fi",
    bluetooth: "Bluetooth",
    usb: "USB",
    nurPC: "PC only",
    verbindenHinweis: "For now, connect inside the tool (button “Connect”).",
    laden: "Loading tool …",
    fehler: "Could not load the tool:",
    fehlt: "This tool is not available for this device yet.",
    flashenNurPC: "Installing firmware via USB only works in the PC program.",
    sprache: "Language",
  },
};

export const sprache = () => (localStorage.getItem(KEY) === "en" ? "en" : "de");
export const t = (k) => TEXTE[sprache()][k] ?? TEXTE.de[k] ?? k;
export function spracheSetzen(l) {
  localStorage.setItem(KEY, l === "en" ? "en" : "de");
  location.reload(); // die Werkzeuge lesen die Sprache nur beim Start
}
