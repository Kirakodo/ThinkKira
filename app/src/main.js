import "bootstrap/dist/css/bootstrap.min.css";
import "@fortawesome/fontawesome-free/css/all.min.css";
import "./style.css";
import "./animation.css";
import { GERAETE, geraet } from "./geraete.js";
import { proxyEinrichten } from "./quelle.js";
import { plattformName, kann, istPC, istJarvis } from "./plattform.js";
import { waehlerEinrichten } from "./waehler.js";
import { zeigen, alleVerstecken, ungespeichert, beiUngespeichert, setzeUngespeichert } from "./werkzeuge.js";
import { netzSuchen, sucheMoeglich, wlanHost } from "./netz.js";
import { brueckeAnsehen, brueckenAnsehen, brueckeName, brueckeHost, koppeln, jarvisSuchen, jarvisAdresse, jarvisGeraet } from "./bruecke.js";
import { weiterleitenEinrichten, kannWeiterleiten, einstellung as liveEinstellung, stand as liveStand } from "./weiterleiten.js";
import { mqttEinrichten, mqttStand } from "./mqtt.js";
import { liveDialog, liveKasten } from "./livedialog.js";
import { fernMoeglich, fernAn, fernGrund, fernLaden } from "./unterwegs.js";
import { unterwegsDialog } from "./unterwegsdialog.js";
import { rechtDialog, RECHT } from "./rechtdialog.js";
import { verbinden, trennen, status, gemerkt, vergessen, beiAenderung, hostEinrichten, aktivSetzen, usbVerbinden, usbNeue, altEintrag, geraeteStand, keyVon, anBruecke, fernStand, wechselPruefer, bleName } from "./verbindung.js";
import { bleBrueckeEinrichten } from "./ble-bruecke.js";
import { firmwareSeite, firmwareVerlassen, fortschritt, laufend, laufende, beiVorgang, kurzStand, versionen, versionenBeobachten } from "./firmware.js";
import { konsoleZeigen, konsoleVerstecken, konsoleEinrichten } from "./konsole.js";
import { alleEinrichten, alleGeraete, alleMoeglich, alleSeiteVerstecken, alleZeigen } from "./alle.js";
import { ortungSeite, ortungVerstecken } from "./ortung.js";
import { appUpdateEinrichten, appUpdateSuchen, appUpdateMoeglich } from "./appupdate.js";
import { animEinrichten, animStufe, animSetzen, einblenden, takt, seit } from "./animation.js";
import { t, sprache, spracheSetzen } from "./sprache.js";

const $ = (s) => document.querySelector(s);
const MENUE = [
  { art: "start", icon: "fa-house" },
  { art: "karte", icon: "fa-map-location-dot" },
  { art: "config", icon: "fa-sliders", text: "menueGeraet" },
  { art: "designer", icon: "fa-pen-ruler" },
  { art: "loader", icon: "fa-microchip", text: "firmware" },
];
let gewaehlt = geraet(localStorage.getItem("tk-geraet")) || GERAETE[0];
let seite = "start";
let alleAn = false; // Einstellungen: „Alle Geräte“ statt eines einzelnen

function el(tag, attr = {}, ...kinder) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attr)) {
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...kinder.flat().filter((k) => k != null && k !== false));
  return e;
}
const icon = (n) => el("i", { class: `${/fa-(bluetooth|usb)/.test(n) ? "fa-brands" : "fa-solid"} ${n}`, "aria-hidden": "true" });

function menue() {
  const nav = $("#tk-menue");
  // Einmal bauen, danach nur umschalten: so gleitet die blaue Marke zum neuen Punkt
  if (!nav.children.length) {
    nav.append(
      el("span", { class: "tk-m-marke" }),
      ...MENUE.map((m) =>
        el(
          "button",
          { type: "button", "data-art": m.art, onclick: () => oeffne(m.art === "karte" ? localStorage.getItem("tk-karte-teil") || "ortung" : m.art) },
          icon(m.icon),
          el("span", {}, t(m.text || m.art)),
        ),
      ),
    );
    new ResizeObserver(menueMarke).observe(nav);
  }
  for (const b of nav.querySelectorAll("button")) {
    // Karte und Ortung sind ein Menüpunkt (Sven 22.12.): oben umschalten, Menü merkt den letzten Teil
    // Ebenso Einstellungen und Konsole unter „Gerät“ (Sven 24.12.), das Menü öffnet immer die Einstellungen
    const an = b.dataset.art === seite || (b.dataset.art === "karte" && seite === "ortung") || (b.dataset.art === "config" && seite === "konsole");
    b.classList.toggle("aktiv", an);
    if (an) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  }
  menueMarke();
}
function menueMarke() {
  const b = $("#tk-menue .aktiv"),
    m = $(".tk-m-marke");
  if (b && m) Object.assign(m.style, { width: `${b.offsetWidth}px`, height: `${b.offsetHeight}px`, transform: `translate(${b.offsetLeft}px, ${b.offsetTop}px)` });
}

// Umschalter oben auf der Seite Karte: Orten · Karten & Routen
function karteUmschalter() {
  const teil = (art, ic, txt) =>
    el("button", { type: "button", role: "tab", class: seite === art ? "an" : "", "aria-selected": String(seite === art), onclick: () => seite !== art && (localStorage.setItem("tk-karte-teil", art), oeffne(art)) }, icon(ic), el("span", {}, t(txt)));
  return el("div", { class: "tk-seg tk-k-seg", role: "tablist", "aria-label": t("karte") }, teil("ortung", "fa-location-crosshairs", "kOrten"), teil("karte", "fa-route", "kKarten"));
}

// Umschalter oben auf der Seite Gerät: Einstellungen · Konsole
function geraetUmschalter() {
  const teil = (art, ic, txt) => el("button", { type: "button", role: "tab", class: seite === art ? "an" : "", "aria-selected": String(seite === art), onclick: () => seite !== art && oeffne(art) }, icon(ic), el("span", {}, t(txt)));
  return el("div", { class: "tk-seg tk-k-seg", role: "tablist", "aria-label": t("menueGeraet") }, teil("config", "fa-sliders", "einstellungen"), teil("konsole", "fa-terminal", "konsole"));
}

function geraetKarte(g) {
  const v = versionen[g.id];
  return el(
    "button",
    { type: "button", class: `tk-geraet${g.id === gewaehlt.id ? " aktiv" : ""}`, "aria-pressed": g.id === gewaehlt.id ? "true" : "false", onclick: () => waehle(g) },
    el("span", { class: "tk-chip" }, g.chip),
    el("span", { class: "tk-kurz" }, g.kurz),
    el("span", { class: "tk-board" }, g.board),
    el("span", { class: "tk-fw" }, `${t("neueste")}: `, el("b", {}, v ?? t("laedt"))),
  );
}

// Geräteliste unter Start (Sven 22.12., Entwurf B + Umschalter als Filter): eine Liste für WLAN, Bluetooth und USB.
// Suche: WLAN (mDNS) und Bluetooth (Android: Scan, PC: nur nach Klick, Chromium verlangt ihn) gleichzeitig.
const MS_DIENST = "6ba1b218-15a8-461f-9fa8-5dcae273eafd";
const suche = { laeuft: false, wlan: [], ble: [], usb: [], bruecken: [], fehler: "", einmal: false };
let verbFehler = "";
let laeuftId = null;
// Bewegung: Zeitpunkte merken, damit sie beim Neuaufbau der Seite weiterläuft statt neu zu beginnen
let seiteSeit = 0; // letzter Seitenwechsel
let zeileSeit = null; // Gerät in der Liste -> seit wann (0 = war beim Start schon da)
let verbSeit = new Map(); // verbundenes Gerät -> seit wann
const FRISCH = 1900;
const istFrisch = (id) => Date.now() - (verbSeit.get(id) ?? 0) < FRISCH;

// Logo im Kopf: dreht schnell beim Suchen und Verbinden, leuchtet kurz, wenn ein Gerät dazukommt
function funkZeigen() {
  const neu = new Map();
  let dazu = false;
  for (const x of status().liste)
    if (x.verbunden) {
      if (!verbSeit.has(x.id)) dazu = true;
      neu.set(x.id, verbSeit.get(x.id) ?? Date.now());
    }
  verbSeit = neu;
  if (dazu) setTimeout(() => (funkZeigen(), kopfStatus()), FRISCH + 50);
  const blitz = [...neu.values()].some((z) => Date.now() - z < 900);
  document.body.dataset.funk = blitz ? "blitz" : suche.laeuft || laeuftId ? "sucht" : "";
}
let filter = localStorage.getItem("tk-verb-filter") || "alle";

async function verbindeMit(art, ziel, geraetId, id = null) {
  verbFehler = "";
  laeuftId = id;
  funkZeigen();
  if (seite === "start") startSeite();
  try {
    await (art === "serial" && !ziel.fenster ? usbVerbinden(ziel.nur, ziel.port) : verbinden(art, ziel, geraetId));
    const g = geraet(status().geraet);
    if (g && g !== gewaehlt) typSetzen(g);
  } catch (e) {
    if (e?.koppeln) koppelnDialog({ id: e.koppeln, name: brueckeName(e.koppeln), host: brueckeHost(e.koppeln) }); // in Jarvis entfernt
    const m = String(e?.message || e);
    if (!/cancel|abgebrochen|No port selected|User cancelled|NotFoundError/i.test(m + e?.name)) verbFehler = /already open|Failed to open/i.test(m) ? t("gUsbBelegt") : m;
  }
  laeuftId = null;
  suche.usb = suche.usb.filter((x) => x.port !== ziel.port);
  usbNachsehen();
  funkZeigen();
  if (seite === "start") startSeite();
}

async function bleSuchen(dauer, ausKlick) {
  if (window.thinkkira?.bleSuche) {
    if (!ausKlick || !navigator.bluetooth) return [];
    const p = window.thinkkira.bleSuche(dauer);
    navigator.bluetooth.requestDevice({ filters: [{ services: [MS_DIENST] }] }).catch(() => {});
    return p;
  }
  if (navigator.bluetooth?.tkSuche) return navigator.bluetooth.tkSuche(dauer);
  return [];
}

// Per USB angesteckte neue Geräte stehen sofort in der Liste, auch unter „Alle“ und ohne Suche
const usbNummer = new WeakMap(); // Anschluss -> Nummer für die Zeile
let usbZahl = 0;
async function usbNachsehen() {
  if (!kann().usb || seite !== "start") return;
  const neu = await usbNeue().catch(() => []);
  for (const x of neu) if (!usbNummer.has(x.port)) usbNummer.set(x.port, ++usbZahl);
  const kennung = (l) => l.map((x) => usbNummer.get(x.port)).join();
  if (laeuftId || kennung(neu) === kennung(suche.usb)) return;
  suche.usb = neu;
  if (seite === "start") startSeite();
}

async function wlanGefunden({ geraete, bruecken }) {
  suche.wlan = geraete;
  if (seite === "start") startSeite();
  suche.bruecken = await brueckenAnsehen(bruecken);
  suche.daheim = geraete.length || suche.bruecken.length ? Date.now() : 0;
  if (bruecken.length && seite === "start") startSeite(); // nicht auf die Bluetooth-Suche warten
}

// In Jarvis: Geräteliste von Jarvis zeigen, auf Klick lässt Jarvis zusätzlich im Heimnetz suchen. Jedes Gerät wird einmal von
// selbst verbunden; wer es danach trennt oder vergisst, bekommt es nicht wieder aufgedrängt.
const KEY_JARVIS = "tk-jarvis-gesehen";
async function jarvisHolen(ausKlick) {
  await wlanGefunden({ geraete: [], bruecken: ["jarvis"] });
  if (ausKlick) {
    const b = await jarvisSuchen();
    suche.bruecken = [b];
    if (b.hinweis) suche.fehler = b.hinweis;
  }
  const gesehen = new Set(JSON.parse(localStorage.getItem(KEY_JARVIS) || "[]"));
  const neu = suche.bruecken.flatMap((b) => b.geraete).filter((g) => g.online && !gesehen.has(g.id));
  localStorage.setItem(KEY_JARVIS, JSON.stringify([...gesehen, ...neu.map((g) => g.id)]));
  for (const g of neu) verbinden("bruecke", { bruecke: "jarvis", chip: g.id }, g.modell, { hintergrund: true }).catch(() => {});
}

async function suchen(ausKlick = false) {
  if (suche.laeuft) return;
  Object.assign(suche, { laeuft: true, fehler: "", einmal: true, klick: ausKlick });
  if (seite === "start") startSeite();
  funkZeigen();
  const [w, b] = await Promise.allSettled([istJarvis() ? jarvisHolen(ausKlick) : sucheMoeglich() ? netzSuchen(4000).then(wlanGefunden) : Promise.resolve([]), kann().bluetooth ? bleSuchen(5000, ausKlick) : Promise.resolve(suche.ble)]);
  if (w.status !== "fulfilled") suche.fehler = String(w.reason?.message || w.reason);
  if (b.status === "fulfilled" && (b.value.length || ausKlick || !istPC())) suche.ble = b.value;
  suche.laeuft = false;
  funkZeigen();
  if (seite === "start") startSeite();
}

const ART_ICON = { wlan: "fa-wifi", ble: "fa-bluetooth-b", serial: "fa-usb", bruecke: "fa-server", fern: "fa-house-signal" };
const ART_TEXT = { wlan: "wlan", ble: "bluetooth", serial: "usb", bruecke: "bruecke", fern: "fern" };
const kurzName = (id) => (geraet(id)?.name || "").replace(/^ThinkKira\s*/i, "");

// Unterwegs? Nicht, wenn die Suche eben noch etwas im selben Netz gefunden hat (z. B. eine Pi-Brücke, die noch nicht gekoppelt ist)
const unterwegs = () => fernStand().unterwegs && Date.now() - (suche.daheim || 0) > 60000;

// Alle bekannten Geräte zusammen: verbunden, gemerkt, gefunden (WLAN/Bluetooth)
function geraeteListe(st) {
  const m = new Map();
  const dazu = (id, x) => m.set(id, { key: id, ...(m.get(id) || {}), ...Object.fromEntries(Object.entries(x).filter(([, v]) => v != null && v !== "")) });
  for (const e of gemerkt()) dazu(e.id, { id: e.id, key: keyVon(e), art: e.art, name: e.name, host: e.host, info: e.host || e.ip, geraet: e.geraet, zuletzt: e.zuletzt, gemerkt: e, bleId: e.bleId, bruecke: e.bruecke, chip: anBruecke(e) });
  for (const d of suche.wlan) dazu("wlan:" + d.host, { id: "wlan:" + d.host, art: "wlan", name: d.kurzname || d.name, host: d.host, info: [d.host, d.version].filter(Boolean).join(" · "), geraet: GERAETE.find((g) => g.id === d.model)?.id, gefunden: true });
  for (const d of suche.ble) dazu("ble:" + d.id, { id: "ble:" + d.id, art: "ble", name: d.name, bleId: d.id, gefunden: true });
  for (const b of suche.bruecken) {
    if (!b.gekoppelt) dazu("bruecke-neu:" + b.id, { id: "bruecke-neu:" + b.id, art: "bruecke", name: b.name, koppeln: b, gefunden: true });
    for (const g of b.geraete) dazu("bruecke:" + g.id, { id: "bruecke:" + g.id, key: b.id === "jarvis" ? null : g.id, art: "bruecke", name: g.name, geraet: g.modell, bruecke: b.id, chip: g.id, gefunden: true });
  }
  for (const d of suche.usb) dazu("usb-neu:" + usbNummer.get(d.port), { id: "usb-neu:" + usbNummer.get(d.port), art: "serial", name: d.name || geraet(d.typ)?.name, geraet: d.typ, port: d.port, gefunden: true });
  // Über Home Assistant: jedes Gerät nur einmal. Unterwegs alle, zu Hause nur, was dort am USB steckt
  const fern = { geraete: fernStand().geraete, unterwegs: unterwegs() };
  for (const g of fern.geraete) {
    const v = st.liste.find((x) => x.verbunden && x.key === g.id);
    if (v ? v.art !== "fern" : !fern.unterwegs && g.weg !== "usb") continue;
    const gleiche = [...m.values()].filter((x) => x.key === g.id);
    if (!v && gleiche.some((x) => x.gefunden)) continue; // auch direkt zu sehen
    for (const x of gleiche) m.delete(x.id);
    dazu("fern:" + g.id, { id: "fern:" + g.id, key: g.id, art: "fern", name: g.name, geraet: g.modell, chip: g.id, online: g.online, unterwegs: fern.unterwegs });
  }
  for (const x of st.liste.filter((y) => y.verbunden)) dazu(x.id, { id: x.id, art: x.art, name: x.name, geraet: x.geraet, verbunden: x.verbunden, aktiv: x.aktiv, key: x.key, info: [x.ip || x.id.match(/^wlan:(.+)/)?.[1], x.version && "v" + x.version.replace(/^v/, "")].filter(Boolean).join(" · ") });
  // Bluetooth-Fund, der ein schon bekanntes Gerät ist (am Namen erkennbar): als dieses Gerät führen
  const namen = new Map([...gemerkt(), ...st.liste.filter((y) => y.verbunden)].filter(bleName).map((x) => [bleName(x), x]));
  for (const x of m.values()) {
    const g = x.art === "ble" && !x.verbunden && namen.get((x.name || "").toLowerCase());
    if (g) Object.assign(x, { key: g.key || keyVon(g), geraet: g.geraet });
  }
  return [...m.values()].sort((a, b) => (b.verbunden ? 1 : 0) - (a.verbunden ? 1 : 0) || (b.gefunden ? 1 : 0) - (a.gefunden ? 1 : 0) || (b.zuletzt || 0) - (a.zuletzt || 0));
}

function zeitText(ms) {
  if (!ms) return "";
  const min = Math.round((Date.now() - ms) / 60000);
  if (min < 60) return t("oVorMin").replace("{n}", Math.max(1, min));
  const std = Math.round(min / 60);
  return std < 24 ? t("oVorStd").replace("{n}", std) : t("oVorTag").replace("{n}", Math.round(std / 24));
}

// Ein Gerät aus der Liste verbinden (Tipp auf die Zeile)
async function verbindeEintrag(x) {
  const gid = x.geraet || null; // nur ein Typ, den das Gerät selbst gemeldet hat. Raten könnte falsche Seiten oder Firmware anbieten
  if (x.art === "wlan") return verbindeMit("wlan", { host: x.host }, gid, x.id);
  if (x.art === "ble") {
    if (window.thinkkira?.bleVorwahl) {
      window.thinkkira.bleVorwahl(x.gemerkt && altEintrag(x.gemerkt) && !x.gefunden ? null : x.bleId); // alter Eintrag ohne Adresse: Auswahlfenster
      return verbindeMit("ble", {}, gid, x.id);
    }
    if (navigator.bluetooth?.tkGeraet && x.bleId) return verbindeMit("ble", { ble: navigator.bluetooth.tkGeraet(x.bleId, x.name) }, gid, x.id);
    return verbindeMit("ble", {}, gid, x.id);
  }
  if (x.koppeln) return koppelnDialog(x.koppeln);
  if (x.art === "fern") return verbindeMit("fern", { bruecke: "ha", chip: x.chip }, gid, x.id);
  if (x.art === "bruecke") return verbindeMit("bruecke", { bruecke: x.bruecke, chip: x.chip }, gid, x.id);
  // USB: das Gerät an seiner Chip-Nummer suchen, egal an welchem Anschluss
  if (x.port) return verbindeMit("serial", { port: x.port }, gid, x.id);
  return verbindeMit("serial", { nur: x.gemerkt || x }, gid, x.id);
}

// Pi-Brücke von Jarvis einmal koppeln: Code aus Jarvis eintippen, danach die angesteckten Geräte gleich verbinden
function koppelnDialog(b) {
  if (document.querySelector(".tk-koppeln")) return;
  const dlg = el("dialog", { class: "tk-waehler tk-manuell tk-koppeln" });
  const zu = () => (dlg.close(), dlg.remove());
  const feld = el("input", { class: "form-control tk-code", type: "text", inputmode: "numeric", autocomplete: "one-time-code", maxlength: "7", placeholder: "000000", "aria-label": t("bCode") });
  const fehler = el("div", { class: "tk-hinweis text-danger", role: "alert" });
  const knopf = el("button", { type: "button", class: "btn btn-primary" }, t("bKoppeln"));
  const los = async () => {
    const code = feld.value.replace(/\D/g, "");
    if (code.length !== 6) return void (fehler.textContent = t("bCodeKurz"));
    knopf.disabled = true;
    try {
      await koppeln(b, code);
    } catch (e) {
      knopf.disabled = false;
      fehler.textContent = e?.code ? e.message : t("bWeg");
      return feld.select();
    }
    zu();
    verbFehler = "";
    const neu = await brueckeAnsehen(b.host);
    suche.bruecken = [...suche.bruecken.filter((x) => x.id !== b.id), ...(neu ? [neu] : [])];
    if (seite === "start") startSeite();
    for (const g of neu?.geraete || []) await verbindeMit("bruecke", { bruecke: b.id, chip: g.id }, g.modell, "bruecke:" + g.id);
    if (neu && !neu.geraete.length) (verbFehler = t("bLeer")), startSeite();
  };
  knopf.addEventListener("click", los);
  feld.addEventListener("keydown", (e) => e.key === "Enter" && los());
  dlg.append(
    el("h3", {}, t("bTitel")),
    el("p", { class: "tk-hinweis" }, t("bText").replace("{name}", b.name)),
    el("ol", { class: "tk-koppeln-weg" }, [t(b.ha ? "bSchritt1Ha" : "bSchritt1"), t(b.ha ? "bSchritt2Ha" : "bSchritt2"), t("bSchritt3")].map((s) => el("li", {}, s))),
    el("div", { class: "tk-wlan-zeile" }, feld, knopf),
    fehler,
    el("button", { type: "button", class: "btn btn-outline-secondary", onclick: zu }, t("abbrechen")),
  );
  dlg.addEventListener("cancel", () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}

// Gerät manuell hinzufügen: WLAN-Adresse, Bluetooth- oder USB-Auswahlfenster
function manuellDialog() {
  const k = kann();
  const dlg = el("dialog", { class: "tk-waehler tk-manuell" });
  const zu = () => (dlg.close(), dlg.remove());
  const feld = el("input", { class: "form-control", type: "text", inputmode: "url", placeholder: "192.168.1.50", value: wlanHost(), "aria-label": t("adresse") });
  const perWlan = async () => {
    const host = feld.value.trim();
    if (!host) return;
    zu();
    if (istJarvis()) {
      try {
        const { bruecke, id } = await jarvisAdresse(host);
        suche.bruecken = [bruecke];
        return verbindeMit("bruecke", { bruecke: "jarvis", chip: id }, bruecke.geraete.find((g) => g.id === id)?.modell, "bruecke:" + id);
      } catch (e) {
        verbFehler = e?.message || String(e);
        return startSeite();
      }
    }
    // Adresse der Pi-Brücke eingetippt? Sonst ist es ein Gerät im WLAN
    const b = await brueckeAnsehen(host.replace(/^https?:\/\//i, "").replace(/[:/].*$/, ""), 2500);
    if (!b) return verbindeMit("wlan", { host }, null, "wlan:" + host);
    suche.bruecken = [...suche.bruecken.filter((x) => x.id !== b.id), b];
    startSeite();
    if (!b.gekoppelt) koppelnDialog(b);
  };
  feld.addEventListener("keydown", (e) => e.key === "Enter" && perWlan());
  dlg.append(
    el("h3", {}, t("gManuellTitel")),
    el("label", { class: "tk-label" }, icon("fa-wifi"), ` ${t("wlan")}`),
    el("div", { class: "tk-wlan-zeile" }, feld, el("button", { type: "button", class: "btn btn-primary", onclick: perWlan }, t("gVerbinden"))),
    el(
      "div",
      { class: "tk-m-knoepfe" },
      k.bluetooth ? el("button", { type: "button", class: "btn btn-outline-primary", onclick: () => (zu(), window.thinkkira?.bleVorwahl?.(null), verbindeMit("ble", {}, null)) }, icon("fa-bluetooth-b"), ` ${t("bluetooth")}`) : null,
      k.usb ? el("button", { type: "button", class: "btn btn-outline-primary", onclick: () => (zu(), verbindeMit("serial", { fenster: true }, null)) }, icon("fa-usb"), ` ${t("usb")}`) : null,
    ),
    el("small", { class: "tk-hinweis" }, t("gManuellText")),
    el("button", { type: "button", class: "btn btn-outline-secondary", onclick: zu }, t("abbrechen")),
  );
  dlg.addEventListener("cancel", () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}

function verbindungPanel() {
  const k = kann();
  const st = status();
  const verb = st.liste.filter((x) => x.verbunden);

  const sucheText = suche.laeuft ? t(kann().bluetooth && (suche.klick || !istPC()) ? "gSucheAlle" : "gSucheWlan") : t("gNochmal");

  // Oben: verbundene Geräte (eines ist aktiv = das bearbeiten die Werkzeuge)
  const zeileOben = (x) =>
    el(
      "div",
      { class: `tk-verbunden gut${x.aktiv && verb.length > 1 ? " aktiv" : ""}${istFrisch(x.id) ? " frisch" : ""}`, style: seit(verbSeit.get(x.id) ?? 0) },
      el("span", { class: "tk-v-ic" }, icon(ART_ICON[x.art] || "fa-microchip")),
      el("div", { class: "tk-v-text" }, el("b", {}, x.name || t("gVerbunden")), el("small", {}, [kurzName(x.geraet), t(ART_TEXT[x.art]), x.ip, x.version && "v" + x.version.replace(/^v/, "")].filter(Boolean).join(" · "))),
      verb.length > 1
        ? x.aktiv
          ? el("span", { class: "badge tk-b-aktiv" }, t("gAktiv"))
          : el("button", { type: "button", class: "btn btn-sm btn-outline-primary", onclick: () => aktivSetzen(x.id) }, t("gBearbeiten"))
        : null,
      el("button", { type: "button", class: "btn btn-sm btn-outline-secondary tk-x", title: t("uTrennen"), "aria-label": t("uTrennen"), onclick: async () => (await trennen(x.id), startSeite()) }, icon("fa-xmark")),
    );
  const oben = el(
    "div",
    { class: "tk-verb-liste" },
    verb.map(zeileOben),
    !verb.length && suche.laeuft && !laeuftId ? el("div", { class: "tk-v-leer" }, radar(), el("b", {}, sucheText), el("small", {}, st.verbindet ? t("gVerbindet") : t("gLeerText"))) : null,
    !verb.length && !(suche.laeuft && !laeuftId) ? el("div", { class: "tk-v-leer" }, icon("fa-link-slash"), el("b", {}, t("gKeinGeraet")), el("small", {}, st.verbindet ? t("gVerbindet") : gemerkt().length ? t("gSuchtHintergrund") : t("gLeerText"))) : null,
  );

  // Umschalter als Filter: Alle · WLAN · Bluetooth · USB
  const arten = [["alle", "fa-layer-group", "gAlle"], ["wlan", "fa-wifi", "wlan"], ["ble", "fa-bluetooth-b", "bluetooth"], ...(k.usb ? [["serial", "fa-usb", "usb"]] : [])];
  const seg = el(
    "div",
    { class: "tk-seg", role: "tablist", "aria-label": t("gGeraete") },
    arten.map(([a, ic, txt]) =>
      el("button", { type: "button", role: "tab", class: filter === a ? "an" : "", "aria-selected": String(filter === a), onclick: () => {
        if (filter === a) return;
        filter = a;
        localStorage.setItem("tk-verb-filter", a);
        startSeite(); // Umschalter filtert nur die Liste, gesucht wird immer über alles
      } }, icon(ic), el("span", {}, t(txt))),
    ),
  );

  const bekannt = geraeteListe(st);
  zeileSeit = new Map(bekannt.map((x) => [x.id, zeileSeit ? (zeileSeit.get(x.id) ?? Date.now()) : 0]));
  // Ein Gerät, das schon verbunden ist, steht unter „Alle“ nur einmal da. Seine anderen Wege zeigen die Filter
  const verbKeys = new Set(bekannt.filter((x) => x.verbunden).map((x) => x.key));
  const doppelt = (x) => !x.verbunden && verbKeys.has(x.key);
  const auch = (x) => [...new Set(bekannt.filter((y) => y.gefunden && doppelt(y) && y.key === x.key && y.art !== x.art).map((y) => t(ART_TEXT[y.art])))];
  const alle = bekannt.filter((x) => (filter === "alle" && !istJarvis() ? !doppelt(x) : true) && (istJarvis() || filter === "alle" || x.art === filter || (filter === "wlan" && /^(bruecke|fern)$/.test(x.art))));
  const zeile = (x) => {
    const lauf = laeuftId === x.id;
    const v = laufend(x.key);
    const info = x.koppeln ? t("bGefunden") : x.art === "fern" && !v ? (x.verbunden || x.online ? [t("fern"), x.verbunden && t("gVerbunden")].filter(Boolean).join(" · ") : t("fKeineVerb")) : v ? `${t("pSperreKurz")} · ${kurzStand(v)}` : [x.art === "ble" ? t("bluetooth") : x.art === "serial" ? t("usb") : x.art === "bruecke" ? jarvisGeraet(x.chip)?.ueber || t("bAn") : x.info, x.verbunden ? t("gVerbunden") : x.gefunden ? t(x.port ? "gUsbSteckt" : "gInNaehe") : zeitText(x.zuletzt), x.verbunden && filter === "alle" && auch(x).length ? t("gAuch").replace("{art}", auch(x).join(", ")) : ""].filter(Boolean).join(" · ");
    return el(
      "div",
      { class: `tk-gz${x.verbunden ? " verb" : ""}${lauf ? " lauf" : Date.now() - zeileSeit.get(x.id) < 500 ? " neu" : ""}`, style: lauf ? takt() : seit(zeileSeit.get(x.id)) },
      el(
        "button",
        { type: "button", class: "tk-gz-haupt", disabled: lauf || !!v, "aria-pressed": String(!!x.verbunden), onclick: () => (x.verbunden ? aktivSetzen(x.id) : verbindeEintrag(x)) },
        icon(ART_ICON[x.art] || "fa-microchip"),
        el("span", { class: "tk-v-text" }, el("b", {}, x.name || x.host || x.id, x.geraet ? el("span", { class: "tk-art" }, kurzName(x.geraet)) : null, x.unterwegs ? el("span", { class: "tk-art tk-f-art" }, t("fUnterwegs")) : null), el("small", v ? { "data-vorgang": x.key } : {}, info)),
        el("span", { class: `tk-kreis${x.verbunden ? " voll" : lauf ? " lauf" : ""}`, "aria-hidden": "true" }),
      ),
      x.gemerkt && !x.verbunden && !v ? el("button", { type: "button", class: "tk-gz-weg", title: t("gVergessen"), "aria-label": t("gVergessen"), onclick: () => (vergessen(x.id), startSeite()) }, icon("fa-trash-can")) : null,
    );
  };
  // USB: keine Suche, sondern Auswahl des Anschlusses (Gerät per Kabel am PC)
  const sucher =
    filter === "serial" && !istJarvis()
      ? el("button", { type: "button", class: "tk-such", disabled: laeuftId === "usb-suche", onclick: () => verbindeMit("serial", {}, null, "usb-suche") }, laeuftId === "usb-suche" ? el("span", { class: "tk-spin" }) : icon("fa-usb"), el("span", {}, t(laeuftId === "usb-suche" ? "gUsbSucht" : "gUsbSuchen")))
      : el("button", { type: "button", class: "tk-such", disabled: suche.laeuft, onclick: () => suchen(true) }, suche.laeuft ? el("span", { class: "tk-spin" }) : icon("fa-magnifying-glass"), el("span", {}, sucheText));

  return el(
    "div",
    { class: "tk-panel tk-verbindung", id: "tk-verbindung" },
    el("div", { class: "tk-label" }, t("gVerbundenTitel").toUpperCase()),
    verb.some((x) => x.art === "fern") && unterwegs() ? el("div", { class: "tk-f-banner" }, icon("fa-house-signal"), el("span", {}, el("b", {}, t("fBanner")), " ", t("fBannerText"))) : null,
    oben,
    verbFehler ? el("div", { class: "tk-hinweis text-danger" }, `${t("uFehler")} ${verbFehler}`) : null,
    istJarvis() ? null : seg,
    sucher,
    suche.fehler ? el("div", { class: "tk-hinweis text-danger" }, `${t("sucheFehler")} ${suche.fehler}`) : null,
    el("div", { class: "tk-label" }, t("gGeraete").toUpperCase()),
    alle.length ? el("div", { class: "tk-gz-liste" }, alle.map(zeile)) : el("div", { class: "tk-hinweis" }, t(suche.laeuft ? "sucht" : "gLeerListe")),
    el("button", { type: "button", class: "tk-neu", onclick: manuellDialog }, icon("fa-plus"), ` ${t("gManuell")}`),
    fernMoeglich()
      ? el(
          "button",
          { type: "button", class: `tk-f-knopf${fernAn() ? " an" : ""}`, onclick: unterwegsDialog },
          icon("fa-house-signal"),
          el("span", { class: "tk-v-text" }, el("b", {}, t(fernAn() ? "fKnopf" : "fEinrichten")), el("small", {}, fernAn() ? fernStand().fehler || t("fKnopfAn") : fernGrund() || t("fEinrichtenText"))),
          icon("fa-chevron-right"),
        )
      : null,
  );
}

// Radar während der Suche: jeder Fund ist ein Punkt (fester Platz je Gerät, die Richtung ist nur Schmuck)
function radar() {
  return el(
    "div",
    { class: "tk-radar", style: takt(), "aria-hidden": "true" },
    [...suche.wlan.map((d) => "wlan:" + d.host), ...suche.bruecken.map((b) => "bruecke-neu:" + b.id), ...suche.ble.map((d) => "ble:" + d.id)].slice(0, 8).map((id) => {
      let h = 7;
      for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
      h = Math.imul(h, 2654435761) >>> 0; // ähnliche Adressen weit auseinander
      const w = ((h % 360) * Math.PI) / 180,
        r = 16 + ((h >>> 9) % 24);
      return el("b", { style: `left:${46 + r * Math.cos(w)}%;top:${46 + r * Math.sin(w)}%;${seit(zeileSeit?.get(id) ?? Date.now())}` });
    }),
  );
}

// Unterseite ohne Gerät (wie Meshtastic „Kein Gerät verbunden“): Symbol, Satz, Knopf springt zum Verbinden
function leerSeite(art, extra = "") {
  return el(
    "div",
    { class: `tk-leer ${extra}`.trim() },
    el("span", { class: "tk-leer-sym" }, icon("fa-tower-broadcast"), el("span", { class: "tk-leer-strich" })),
    el("h3", {}, t("gKeinGeraet")),
    el("p", {}, t("gLeer_" + art)),
    el("button", { type: "button", class: "tk-los", onclick: verbindenZeigen }, icon("fa-link"), ` ${t("gZumStart")}`),
  );
}

function verbindenZeigen() {
  oeffne("start");
  requestAnimationFrame(() => document.getElementById("tk-verbindung")?.scrollIntoView({ behavior: "smooth", block: "start" }));
}

// Anzeige oben im Kopf: verbunden mit …
function kopfStatus() {
  const st = status();
  const b = $("#tk-kopfstatus");
  document.body.dataset.verbunden = st.verbunden ? "1" : "0";
  // Werkzeugseiten: gibt es ein Gerät zum Zeigen? Sonst „Kein Gerät verbunden“
  document.body.dataset.geraete = (WERKZEUGE.includes(seite) ? ziel().key : geraeteStand().length) ? "1" : "0";
  if (!b) return;
  const lauf = laufende();
  if (lauf.length) {
    b.className = "tk-kopfstatus gut tk-ks-lauf";
    b.replaceChildren(icon("fa-download"), el("span", {}, lauf.length === 1 ? t("pUpdate1") : t("pUpdates").replace("{n}", lauf.length)));
    return;
  }
  const n = st.liste.filter((x) => x.verbunden).length;
  const da = st.verbunden || n > 0; // das gewählte Gerät fehlt gerade, andere sind verbunden: diese zeigen statt „Verbinde …“
  b.className = `tk-kopfstatus${da && [...verbSeit.keys()].some(istFrisch) ? " frisch" : ""}${da ? " gut" : st.verbindet ? " laeuft" : ""}`;
  b.replaceChildren(
    icon(st.verbunden ? ART_ICON[st.art] || "fa-link" : da ? "fa-link" : "fa-link-slash"),
    el("span", {}, st.verbunden ? st.name || t("gVerbunden") : da ? t("gAnzahl").replace("{n}", n) : t(st.verbindet ? "gVerbindet" : "gNicht")),
    ...(st.verbunden && n > 1 ? [el("span", { class: "tk-anzahl", title: t("gAnzahl").replace("{n}", n) }, String(n))] : []),
  );
}

const alleOffen = () => alleAn && seite === "config" && alleMoeglich();
// Umschalter oben in den Werkzeugen: alle Geräte, eines wird gezeigt. Läuft auf einem ein Update: mit Fortschritt
// In den Einstellungen zuerst „Alle Geräte“ (Sven 26.12.2026)
function umschalter() {
  const liste = geraeteStand();
  const mitAlle = seite === "config" && liste.length > 0 && alleMoeglich();
  if (liste.length < 2 && !mitAlle) return null;
  const key = alleOffen() ? "" : ziel().key;
  return el(
    "div",
    { class: "tk-umschalter", role: "tablist", "aria-label": t("gGeraete") },
    mitAlle ? el("button", { type: "button", role: "tab", class: `tk-u-chip${alleOffen() ? " aktiv" : ""}`, "data-key": "alle", "aria-selected": String(alleOffen()), onclick: () => !alleAn && ((alleAn = true), auffrischen()) }, icon("fa-layer-group"), el("span", {}, t("xAlle")), el("small", {}, String(alleGeraete().length))) : null,
    liste.map((x) => {
      const v = laufend(x.key);
      const an = x.key === key;
      return el(
        "button",
        { type: "button", role: "tab", class: `tk-u-chip${an ? " aktiv" : ""}${x.verbunden || v ? "" : " weg"}`, "data-key": x.key, "aria-selected": String(an), onclick: () => {
          if (an) return;
          alleAn = false;
          aktivSetzen(x.key);
          auffrischen();
        } },
        el("span", { class: "tk-punkt" }),
        el("span", {}, x.name || geraet(x.geraet)?.name || x.id),
        v ? el("em", {}, kurzStand(v)) : seite === "config" && ungespeichert(x.key) ? el("em", { class: "offen" }, t("pUngespeichert")) : el("small", {}, kurzName(x.geraet)),
        v?.prozent != null ? el("i", { class: "tk-u-lauf", style: `width:${v.prozent}%` }) : null,
      );
    }),
  );
}

function werkzeugKopf() {
  const kopf = document.querySelector("#tk-werkzeugbereich .tk-wkopf");
  if (!kopf) return;
  kopf.replaceChildren(...[WERKZEUGE.includes(seite) ? el("span", { class: "tk-chip" }, alleOffen() ? t("xAlle") : gewaehlt.name) : null, el("span", {}, t({ loader: "firmware", config: "einstellungen", ortung: "karte" }[seite] || seite))].filter(Boolean));
  const alt = kopf.parentNode.querySelector(".tk-umschalter");
  const u = WERKZEUGE.includes(seite) ? umschalter() : null;
  if (alt && u) {
    if (alt.outerHTML === u.outerHTML) return; // unverändert: Tastatur-Fokus und Rollposition behalten
    const x = alt.scrollLeft;
    const fokus = alt.contains(document.activeElement) && document.activeElement.dataset.key;
    alt.replaceWith(u);
    u.scrollLeft = x;
    if (fokus) u.querySelector(`[data-key="${CSS.escape(fokus)}"]`)?.focus({ preventScroll: true });
  } else if (alt) alt.remove();
  else if (u) kopf.after(u);
}

// Programm selbst aktualisieren (ohne Installer neu herunterzuladen): Leiste oben übernimmt Laden + Installieren
let auStand = "";
function programmUpdateKnopf() {
  if (!appUpdateMoeglich()) return null;
  const b = el("button", { type: "button", class: "btn btn-sm btn-outline-info mt-2", disabled: auStand === "sucht" }, icon("fa-circle-arrow-up"), ` ${t(auStand === "aktuell" ? "auAktuell" : "auSuchen")}`);
  b.addEventListener("click", async () => {
    const lauf = programmUpdateSuchen();
    startSeite();
    await lauf;
    startSeite();
  });
  return b;
}
async function programmUpdateSuchen() {
  auStand = "sucht";
  const neu = await appUpdateSuchen();
  auStand = neu ? "" : "aktuell";
  if (neu) window.scrollTo({ top: 0, behavior: "smooth" });
}

// Umschalten lädt das Programm neu und würde laufendes Aufspielen abbrechen
const spracheWechseln = (l) => (laufende().length ? alert(t("pWarten")) : spracheSetzen(l));

// Gruppe „App“ in den Einstellungen (Menü „Gerät“), geht auch ohne verbundenes Gerät
// v: Gerät, dessen Einstellungen offen sind. bei: Zeile, hinter der eine neuere Firmware den Eintrag zeigt
const appZeilen = (v) =>
  [
    v && kannWeiterleiten(v.geraet)
      ? { id: "app:live", bei: "cfg:position", titel: t("lKnopf"), ic: "fa-tower-broadcast", wert: liveEinstellung(v.key).an ? liveStand(v.key) || t("lAnKurz") : t("lAusKurz"), suche: ["Webhook", "GPS", "Position", t("lAdresse")], aktion: () => liveDialog(v, auffrischen), kasten: (wahl) => liveKasten(v, wahl) }
      : null,
    { id: "app:sprache", titel: t("sprache"), ic: "fa-globe", an: sprache(), optionen: [["de", "Deutsch"], ["en", "English"]], setzen: spracheWechseln },
    { id: "app:anim", titel: t("animationen"), ic: "fa-wand-magic-sparkles", an: animStufe(), optionen: [["voll", t("animVoll")], ["dezent", t("animDezent")], ["aus", t("animAus")]], setzen: animSetzen },
    appUpdateMoeglich() ? { id: "app:update", titel: t("auProgramm"), ic: "fa-circle-arrow-up", wert: t(auStand === "aktuell" ? "auAktuell" : "auNachsehen"), suche: ["Version"], aktion: programmUpdateSuchen } : null,
    { id: "app:recht", titel: t("rTitel"), ic: "fa-scale-balanced", wert: "", suche: RECHT.map(([, n]) => t(n)), aktion: () => rechtDialog() },
  ].filter(Boolean);

function startSeite() {
  const kachel = (art, ic, beschr) =>
    el("button", { type: "button", class: "tk-kachel", onclick: () => oeffne(art) }, icon(ic), el("span", { class: "tk-k-titel" }, t({ loader: "firmware", config: "einstellungen" }[art] || art)), el("span", { class: "tk-k-text" }, t(beschr)));
  $("#tk-start").replaceChildren(
    el(
      "div",
      { class: "tk-start" },
      el(
        "div",
        { class: "tk-haupt" },
        el("h1", {}, t("geraetWaehlen")),
        el("div", { class: "tk-geraete" }, GERAETE.map(geraetKarte)),
        el("h2", {}, t("werkzeuge")),
        el(
          "div",
          { class: "tk-kacheln" },
          kachel("ortung", "fa-location-crosshairs", "wOrtung"),
          kachel("karte", "fa-map-location-dot", "wKarte"),
          kachel("config", "fa-sliders", "wConfig"),
          kachel("designer", "fa-pen-ruler", "wDesigner"),
          kachel("loader", "fa-microchip", "wFirmware"),
        ),
      ),
      el(
        "aside",
        { class: "tk-status" },
        el("div", { class: "tk-panel" }, el("div", { class: "tk-label" }, t("status").toUpperCase()), el("div", {}, `${t("gewaehlt")}: `, el("b", {}, gewaehlt.name)), el("div", {}, `${t("neueste")}: `, versionen[gewaehlt.id] ?? t("laedt")), el("div", {}, `${t("plattform")}: ${plattformName()} · v${__TK_VERSION__}`), programmUpdateKnopf()),
        verbindungPanel(),
        el("div", { class: "tk-r-links" }, RECHT.map(([id, n]) => el("button", { type: "button", class: "tk-r-link", onclick: () => rechtDialog(id) }, t(n)))),
      ),
    ),
  );
  einblenden(document.querySelectorAll("#tk-start :is(.tk-geraete, .tk-kacheln, .tk-status)"), seiteSeit);
  if (!suche.einmal) setTimeout(() => suchen(false), 0);
  setTimeout(usbNachsehen, 0);
}

function typSetzen(g) {
  gewaehlt = g;
  localStorage.setItem("tk-geraet", g.id);
}
// Gerätetyp unter Start gewählt: ist so eins verbunden, gleich dieses bearbeiten
function waehle(g) {
  typSetzen(g);
  const da = geraeteStand().find((x) => x.geraet === g.id && x.aktiv) || geraeteStand().find((x) => x.geraet === g.id);
  if (da && !da.aktiv) aktivSetzen(da.key);
  startSeite();
}

const WERKZEUGE = ["config", "konsole", "designer", "karte"];
// Welches Gerät zeigen die Werkzeugseiten? Immer das verbundene aktive, auch wenn unter Start gerade ein anderer Typ
// angetippt ist (Sven 23.12.2026: GAT verbunden, aber keine Einstellungen). key "" = keins
function ziel() {
  const a = geraeteStand().find((x) => x.aktiv);
  const g = a && geraet(a.geraet);
  if (!g) return { key: "", name: gewaehlt.name };
  if (g !== gewaehlt && WERKZEUGE.includes(seite)) typSetzen(g);
  return a;
}

let gezeigt = ""; // Seite, Gerät und Zustand, die gerade zu sehen sind
function werkzeugZeigen() {
  const bereich = $("#tk-werkzeugbereich");
  const z = ziel();
  const v = laufend(z.key);
  const alle = alleOffen();
  const gesperrt = !alle && (!!v || !!z.reserviert);
  let sperre = bereich.querySelector(".tk-fw-sperre");
  const jetzt = alle ? "alle" : [seite, gewaehlt.id, z.key, gesperrt, !!v].join("|");
  if (gezeigt === jetzt) return void (v && sperre?.lauf?.zeigen(v));
  gezeigt = jetzt;
  sperre?.remove();
  bereich.querySelector(".tk-fehlt")?.remove();
  if (alle) {
    alleVerstecken();
    konsoleVerstecken();
    return alleZeigen(bereich);
  }
  alleSeiteVerstecken();
  if (gesperrt) {
    alleVerstecken();
    konsoleVerstecken();
    sperre = el("div", { class: "tk-panel tk-fw-sperre" }, el("b", {}, t(v ? "pSperre" : "pKabelText").replace("{name}", z.name)));
    if (v) {
      sperre.lauf = fortschritt(v);
      sperre.append(sperre.lauf, el("div", {}, t(geraeteStand().length > 1 ? "pSperreText" : "pSperreText1")));
    }
    bereich.append(sperre);
    return;
  }
  if (seite === "konsole") {
    alleVerstecken();
    return konsoleZeigen(bereich, z.key);
  }
  if (!zeigen(gewaehlt, seite, bereich, z.key)) bereich.append(el("div", { class: "alert alert-secondary tk-fehlt" }, t("fehlt")));
}

function oeffne(art) {
  if (art !== seite) seiteSeit = Date.now();
  if (seite === "loader" && art !== "loader") firmwareVerlassen(); // „Mit Kabel“ offen: USB-Gerät wieder ans Programm (läuft gerade etwas, erst danach)
  seite = art;
  if (art !== "start") queueMicrotask(() => einblenden([$("#tk-werkzeugbereich")], seiteSeit)); // erst, wenn die Seite steht
  document.body.dataset.seite = art;
  kopfStatus();
  menue();
  ortungVerstecken();
  konsoleVerstecken();
  alleSeiteVerstecken();
  document.querySelectorAll(".tk-ortung").forEach((o) => (o.hidden = true));
  const start = $("#tk-start"),
    bereich = $("#tk-werkzeugbereich");
  gezeigt = "";
  if (art === "start") {
    alleVerstecken();
    bereich.hidden = true;
    start.hidden = false;
    startSeite();
    return;
  }
  start.hidden = true;
  bereich.hidden = false;
  const kopf = bereich.querySelector(".tk-wkopf") || bereich.appendChild(el("div", { class: "tk-wkopf" }));
  werkzeugKopf();
  for (const s of [":scope > .tk-leer", ".tk-k-seg", ".tk-fw-sperre", ".tk-fehlt"]) bereich.querySelector(s)?.remove();
  const fw = bereich.querySelector(".tk-fw");
  if (fw) fw.hidden = art !== "loader";
  let anker = kopf;
  if (art === "ortung" || art === "karte") {
    localStorage.setItem("tk-karte-teil", art);
    anker = karteUmschalter();
    kopf.after(anker);
  } else if (art === "config" || art === "konsole") {
    anker = geraetUmschalter();
    kopf.after(anker);
  }
  if (art === "ortung") {
    alleVerstecken();
    // Noch nie ein Gerät geortet: gleiche leere Seite wie in den Werkzeugen
    if (!Object.keys(localStorage).some((k) => k.startsWith("tk-ort-"))) anker.after(leerSeite("ortung"));
    const o = ortungSeite();
    if (o.parentNode !== bereich) bereich.append(o);
    o.hidden = false;
  } else if (art === "loader") {
    alleVerstecken();
    const s = firmwareSeite(leerSeite("loader", "klein")); // ohne Gerät: Hinweis, „Neues Gerät mit Kabel“ bleibt darunter
    if (s.parentNode !== bereich) bereich.append(s);
  } else {
    anker.after(leerSeite(art)); // ohne Gerät: verbunden wird zentral (Start)
    werkzeugZeigen();
  }
  window.scrollTo(0, 0);
}

// Verbindung, Vorgang oder Eingabe hat sich geändert: nur auffrischen, was sich geändert hat
function auffrischen() {
  kopfStatus();
  if (seite === "start") startSeite();
  else werkzeugKopf();
  if (WERKZEUGE.includes(seite)) werkzeugZeigen();
}

async function start() {
  animEinrichten(() => {
    seiteSeit = Date.now();
    if (seite === "start") startSeite();
  });
  proxyEinrichten();
  await bleBrueckeEinrichten().catch((e) => console.warn("Bluetooth-Brücke:", e));
  waehlerEinrichten();
  document.documentElement.lang = sprache();
  $("#tk-version").textContent = `v${__TK_VERSION__}`;
  document.querySelectorAll("[data-lang]").forEach((b) => {
    b.classList.toggle("aktiv", b.dataset.lang === sprache());
    b.addEventListener("click", () => b.dataset.lang !== sprache() && spracheWechseln(b.dataset.lang));
  });
  if (istPC()) document.body.classList.add("tk-pc");
  mqttEinrichten();
  konsoleEinrichten(() => oeffne("loader"));
  // Zurück im Heimnetz: nicht mitten in einer Eingabe oder einem Update umschalten
  wechselPruefer((key) => !ungespeichert(key) && !laufend(key));
  await fernLaden();
  hostEinrichten(verbindenZeigen, appZeilen, mqttStand);
  $("#tk-kopfstatus").addEventListener("click", () => (laufende().length ? oeffne("loader") : verbindenZeigen()));
  weiterleitenEinrichten();
  alleEinrichten();
  let aktivWar = "";
  setInterval(usbNachsehen, 2000);
  beiAenderung(() => {
    funkZeigen();
    const stand = geraeteStand();
    // Aktives Gerät ist ein anderer Typ (M5/SX/GAT): Werkzeuge dieses Typs öffnen
    const a = stand.find((x) => x.aktiv);
    if (a && a.key !== aktivWar && geraet(a.geraet)) typSetzen(geraet(a.geraet));
    aktivWar = a?.key || "";
    // Neu verbunden: Die Einstellungen lesen alles neu vom Gerät
    for (const x of stand) if (!x.verbunden) setzeUngespeichert(x.key, false);
    auffrischen();
  });
  let laufWar = "";
  beiVorgang(() => {
    // Start: nur bei neuem oder beendetem Vorgang neu aufbauen, sonst nur die Zahl ändern
    const jetzt = laufende().map((v) => v.key).join();
    if (seite !== "start" || jetzt !== laufWar) {
      laufWar = jetzt;
      return auffrischen();
    }
    for (const v of laufende()) for (const s of document.querySelectorAll(`#tk-start [data-vorgang="${CSS.escape(v.key)}"]`)) s.textContent = `${t("pSperreKurz")} · ${kurzStand(v)}`;
  });
  beiUngespeichert(() => seite !== "start" && werkzeugKopf());
  kopfStatus();
  menue();
  startSeite();
  appUpdateEinrichten();
  versionenBeobachten(() => seite === "start" && startSeite());
}

start();
