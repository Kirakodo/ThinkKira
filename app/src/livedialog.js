// Fenster „Live-Standort“ für das GAT: Adresse, Name, Abstand. Geöffnet über Karte → Orten und über Gerät → Live-Standort.
import { t } from "./sprache.js";
import { ZEITEN, adresseGueltig, adresseErgaenzen, ohneSchluessel, einstellung, stand as liveStand, speichern as liveSpeichern, beiStand } from "./weiterleiten.js";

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
const icon = (n) => el("i", { class: `fa-solid ${n}`, "aria-hidden": "true" });

// tr: { key, name, pos }. danach: nach dem Speichern aufrufen
export function liveDialog(tr, danach) {
  const e = einstellung(tr.key);
  const dlg = el("dialog", { class: "tk-waehler tk-manuell tk-live" });
  const ein = el("input", { type: "checkbox", class: "form-check-input", id: "tk-l-an", role: "switch" });
  ein.checked = e.an;
  const url = el("input", { type: "url", id: "tk-l-url", class: "form-control", maxlength: "159", placeholder: "https://example.com/live", value: e.url });
  const name = el("input", { type: "text", id: "tk-l-name", class: "form-control", maxlength: "39", placeholder: tr.name, value: e.name });
  const alleSek = el("select", { id: "tk-l-alle", class: "form-select" }, ZEITEN.map((s) => el("option", { value: s, selected: s === e.every }, s < 60 ? `${s} s` : `${s / 60} min`)));
  const letzter = el("small", { class: "tk-hinweis" });
  const meldung = el("div", { class: "alert py-2 mb-0", role: "status", hidden: "" }); // Ergebnis von „Speichern“
  const sagen = (txt, art) => ((meldung.className = `alert alert-${art} py-2 mb-0`), (meldung.textContent = txt), (meldung.hidden = false));
  const zeigStand = () => (letzter.textContent = `${t("lLetzter")} ${liveStand(tr.key) || "–"}`);
  const ab = beiStand((k) => k === tr.key && zeigStand());
  const zu = () => (ab(), dlg.remove());
  const sichern = () => {
    const u = (url.value = adresseErgaenzen(url.value.trim()));
    if (ein.checked && !u) return sagen(t("lFehlt"), "danger"), url.focus();
    if (u && !adresseGueltig(u)) return sagen(t("lUngueltig"), "danger"), url.focus();
    if (u && ohneSchluessel(u)) return sagen(t("lOhneK"), "danger"), url.focus();
    liveSpeichern(tr.key, { an: ein.checked, url: u, name: name.value.trim(), every: Number(alleSek.value) });
    danach?.();
    sagen(t(ein.checked ? (tr.pos ? "lGespeichertAn" : "lGespeichertOhnePos") : "lGespeichertAus"), "success");
  };
  const feld = (txt, f) => el("div", {}, el("label", { class: "form-label small mb-1", for: f.id }, txt), f);
  zeigStand();
  dlg.append(
    el("h3", {}, `${t("lKnopf")} · ${tr.name}`),
    el("small", { class: "tk-hinweis" }, t("lText")),
    el("div", { class: "form-check form-switch" }, ein, el("label", { class: "form-check-label", for: "tk-l-an" }, t("lAn"))),
    feld(t("lAdresse"), url),
    feld(t("lName"), name),
    feld(t("lAlle"), alleSek),
    letzter,
    meldung,
    el("div", { class: "tk-m-knoepfe" }, el("button", { type: "button", class: "btn btn-primary", onclick: sichern }, icon("fa-floppy-disk"), ` ${t("lSpeichern")}`), el("button", { type: "button", class: "btn btn-outline-secondary", onclick: zu }, t("lZu"))),
  );
  dlg.addEventListener("cancel", zu);
  document.body.append(dlg);
  dlg.showModal();
}
