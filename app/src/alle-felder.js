// „Alle Geräte“: Verzeichnis aller Einstellungen, die es auf mehreren Geräten geben kann, und wie jedes Modell sie liest
// und schreibt. Reine Funktionen ohne Oberfläche und ohne Verbindung (die Sitzung steht in alle-geraet.js).
//   Stand eines Geräts S: { typ, version, c: {Abschnitt: Nachricht}, m: {Modul: Nachricht}, ch: [Kanal], k: {Werte der ThinkKira-Befehle} }
//   Feld: { id, titel, art: schalter|wahl|zahl|text|zeilen|zeit|tage, lesen(S) → Wert (undefined = hat das Gerät nicht), kann(S, Wert) }
import { create, clone } from "@bufbuild/protobuf";
import { sprache } from "./sprache.js";
import { adresseErgaenzen, adresseGueltig } from "./weiterleiten.js";
import { FELDER, WERTE } from "./alle-namen.js";

const L = (de, en) => (sprache() === "en" ? en : de);
const bytes = (s) => new TextEncoder().encode(s).length;
export const b64 = (b) => btoa(String.fromCharCode(...(b ?? [])));
const unb64 = (s) => Uint8Array.from(atob(s.trim()), (c) => c.charCodeAt(0));

// ---------- Was die Konfiguratoren der Modelle nicht anbieten (fest verdrahtet oder je Gerät verschieden) ----------
const GPIO = ["buttonGpio", "buzzerGpio", "doubleTapAsButtonPress", "disableTripleClick", "ledHeartbeatDisabled", "buzzerMode"];
const ESP_POWER = ["adcMultiplierOverride", "deviceBatteryInaAddress", "powermonEnables", "sdsSecs", "waitBluetoothSecs", "lsSecs", "minWakeSecs"];
const ESP_DISPLAY = ["gpsFormat", "screenOnSecs", "autoScreenCarouselSecs", "flipScreen", "oled", "headingBold", "wakeOnTapOrMotion", "compassOrientation", "compassNorthTop"];
const WEG = {
  m5: {
    device: GPIO,
    position: ["fixedPosition", "rxGpio", "txGpio", "gpsEnGpio"],
    power: [...ESP_POWER, "isPowerSaving"],
    network: ["ethEnabled"],
    display: ESP_DISPLAY,
    lora: ["paFanDisabled"],
  },
  sx: {
    device: GPIO,
    position: ["fixedPosition", "rxGpio", "txGpio", "gpsEnGpio", "gpsUpdateInterval", "gpsMode"],
    power: ESP_POWER,
    network: ["ethEnabled"],
    display: [...ESP_DISPLAY, "units", "displaymode"],
    lora: ["paFanDisabled"],
  },
  gat: {
    device: GPIO,
    position: ["fixedPosition", "rxGpio", "txGpio", "gpsEnGpio"],
    power: [...ESP_POWER, "isPowerSaving"],
    network: null, // kein WLAN
    display: ["screenOnSecs", "gpsFormat", "autoScreenCarouselSecs", "compassNorthTop", "units", "displaymode", "headingBold", "use12hClock", "oled", "compassOrientation", "wakeOnTapOrMotion"],
    lora: ["paFanDisabled"],
  },
};
const MODULE = { m5: ["telemetry", "neighborInfo", "externalNotification"], sx: ["telemetry"], gat: ["telemetry"] };
const MODUL_WEG = {
  externalNotification: ["output", "outputVibra", "outputBuzzer", "useI2sAsBuzzer", "alertMessageVibra", "alertBellVibra", "active", "usePwm", "alertMessage", "alertBell"],
  telemetry: ["powerMeasurementEnabled", "powerUpdateInterval", "powerScreenEnabled", "healthMeasurementEnabled", "healthUpdateInterval", "healthScreenEnabled", "environmentMeasurementEnabled", "environmentUpdateInterval", "environmentDisplayFahrenheit", "environmentScreenEnabled", "airQualityEnabled", "airQualityInterval", "airQualityScreenEnabled"],
};
// Bleibt je Gerät: Schlüssel, feste Adresse im Netz. „Verwaltet“ und „Serielle Konsole“ könnten alle Geräte auf einmal aussperren.
const JE_GERAET = { security: ["publicKey", "privateKey", "adminKey", "isManaged", "serialEnabled"], network: ["addressMode", "ipv4Config", "enabledProtocols"], lora: ["ignoreIncoming"], position: ["positionFlags"] };

const U8 = [0, 255];
const GRENZEN = {
  "device.tzdef": 64,
  "network.wifiSsid": 32,
  "network.wifiPsk": 64,
  "network.ntpServer": 32,
  "network.rsyslogServer": 32,
  "lora.bandwidth": [0, 65535],
  "lora.codingRate": U8,
  "lora.txPower": [-128, 127],
  "lora.channelNum": [0, 65535],
  "externalNotification.nagTimeout": [0, 65535],
};
const GEHEIM = /psk|password/i;

// ---------- Beschriftungen ----------
// Deutsch wie im Konfigurator (alle-namen.js), Englisch aus dem Namen des Felds
const aus = (n) => {
  const s = n.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/_/g, " ").toLowerCase();
  return (s.charAt(0).toUpperCase() + s.slice(1)).replace(/ secs$/, " (s)").replace(/\b(lo ?ra|mqtt|gps|usb|rx|tx|ntp|ok|api)\b/gi, (x) => x.replace(" ", "").toUpperCase().replace("LORA", "LoRa"));
};
const feldName = (n) => L(FELDER[n] ?? aus(n), aus(n));
const wertName = (v) => (/\d/.test(v.name) && !WERTE[v.name] ? v.name.replace(/_/g, " ") : L(WERTE[v.name] ?? aus(v.name), aus(v.name)));

// ---------- Meshtastic-Felder aus dem Schema ----------
// SCALAR: 1 double, 2 float, 8 bool, 9 string, 12 bytes, sonst Zahl
const GANZ_POS = new Set([4, 6, 7, 13]);
function ausSchema(ort, abschnitt, schema, weg) {
  const liste = [];
  for (const f of schema.fields) {
    const n = f.localName;
    if (f.deprecated || f.oneof || !["scalar", "enum"].includes(f.fieldKind) || f.scalar === 12) continue;
    if (JE_GERAET[abschnitt]?.includes(n)) continue;
    const g = GRENZEN[`${abschnitt}.${n}`];
    const feld = { id: `${ort}.${abschnitt}.${n}`, titel: feldName(n), lesen: (S) => (weg(S.typ, n) ? undefined : S[ort][abschnitt]?.[n]) };
    if (f.fieldKind === "enum") Object.assign(feld, { art: "wahl", optionen: f.enum.values.map((v) => [v.number, wertName(v)]) });
    else if (f.scalar === 8) feld.art = "schalter";
    else if (f.scalar === 9) Object.assign(feld, { art: "text", max: g });
    else Object.assign(feld, { art: "zahl", min: g?.[0] ?? (GANZ_POS.has(f.scalar) ? 0 : f.scalar <= 2 ? -Infinity : -0x80000000), hoch: g?.[1] ?? (GANZ_POS.has(f.scalar) ? 0xffffffff : f.scalar <= 2 ? Infinity : 0x7fffffff), komma: f.scalar <= 2 });
    if (GEHEIM.test(n)) blind(feld);
    liste.push(feld);
  }
  return liste;
}
// Passwörter schickt das Gerät nicht oder nur verschleiert zurück: nur eintragen, nicht vergleichen
function blind(feld) {
  const { lesen } = feld;
  return Object.assign(feld, { geheim: true, blind: true, lesen: (S) => (lesen(S) === undefined ? undefined : null) });
}

// ---------- ThinkKira-Werte: gleiche Bedeutung, je Modell andere Zahlen ----------
const NIE = -1;
const LICHT = { m5: { 0: 0, 6: 15, 7: 30, 1: 60, 2: 120, 3: 300, 4: 600, 5: NIE }, gat: { 0: 15, 1: 30, 2: 60, 5: 120, 3: 300, 6: 600, 4: NIE } };
const PROFIL = { m5: { 0: "wandern", 1: "basis", 2: "sparen", 3: "auto", 4: "nachrichten", 5: "tour" }, gat: { 0: "wandern", 1: "basis", 2: "nachrichten", 3: "sparen", 4: "auto" } };
const zurueck = (tabelle, wert) => Object.keys(tabelle ?? {}).find((k) => tabelle[k] === wert);
const SX_NIE = 31536000;
function licht(S) {
  if (S.typ === "sx") {
    const s = S.c.display?.screenOnSecs;
    return s === undefined ? undefined : !s ? 60 : s >= SX_NIE ? NIE : s;
  }
  return S.k.licht === undefined ? undefined : LICHT[S.typ]?.[S.k.licht];
}
export const ab = (S, soll) => {
  const v = String(S.version || "").replace(/^v/, "").split(".").map(Number);
  const s = soll.split(".").map(Number);
  const i = [0, 1, 2].find((n) => v[n] !== s[n]);
  return i === undefined || v[i] > s[i];
};
const alarm = (S) => S.k.alarme?.split(";")[0]?.split(",") ?? [];
const WETTER_GAT = "thinkkira-gat-weather"; // Einstellung der Seite „Wetter“ im GAT-Konfigurator, liegt im Programm
export function wetterGat() {
  try {
    return JSON.parse(localStorage.getItem(WETTER_GAT)) || {};
  } catch {
    return {};
  }
}

const k = (name) => (S) => S.k[name];
const bit = (name, b) => (S) => (S.k[name] === undefined ? undefined : !!(S.k[name] & b));
const schalter = (id, titel, lesen, x) => ({ id, titel, art: "schalter", lesen, ...x });
const wahl = (id, titel, lesen, optionen, x) => ({ id, titel, art: "wahl", lesen, optionen, ...x });
const text = (id, titel, lesen, max, x) => ({ id, titel, art: "text", lesen, max, ...x });
const zahl = (id, titel, lesen, min, hoch, x) => ({ id, titel, art: "zahl", lesen, min, hoch, ...x });
const adresse = (max, x) => ({ url: true, sauber: (v) => adresseErgaenzen(v.trim()), fehler: (v) => (v && !adresseGueltig(v) ? L("Die Adresse muss mit https:// oder http:// beginnen.", "The address must start with https:// or http://.") : bytes(v) > max ? L("Die Adresse ist zu lang.", "The address is too long.") : "") });
const ohneStrich = { sauber: (v) => v.replace(/[|\n]/g, " ").trim() };
const zeiten = () => [[15, "15 s"], [30, "30 s"], [60, "1 min"], [120, "2 min"], [300, "5 min"], [600, "10 min"], [1800, "30 min"]];

export const LED_BITS = [1, 2, 4, 8, 16, 32];
export const MQTT_BITS = [1, 2, 4, 8, 16, 32, 64, 128, 256];
export const POS_BITS = [1, 2, 4, 8, 16, 32, 64, 128, 256, 512];
const KANAL_AUS = 0;

let katalog = null;
// Alle Seiten mit ihren Feldern. P = Protobuf aus @meshtastic/core (wird erst bei Bedarf geladen)
export function seiten(P) {
  if (katalog) return katalog;
  const von = (Schema, name) => Schema.fields.find((f) => f.localName === name).message;
  const cfg = (a) => ausSchema("c", a, von(P.Config.ConfigSchema, a), (typ, n) => !WEG[typ] || WEG[typ][a] === null || WEG[typ][a]?.includes(n));
  const mod = (a) => ausSchema("m", a, von(P.ModuleConfig.ModuleConfigSchema, a), (typ, n) => !MODULE[typ]?.includes(a) || MODUL_WEG[a]?.includes(n));
  const mqtt = (n) => (S) => S.k.mqttMaske === undefined ? undefined : S.m.mqtt?.[n];
  const kanal = (i, n) => (S) => {
    const c = S.ch[i];
    if (!S.ch.length) return undefined;
    if (n === "an") return i ? (c?.role ?? KANAL_AUS) !== KANAL_AUS : undefined;
    if (n === "psk") return b64(c?.settings?.psk);
    if (n === "genau") return c?.settings?.moduleSettings?.positionPrecision ?? 0;
    return c?.settings?.[n] ?? (n === "name" ? "" : false);
  };
  const LED_NAMEN = [[1, L("Nachricht empfangen", "Message received")], [2, L("Ziel erreicht", "Destination reached")], [4, L("SOS läuft", "SOS active")], [8, L("GPS hat Position gefunden", "GPS found a position")], [16, L("Track läuft", "Track recording")], [32, L("Akku unter 15 %", "Battery below 15 %")]];
  // Das SX hat kein GPS und keine Navigation: dort nur Nachricht, SOS und Akku
  const led = (b) => (S) => (S.typ === "sx" && ![1, 4, 32].includes(b) ? undefined : bit("ledMaske", b)(S));
  const MQTT_NAMEN = [[1, L("Senden: Standort", "Send: position")], [2, L("Senden: Akku und Messwerte", "Send: battery and readings")], [4, L("Senden: Name", "Send: name")], [8, L("Senden: Nachrichten", "Send: messages")], [16, L("Senden: alles andere", "Send: everything else")], [32, L("Holen: Nachrichten", "Receive: messages")], [64, L("Holen: Standorte", "Receive: positions")], [128, L("Holen: über Funk weitergeben", "Receive: pass on by radio")], [256, L("Holen: Uhrzeit", "Receive: time")]];
  const POS_NAMEN = [[1, L("Höhe", "Altitude")], [2, L("Höhe über Meer (MSL)", "Altitude above sea level (MSL)")], [4, L("Geoid-Abstand", "Geoidal separation")], [8, L("Genauigkeit (DOP)", "Precision (DOP)")], [16, L("Genauigkeit getrennt (HDOP/VDOP)", "Separate precision (HDOP/VDOP)")], [32, L("Satelliten", "Satellites")], [64, L("Laufende Nummer", "Sequence number")], [128, L("Uhrzeit", "Timestamp")], [256, L("Richtung", "Heading")], [512, L("Geschwindigkeit", "Speed")]];

  katalog = [
    { id: "live", titel: L("Live-Standort", "Live position"), ic: "fa-tower-broadcast", hinweis: L("Der Name auf der Karte bleibt bei jedem Gerät, wie er ist.", "The name on the map stays as it is on each device."), gruppen: [{ felder: [
      schalter("liveAn", L("Live-Standort senden", "Send live position"), k("liveAn")),
      text("liveUrl", L("Webhook-Adresse", "Webhook address"), k("liveUrl"), 159, adresse(159)),
      wahl("liveTakt", L("Senden alle", "Send every"), k("liveTakt"), zeiten()),
    ] }] },
    { id: "funk", titel: L("Funk (LoRa)", "Radio (LoRa)"), ic: "fa-tower-cell", hinweis: L("Geräte hören sich nur, wenn Funkmodus, Region und Voreinstellung gleich sind. Geräte starten dabei neu.", "Devices only hear each other if mode, region and preset match. Devices restart."), gruppen: [
      { felder: [wahl("modus", L("Funkmodus", "Radio mode"), k("modus"), [["kira", L("Kira-Funk", "Kira radio")], ["meshtastic", "Meshtastic"]])] },
      { titel: "LoRa", felder: cfg("lora") },
    ] },
    { id: "kanaele", titel: L("Kanäle", "Channels"), ic: "fa-comments", hinweis: L("Name und Schlüssel müssen auf allen Geräten gleich sein, sonst können sie sich nicht lesen.", "Name and key must match on all devices, otherwise they cannot read each other."), gruppen: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ kanal: i, titel: i ? `${L("Kanal", "Channel")} ${i}` : L("Kanal 0 (Hauptkanal)", "Channel 0 (primary)"), felder: [
      ...(i ? [schalter(`ch.${i}.an`, L("Kanal nutzen", "Use channel"), kanal(i, "an"))] : []),
      text(`ch.${i}.name`, L("Name", "Name"), kanal(i, "name"), 11),
      text(`ch.${i}.psk`, L("Schlüssel (PSK, Base64)", "Key (PSK, Base64)"), kanal(i, "psk"), 60, { geheim: true, sauber: (v) => v.trim(), fehler: pskFehler }),
      schalter(`ch.${i}.uplinkEnabled`, L("Senden zu MQTT", "Send to MQTT"), kanal(i, "uplinkEnabled")),
      schalter(`ch.${i}.downlinkEnabled`, L("Empfangen von MQTT", "Receive from MQTT"), kanal(i, "downlinkEnabled")),
      zahl(`ch.${i}.genau`, L("Positionsgenauigkeit (0 = nicht senden, 32 = genau)", "Position precision (0 = off, 32 = exact)"), kanal(i, "genau"), 0, 32),
    ] })) },
    { id: "sos", titel: "SOS", ic: "fa-bell", gruppen: [{ felder: [
      text("sosText", L("Text", "Text"), k("sosText"), 40, { ...ohneStrich, pflicht: true }),
      zahl("sosWarte", L("Countdown (s)", "Countdown (s)"), k("sosWarte"), 0, 30),
      zahl("sosWieder", L("Wiederholen alle (s)", "Repeat every (s)"), k("sosWieder"), 30, 3600),
      zahl("sosKanal", L("Kanal", "Channel"), k("sosKanal"), 0, 7),
      wahl("sosArt", L("SOS geht an", "SOS goes to"), k("sosArt"), [[0, L("aktuelles Funknetz", "current radio network")], [2, L("eigene Einstellungen", "own settings")]]),
      schalter("sosMesh", L("Eigene Einstellungen: auch über Funk", "Own settings: also by radio"), k("sosMesh")),
      ...[1, 2, 3].map((i) => text(`sosUrl${i}`, `${L("Eigene Einstellungen: Webhook", "Own settings: webhook")} ${i}`, k(`sosUrl${i}`), 159, adresse(159))),
    ] }] },
    { id: "antworten", titel: L("Schnellantworten", "Quick replies"), ic: "fa-reply", gruppen: [{ felder: [
      { id: "antworten", titel: L("Eine Nachricht pro Zeile", "One message per line"), art: "zeilen", lesen: k("antworten"), sauber: (v) => v.split("\n").map((s) => s.replace(/[;|]/g, ",").trim()).filter(Boolean).join(";"), fehler: (v) => (!v ? L("Bitte mindestens eine Antwort eingeben.", "Please enter at least one reply.") : bytes(v) > 169 ? L("Zusammen höchstens 169 Zeichen.", "At most 169 characters in total.") : ""), kann: (S, v) => S.typ !== "sx" || (v.split(";").length <= 10 && v.split(";").every((x) => bytes(x) <= 24)), grund: L("höchstens 10 Antworten mit je 24 Zeichen", "at most 10 replies of 24 characters") },
    ] }] },
    { id: "mqtt", titel: "MQTT", ic: "fa-cloud-arrow-up", hinweis: L("Welche Kanäle mitmachen, stellst du unter „Kanäle“ ein. Leere Adresse = öffentlicher Server, dort können Fremde mitlesen.", "Choose the participating channels under “Channels”. Empty address = public server, strangers can read along."), gruppen: [
      { titel: "Server", felder: [
        schalter("m.mqtt.enabled", L("MQTT einschalten", "Turn on MQTT"), mqtt("enabled")),
        text("m.mqtt.address", L("Adresse", "Address"), mqtt("address"), 63, { sauber: (v) => v.trim(), fehler: (v) => (/:\/\/|\s/.test(v) ? L("Bitte ohne „https://“ und ohne Leerzeichen, z. B. mqtt.example.com:8883", "Please without “https://” and spaces, e.g. mqtt.example.com:8883") : "") }),
        text("m.mqtt.username", L("Benutzer", "User"), mqtt("username"), 63, { sauber: (v) => v.trim() }),
        blind(text("m.mqtt.password", L("Passwort", "Password"), mqtt("password"), 31)),
        schalter("m.mqtt.tlsEnabled", L("Verschlüsselte Verbindung (TLS)", "Encrypted connection (TLS)"), mqtt("tlsEnabled")),
        schalter("m.mqtt.encryptionEnabled", L("Nachrichten verschlüsselt lassen", "Keep messages encrypted"), mqtt("encryptionEnabled")),
        text("m.mqtt.root", L("Topic-Wurzel", "Topic root"), mqtt("root"), 31, { sauber: (v) => v.trim() }),
      ] },
      { titel: L("Was übertragen wird", "What is transferred"), felder: MQTT_NAMEN.map(([b, n]) => schalter(`mqttBit.${b}`, n, bit("mqttMaske", b))) },
    ] },
    { id: "wlan", titel: L("WLAN", "Wi-Fi"), ic: "fa-wifi", hinweis: L("Schaltest du WLAN an, geht am Gerät Bluetooth aus. Schaltest du es aus, sind Geräte im WLAN danach nur noch per Bluetooth oder USB erreichbar.", "Turning Wi-Fi on turns Bluetooth off on the device. Turning it off leaves only Bluetooth or USB."), gruppen: [
      { felder: [...cfg("network"), schalter("wlanOrt", L("Standort über WLAN, wenn GPS fehlt", "Position via Wi-Fi without GPS"), k("wlanOrt"))] },
      { titel: L("Weiteres WLAN merken", "Remember another Wi-Fi"), felder: [
        blind(text("wlanNeu", L("WLAN-Name (SSID)", "Wi-Fi name (SSID)"), k("wlanListe"), 32, { ...ohneStrich, offen: true })),
        blind(text("wlanNeuPw", L("WLAN-Passwort", "Wi-Fi password"), k("wlanListe"), 63, { fehler: (v) => (v && bytes(v) < 8 ? L("Mindestens 8 Zeichen.", "At least 8 characters.") : "") })),
      ] },
    ] },
    { id: "bluetooth", titel: "Bluetooth", ic: "fa-bluetooth-b", hinweis: L("Schaltest du Bluetooth aus, sind Geräte ohne WLAN danach nur noch per USB erreichbar. Der feste PIN gilt nur im Modus „Fester PIN“.", "Turning Bluetooth off leaves only USB for devices without Wi-Fi. The fixed PIN only applies in fixed PIN mode."), gruppen: [{ felder: cfg("bluetooth").map((f) => (f.id === "c.bluetooth.enabled" ? { ...f, titel: L("Bluetooth an", "Bluetooth on") } : f.id === "c.bluetooth.fixedPin" ? { ...f, fehler: (v) => (v < 100000 || v > 999999 ? L("Der PIN hat 6 Ziffern.", "The PIN has 6 digits.") : "") } : f)) }] },
    { id: "position", titel: L("Position und Karte", "Position and map"), ic: "fa-location-dot", hinweis: L("Die feste Position bleibt bei jedem Gerät, wie sie ist.", "The fixed position stays as it is on each device."), gruppen: [
      { titel: L("Position", "Position"), felder: cfg("position") },
      { titel: L("Mit der Position mitsenden", "Send along with the position"), felder: POS_NAMEN.map(([b, n]) => schalter(`posBit.${b}`, n, (S) => (S.c.position ? !!(S.c.position.positionFlags & b) : undefined))) },
      { titel: L("Karte am Gerät", "Map on the device"), felder: [
        wahl("karteFolgt", L("Karte folgt deiner Position", "Map follows your position"), k("karteFolgt"), [[0, L("immer", "always")], [1, L("erst am Rand", "at the edge")], [2, L("nie", "never")]]),
        zahl("ankunft", L("Ziel erreicht ab (m)", "Destination reached within (m)"), k("ankunft"), 5, 500),
      ] },
    ] },
    { id: "anzeige", titel: L("Anzeige und Sprache", "Display and language"), ic: "fa-display", gruppen: [{ felder: [
      wahl("sprache", L("Sprache am Gerät", "Language on the device"), k("sprache"), [["de", "Deutsch"], ["en", "English"]]),
      wahl("licht", L("Licht oder Anzeige aus nach", "Light or display off after"), licht, [[0, L("Automatik", "Automatic")], [15, "15 s"], [30, "30 s"], [60, "1 min"], [120, "2 min"], [300, "5 min"], [600, "10 min"], [NIE, L("nie", "never")]], { kann: (S, v) => (S.typ === "sx" ? v !== 0 : zurueck(LICHT[S.typ], v) !== undefined && (S.typ !== "gat" || ![120, 600].includes(v) || ab(S, "0.9.22"))), grund: L("kennt diese Zeit nicht", "does not know this time") }),
      ...cfg("display"),
    ] }] },
    { id: "led", titel: L("LEDs und Töne", "LEDs and sounds"), ic: "fa-lightbulb", gruppen: [
      { felder: [schalter("toene", L("Töne", "Sounds"), (S) => (S.typ === "m5" ? (S.c.device ? S.c.device.buzzerMode !== 1 : undefined) : S.k.toene)), schalter("ledAn", L("Blaue LED", "Blue LED"), k("ledAn")), schalter("ledPuls", L("Lebenszeichen-LED (Herzschlag)", "Heartbeat LED"), k("ledPuls"))] },
      { titel: L("Blaue LED blinkt bei", "Blue LED blinks on"), felder: LED_NAMEN.map(([b, n]) => schalter(`ledBit.${b}`, n, led(b))) },
    ] },
    { id: "wecker", titel: L("Wecker", "Alarm"), ic: "fa-clock", hinweis: L("Gilt für den ersten Wecker. Weitere Wecker am M5 bleiben, wie sie sind.", "Applies to the first alarm. Other alarms on the M5 stay as they are."), gruppen: [{ felder: [
      schalter("weckerAn", L("Wecker an", "Alarm on"), (S) => (S.k.alarme === undefined ? undefined : alarm(S)[2] === "1")),
      { id: "weckerZeit", titel: L("Uhrzeit", "Time"), art: "zeit", lesen: (S) => (S.k.alarme === undefined ? undefined : (alarm(S)[0] || "0700").replace(/(..)(..)/, "$1:$2")), fehler: (v) => (/^\d\d:\d\d$/.test(v) ? "" : L("Bitte eine Uhrzeit eingeben.", "Please enter a time.")) },
      wahl("weckerTage", L("Tage", "Days"), (S) => (S.k.alarme === undefined ? undefined : +(alarm(S)[1] ?? 31)), [[31, L("Mo–Fr", "Mon–Fri")], [127, L("täglich", "daily")], [96, L("Sa+So", "Sat+Sun")], [0, L("einmalig", "once")]]),
    ] }] },
    { id: "energie", titel: L("Energie", "Power"), ic: "fa-battery-three-quarters", hinweis: L("„Maximal sparen“ und „Tour“ schalten Bluetooth und WLAN aus, danach geht es nur noch per USB. Ein Profil ändert auch GPS und Bluetooth, das Gerät startet eventuell neu.", "“Maximum saving” and “Tour” turn off Bluetooth and Wi-Fi, after that only USB works. A profile also changes GPS and Bluetooth, the device may restart."), gruppen: [{ felder: [
      wahl("profil", L("Energiesparprofil", "Power profile"), (S) => (PROFIL[S.typ] && S.k.profil !== undefined ? PROFIL[S.typ][S.k.profil] ?? "eigen" : undefined), [["auto", L("Automatik", "Automatic")], ["wandern", L("Wandern", "Hiking")], ["tour", "Tour"], ["basis", L("Basis", "Basic")], ["nachrichten", L("Nur Nachrichten", "Messages only")], ["sparen", L("Maximal sparen", "Maximum saving")], ["eigen", L("Eigene Einstellungen", "Own settings"), true]], { kann: (S, v) => zurueck(PROFIL[S.typ], v) !== undefined && (v !== "tour" || ab(S, "0.8.16")), grund: L("kennt dieses Profil nicht", "does not know this profile") }),
      wahl("gpsRuhe", L("Automatik: GPS in Ruhe", "Automatic: GPS at rest"), (S) => (S.typ === "m5" ? S.k.gpsRuhe : undefined), [[0, L("alle 2 min", "every 2 min")], [1, L("alle 5 min", "every 5 min")], [2, L("alle 15 min", "every 15 min")], [3, L("immer an", "always on")]]),
      wahl("akkuHinweis", L("Beim Laden „bitte abstecken“ zeigen", "Show “please unplug” while charging"), (S) => (S.typ === "gat" ? undefined : S.k.akkuHinweis), [[1, L("bei 80 %", "at 80 %")], [2, L("bei 90 %", "at 90 %")], [3, L("wenn der Akku voll ist", "when the battery is full")], [0, L("aus", "off")]]),
      schalter("akkuHinweisZeit", L("GAT: nach 4 Stunden am Strom „bitte abstecken“ zeigen", "GAT: show “please unplug” after 4 hours on power"), (S) => (S.typ === "gat" && S.k.akkuHinweis !== undefined ? !!S.k.akkuHinweis : undefined)),
      ...cfg("power"),
    ] }] },
    { id: "wetter", titel: L("Wetter (WeatherNow)", "Weather (WeatherNow)"), ic: "fa-cloud-sun", hinweis: L("Beim GAT holt dieses Programm das Wetter, deshalb gelten Server und Token dort nur in diesem Programm.", "For the GAT this program fetches the weather, so server and token only apply in this program there."), gruppen: [{ felder: [
      text("wxUrl", L("Server", "Server"), (S) => (S.typ === "gat" ? (wetterGat().server ?? "") : k("wxUrl")(S)), 99, { ...adresse(99), sauber: (v) => adresseErgaenzen(v.trim().replace(/\/+$/, "")) }),
      blind(text("wxToken", "API-Token", (S) => (S.typ === "gat" ? true : k("wxUrl")(S)), 71, { sauber: (v) => v.trim(), fehler: (v) => (/^[\w-]*$/.test(v) ? "" : L("Der Token ist ungültig.", "The token is invalid.")) })),
      schalter("wxAn", L("Wetter für ein GAT mitholen", "Fetch weather for a GAT"), k("wxAn")),
    ] }] },
    { id: "geraet", titel: L("Gerät", "Device"), ic: "fa-microchip", hinweis: L("Name und Kurzname bleiben bei jedem Gerät, wie sie sind.", "Name and short name stay as they are on each device."), gruppen: [{ felder: cfg("device") }] },
    { id: "telemetrie", titel: L("Module", "Modules"), ic: "fa-puzzle-piece", gruppen: [
      { titel: L("Telemetrie", "Telemetry"), felder: [...mod("telemetry"), schalter("telemetrieNetz", L("Geräte-Telemetrie ins Netz senden", "Send device telemetry to the mesh"), (S) => (S.m.telemetry ? telemetrieNetz(S.m.telemetry) : undefined))] },
      { titel: L("Nachbar-Info", "Neighbor info"), felder: mod("neighborInfo") },
      { titel: L("Externe Hinweise", "External notification"), felder: mod("externalNotification") },
    ] },
    { id: "sicherheit", titel: L("Sicherheit", "Security"), ic: "fa-shield-halved", hinweis: L("Die Schlüssel bleiben bei jedem Gerät, wie sie sind.", "The keys stay as they are on each device."), gruppen: [{ felder: cfg("security") }] },
  ];
  const KURZ = { live: ["liveAn"], funk: ["c.lora.region", "c.lora.modemPreset"], sos: ["sosText"], antworten: ["antworten"], mqtt: ["m.mqtt.enabled"], wlan: ["c.network.wifiEnabled"], bluetooth: ["c.bluetooth.enabled"], anzeige: ["sprache"], led: ["ledAn"], wecker: ["weckerAn"], energie: ["profil"], wetter: ["wxUrl"], geraet: ["c.device.role"] };
  for (const s of katalog) s.kurz = KURZ[s.id] ?? [];
  for (const s of katalog) for (const g of s.gruppen) for (const f of g.felder) f.seite = s.id;
  return katalog;
}
export const alleFelder = (P) => seiten(P).flatMap((s) => s.gruppen.flatMap((g) => g.felder));

function pskFehler(v) {
  try {
    if ([0, 1, 16, 32].includes(unb64(v).length)) return "";
  } catch {}
  return L("Der Schlüssel ist ungültig (Base64, 16 oder 32 Byte).", "The key is invalid (Base64, 16 or 32 bytes).");
}
// Feld 14 kennt @meshtastic/core noch nicht, es steht als „unbekanntes Feld“ in der Nachricht
const telemetrieNetz = (m) => !!m.$unknown?.some((u) => u.no === 14 && u.data[0]);

// Eingabe prüfen: "" = in Ordnung, sonst der Fehlertext
export function pruefen(f, v) {
  if (f.art === "zahl" && (!Number.isFinite(v) || v < f.min || v > f.hoch || (!f.komma && !Number.isInteger(v)))) return Number.isFinite(f.hoch) && f.hoch < 100000 ? `${f.min} – ${f.hoch}` : L("Bitte eine gültige Zahl eingeben.", "Please enter a valid number.");
  if (f.pflicht && !v) return L("Darf nicht leer sein.", "Must not be empty.");
  if (f.fehler) {
    const x = f.fehler(v);
    if (x) return x;
  }
  return f.max && bytes(v) > f.max ? L(`Höchstens ${f.max} Zeichen.`, `At most ${f.max} characters.`) : "";
}

// Wert so, wie ein Mensch ihn liest
export function wertText(f, v) {
  if (v === null || v === undefined) return "";
  if (f.geheim) return v ? L("gespeichert", "stored") : L("leer", "empty");
  if (f.art === "schalter") return v ? L("An", "On") : L("Aus", "Off");
  if (f.art === "wahl") return f.optionen.find(([x]) => x === v)?.[1] ?? String(v);
  if (f.art === "zeilen") return v.split(";").join(", ");
  return v === "" ? L("leer", "empty") : String(f.komma ? +v.toFixed(4) : v);
}

// Gerät, das gerade nicht da ist: Kann sein Modell das überhaupt? Entscheiden tut das Gerät selbst, sobald es verbunden ist
const OHNE = {
  sx: /^(akkuHinweisZeit|toene|wecker|profil|gpsRuhe|karteFolgt|ankunft|wx|ledBit\.(2|8|16)$)/,
  gat: /^(wlan|sosArt|sosMesh|sosUrl|ledPuls|gpsRuhe|wxAn|akkuHinweis$)/,
  m5: /^akkuHinweisZeit$/,
};
export function kannModell(P, f, typ) {
  if (OHNE[typ]?.test(f.id)) return false;
  const [ort, a] = f.id.split(".");
  if (!/^[cm]$/.test(ort) || a === "mqtt") return true;
  const Schema = ort === "c" ? P.Config.ConfigSchema : P.ModuleConfig.ModuleConfigSchema;
  return f.lesen({ typ, c: {}, m: {}, ch: [], k: {}, [ort]: { [a]: create(Schema.fields.find((x) => x.localName === a).message) } }) !== undefined;
}

// ---------- Schreiben ----------
// Was von werte (id → Wert) bei diesem Gerät ankommt: { gehen: {id: wert}, fehlt: [Feld], gleich: Anzahl }
export function passend(P, S, werte) {
  const erg = { gehen: {}, fehlt: [], gleich: 0 };
  for (const f of alleFelder(P)) {
    if (!(f.id in werte)) continue;
    const ist = f.lesen(S);
    if (ist === undefined || (f.kann && !f.kann(S, werte[f.id]))) erg.fehlt.push(f);
    else if (ist !== null && ist === werte[f.id]) erg.gleich++;
    else erg.gehen[f.id] = werte[f.id];
  }
  return erg;
}

const maske = (alt, w, name, bits) => bits.reduce((m, b) => (`${name}.${b}` in w ? (w[`${name}.${b}`] ? m | b : m & ~b) : m), alt);
const eins = (v) => (v ? 1 : 0);
// Befehle und Nachrichten für ein Gerät, nur mit den Werten aus passend().gehen
//   vorher/nachher: [{ cmd, bis, setzt }] ThinkKira-Befehle (nachher = löst einen Neustart aus), bis = Antwort, auf die gewartet wird
//   c/m: geänderte Abschnitte, ch: geänderte Kanäle, programm(): Angaben, die im Programm selbst liegen
export function plan(P, S, w) {
  const hat = (...ids) => ids.some((id) => id in w);
  const neu = (id, alt) => (id in w ? w[id] : alt);
  const vorher = [],
    nachher = [],
    c = {},
    m = {},
    ch = {};
  const bef = (cmd, bis, liste = vorher, setzt) => liste.push({ cmd, bis, setzt });
  const gat = S.typ === "gat";
  const kset = (key, v, feld, liste) => bef(`kset|${key}=${v}`, new RegExp(`^k\\|ok\\|${key}$`), liste, { [feld]: v });
  const x = S.k;

  if (hat("liveAn", "liveUrl", "liveTakt")) bef(`live|${eins(neu("liveAn", x.liveAn))}|${neu("liveTakt", x.liveTakt)}|${x.liveName}|${neu("liveUrl", x.liveUrl)}`, /^lv\|/);
  if (gat) {
    if (hat("sprache")) kset("lang", w.sprache, "sprache");
    if (hat("sosText")) kset("sostext", w.sosText, "sosText");
    if (hat("sosWarte")) kset("sosdelay", w.sosWarte, "sosWarte");
    if (hat("sosWieder")) kset("sosrepeat", w.sosWieder, "sosWieder");
    if (hat("sosKanal")) kset("soschan", w.sosKanal, "sosKanal");
    if (hat("antworten")) kset("replies", w.antworten, "antworten");
    if (hat("toene")) bef(`kset|beep=${eins(w.toene)}`, /^k\|ok\|beep$/, vorher, { toene: w.toene });
    if (hat("ledAn")) bef(`kset|leds=${eins(w.ledAn)}`, /^k\|ok\|leds$/, vorher, { ledAn: w.ledAn });
    if (hat("licht")) kset("lightoff", +zurueck(LICHT.gat, w.licht), "licht");
    const lm = maske(x.ledMaske, w, "ledBit", LED_BITS);
    if (lm !== x.ledMaske) kset("ledmask", lm, "ledMaske");
    if (hat("akkuHinweisZeit")) kset("battnote", eins(w.akkuHinweisZeit), "akkuHinweis");
    if (hat("weckerAn", "weckerZeit", "weckerTage")) {
      const [z, tage, an] = weckerNeu(S, w);
      bef(`kset|alarm=${an},${+z},${tage}`, /^k\|ok\|alarm$/, vorher, { alarme: `${z},${tage},${an}` });
    }
    if (hat("profil")) kset("profile", +zurueck(PROFIL.gat, w.profil), "profil", nachher);
    if (hat("modus")) kset("radio", w.modus, "modus", nachher);
  } else {
    if (hat("sprache")) bef(`lang|${w.sprache}`, /^lg\|/);
    if (hat("sosText", "sosWarte", "sosWieder", "sosKanal")) bef(`sos|${neu("sosWarte", x.sosWarte)}|${neu("sosWieder", x.sosWieder)}|${neu("sosKanal", x.sosKanal)}|${neu("sosText", x.sosText)}`, x.sosArt === undefined ? /^O\|/ : /^Ou\|3/);
    if (hat("sosArt", "sosMesh")) bef(`sosx|${neu("sosArt", x.sosArt)}|${eins(neu("sosMesh", x.sosMesh))}`, /^Ou\|3/);
    for (const i of [1, 2, 3]) if (hat(`sosUrl${i}`)) bef(`sosu|${i}|${w[`sosUrl${i}`]}`, /^Ou\|3/);
    const lm = maske(x.ledMaske, w, "ledBit", LED_BITS);
    if (hat("ledAn", "ledPuls") || lm !== x.ledMaske) bef(`led|${eins(neu("ledAn", x.ledAn))}|${lm}|${eins(neu("ledPuls", x.ledPuls))}`, /^LD\|/);
    if (hat("akkuHinweis")) bef(`battnote|${w.akkuHinweis}`, /^bn\|/);
    if (hat("wlanOrt")) bef(`wifiloc|${eins(w.wlanOrt)}`, /^WL\|/);
    if (w.wlanNeu) bef(`wifie|-1|0|${w.wlanNeu}|${w.wlanNeuPw ?? ""}`, /^Wm\|end/);
    if (S.typ === "m5") {
      if (hat("antworten")) bef(`ui|||${x.start}|${w.antworten}`, /^u\|[^|]*\|\d+\|/);
      if (hat("licht")) bef(`lightoff|${zurueck(LICHT.m5, w.licht)}`, /^lo\|/);
      if (hat("toene")) aendern(c, S.c, P.Config.ConfigSchema, "device").buzzerMode = w.toene ? 0 : 1;
      if (hat("weckerAn", "weckerZeit", "weckerTage")) {
        const [z, tage, an] = weckerNeu(S, w);
        const [erster, ...rest] = x.alarme.split(";").filter(Boolean);
        bef(`al|${[`${z},${tage},${an},${erster?.split(",").slice(3).join(",") ?? ""}`, ...rest].join(";")}`, /^A\|/);
      }
      if (hat("gpsRuhe")) bef(`gpsrest|${w.gpsRuhe}`, /^E\|/);
      if (hat("wxUrl", "wxToken", "wxAn")) bef(`wx|${eins(neu("wxAn", x.wxAn))}|${neu("wxUrl", x.wxUrl)}|${w.wxToken ?? ""}`, /^wx\|/);
      if (hat("profil")) bef(`prof|${zurueck(PROFIL.m5, w.profil)}`, /^E\|/, nachher);
    } else {
      if (hat("antworten")) bef(`kset|design=D|${x.design.join("|")}|${w.antworten}`, /^k\|end/);
      if (hat("licht")) aendern(c, S.c, P.Config.ConfigSchema, "display").screenOnSecs = w.licht === NIE ? SX_NIE : w.licht;
    }
    if (hat("modus")) bef(`mode|${w.modus}`, /^m\|/, nachher);
  }
  if (hat("karteFolgt")) bef(`mapfollow|${w.karteFolgt}`, /^p\|end/);
  if (hat("ankunft")) bef(`arrive|${w.ankunft}`, /^p\|end/);
  const mm = maske(x.mqttMaske, w, "mqttBit", MQTT_BITS);
  if (mm !== x.mqttMaske) bef(`mqtt|${mm}`, /^mq\|/);

  for (const [id, v] of Object.entries(w)) {
    const [ort, a, n] = id.split(".");
    if (ort === "c") aendern(c, S.c, P.Config.ConfigSchema, a)[n] = v;
    else if (ort === "m") aendern(m, S.m, P.ModuleConfig.ModuleConfigSchema, a)[n] = v;
    else if (ort === "ch") kanalAendern(P, ch, S, +a, n, v);
  }
  if (POS_BITS.some((b) => `posBit.${b}` in w)) {
    const p = aendern(c, S.c, P.Config.ConfigSchema, "position");
    p.positionFlags = maske(p.positionFlags, w, "posBit", POS_BITS);
  }
  if ("telemetrieNetz" in w) {
    const t = aendern(m, S.m, P.ModuleConfig.ModuleConfigSchema, "telemetry");
    t.$unknown = [...(t.$unknown ?? []).filter((u) => u.no !== 14), { no: 14, wireType: 0, data: new Uint8Array([eins(w.telemetrieNetz)]) }];
  }
  // MQTT wie im Konfigurator: Das GAT geht über Programm oder App, und wer etwas holt, darf MQTT-Pakete nicht ignorieren
  if (m.mqtt) {
    m.mqtt.proxyToClientEnabled = gat;
    if (m.mqtt.enabled && mm & (32 | 64 | 128) && (c.lora ?? S.c.lora)?.ignoreMqtt && !("c.lora.ignoreMqtt" in w)) aendern(c, S.c, P.Config.ConfigSchema, "lora").ignoreMqtt = false;
  }
  const programm = gat && hat("wxUrl", "wxToken") ? () => localStorage.setItem(WETTER_GAT, JSON.stringify({ ...wetterGat(), ...("wxUrl" in w ? { server: w.wxUrl } : {}), ...(w.wxToken ? { token: w.wxToken } : {}), zeit: Date.now() })) : null;
  return { vorher, nachher, c, m, ch: Object.values(ch), programm };
}
function weckerNeu(S, w) {
  const [z = "0700", tage = "31", an = "0"] = alarm(S).filter((x) => x !== "");
  return ["weckerZeit" in w ? w.weckerZeit.replace(":", "") : z, "weckerTage" in w ? w.weckerTage : tage, "weckerAn" in w ? eins(w.weckerAn) : an];
}
function aendern(neu, alt, Schema, a) {
  return (neu[a] ??= clone(Schema.fields.find((f) => f.localName === a).message, alt[a]));
}
function kanalAendern(P, neu, S, i, n, v) {
  const C = P.Channel;
  const x = (neu[i] ??= S.ch[i] ? clone(C.ChannelSchema, S.ch[i]) : create(C.ChannelSchema, { index: i }));
  x.settings ??= create(C.ChannelSettingsSchema);
  if (n === "an") x.role = v ? C.Channel_Role.SECONDARY : C.Channel_Role.DISABLED;
  else if (n === "psk") x.settings.psk = unb64(v);
  else if (n === "genau") (x.settings.moduleSettings ??= create(C.ModuleSettingsSchema)).positionPrecision = v;
  else x.settings[n] = v;
}

// Einzelne Eingaben, die zusammengehören
export function zusammen(werte) {
  if (werte.wlanNeuPw && !werte.wlanNeu) return L("Bitte auch den Namen des weiteren WLANs eintragen.", "Please also enter the name of the other Wi-Fi.");
  return "";
}

// ---------- Antworten der Geräte lesen ----------
export function antwort(S, zeile) {
  const [art, ...f] = zeile.split("|");
  const x = S.k;
  if (art === "m") (x.modus = f[0]), (S.version = f[1] || S.version);
  else if (art === "O") Object.assign(x, { sosWarte: +f[0], sosWieder: +f[1], sosKanal: +f[2], sosText: f.slice(3).join("|") });
  else if (art === "Ox") Object.assign(x, { sosArt: +f[0], sosMesh: f[1] !== "0" });
  else if (art === "Ou") x[`sosUrl${f[0]}`] = f.slice(1).join("|");
  else if (art === "A") x.alarme = f.join("|");
  else if (art === "E" && S.typ === "m5") (x.profil = +f[0]), f[3] !== undefined && (x.gpsRuhe = +f[3]);
  else if (art === "lv") Object.assign(x, { liveAn: f[0] === "1", liveTakt: +f[1], liveName: f[3] ?? "", liveUrl: f.slice(4).join("|") });
  else if (art === "LD") {
    Object.assign(x, { ledAn: f[0] === "1", ledMaske: +f[1], ledPuls: f[2] === "1" });
    if (S.c.device) S.c.device.ledHeartbeatDisabled = !x.ledPuls; // sonst setzt der Abschnitt „Gerät“ es zurück
  } else if (art === "WL") x.wlanOrt = f[0] === "1";
  else if (art === "Wm") x.wlanListe = true;
  else if (art === "mq") x.mqttMaske = +f[0];
  else if (art === "lg") x.sprache = f[0];
  else if (art === "wx") Object.assign(x, { wxAn: f[0] === "1", wxUrl: f[1] ?? "" });
  else if (art === "lo") x.licht = +f[0];
  else if (art === "bn") x.akkuHinweis = +f[0];
  else if (art === "u" && /^\d+$/.test(f[1]) && f.length >= 6) (x.start = f[2]), (x.antworten = f[3]);
  else if (art === "p" && f[0] === "end") (x.ankunft = +f[2]), f[4] !== undefined && (x.karteFolgt = +f[4]);
  else if (art === "k" && zeile.includes("=")) kWert(S, zeile.slice(2, zeile.indexOf("=")), zeile.slice(zeile.indexOf("=") + 1));
}
function kWert(S, key, v) {
  const x = S.k;
  if (S.typ === "sx") {
    const i = ["order", "pages", "start", "bar"].indexOf(key);
    if (i >= 0) (x.design ??= [])[i] = v;
    else if (key === "replies") x.antworten = v;
    return;
  }
  const name = { radio: "modus", lang: "sprache", sostext: "sosText", replies: "antworten" }[key];
  const nr = { lightoff: "licht", profile: "profil", mapfollow: "karteFolgt", arrive: "ankunft", sosdelay: "sosWarte", sosrepeat: "sosWieder", soschan: "sosKanal", ledmask: "ledMaske", battnote: "akkuHinweis" }[key];
  if (name) x[name] = v;
  else if (nr) x[nr] = +v;
  else if (key === "beep") x.toene = v === "1";
  else if (key === "leds") x.ledAn = v === "1";
  else if (key === "alarm") {
    const [an, hm, tage] = v.split(",");
    x.alarme = `${String(hm).padStart(4, "0")},${tage},${an}`;
  }
}
// Fragen je Modell: [Befehl, letzte Zeile der Antwort]
export const FRAGEN = {
  m5: [["get", /^E\|/], ["ui", /^u\|[^|]*\|\d+\|/], ["live", /^lv\|/], ["mqtt", /^mq\|/], ["led", /^LD\|/], ["wifiloc", /^WL\|/], ["lang", /^lg\|/], ["wx", /^wx\|/], ["wpl", /^p\|end/], ["wifil", /^Wm\|end/], ["lightoff", /^lo\|/], ["battnote", /^bn\|/, "0.9.21"]],
  sx: [["get", /^E\|/], ["kget", /^k\|end/], ["live", /^lv\|/], ["mqtt", /^mq\|/], ["led", /^LD\|/], ["wifiloc", /^WL\|/], ["lang", /^lg\|/], ["wifil", /^Wm\|end/], ["battnote", /^bn\|/, "0.8.19"]],
  gat: [["get", /^m\|/], ["kget", /^k\|end/], ["live", /^lv\|/], ["mqtt", /^mq\|/]],
};
