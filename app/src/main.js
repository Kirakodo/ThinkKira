import "bootstrap/dist/css/bootstrap.min.css";
import "@fortawesome/fontawesome-free/css/all.min.css";
import "./style.css";
import { GERAETE, geraet } from "./geraete.js";
import { proxyEinrichten, neuesteVersion } from "./quelle.js";
import { plattformName, kann, istPC } from "./plattform.js";
import { waehlerEinrichten } from "./waehler.js";
import { zeigen, alleVerstecken } from "./werkzeuge.js";
import { geraeteSuchen, sucheMoeglich, wlanHost } from "./netz.js";
import { verbinden, trennen, status, gemerkt, vergessen, beiAenderung, hostEinrichten, aktivSetzen, usbFreigeben, usbZurueck } from "./verbindung.js";
import { bleBrueckeEinrichten } from "./ble-bruecke.js";
import { updateBereich } from "./update.js";
import { ortungSeite, ortungVerstecken } from "./ortung.js";
import { appUpdateEinrichten, appUpdateSuchen, appUpdateMoeglich } from "./appupdate.js";
import { t, sprache, spracheSetzen } from "./sprache.js";

const $ = (s) => document.querySelector(s);
const MENUE = [
  { art: "start", icon: "fa-house" },
  { art: "ortung", icon: "fa-location-crosshairs" },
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
  nav.replaceChildren(
    ...MENUE.map((m) =>
      el(
        "button",
        { type: "button", class: m.art === seite ? "aktiv" : "", "aria-current": m.art === seite ? "page" : false, onclick: () => oeffne(m.art) },
        icon(m.icon),
        el("span", {}, t(m.text || m.art)),
      ),
    ),
  );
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

// WLAN-Suche: null = noch nicht gesucht, "sucht", Array = Ergebnis, Error = Fehler
let suche = null;
let verbFehler = "";

async function verbindeMit(art, ziel, geraetId) {
  verbFehler = "";
  try {
    await verbinden(art, ziel, geraetId);
    const g = geraet(status().geraet);
    if (g && g !== gewaehlt) waehle(g);
  } catch (e) {
    
    if (!/cancel|abgebrochen|No port selected|User cancelled|NotFoundError/i.test(String(e?.message || e) + e?.name)) verbFehler = e?.message || String(e);
  }
  if (seite === "start") startSeite();
}

async function suchen() {
  suche = "sucht";
  startSeite();
  try {
    suche = await geraeteSuchen(4000);
  } catch (e) {
    suche = e instanceof Error ? e : new Error(String(e));
  }
  if (seite === "start") startSeite();
}

const ART_ICON = { wlan: "fa-wifi", ble: "fa-bluetooth-b", serial: "fa-usb" };
const ART_TEXT = { wlan: "wlan", ble: "bluetooth", serial: "usb" };

// Panel „Gerät verbinden“: einmal verbinden, Gerät wird gemerkt und im Hintergrund neu verbunden
function verbindungPanel() {
  const k = kann();
  const st = status();
  const wlanGeht = gewaehlt.verbindung.includes("wlan");

  // Alle verbundenen Geräte; eines ist aktiv (das bearbeiten die Werkzeuge)
  const verb = st.liste.filter((x) => x.verbunden);
  const zeile = (x) =>
    el(
      "div",
      { class: `tk-verbunden gut${x.aktiv && verb.length > 1 ? " aktiv" : ""}` },
      el("span", { class: "tk-punkt" }),
      el("div", { class: "tk-v-text" }, el("b", {}, x.name || t("gVerbunden")), el("small", {}, [t(ART_TEXT[x.art]), geraet(x.geraet)?.name, x.version && "v" + x.version.replace(/^v/, "")].filter(Boolean).join(" · "))),
      verb.length > 1
        ? x.aktiv
          ? el("span", { class: "badge text-bg-primary" }, t("gAktiv"))
          : el("button", { type: "button", class: "btn btn-sm btn-outline-primary", onclick: () => aktivSetzen(x.id) }, t("gBearbeiten"))
        : null,
      el("button", { type: "button", class: "btn btn-sm btn-outline-secondary", title: t("uTrennen"), "aria-label": t("uTrennen"), onclick: async () => (await trennen(x.id), startSeite()) }, icon("fa-plug-circle-xmark")),
    );
  const kopf = el(
    "div",
    { class: "tk-verb-liste" },
    verb.map(zeile),
    st.verbindet
      ? el("div", { class: "tk-verbunden laeuft" }, el("span", { class: "spinner-border spinner-border-sm" }), el("div", { class: "tk-v-text" }, el("b", {}, t("gVerbindet"))))
      : null,
    !verb.length && !st.verbindet
      ? el("div", { class: "tk-verbunden" }, el("span", { class: "tk-punkt aus" }), el("div", { class: "tk-v-text" }, el("b", {}, t("gNicht")), el("small", {}, gemerkt().length ? t("gSuchtHintergrund") : "")))
      : null,
  );

  // Neu verbinden: WLAN / Bluetooth / USB
  const feld = el("input", { class: "form-control form-control-sm", type: "text", inputmode: "url", placeholder: "192.168.1.50", value: wlanHost(), "aria-label": t("adresse") });
  const perWlan = () => feld.value.trim() && verbindeMit("wlan", { host: feld.value.trim() }, gewaehlt.id);
  feld.addEventListener("keydown", (e) => e.key === "Enter" && perWlan());
  const aus = st.verbindet && !verb.length;
  const knoepfe = el(
    "div",
    { class: "tk-u-knoepfe" },
    k.bluetooth ? el("button", { type: "button", class: "btn btn-sm btn-outline-primary", disabled: aus, onclick: () => verbindeMit("ble", {}, gewaehlt.id) }, icon("fa-bluetooth-b"), ` ${t("bluetooth")}`) : null,
    k.usb && gewaehlt.verbindung.includes("usb") ? el("button", { type: "button", class: "btn btn-sm btn-outline-primary", disabled: aus, onclick: () => verbindeMit("serial", {}, gewaehlt.id) }, icon("fa-usb"), ` ${t("usb")}`) : null,
  );
  const treffer = (d) => {
    const g = GERAETE.find((x) => x.id === d.model);
    return el(
      "button",
      { type: "button", class: "tk-treffer", disabled: aus, onclick: () => verbindeMit("wlan", { host: d.host }, g?.id) },
      el("span", { class: "tk-chip" }, g ? g.name.replace(/^ThinkKira\s*/i, "") || g.name : "?"),
      el("span", { class: "tk-t-name" }, d.kurzname || d.name),
      el("span", { class: "tk-t-info" }, [d.host, d.version].filter(Boolean).join(" · ")),
      icon("fa-link"),
    );
  };
  let ergebnis = null;
  if (suche === "sucht") ergebnis = el("div", { class: "tk-hinweis" }, el("span", { class: "spinner-border spinner-border-sm me-2" }), t("sucht"));
  else if (suche instanceof Error) ergebnis = el("div", { class: "tk-hinweis text-danger" }, `${t("sucheFehler")} ${suche.message}`);
  else if (Array.isArray(suche)) ergebnis = suche.length ? el("div", { class: "tk-treffer-liste" }, suche.map(treffer)) : el("div", { class: "tk-hinweis" }, t("nichtsGefunden"));

  // Gemerkte Geräte
  const liste = gemerkt();
  const gemerktListe = liste.length
    ? el(
        "div",
        { class: "tk-gemerkt" },
        el("div", { class: "tk-label" }, t("gGemerkt").toUpperCase()),
        liste.map((e) => {
          const aktiv = verb.some((x) => x.id === e.id || (x.name && x.name === e.name && x.geraet === e.geraet));
          return el(
            "div",
            { class: `tk-g-zeile${aktiv ? " aktiv" : ""}` },
            icon(ART_ICON[e.art] || "fa-microchip"),
            el("div", { class: "tk-v-text" }, el("b", {}, e.name || e.host || e.id), el("small", {}, [geraet(e.geraet)?.name, e.host || e.ip].filter(Boolean).join(" · "))),
            aktiv
              ? icon("fa-check")
              : el("button", { type: "button", class: "btn btn-sm btn-primary", disabled: aus, title: t("gVerbinden"), onclick: () => verbindeMitGemerkt(e) }, icon("fa-link")),
            el("button", { type: "button", class: "btn btn-sm btn-outline-secondary", title: t("gVergessen"), "aria-label": t("gVergessen"), onclick: () => (vergessen(e.id), startSeite()) }, icon("fa-trash-can")),
          );
        }),
      )
    : null;

  return el(
    "div",
    { class: "tk-panel tk-verbindung", id: "tk-verbindung" },
    el("div", { class: "tk-label" }, t("gTitel").toUpperCase()),
    kopf,
    verbFehler ? el("div", { class: "tk-hinweis text-danger" }, `${t("uFehler")} ${verbFehler}`) : null,
    gemerktListe,
    el("div", { class: "tk-label" }, t("gNeu").toUpperCase()),
    wlanGeht
      ? el(
          "div",
          { class: "tk-wlan" },
          el("label", { class: "tk-label" }, icon("fa-wifi"), ` ${t("wlan")} `, el("small", { class: "tk-standard" }, t("standard"))),
          el("div", { class: "tk-wlan-zeile" }, feld, el("button", { type: "button", class: "btn btn-sm btn-primary", disabled: aus, onclick: perWlan }, t("gVerbinden"))),
          sucheMoeglich() ? el("button", { type: "button", class: "btn btn-sm btn-outline-info tk-suchen", disabled: suche === "sucht", onclick: suchen }, icon("fa-magnifying-glass"), ` ${t("suchen")}`) : null,
          ergebnis,
        )
      : null,
    knoepfe,
    el("small", { class: "tk-hinweis" }, t(wlanGeht ? "gHinweis" : "verbindenHinweisGat")),
  );
}

// Gemerktes Gerät: WLAN direkt; Bluetooth/USB über das Auswahlfenster (Browser verlangt einen Klick)
function verbindeMitGemerkt(e) {
  if (e.art === "wlan") return verbindeMit("wlan", { host: e.host }, e.geraet);
  if (e.art === "ble" && navigator.bluetooth?.tkGeraet && e.bleId) return verbindeMit("ble", { ble: navigator.bluetooth.tkGeraet(e.bleId, e.name) }, e.geraet);
  return verbindeMit(e.art, {}, e.geraet);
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
  if (!b) return;
  b.className = `tk-kopfstatus${st.verbunden ? " gut" : st.verbindet ? " laeuft" : ""}`;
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
  kopf.replaceChildren(...[seite === "ortung" ? null : el("span", { class: "tk-chip" }, gewaehlt.name), el("span", {}, t(seite === "loader" ? "firmware" : seite))].filter(Boolean));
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
    auStand = "sucht";
    startSeite();
    const neu = await appUpdateSuchen();
    auStand = neu ? "" : "aktuell";
    startSeite();
    if (neu) window.scrollTo({ top: 0, behavior: "smooth" });
  });
  return b;
}

function startSeite() {
  const kachel = (art, ic, beschr) =>
    el("button", { type: "button", class: "tk-kachel", onclick: () => oeffne(art) }, icon(ic), el("span", { class: "tk-k-titel" }, t(art === "loader" ? "firmware" : art)), el("span", { class: "tk-k-text" }, t(beschr)));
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
}

function waehle(g) {
  gewaehlt = g;
  localStorage.setItem("tk-geraet", g.id);
  startSeite();
}

function oeffne(art) {
  seite = art;
  document.body.dataset.seite = art;
  usbZurueck(); // war „Mit Kabel“ offen: USB-Gerät wieder verbinden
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
  if (art === "ortung") {
    alleVerstecken();
    const o = ortungSeite();
    if (o.parentNode !== bereich) bereich.append(o);
    o.hidden = false;
    window.scrollTo(0, 0);
    return;
  }
  if (art === "loader") kopf.after(updateBereich(gewaehlt, versionen[gewaehlt.id]));
  bereich.querySelector(".tk-nichtverb")?.remove();
  // Werkzeuge mit Gerät: nur ein schmaler Hinweis, verbunden wird zentral (Start)
  if (["config", "designer", "karte"].includes(art))
    kopf.after(el("div", { class: "tk-nichtverb" }, icon("fa-link-slash"), el("span", {}, t("gNicht")), el("button", { type: "button", class: "btn btn-sm btn-outline-primary", onclick: verbindenZeigen }, icon("fa-house"), ` ${t("gZumStart")}`)));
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
        usbZurueck();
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

// Mit Kabel: Gerät vorwählen (gemerktes USB-Gerät dieses Typs, sonst der einzige Anschluss) und den Loader verbinden lassen.
// Läuft noch im Tipp auf die Zeile (Browser verlangt einen Klick für USB).
async function kabelVerbinden(box, frei) {
  const e = gemerkt().find((x) => x.art === "serial" && x.geraet === gewaehlt.id && x.usb) || gemerkt().find((x) => x.art === "serial" && x.usb);
  window.thinkkira?.usbVorwahl?.(e?.usb ? { vendorId: e.usb.vendorId, productId: e.usb.productId } : {});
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
  hostEinrichten(verbindenZeigen);
  $("#tk-kopfstatus").addEventListener("click", verbindenZeigen);
  beiAenderung(() => {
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
