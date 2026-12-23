import "bootstrap/dist/css/bootstrap.min.css";
import "@fortawesome/fontawesome-free/css/all.min.css";
import "./style.css";
import "./animation.css";
import { GERAETE, geraet } from "./geraete.js";
import { proxyEinrichten, neuesteVersion } from "./quelle.js";
import { plattformName, kann, istPC } from "./plattform.js";
import { waehlerEinrichten, usbWunsch } from "./waehler.js";
import { zeigen, alleVerstecken } from "./werkzeuge.js";
import { geraeteSuchen, sucheMoeglich, wlanHost } from "./netz.js";
import { verbinden, trennen, status, gemerkt, vergessen, beiAenderung, hostEinrichten, aktivSetzen, usbFreigeben, usbZurueck, usbVerbinden, usbNeue, altEintrag } from "./verbindung.js";
import { bleBrueckeEinrichten } from "./ble-bruecke.js";
import { updateBereich } from "./update.js";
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
const versionen = {};
let gewaehlt = geraet(localStorage.getItem("tk-geraet")) || GERAETE[0];
let seite = "start";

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
    const an = b.dataset.art === seite || (b.dataset.art === "karte" && seite === "ortung");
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
const suche = { laeuft: false, wlan: [], ble: [], usb: [], fehler: "", einmal: false };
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
  if (art === "serial" && kabelVerbunden() && !kabelBeschaeftigt()) {
    kabelLoesen(); // Loader hält den Anschluss noch: freigeben
    await new Promise((r) => setTimeout(r, 1200));
  }
  laeuftId = id;
  funkZeigen();
  if (seite === "start") startSeite();
  try {
    await (art === "serial" && !ziel.fenster ? usbVerbinden(ziel.nur, ziel.port) : verbinden(art, ziel, geraetId));
    const g = geraet(status().geraet);
    if (g && g !== gewaehlt) waehle(g);
  } catch (e) {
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

async function suchen(ausKlick = false) {
  if (suche.laeuft) return;
  Object.assign(suche, { laeuft: true, fehler: "", einmal: true, klick: ausKlick });
  if (seite === "start") startSeite();
  funkZeigen();
  const [w, b] = await Promise.allSettled([sucheMoeglich() ? geraeteSuchen(4000).then((l) => ((suche.wlan = l), seite === "start" && startSeite(), l)) : Promise.resolve([]), kann().bluetooth ? bleSuchen(5000, ausKlick) : Promise.resolve(suche.ble)]);
  if (w.status === "fulfilled") suche.wlan = w.value;
  else suche.fehler = String(w.reason?.message || w.reason);
  if (b.status === "fulfilled" && (b.value.length || ausKlick || !istPC())) suche.ble = b.value;
  suche.laeuft = false;
  funkZeigen();
  if (seite === "start") startSeite();
}

const ART_ICON = { wlan: "fa-wifi", ble: "fa-bluetooth-b", serial: "fa-usb" };
const ART_TEXT = { wlan: "wlan", ble: "bluetooth", serial: "usb" };
const kurzName = (id) => (geraet(id)?.name || "").replace(/^ThinkKira\s*/i, "");

// Alle bekannten Geräte zusammen: verbunden, gemerkt, gefunden (WLAN/Bluetooth)
function geraeteListe(st) {
  const m = new Map();
  const dazu = (id, x) => m.set(id, { ...(m.get(id) || {}), ...Object.fromEntries(Object.entries(x).filter(([, v]) => v != null && v !== "")) });
  for (const e of gemerkt()) dazu(e.id, { id: e.id, art: e.art, name: e.name, host: e.host, info: e.host || e.ip, geraet: e.geraet, zuletzt: e.zuletzt, gemerkt: e, bleId: e.bleId });
  for (const d of suche.wlan) dazu("wlan:" + d.host, { id: "wlan:" + d.host, art: "wlan", name: d.kurzname || d.name, host: d.host, info: [d.host, d.version].filter(Boolean).join(" · "), geraet: GERAETE.find((g) => g.id === d.model)?.id, gefunden: true });
  for (const d of suche.ble) dazu("ble:" + d.id, { id: "ble:" + d.id, art: "ble", name: d.name, bleId: d.id, gefunden: true });
  for (const d of suche.usb) dazu("usb-neu:" + usbNummer.get(d.port), { id: "usb-neu:" + usbNummer.get(d.port), art: "serial", name: d.name || geraet(d.typ)?.name, geraet: d.typ, port: d.port, gefunden: true });
  for (const x of st.liste.filter((y) => y.verbunden)) dazu(x.id, { id: x.id, art: x.art, name: x.name, geraet: x.geraet, verbunden: x.verbunden, aktiv: x.aktiv, info: x.ip });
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
  const gid = x.geraet || gewaehlt.id;
  if (x.art === "wlan") return verbindeMit("wlan", { host: x.host }, gid, x.id);
  if (x.art === "ble") {
    if (window.thinkkira?.bleVorwahl) {
      window.thinkkira.bleVorwahl(x.gemerkt && altEintrag(x.gemerkt) && !x.gefunden ? null : x.bleId); // alter Eintrag ohne Adresse: Auswahlfenster
      return verbindeMit("ble", {}, gid, x.id);
    }
    if (navigator.bluetooth?.tkGeraet && x.bleId) return verbindeMit("ble", { ble: navigator.bluetooth.tkGeraet(x.bleId, x.name) }, gid, x.id);
    return verbindeMit("ble", {}, gid, x.id);
  }
  // USB: das Gerät an seiner Chip-Nummer suchen, egal an welchem Anschluss
  if (x.port) return verbindeMit("serial", { port: x.port }, gid, x.id);
  return verbindeMit("serial", { nur: x.gemerkt || x }, gid, x.id);
}

// Gerät manuell hinzufügen: WLAN-Adresse, Bluetooth- oder USB-Auswahlfenster
function manuellDialog() {
  const k = kann();
  const dlg = el("dialog", { class: "tk-waehler tk-manuell" });
  const zu = () => (dlg.close(), dlg.remove());
  const feld = el("input", { class: "form-control", type: "text", inputmode: "url", placeholder: "192.168.1.50", value: wlanHost(), "aria-label": t("adresse") });
  const perWlan = () => feld.value.trim() && (zu(), verbindeMit("wlan", { host: feld.value.trim() }, gewaehlt.id, "wlan:" + feld.value.trim()));
  feld.addEventListener("keydown", (e) => e.key === "Enter" && perWlan());
  dlg.append(
    el("h3", {}, t("gManuellTitel")),
    el("label", { class: "tk-label" }, icon("fa-wifi"), ` ${t("wlan")}`),
    el("div", { class: "tk-wlan-zeile" }, feld, el("button", { type: "button", class: "btn btn-primary", onclick: perWlan }, t("gVerbinden"))),
    el(
      "div",
      { class: "tk-m-knoepfe" },
      k.bluetooth ? el("button", { type: "button", class: "btn btn-outline-primary", onclick: () => (zu(), window.thinkkira?.bleVorwahl?.(null), verbindeMit("ble", {}, gewaehlt.id)) }, icon("fa-bluetooth-b"), ` ${t("bluetooth")}`) : null,
      k.usb ? el("button", { type: "button", class: "btn btn-outline-primary", onclick: () => (zu(), verbindeMit("serial", { fenster: true }, gewaehlt.id)) }, icon("fa-usb"), ` ${t("usb")}`) : null,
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
  const alle = bekannt.filter((x) => filter === "alle" || x.art === filter);
  const zeile = (x) => {
    const lauf = laeuftId === x.id;
    const info = [x.art === "ble" ? t("bluetooth") : x.art === "serial" ? t("usb") : x.info, x.verbunden ? t("gVerbunden") : x.gefunden ? t(x.port ? "gUsbSteckt" : "gInNaehe") : zeitText(x.zuletzt)].filter(Boolean).join(" · ");
    return el(
      "div",
      { class: `tk-gz${x.verbunden ? " verb" : ""}${lauf ? " lauf" : Date.now() - zeileSeit.get(x.id) < 500 ? " neu" : ""}`, style: lauf ? takt() : seit(zeileSeit.get(x.id)) },
      el(
        "button",
        { type: "button", class: "tk-gz-haupt", disabled: lauf, "aria-pressed": String(!!x.verbunden), onclick: () => (x.verbunden ? aktivSetzen(x.id) : verbindeEintrag(x)) },
        icon(ART_ICON[x.art] || "fa-microchip"),
        el("span", { class: "tk-v-text" }, el("b", {}, x.name || x.host || x.id, x.geraet ? el("span", { class: "tk-art" }, kurzName(x.geraet)) : null), el("small", {}, info)),
        el("span", { class: `tk-kreis${x.verbunden ? " voll" : lauf ? " lauf" : ""}`, "aria-hidden": "true" }),
      ),
      x.gemerkt && !x.verbunden ? el("button", { type: "button", class: "tk-gz-weg", title: t("gVergessen"), "aria-label": t("gVergessen"), onclick: () => (vergessen(x.id), startSeite()) }, icon("fa-trash-can")) : null,
    );
  };
  // USB: keine Suche, sondern Auswahl des Anschlusses (Gerät per Kabel am PC)
  const sucher =
    filter === "serial"
      ? el("button", { type: "button", class: "tk-such", disabled: laeuftId === "usb-suche", onclick: () => verbindeMit("serial", {}, gewaehlt.id, "usb-suche") }, laeuftId === "usb-suche" ? el("span", { class: "tk-spin" }) : icon("fa-usb"), el("span", {}, t(laeuftId === "usb-suche" ? "gUsbSucht" : "gUsbSuchen")))
      : el("button", { type: "button", class: "tk-such", disabled: suche.laeuft, onclick: () => suchen(true) }, suche.laeuft ? el("span", { class: "tk-spin" }) : icon("fa-magnifying-glass"), el("span", {}, sucheText));

  return el(
    "div",
    { class: "tk-panel tk-verbindung", id: "tk-verbindung" },
    el("div", { class: "tk-label" }, t("gVerbundenTitel").toUpperCase()),
    oben,
    verbFehler ? el("div", { class: "tk-hinweis text-danger" }, `${t("uFehler")} ${verbFehler}`) : null,
    seg,
    sucher,
    suche.fehler ? el("div", { class: "tk-hinweis text-danger" }, `${t("sucheFehler")} ${suche.fehler}`) : null,
    el("div", { class: "tk-label" }, t("gGeraete").toUpperCase()),
    alle.length ? el("div", { class: "tk-gz-liste" }, alle.map(zeile)) : el("div", { class: "tk-hinweis" }, t(suche.laeuft ? "sucht" : "gLeerListe")),
    el("button", { type: "button", class: "tk-neu", onclick: manuellDialog }, icon("fa-plus"), ` ${t("gManuell")}`),
  );
}

// Radar während der Suche: jeder Fund ist ein Punkt (fester Platz je Gerät, die Richtung ist nur Schmuck)
function radar() {
  return el(
    "div",
    { class: "tk-radar", style: takt(), "aria-hidden": "true" },
    [...suche.wlan.map((d) => "wlan:" + d.host), ...suche.ble.map((d) => "ble:" + d.id)].slice(0, 8).map((id) => {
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
  const kabel = kabelVerbunden();
  document.body.dataset.geraete = st.anzahl || st.liste.some((x) => x.verbunden) || kabel ? "1" : "0"; // beim Umschalten kein Flackern
  if (!b) return;
  // Per Kabel (Firmware → Mit Kabel) verbunden und sonst nichts: das zeigen statt „Nicht verbunden“
  if (kabel && !st.verbunden) {
    b.className = "tk-kopfstatus gut";
    b.replaceChildren(icon("fa-usb"), el("span", {}, t(kabelBeschaeftigt() ? "gKabelLaeuft" : "gKabel")));
    return;
  }
  b.className = `tk-kopfstatus${st.verbunden && [...verbSeit.keys()].some(istFrisch) ? " frisch" : ""}${st.verbunden ? " gut" : st.verbindet ? " laeuft" : ""}`;
  const n = st.liste.filter((x) => x.verbunden).length;
  b.replaceChildren(
    icon(st.verbunden ? ART_ICON[st.art] || "fa-link" : "fa-link-slash"),
    el("span", {}, st.verbunden ? st.name || t("gVerbunden") : t(st.verbindet ? "gVerbindet" : "gNicht")),
    ...(n > 1 ? [el("span", { class: "tk-anzahl", title: t("gAnzahl").replace("{n}", n) }, String(n))] : []),
  );
}

// Umschalter oben in den Werkzeugen: alle verbundenen Geräte, eines ist aktiv
function umschalter() {
  const st = status();
  const verb = st.liste.filter((x) => x.verbunden);
  if (verb.length < 2) return null;
  return el(
    "div",
    { class: "tk-umschalter", role: "tablist", "aria-label": t("gAnzahl").replace("{n}", verb.length) },
    verb.map((x) =>
      el(
        "button",
        { type: "button", role: "tab", class: `tk-u-chip${x.aktiv ? " aktiv" : ""}`, "aria-selected": String(!!x.aktiv), onclick: () => !x.aktiv && aktivSetzen(x.id) },
        el("span", { class: "tk-punkt" }),
        el("span", {}, x.name || geraet(x.geraet)?.name || x.id),
        el("small", {}, (geraet(x.geraet)?.name || "").replace(/^ThinkKira\s*/i, "")),
      ),
    ),
  );
}

function werkzeugKopf() {
  const kopf = document.querySelector("#tk-werkzeugbereich .tk-wkopf");
  if (!kopf) return;
  kopf.replaceChildren(...[seite === "ortung" ? null : el("span", { class: "tk-chip" }, gewaehlt.name), el("span", {}, t({ loader: "firmware", config: "einstellungen", ortung: "karte" }[seite] || seite))].filter(Boolean));
  kopf.parentNode.querySelector(".tk-umschalter")?.remove();
  const u = seite !== "ortung" ? umschalter() : null;
  if (u) kopf.after(u);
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

// Gruppe „App“ in den Einstellungen (Menü „Gerät“), geht auch ohne verbundenes Gerät
const appZeilen = () =>
  [
    { id: "app:sprache", titel: t("sprache"), ic: "fa-globe", an: sprache(), optionen: [["de", "Deutsch"], ["en", "English"]], setzen: spracheSetzen },
    { id: "app:anim", titel: t("animationen"), ic: "fa-wand-magic-sparkles", an: animStufe(), optionen: [["voll", t("animVoll")], ["dezent", t("animDezent")], ["aus", t("animAus")]], setzen: animSetzen },
    appUpdateMoeglich() ? { id: "app:update", titel: t("auProgramm"), ic: "fa-circle-arrow-up", wert: t(auStand === "aktuell" ? "auAktuell" : "auNachsehen"), suche: ["Version"], aktion: programmUpdateSuchen } : null,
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
      ),
    ),
  );
  einblenden(document.querySelectorAll("#tk-start :is(.tk-geraete, .tk-kacheln, .tk-status)"), seiteSeit);
  if (!suche.einmal) setTimeout(() => suchen(false), 0);
  setTimeout(usbNachsehen, 0);
}

function waehle(g) {
  gewaehlt = g;
  localStorage.setItem("tk-geraet", g.id);
  startSeite();
}

function oeffne(art) {
  if (art !== seite) seiteSeit = Date.now();
  seite = art;
  if (art !== "start") queueMicrotask(() => einblenden([$("#tk-werkzeugbereich")], seiteSeit)); // erst, wenn die Seite steht
  document.body.dataset.seite = art;
  kabelUebergeben(); // war „Mit Kabel“ offen: USB-Gerät wieder ans Programm (läuft gerade etwas, erst danach)
  menue();
  ortungVerstecken();
  document.querySelectorAll(".tk-ortung").forEach((o) => (o.hidden = true));
  const start = $("#tk-start"),
    bereich = $("#tk-werkzeugbereich");
  if (art === "start") {
    alleVerstecken();
    bereich.hidden = true;
    start.hidden = false;
    startSeite();
    return;
  }
  start.hidden = true;
  bereich.hidden = false;
  bereich.querySelector(".tk-fehlt")?.remove();
  bereich.querySelector(".tk-update")?.remove();
  const kopf = bereich.querySelector(".tk-wkopf") || bereich.appendChild(el("div", { class: "tk-wkopf" }));
  werkzeugKopf();
  bereich.querySelector(".tk-leer")?.remove();
  bereich.querySelector(".tk-k-seg")?.remove();
  let anker = kopf;
  if (art === "ortung" || art === "karte") {
    localStorage.setItem("tk-karte-teil", art);
    anker = karteUmschalter();
    kopf.after(anker);
  }
  if (art === "ortung") {
    alleVerstecken();
    // Noch nie ein Gerät geortet: gleiche leere Seite wie in den Werkzeugen
    if (!Object.keys(localStorage).some((k) => k.startsWith("tk-ort-"))) anker.after(leerSeite("ortung"));
    const o = ortungSeite();
    if (o.parentNode !== bereich) bereich.append(o);
    o.hidden = false;
    window.scrollTo(0, 0);
    return;
  }
  bereich.querySelector(".tk-nichtverb")?.remove();
  bereich.querySelector(".tk-leer")?.remove();
  if (art === "loader") {
    const upd = updateBereich(gewaehlt, versionen[gewaehlt.id]);
    kopf.after(upd);
    upd.before(leerSeite("loader", "klein")); // ohne Gerät statt Update-Karte; „Mit Kabel“ bleibt darunter (neue Geräte)
  }
  // Werkzeuge mit Gerät: nur ein schmaler Hinweis, verbunden wird zentral (Start)
  if (["config", "designer", "karte"].includes(art)) anker.after(leerSeite(art));
  // Werkzeug-Kästen, die unter einer „Mit Kabel“-Zeile hängen, zurück in den Bereich (sonst gehen sie mit der Liste weg)
  bereich.querySelectorAll(".tk-kabel .tk-werkzeug").forEach((b) => (delete b.dataset.kabel, b.querySelector(".tk-kabel-schritt")?.remove(), bereich.append(b)));
  bereich.querySelector(".tk-kabel")?.remove();
  bereich.classList.remove("tk-kabel-zu");
  if (art === "loader") {
    const pc = kann().usb;
    bereich.classList.add("tk-kabel-zu"); // immer zu: offen gibt USB frei (Gerät bleibt sonst verbunden)
    // Jede Zeile klappt nur ihren eigenen Bereich direkt darunter auf, mit den Aktionen dazu (CSS: data-kabel)
    const aufklappen = (teil, zeileEl) => {
      const box = bereich.querySelector(".tk-werkzeug:not([hidden])");
      const offen = box?.dataset.kabel === teil;
      bereich.querySelectorAll(".tk-zeile").forEach((z) => z.setAttribute("aria-expanded", "false"));
      if (!box) return;
      box.querySelector(".tk-kabel-schritt")?.remove();
      if (offen) {
        delete box.dataset.kabel;
        bereich.classList.add("tk-kabel-zu");
        bereich.append(box);
        kabelUebergeben();
        return;
      }
      // Aufspielen mit Kabel braucht den USB-Anschluss selbst: zentrale USB-Verbindung kurz freigeben,
      // dann verbindet der Bereich von selbst mit dem Gerät (kein eigenes „USB“-Verbinden; zu = wieder zentral verbinden)
      const frei = usbFreigeben();
      kabelVerbinden(box, frei);
      box.dataset.kabel = teil;
      bereich.classList.remove("tk-kabel-zu");
      zeileEl.setAttribute("aria-expanded", "true");
      zeileEl.after(box);
      box.prepend(
        el(
          "div",
          { class: "tk-kabel-schritt" },
          icon("fa-circle-info"),
          el("span", {}, t({ neu: "kabelSchrittNeu", alt: "kabelSchrittAlt", sicher: "kabelSchrittSicher" }[teil])),
          el("button", { type: "button", class: "btn btn-sm btn-outline-info tk-kabel-suchen", onclick: () => kabelVerbinden(box) }, icon("fa-rotate"), ` ${t("kabelSuchen")}`),
        ),
      );
      quelleWaehlen(box, teil);
      requestAnimationFrame(() => zeileEl.scrollIntoView({ behavior: "smooth", block: "start" }));
    };
    const zeile = (ic, titel, text, teil) =>
      el(
        "button",
        {
          type: "button",
          class: "tk-zeile",
          disabled: !pc,
          "aria-expanded": "false",
          onclick: (e) => aufklappen(teil, e.currentTarget),
        },
        icon(ic),
        el("span", { class: "tk-z-text" }, el("b", {}, t(titel)), el("small", {}, t(text))),
        pc ? icon("fa-chevron-right tk-z-pfeil") : el("span", { class: "badge text-bg-secondary" }, t("kabelNurPC")),
      );
    bereich.querySelector(".tk-update").after(
      el(
        "div",
        { class: "tk-kabel" },
        el("div", { class: "tk-label" }, t("kabelTitel").toUpperCase()),
        el("div", { class: "tk-liste" }, zeile("fa-microchip", "kabelNeu", "kabelNeuText", "neu"), zeile("fa-clock-rotate-left", "kabelAlt", "kabelAltText", "alt"), zeile("fa-floppy-disk", "kabelSicher", "kabelSicherText", "sicher")),
      ),
    );
    if (!pc) {
      alleVerstecken();
      window.scrollTo(0, 0);
      return;
    }
  }
  if (!zeigen(gewaehlt, art, bereich, { laden: t("laden"), fehler: t("fehler") })) bereich.append(el("div", { class: "alert alert-secondary tk-fehlt" }, t("fehlt")));
  window.scrollTo(0, 0);
}

// „Mit Kabel“ verlassen: Loader trennt seine USB-Verbindung, damit das Programm das Gerät wieder übernehmen kann
// (sonst hält der versteckte Loader den Anschluss offen und das Gerät bleibt getrennt)
const loaderBar = () => document.querySelector(".tk-werkzeug .tk-loader .tk-devbar, .tk-werkzeug:has(.tk-loader) .tk-devbar");
// Der Loader („Mit Kabel“) hält gerade den USB-Anschluss
function kabelVerbunden() {
  return !!loaderBar()?.querySelector(".badge.text-bg-success");
}
// Auslesen, Aufspielen, Backup oder Zurückspielen läuft gerade (Fortschrittsbalken aktiv)
function kabelBeschaeftigt() {
  return !!document.querySelector(".tk-loader .progress:not(.d-none) .progress-bar-animated");
}
// Loader trennt seine USB-Verbindung, damit das Programm das Gerät wieder übernehmen kann
function kabelLoesen() {
  loaderBar()?.querySelector(":scope > .d-flex:first-child button:has(> .fa-times)")?.click();
}
// „Mit Kabel“ verlassen: läuft nichts, USB sofort zurück ans Programm; sonst warten, bis der Vorgang fertig ist
// (Seitenwechsel bricht nie ab, Sven 22.12.: „was gemacht wird soll weiterlaufen“)
let kabelWarten = null;
function kabelUebergeben() {
  clearInterval(kabelWarten);
  if (kabelBeschaeftigt()) {
    kabelWarten = setInterval(() => {
      kopfStatus();
      if (document.querySelector(".tk-werkzeug[data-kabel]") || kabelBeschaeftigt()) return;
      clearInterval(kabelWarten);
      kabelLoesen();
      usbZurueck();
    }, 2000);
    return;
  }
  kabelLoesen();
  usbZurueck();
}

// Mit Kabel: Gerät vorwählen (das einzige angesteckte dieses Typs, sonst Auswahl mit Namen) und den Loader verbinden lassen.
// Läuft noch im Tipp auf die Zeile (Browser verlangt einen Klick für USB).
async function kabelVerbinden(box, frei) {
  usbWunsch(gewaehlt.id); // genau ein Gerät dieses Typs am Kabel: gleich nehmen; mehrere: fragen, welches
  window.thinkkira?.usbVorwahl?.({});
  await frei;
  if (box.querySelector(".tk-devbar .text-bg-success")) return;
  for (let i = 0; i < 30; i++) {
    const usb = box.querySelector(".tk-devbar button:has(> .fa-plug)");
    if (usb) return void usb.click();
    if (box.querySelector(".tk-devbar .text-bg-success")) return; // schon verbunden
    await new Promise((r) => setTimeout(r, 100));
  }
}

// „Neu aufspielen“ = neueste Version, „Ältere Version“ = erste ältere aus der Liste (Liste lädt evtl. noch)
function quelleWaehlen(box, teil, versuch = 0) {
  const s = box.querySelector('select[id$="-src"]');
  if (!s || teil === "sicher") return;
  const opt = teil === "neu" ? s.options[0] : s.querySelector("optgroup option");
  if (!opt) return void (versuch < 10 && setTimeout(() => box.dataset.kabel === teil && quelleWaehlen(box, teil, versuch + 1), 800));
  if (s.value !== opt.value) {
    s.value = opt.value;
    s.dispatchEvent(new Event("change", { bubbles: true }));
  }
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
    b.addEventListener("click", () => b.dataset.lang !== sprache() && spracheSetzen(b.dataset.lang));
  });
  if (istPC()) document.body.classList.add("tk-pc");
  hostEinrichten(verbindenZeigen, appZeilen);
  $("#tk-kopfstatus").addEventListener("click", verbindenZeigen);
  setInterval(usbNachsehen, 2000);
  beiAenderung(() => {
    funkZeigen();
    kopfStatus();
    const st = status();
    // Aktives Gerät ist ein anderer Typ (M5/SX/GAT): Werkzeug dieses Typs öffnen
    const g = st.verbunden && geraet(st.geraet);
    if (g && g !== gewaehlt) {
      gewaehlt = g;
      localStorage.setItem("tk-geraet", g.id);
      return oeffne(seite);
    }
    if (seite === "start") startSeite();
    else werkzeugKopf();
  });
  kopfStatus();
  setInterval(() => document.querySelector(".tk-loader") && kopfStatus(), 2000); // „Per Kabel verbunden“ aktuell halten
  menue();
  startSeite();
  appUpdateEinrichten();
  for (const g of GERAETE)
    neuesteVersion(g)
      .then((v) => (versionen[g.id] = v))
      .catch(() => (versionen[g.id] = t("offline")))
      .finally(() => seite === "start" && startSeite());
}

start();
