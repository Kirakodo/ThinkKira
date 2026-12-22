// „Update ohne Kabel“ auf der Seite Firmware.
// M5/SX: Programm verbindet sich (WLAN, Bluetooth oder USB) und sendet „upd|check“ / „upd|go“ auf Port 287.
//        Das Gerät lädt die neue Firmware dann selbst per WLAN aus dem GitHub-Release (braucht Internet im WLAN).
// GAT:   Bluetooth-Update (Nordic-DFU) mit thinkkira-gat-ota.zip, nur in der Android-App. Am PC per USB im Werkzeug.
import { t } from "./sprache.js";
import { haken } from "./animation.js";
import { kann, istAndroid } from "./plattform.js";
import { wlanHost } from "./netz.js";
import { holeBytes } from "./quelle.js";

function el(tag, attr = {}, ...kinder) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attr)) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...kinder.flat().filter((k) => k != null && k !== false));
  return e;
}
const icon = (n) => el("i", { class: `${/fa-(bluetooth|usb)/.test(n) ? "fa-brands" : "fa-solid"} ${n}`, "aria-hidden": "true" });
const setze = (box, ...k) => box.replaceChildren(...k.filter(Boolean));
const vNorm = (v) => (v ? "v" + String(v).replace(/^v/, "") : "");

// Firmware im Heimnetz bereitstellen (PC: Hauptprogramm, Android: Plugin TkNetz) – für Geräte ohne Internet
const netzPlugin = () => window.Capacitor?.Plugins?.TkNetz;
const kannBereitstellen = () => !!window.thinkkira?.bereitstellen || (istAndroid() && !!netzPlugin());
const bereitstellen = (a) => (window.thinkkira?.bereitstellen ? window.thinkkira.bereitstellen(a) : netzPlugin().bereitstellen(a));
const bereitstellung = () => (window.thinkkira?.bereitstellung ? window.thinkkira.bereitstellung() : netzPlugin().bereitstellung());

// Kopf der Karte: Titel + „i“; der lange Erklärtext klappt erst auf Tipp auf (offen = gleich sichtbar)
function kopf(text, offen = false) {
  const hilfe = el("p", { class: "tk-hinweis tk-u-hilfe", hidden: !offen }, text);
  const i = el("button", { type: "button", class: "tk-i", title: t("uHilfe"), "aria-expanded": String(offen), onclick: () => {
    hilfe.hidden = !hilfe.hidden;
    i.setAttribute("aria-expanded", String(!hilfe.hidden));
  } }, icon("fa-circle-info"));
  return [el("div", { class: "tk-u-kopf" }, el("div", { class: "tk-label" }, t("uTitel").toUpperCase()), i), hilfe];
}

// Daten fließen zum Gerät: sichtbar, solange der Status davor „sendet“ hat (animation.css)
const fluss = () => el("div", { class: "tk-fluss", "aria-hidden": "true" }, icon("fa-cloud-arrow-down"), el("span"), icon("fa-microchip"));

const bereiche = new Map(); // Gerät -> Element (bleibt beim Seitenwechsel erhalten)

export function updateBereich(g, neueste) {
  if (!bereiche.has(g.id)) bereiche.set(g.id, g.id === "gat" ? gatBereich(g) : espBereich(g));
  const b = bereiche.get(g.id);
  b.neueste?.(neueste);
  return b;
}

// ---------- M5 / SX ----------
function espBereich(g) {
  let link = null;
  let geraetVersion = "";
  let letzte = "";
  const status = el("div", { class: "tk-u-status" }, t("uNichtVerbunden"));
  const info = el("div", { class: "tk-u-info" });
  const aktionen = el("div", { class: "tk-u-knoepfe" });
  const k = kann();
  const zeig = (text, art = "") => {
    status.className = `tk-u-status ${art}`;
    status.textContent = text;
    if (/fertig/.test(art)) status.prepend(haken());
  };
  const infoZeigen = () =>
    info.replaceChildren(
      el("div", { class: "tk-u-kachel" }, el("span", {}, t("uAufGeraet")), el("b", {}, geraetVersion || "–")),
      el("div", { class: `tk-u-kachel${letzte && geraetVersion && letzte !== geraetVersion ? " neu" : ""}` }, el("span", {}, t("uNeueste")), el("b", {}, letzte || "–")),
    );

  const knopf = (txt, ic, fn, cls = "btn-primary") => el("button", { type: "button", class: `btn ${cls}`, onclick: fn }, icon(ic), ` ${txt}`);
  // Verbindung kommt vom Programm (Start → Gerät verbinden); hier nur mitbenutzen
  const host = () => window.ThinkKiraHost;
  const verbindenKnoepfe = () => {
    if (host()?.verbunden) return void verbinden("host");
    if (lauf) return; // Gerät startet gerade neu: „Update läuft“ stehen lassen
    zeig(t("uNichtVerbunden"));
    setze(aktionen, knopf(t("gZumStart"), "fa-link", () => host()?.verbindenZeigen(), "btn-outline-primary tk-u-haupt"));
  };
  const updateKnoepfe = (verfuegbar) =>
    setze(aktionen,
      verfuegbar ? knopf(t("uJetzt"), "fa-download", () => senden("upd|go"), "btn-primary tk-u-haupt") : knopf(t("uSuchen"), "fa-rotate", () => senden("upd|check"), "btn-primary tk-u-haupt"),
      verfuegbar ? knopf(t("uSuchen"), "fa-rotate", () => senden("upd|check"), "btn-outline-secondary") : null,
      kannBereitstellen() ? knopf(t("uOhneInternet"), "fa-house-signal", ohneInternet, "btn-outline-secondary") : null,
    );

  // Laufendes Update: das Gerät startet neu und meldet sich nicht von selbst zurück. Deshalb regelmäßig nach der
  // Version fragen; bleibt es stumm, meldet sich das Programm neu an. Fertig, sobald die neue Version antwortet.
  let lauf = null; // { name, alt, seit, gehoert, weg, zurueck }
  let laufTimer = null;
  function laufStarten() {
    const jetzt = Date.now();
    lauf = { name: host()?.name, alt: geraetVersion, seit: jetzt, gehoert: jetzt, weg: false, zurueck: 0 };
    clearInterval(laufTimer);
    laufTimer = setInterval(laufPruefen, 5000);
  }
  function laufEnde(text, art) {
    lauf = null;
    lanLaeuft = false;
    clearInterval(laufTimer);
    clearInterval(beobachter);
    zeig(text, art);
    if (link?.connected) updateKnoepfe(!!letzte && !!geraetVersion && letzte !== geraetVersion);
    else verbindenKnoepfe();
  }
  function laufPruefen() {
    const jetzt = Date.now();
    if (jetzt - lauf.seit > 12 * 60 * 1000) return laufEnde(t("uKeineAntwort"), "schlecht");
    if (jetzt - lauf.seit < 9000 || !host()?.verbunden || host().name !== lauf.name) return; // Neustart kommt erst nach 4 s
    if (jetzt - lauf.gehoert > 20000) {
      lauf.weg = true;
      lauf.gehoert = jetzt;
      host().neuAnmelden?.();
    } else if (link?.connected) link.send("upd");
  }
  function laufAntwort(version) {
    if (host()?.name !== lauf.name) return;
    const jetzt = Date.now();
    lauf.gehoert = jetzt;
    if (version !== lauf.alt || (lauf.weg && version === letzte)) {
      geraetVersion = version;
      infoZeigen();
      return laufEnde(t("uInstalliert").replace("{v}", version), "gut fertig");
    }
    if (!lauf.weg) return;
    // Nach dem Neustart noch die alte Version: M5 hat nicht installiert; SX lädt im laufenden Betrieb, mehr Zeit geben
    lauf.zurueck ||= jetzt;
    if (jetzt - lauf.zurueck > (g.id === "m5" ? 30000 : 180000)) laufEnde(t("uNichtInstalliert").replace("{v}", version), "schlecht");
  }

  let lanLaeuft = false;
  let beobachter = null;
  async function ohneInternet() {
    if (!link?.connected) return verbindenKnoepfe();
    if (!confirm(t("uSicher"))) return;
    setze(aktionen);
    zeig(t("uLaedt"), "laeuft sendet");
    try {
      const name = g.dateien.update;
      const b = await bereitstellen({ quelle: `https://github.com/${g.repo}/releases/latest/download/${name}`, name, geraet: wlanHost() });
      lanLaeuft = true;
      zeig(t("uLanSende"), "laeuft sendet");
      link.send(`upd|lan|${b.url}`);
      clearInterval(beobachter);
      beobachter = setInterval(async () => {
        const st = await bereitstellung().catch(() => null);
        if (!st) return;
        if (st.fertig > 0) {
          clearInterval(beobachter);
          zeig(t("uLanFertig"), "gut");
        } else if (st.abrufe > 0) zeig(t("uLanHolt"), "laeuft sendet");
      }, 2000);
      setTimeout(() => clearInterval(beobachter), 15 * 60 * 1000);
    } catch (e) {
      zeig(`${t("uFehler")} ${e?.message || e}`, "schlecht");
      updateKnoepfe(false);
    }
  }

  function antwort(text) {
    if (!text.startsWith("u|")) return;
    const [, zustand, version, neu, ...rest] = text.split("|");
    let fehler = rest.join("|");
    if (lauf && !["start", "err", "error"].includes(zustand)) return laufAntwort(vNorm(version));
    if (lauf && zustand !== "start") {
      lauf = null;
      clearInterval(laufTimer);
    }
    if (lanLaeuft && zustand === "err") {
      lanLaeuft = false;
      clearInterval(beobachter);
      if (/upd\|check oder upd\|go/.test(fehler)) fehler = t("uLanAlt");
    }
    geraetVersion = vNorm(version);
    if (neu) letzte = vNorm(neu);
    infoZeigen();
    const texte = {
      idle: [t("uBereit"), ""],
      checking: [t("uSucht"), "laeuft"],
      none: [t("uAktuell"), "gut"],
      available: [t("uVerfuegbar"), "hinweis"],
      start: [lanLaeuft ? t("uLanStart") : t("uStartet"), "laeuft sendet"],
      error: [`${t("uFehler")} ${fehler || ""}`, "schlecht"],
      err: [`${t("uFehler")} ${fehler || ""}`, "schlecht"],
    }[zustand] || [text, ""];
    zeig(...texte);
    if (zustand === "start") {
      aktionen.replaceChildren();
      if (!lauf) laufStarten();
    } else if (zustand !== "checking") updateKnoepfe(zustand === "available" || (zustand === "idle" && letzte && letzte !== geraetVersion));
  }

  async function verbinden(art) {
    if (link?.connected || verbindet) return;
    verbindet = true;
    aktionen.replaceChildren();
    if (!lauf) zeig(t("uVerbinde"), "laeuft");
    try {
      const { KiraLink } = await import("./geraet/live.js");
      link = new KiraLink(antwort, (txt, verbunden) => {
        if (verbunden) {
          if (!lauf) zeig(t("uVerbunden"), "gut");
          link.send("upd");
        } else if (!lauf && !/verbinde/.test(txt)) {
          if (!status.classList.contains("laeuft")) zeig(t("uNichtVerbunden"));
          verbindenKnoepfe();
        }
      });
      await link.connect(art); // ohne Adresse: immer das aktive Gerät des Programms
    } catch (e) {
      if (lauf) return; // laufPruefen versucht es weiter
      zeig(`${t("uFehler")} ${e?.message || e}`, "schlecht");
      setze(aktionen, knopf(t("gZumStart"), "fa-link", () => host()?.verbindenZeigen(), "btn-outline-primary"));
    } finally {
      verbindet = false;
    }
  }
  function senden(cmd) {
    if (!link?.connected) return verbindenKnoepfe();
    if (cmd === "upd|go" && !confirm(t("uSicher"))) return;
    link.send(cmd);
  }
  let verbindet = false;
  // Programm verbindet/trennt: hier automatisch folgen
  host()?.beiAenderung?.((s) => {
    if (lauf) {
      if (s.verbunden && !link?.connected) lauf.gehoert = Date.now();
      else if (!s.verbunden) lauf.weg = true;
    }
    if (s.verbunden && !link?.connected) verbinden("host");
    else if (!s.verbunden && link) {
      link.disconnect().catch(() => {});
      link = null;
    }
  });

  verbindenKnoepfe();
  infoZeigen();
  const box = el(
    "div",
    { class: "tk-panel tk-update" },
    ...kopf(t("uEspText")),
    info,
    status,
    fluss(),
    aktionen,
  );
  box.neueste = (v) => {
    if (v && /^v\d/.test(v)) letzte = letzte || v;
    infoZeigen();
  };
  return box;
}

// ---------- GAT ----------
function gatBereich(g) {
  const status = el("div", { class: "tk-u-status" });
  const balken = el("div", { class: "progress tk-u-balken", hidden: true }, el("div", { class: "progress-bar", style: "width:0%" }));
  const aktionen = el("div", { class: "tk-u-knoepfe" });
  const zeig = (text, art = "") => {
    status.className = `tk-u-status ${art}`;
    status.textContent = text;
    if (/fertig/.test(art)) status.prepend(haken());
  };
  const SCHRITT = { verbinden: "uVerbinde", koppeln: "uKoppeln", neustart: "uNeustart", bootloader: "uBootloader", start: "uLoeschen", senden: "uSenden", pruefen: "uPruefen", fertig: "uFertig" };

  async function los() {
    aktionen.replaceChildren();
    try {
      const { gatWaehlen, gatUpdate } = await import("./geraet/ble-dfu.js");
      const geraet = await gatWaehlen();
      if (!confirm(t("uSicher"))) return knoepfe();
      zeig(t("uLaedt"), "laeuft sendet");
      const zip = await holeBytes(`https://github.com/${g.repo}/releases/latest/download/${g.dateien.update}`);
      balken.hidden = false;
      await gatUpdate(geraet, zip, (schritt, anteil) => {
        zeig(t(SCHRITT[schritt] || schritt) + (schritt === "senden" ? ` ${Math.round(anteil * 100)} %` : ""), schritt === "fertig" ? "gut fertig" : /start|senden|pruefen/.test(schritt) ? "laeuft sendet" : "laeuft");
        balken.firstChild.style.width = `${Math.round(anteil * 100)}%`;
      });
    } catch (e) {
      zeig(`${t("uFehler")} ${e?.message || e}`, "schlecht");
    }
    knoepfe();
  }
  const knoepfe = () =>
    setze(aktionen,
      istAndroid() ? el("button", { type: "button", class: "btn btn-primary tk-u-haupt", onclick: los }, icon("fa-bluetooth-b"), ` ${t("uGatStart")}`) : null,
    );
  knoepfe();
  return el(
    "div",
    { class: "tk-panel tk-update" },
    ...kopf(t(istAndroid() ? "uGatText" : "uGatPC"), !istAndroid()),
    status,
    fluss(),
    balken,
    aktionen,
  );
}
