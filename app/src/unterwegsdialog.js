// Fenster „Unterwegs“: bei Home Assistant anmelden, Verbindung testen, abmelden (Ablauf: unterwegs.js)
import { t } from "./sprache.js";
import { fernAdresse, fernAn, fernAnmelden, fernAbmelden, adresseSaeubern } from "./unterwegs.js";
import { fernGeraete } from "./bruecke.js";
import { geraet } from "./geraete.js";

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
const punkte = (liste) => el("ul", { class: "tk-f-liste" }, liste.map(([ic, text]) => el("li", {}, icon(ic), el("span", {}, t(text)))));

export function unterwegsDialog() {
  if (document.querySelector(".tk-fern")) return;
  const dlg = el("dialog", { class: "tk-waehler tk-manuell tk-fern", "aria-labelledby": "tk-fern-titel" });
  const zu = () => (dlg.close(), dlg.remove());
  const meldung = el("div", { class: "tk-f-meldung", role: "status" });
  const sagen = (text, art = "") => ((meldung.textContent = text), (meldung.className = `tk-f-meldung ${art}`));
  let arbeitet = false;
  const mit = async (knopf, fn) => {
    if (arbeitet) return;
    arbeitet = knopf.disabled = true;
    try {
      await fn();
    } finally {
      arbeitet = knopf.disabled = false;
    }
  };

  // Erreicht die Anmeldung die Integration ThinkKira? Ohne Administrator-Rechte geht nichts: gleich wieder abmelden
  const testen = async () => {
    sagen(t("fTestet"));
    try {
      const l = await fernGeraete();
      const da = l.filter((g) => g.online).length;
      sagen(l.length ? t("fGeht").replace("{n}", l.length).replace("{m}", da) : t("fKeine"), l.length ? "gut" : "schlecht");
      geraete.replaceChildren(...l.map((g) => el("li", { class: g.online ? "" : "weg" }, el("span", { class: "tk-punkt" }), el("b", {}, g.name), el("small", {}, [geraet(g.modell)?.kurz && geraet(g.modell).name.replace(/^ThinkKira\s*/i, ""), t(g.online ? "fOnline" : "fOffline")].filter(Boolean).join(" · ")))));
    } catch (e) {
      if (e?.code === 403) {
        await fernAbmelden();
        zeichnen();
      } else if (!fernAn()) zeichnen();
      sagen(e?.code === 403 ? t("fKeinAdmin") : e?.message || String(e), "schlecht");
    }
  };
  const geraete = el("ul", { class: "tk-f-geraete" });

  const anmelden = () => {
    const feld = el("input", { class: "form-control", id: "tk-fern-adresse", type: "url", inputmode: "url", autocomplete: "off", autocapitalize: "none", spellcheck: "false", placeholder: "https://…" });
    const los = () =>
      mit(knopf, async () => {
        const a = adresseSaeubern(feld.value);
        if (!a) return sagen(t(/^\s*http:/i.test(feld.value) ? "fNurHttps" : "fAdresseFalsch"), "schlecht"), feld.focus();
        feld.value = a;
        sagen(t("fWartet"));
        try {
          await fernAnmelden(a);
        } catch (e) {
          return sagen(e.message, "schlecht");
        }
        zeichnen();
        await testen();
      });
    const knopf = el("button", { type: "button", class: "btn btn-primary tk-f-los", onclick: los }, icon("fa-right-to-bracket"), ` ${t("fAnmelden")}`);
    feld.addEventListener("keydown", (e) => e.key === "Enter" && los());
    return [
      el("p", { class: "tk-hinweis" }, t("fText")),
      el("label", { class: "tk-label", for: "tk-fern-adresse" }, t("fAdresse")),
      feld,
      el("details", { class: "tk-f-wo" }, el("summary", {}, t("fWo")), el("b", {}, t("fWoCloud")), el("ol", { class: "tk-koppeln-weg" }, ["fWo1", "fWo2", "fWo3"].map((s) => el("li", {}, t(s)))), el("b", {}, t("fWoEigen")), el("p", {}, t("fWoEigenText"))),
      knopf,
      meldung,
      el("div", { class: "tk-label" }, t("fGut")),
      punkte([["fa-lock", "fGut1"], ["fa-user-shield", "fGut2"], ["fa-puzzle-piece", "fGut3"], ["fa-shield-halved", "fGut4"]]),
    ];
  };

  const angemeldet = () => {
    const test = el("button", { type: "button", class: "btn btn-outline-primary", onclick: () => mit(test, testen) }, icon("fa-rotate"), ` ${t("fTesten")}`);
    const ab = el("button", { type: "button", class: "btn btn-outline-secondary", onclick: () => mit(ab, async () => (await fernAbmelden(), zeichnen(), sagen(t("fAbgemeldet")))) }, icon("fa-right-from-bracket"), ` ${t("fAbmelden")}`);
    return [
      el("div", { class: "tk-f-konto" }, icon("fa-house-signal"), el("span", { class: "tk-v-text" }, el("b", {}, t("fAn")), el("small", {}, fernAdresse()))),
      el("div", { class: "tk-m-knoepfe" }, test, ab),
      meldung,
      geraete,
      el("div", { class: "tk-label" }, t("fGeht1")),
      punkte([["fa-check", "fGehtA"], ["fa-check", "fGehtB"], ["fa-check", "fGehtC"]]),
      el("div", { class: "tk-label" }, t("fNurHause")),
      punkte([["fa-house", "fHauseA"], ["fa-house", "fHauseB"]]),
    ];
  };

  function zeichnen() {
    sagen("");
    geraete.replaceChildren();
    dlg.replaceChildren(
      el("h3", { id: "tk-fern-titel" }, t(fernAn() ? "fTitel" : "fTitelNeu")),
      ...(fernAn() ? angemeldet() : anmelden()),
      el("button", { type: "button", class: "btn btn-outline-secondary", onclick: zu }, t("fZu")),
    );
  }
  zeichnen();
  dlg.addEventListener("close", () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  if (fernAn()) testen();
}
