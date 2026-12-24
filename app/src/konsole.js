// Gerätekonsole (Menü „Gerät“ → „Konsole“): Befehle wie help, info, status, update an das Gerät schicken und die Antwort lesen.
// Der Text kommt fertig aus der Firmware (KiraCli in M5, SX und GAT gleich), das Programm zeigt ihn nur an.
//   Anfrage auf Port 287: "c|<Befehl>", Antwort: "c|zeile\nzeile…" (ein oder mehrere Pakete), am Ende "c|end".
//   Zeile mit Tab = Name und Wert, ohne Tab = Text. Eingaben mit „|“ gehen unverändert ans Gerät (rohe Kira-Befehle).
import { leitungFuer, NUR_EINSTELLUNGEN } from "./verbindung.js";
import { versionen, versionenHolen, neuer } from "./firmware.js";
import { t } from "./sprache.js";

const PORT = 287;
const SCHNELL = ["help", "info", "status", "update", "neustart"];
const NEUSTART = /^(neustart|reboot|restart)$/i;
const MAX_ZEILEN = 600;
const konsolen = new Map(); // Gerät (key) -> Konsole, die Ausgabe bleibt beim Seitenwechsel stehen
let zurFirmware = () => {};

function el(tag, attr = {}, ...kinder) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attr)) {
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...kinder.flat().filter((k) => k != null && k !== false));
  return e;
}
const icon = (n) => el("i", { class: `fa-solid ${n}`, "aria-hidden": "true" });

// Antippen nimmt dem Eingabefeld den Fokus nicht weg: Sonst klappt die Tastatur zu und der Knopf rutscht unter dem Finger weg
const halten = (e) => e.preventDefault();

// Höhe messen statt schätzen (Kopf und Menü sind je nach Schriftgröße, Geräteliste und Handy verschieden hoch): Die Eingabe
// endet immer über dem Menü. Bleibt mit offener Tastatur zu wenig Platz, rückt die Konsole nach oben und das Menü verschwindet.
const MIN_HOEHE = 260;
function anpassen() {
  const k = [...konsolen.values()].find((x) => !x.box.hidden && x.box.offsetParent);
  const vv = window.visualViewport;
  const hoch = vv && vv.scale === 1 ? vv.height : window.innerHeight;
  const oben = k ? k.box.getBoundingClientRect().top + window.scrollY : 0;
  const menue = document.getElementById("tk-menue");
  const tippt = document.body.classList.contains("tk-kon-tippt");
  if (menue?.offsetHeight) menueHoch = menue.offsetHeight;
  else if (!tippt) menueHoch = 0; // eingebettet ohne Menü
  const frei = hoch - oben - menueHoch - 12;
  const eng = !!k && document.activeElement === k.eingabe && frei < MIN_HOEHE;
  document.body.classList.toggle("tk-kon-tippt", eng);
  if (!k) return;
  const rand = parseFloat(getComputedStyle(document.querySelector(".tk-kopf")).paddingTop) || 6; // Abstand zur Statusleiste des Handys
  const unten = k.ausgabe.scrollHeight - k.ausgabe.scrollTop - k.ausgabe.clientHeight < 40;
  const h = `${Math.floor(eng ? Math.max(180, hoch - rand - 6) : Math.max(MIN_HOEHE, frei))}px`;
  if (k.box.style.height !== h) k.box.style.height = h;
  if (unten) k.ausgabe.scrollTop = k.ausgabe.scrollHeight;
  if (eng) window.scrollTo(0, oben - rand);
}
let menueHoch = 0;
let geplant = 0;
const planen = () => {
  cancelAnimationFrame(geplant);
  geplant = requestAnimationFrame(anpassen);
};

class Konsole {
  constructor(key) {
    this.key = key;
    this.frage = null; // laufender Befehl { text, roh, hilfe, zeilen, uhr }
    this.verlauf = [];
    this.stelle = 0;
    this.ausgabe = el("div", { class: "tk-kon-aus", role: "log", "aria-live": "polite", tabindex: "0", "aria-label": t("kAusgabe") }, el("div", { class: "tk-kon-t" }, t("kBegruessung")));
    this.eingabe = el("input", { class: "form-control", type: "text", placeholder: t("kEingabe"), "aria-label": t("kEingabe"), autocomplete: "off", autocapitalize: "off", autocorrect: "off", spellcheck: "false", enterkeyhint: "send", maxlength: "200", onkeydown: (e) => this.taste(e), onfocus: planen, onblur: planen });
    this.box = el(
      "div",
      { class: "tk-konsole" },
      this.ausgabe,
      el("div", { class: "tk-kon-schnell" }, SCHNELL.map((b) => el("button", { type: "button", onmousedown: halten, onclick: () => this.antippen(b) }, b))),
      el(
        "form",
        {
          onsubmit: (e) => {
            e.preventDefault();
            const text = this.eingabe.value.trim();
            this.eingabe.value = "";
            if (text) this.los(text);
          },
        },
        this.eingabe,
        el("button", { type: "submit", onmousedown: halten, class: "btn btn-primary", "aria-label": t("kSenden"), title: t("kSenden") }, icon("fa-paper-plane")),
      ),
    );
  }
  // Pfeil hoch/runter: frühere Befehle
  taste(e) {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    this.stelle = Math.max(0, Math.min(this.verlauf.length, this.stelle + (e.key === "ArrowUp" ? -1 : 1)));
    this.eingabe.value = this.verlauf[this.stelle] ?? "";
  }
  antippen(befehl) {
    if (NEUSTART.test(befehl) && !confirm(t("kNeustartFrage"))) return;
    this.los(befehl);
  }
  zeile(...kinder) {
    const unten = this.ausgabe.scrollHeight - this.ausgabe.scrollTop - this.ausgabe.clientHeight < 40;
    this.ausgabe.append(...kinder);
    while (this.ausgabe.childElementCount > MAX_ZEILEN) this.ausgabe.firstElementChild.remove();
    if (unten) this.ausgabe.scrollTop = this.ausgabe.scrollHeight;
  }
  text(s, art = "") {
    this.zeile(el("div", { class: `tk-kon-t ${art}`.trim() }, s));
  }
  // Eine Zeile vom Gerät. In der Hilfe ist jeder Befehl antippbar
  antwort(s) {
    const i = s.indexOf("\t");
    if (i < 0) return this.text(s);
    const name = s.slice(0, i),
      wert = s.slice(i + 1);
    if (!name) return this.text(wert);
    const wort = name.split(" ")[0];
    const links = this.frage?.hilfe
      ? el("button", { type: "button", onmousedown: halten, onclick: () => (name === wort ? this.antippen(wort) : this.vorlegen(wort)) }, name)
      : el("b", {}, name);
    this.zeile(el("div", { class: `tk-kon-z${this.frage?.hilfe ? " hilfe" : ""}` }, links, el("span", {}, wert)));
  }
  // Befehl mit Auswahl, z. B. „live [an|aus]“: ins Feld schreiben, den Rest tippt der Nutzer
  vorlegen(wort) {
    this.eingabe.value = wort + " ";
    this.eingabe.focus();
  }

  // Eigene Sitzung auf der bestehenden Verbindung. Nach einem Neustart des Geräts ist es eine neue Leitung
  async sitzung() {
    const v = leitungFuer(this.key);
    if (!v) return null;
    if (this.device && v.virtuelle.has(this.transport)) return this.device;
    const { MeshDevice } = await import("@meshtastic/core");
    if (this.device && v.virtuelle.has(this.transport)) return this.device;
    this.device?.complete?.();
    const transport = (this.transport = v.virtuell());
    const d = (this.device = new MeshDevice(transport, NUR_EINSTELLUNGEN)); // startet der M5 am USB neu, meldet sie sich damit neu an
    d.myNodeInfo.myNodeNum = v.num; // schon bekannt, das Gerät muss dafür nicht noch einmal ausgelesen werden
    d.events.onMyNodeInfo.subscribe((i) => (d.myNodeInfo.myNodeNum = i.myNodeNum));
    d.events.onDeviceStatus.subscribe((s) => {
      if (s !== 2 || this.transport !== transport) return;
      this.device = this.transport = null;
      if (this.frage) this.fertig();
      this.text(t("kWeg"), "warn");
    });
    d.events.onMeshPacket.subscribe((p) => {
      const x = p?.payloadVariant?.case === "decoded" ? p.payloadVariant.value : null;
      if (x?.portnum === PORT) this.vomGeraet(new TextDecoder().decode(x.payload));
    });
    return d;
  }
  async los(befehl) {
    if (this.frage) this.fertig(); // die Antwort auf den vorigen Befehl steht noch aus: nicht länger darauf warten
    if (this.verlauf.at(-1) !== befehl) this.verlauf.push(befehl);
    this.stelle = this.verlauf.length;
    this.zeile(el("div", { class: "tk-kon-ein" }, `> ${befehl}`));
    this.ausgabe.scrollTop = this.ausgabe.scrollHeight;
    const roh = befehl.includes("|");
    const frage = (this.frage = { text: befehl, roh, hilfe: /^(help|hilfe|\?)$/i.test(befehl), zeilen: 0 });
    const d = await this.sitzung().catch(() => null);
    if (this.frage !== frage) return;
    if (!d) {
      this.fertig();
      return this.text(t("kNichtVerbunden"), "warn");
    }
    this.warten(roh ? 4000 : 9000);
    // Kira-Befehle bekommen nie eine Bestätigung: nicht darauf warten
    d.sendPacket(new TextEncoder().encode(roh ? befehl : `c|${befehl}`), PORT, "self", 0, false, false).catch(() => {});
  }
  warten(ms) {
    const frage = this.frage;
    clearTimeout(frage.uhr);
    frage.uhr = setTimeout(() => {
      if (this.frage !== frage) return;
      this.fertig();
      if (!frage.zeilen) this.ohneAntwort(frage.roh);
    }, ms);
  }
  fertig() {
    clearTimeout(this.frage?.uhr);
    this.frage = null;
  }
  ohneAntwort(roh) {
    this.text(t("kKeineAntwort"), "warn");
    if (!roh) this.alteFirmware();
  }
  alteFirmware() {
    this.text(t("kAlt"));
    this.firmwareKnopf();
  }
  firmwareKnopf() {
    this.zeile(el("div", {}, el("button", { type: "button", class: "btn btn-sm btn-outline-info", onclick: () => zurFirmware() }, icon("fa-microchip"), ` ${t("kZurFirmware")}`)));
  }
  vomGeraet(s) {
    const frage = this.frage;
    if (!frage) return;
    if (frage.roh) {
      frage.zeilen++;
      return this.text(s);
    }
    if (!s.startsWith("c|")) {
      // Firmware ohne Konsole kennt „c|…“ nicht
      if (!frage.zeilen && s.startsWith("err|unbekannter Befehl")) {
        this.fertig();
        this.alteFirmware();
      }
      return;
    }
    if (s === "c|end") {
      if (/^(update|upd)$/i.test(frage.text) && leitungFuer(this.key)?.geraet === "gat") this.gatUpdate();
      return this.fertig();
    }
    for (const z of s.slice(2).split("\n")) if (z) this.antwort(z);
    frage.zeilen++;
    this.warten(60000); // „update“ fragt erst im Internet nach, das Ergebnis kommt später
  }
  // Das GAT hat kein WLAN und kann nicht selbst nachsehen: das Programm sucht die neueste Version
  async gatUpdate() {
    await versionenHolen().catch(() => {});
    const neu = versionen.gat,
      ist = leitungFuer(this.key)?.version;
    if (!/^v?\d/.test(neu || "")) return this.text(t("kKeinNetz"), "warn");
    this.zeile(el("div", { class: "tk-kon-z" }, el("b", {}, t("neueste")), el("span", {}, neu)));
    if (!ist || neuer(neu, ist)) this.firmwareKnopf();
    else this.text(t("kAktuell"), "gut");
  }
}

export function konsoleZeigen(bereich, key) {
  konsoleVerstecken();
  if (!key) return;
  let k = konsolen.get(key);
  if (!k) konsolen.set(key, (k = new Konsole(key)));
  if (k.box.parentNode !== bereich) bereich.append(k.box);
  k.box.hidden = false;
  anpassen();
  k.ausgabe.scrollTop = k.ausgabe.scrollHeight;
}
export function konsoleVerstecken() {
  for (const k of konsolen.values()) k.box.hidden = true;
  document.body.classList.remove("tk-kon-tippt");
}
export function konsoleEinrichten(oeffneFirmware) {
  zurFirmware = oeffneFirmware;
  window.addEventListener("resize", planen);
  window.visualViewport?.addEventListener("resize", planen);
  // Geräte-Chips kommen dazu, Schriften werden geladen, Kopf bricht um
  new ResizeObserver(planen).observe(document.body);
}
