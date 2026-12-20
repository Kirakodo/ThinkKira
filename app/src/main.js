import "bootstrap/dist/css/bootstrap.min.css";
import "@fortawesome/fontawesome-free/css/all.min.css";
import "./style.css";
import { GERAETE, geraet } from "./geraete.js";
import { proxyEinrichten, neuesteVersion } from "./quelle.js";
import { plattformName, kann, istPC } from "./plattform.js";
import { waehlerEinrichten } from "./waehler.js";
import { zeigen, alleVerstecken, alleSchliessen } from "./werkzeuge.js";
import { geraeteSuchen, sucheMoeglich, wlanHost, wlanHostSetzen } from "./netz.js";
import { bleBrueckeEinrichten } from "./ble-bruecke.js";
import { updateBereich } from "./update.js";
import { appUpdateEinrichten } from "./appupdate.js";
import { t, sprache, spracheSetzen } from "./sprache.js";

const $ = (s) => document.querySelector(s);
const MENUE = [
  { art: "start", icon: "fa-house" },
  { art: "loader", icon: "fa-microchip", text: "firmware" },
  { art: "config", icon: "fa-sliders" },
  { art: "designer", icon: "fa-pen-ruler" },
  { art: "karte", icon: "fa-map-location-dot" },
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

function hostUebernehmen(host, g) {
  if (wlanHostSetzen(host)) alleSchliessen();
  if (g && g !== gewaehlt) waehle(g);
  else startSeite();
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

function verbindungPanel() {
  const k = kann();
  const wlanGeht = gewaehlt.verbindung.includes("wlan");
  const verb = (art) => {
    const geht = gewaehlt.verbindung.includes(art) && k[art];
    const hinweis = !gewaehlt.verbindung.includes(art) ? t("nichtBeim") : !k[art] ? t("nurPC") : art === "wlan" ? t("standard") : "";
    return el("li", { class: geht ? "" : "aus" }, icon(art === "wlan" ? "fa-wifi" : art === "bluetooth" ? "fa-bluetooth-b" : "fa-usb"), ` ${t(art)} `, hinweis && el("small", { class: art === "wlan" && geht ? "tk-standard" : "" }, hinweis));
  };
  const feld = el("input", { class: "form-control form-control-sm", type: "text", inputmode: "url", placeholder: "192.168.1.50", value: wlanHost(), "aria-label": t("adresse") });
  const nehmen = () => hostUebernehmen(feld.value);
  feld.addEventListener("keydown", (e) => e.key === "Enter" && nehmen());
  const treffer = (d) => {
    const g = GERAETE.find((x) => x.id === d.model);
    const aktiv = d.host === wlanHost();
    return el(
      "button",
      { type: "button", class: `tk-treffer${aktiv ? " aktiv" : ""}`, onclick: () => hostUebernehmen(d.host, g) },
      el("span", { class: "tk-chip" }, g ? g.name.replace(/^ThinkKira\s*/i, "") || g.name : "?"),
      el("span", { class: "tk-t-name" }, d.kurzname || d.name),
      el("span", { class: "tk-t-info" }, [d.host, d.version].filter(Boolean).join(" · ")),
      aktiv ? icon("fa-check") : null,
    );
  };
  let ergebnis = null;
  if (suche === "sucht") ergebnis = el("div", { class: "tk-hinweis" }, el("span", { class: "spinner-border spinner-border-sm me-2" }), t("sucht"));
  else if (suche instanceof Error) ergebnis = el("div", { class: "tk-hinweis text-danger" }, `${t("sucheFehler")} ${suche.message}`);
  else if (Array.isArray(suche)) ergebnis = suche.length ? el("div", { class: "tk-treffer-liste" }, suche.map(treffer)) : el("div", { class: "tk-hinweis" }, t("nichtsGefunden"));
  return el(
    "div",
    { class: "tk-panel" },
    el("div", { class: "tk-label" }, t("verbindungen").toUpperCase()),
    el("ul", { class: "tk-verb" }, ["wlan", "bluetooth", "usb"].map(verb)),
    wlanGeht
      ? el(
          "div",
          { class: "tk-wlan" },
          el("label", { class: "tk-label" }, t("adresse")),
          el("div", { class: "tk-wlan-zeile" }, feld, el("button", { type: "button", class: "btn btn-sm btn-primary", onclick: nehmen }, t("uebernehmen"))),
          sucheMoeglich() ? el("button", { type: "button", class: "btn btn-sm btn-outline-info tk-suchen", disabled: suche === "sucht", onclick: suchen }, icon("fa-magnifying-glass"), ` ${t("suchen")}`) : null,
          ergebnis,
        )
      : null,
    el("small", { class: "tk-hinweis" }, t(wlanGeht ? "verbindenHinweis" : "verbindenHinweisGat")),
  );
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
          kachel("loader", "fa-microchip", "wFirmware"),
          kachel("config", "fa-sliders", "wConfig"),
          kachel("designer", "fa-pen-ruler", "wDesigner"),
          kachel("karte", "fa-map-location-dot", "wKarte"),
        ),
      ),
      el(
        "aside",
        { class: "tk-status" },
        el("div", { class: "tk-panel" }, el("div", { class: "tk-label" }, t("status").toUpperCase()), el("div", {}, `${t("gewaehlt")}: `, el("b", {}, gewaehlt.name)), el("div", {}, `${t("neueste")}: `, versionen[gewaehlt.id] ?? t("laedt")), el("div", {}, `${t("plattform")}: ${plattformName()}`)),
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
  menue();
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
  kopf.replaceChildren(el("span", { class: "tk-chip" }, gewaehlt.name), el("span", {}, t(art === "loader" ? "firmware" : art)));
  if (art === "loader") kopf.after(updateBereich(gewaehlt, versionen[gewaehlt.id]));
  if (art === "loader" && gewaehlt.flashen && !kann().usb) bereich.querySelector(".tk-update").after(el("div", { class: "alert alert-info tk-fehlt" }, t("flashenNurPC")));
  if (!zeigen(gewaehlt, art, bereich, { laden: t("laden"), fehler: t("fehler") })) bereich.append(el("div", { class: "alert alert-secondary tk-fehlt" }, t("fehlt")));
  window.scrollTo(0, 0);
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
