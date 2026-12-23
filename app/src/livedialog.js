// Fenster „Live-Standort“ für das GAT: Adresse, Name, Abstand. Als Fenster über Karte → Orten und Gerät → Live-Standort, als Kasten unter Gerät → GPS.
import { t } from "./sprache.js";
import { ZEITEN, imGeraetGespeichert, adresseGueltig, adresseErgaenzen, einstellung, stand as liveStand, speichern as liveSpeichern, beiStand } from "./weiterleiten.js";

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

// Eingabefelder; tr: { key, name, pos }, vor: Anfang der Kennungen (Fenster und Kasten können zugleich in der Seite stehen).
// danach: nach dem Speichern aufrufen, sagen(text, fehler): Meldung an anderer Stelle zeigen, schliessen: Knopf „Schließen“
function felder(tr, vor, { danach, sagen, schliessen } = {}) {
  const ein = el("input", { type: "checkbox", class: "form-check-input", id: `${vor}-an`, role: "switch" });
  const url = el("input", { type: "url", id: `${vor}-url`, class: "form-control", maxlength: "159", placeholder: "https://example.com/live" });
  const name = el("input", { type: "text", id: `${vor}-name`, class: "form-control", maxlength: "39", placeholder: tr.name });
  const alleSek = el("select", { id: `${vor}-alle`, class: "form-select" });
  const text = el("small", { class: "tk-hinweis" });
  // Die Angaben können später vom Gerät kommen oder dort vom Handy geändert werden: nachziehen, solange hier nichts getippt ist
  let getippt = false;
  const fuellen = () => {
    if (getippt) return;
    const e = einstellung(tr.key);
    ein.checked = e.an;
    url.value = e.url;
    name.value = e.name;
    const zeiten = ZEITEN.includes(e.every) ? ZEITEN : [...ZEITEN, e.every].sort((a, b) => a - b);
    alleSek.replaceChildren(...zeiten.map((s) => el("option", { value: s }, s % 60 ? `${s} s` : `${s / 60} min`)));
    alleSek.value = e.every;
    text.textContent = t(imGeraetGespeichert(tr.key) ? "lText" : "lTextAlt");
  };
  for (const f of [ein, url, name, alleSek]) f.addEventListener("input", () => (getippt = true));
  const letzter = el("small", { class: "tk-hinweis" });
  const meldung = el("div", { class: "alert py-2 mb-0", role: "status", hidden: "" }); // Ergebnis von „Speichern“
  sagen ??= (txt, fehler) => ((meldung.className = `alert alert-${fehler ? "danger" : "success"} py-2 mb-0`), (meldung.textContent = txt), (meldung.hidden = false));
  const zeigStand = () => (letzter.textContent = `${t("lLetzter")} ${liveStand(tr.key) || "–"}`);
  let warDa = false; // aus der Seite entfernt: nicht mehr zuhören
  const ab = beiStand((k) => {
    if (warDa && !letzter.isConnected) return ab();
    warDa = letzter.isConnected;
    if (k === tr.key) zeigStand(), fuellen();
  });
  const sichern = async () => {
    const u = (url.value = adresseErgaenzen(url.value.trim()));
    if (ein.checked && !u) return sagen(t("lFehlt"), true), url.focus();
    if (u && !adresseGueltig(u)) return sagen(t("lUngueltig"), true), url.focus();
    knopf.disabled = true;
    const ok = await liveSpeichern(tr.key, { an: ein.checked, url: u, name: name.value.trim(), every: Number(alleSek.value) });
    knopf.disabled = false;
    if (!ok) return sagen(t("lNichtGespeichert"), true);
    getippt = false;
    fuellen();
    sagen(t(ein.checked ? (tr.pos ? "lGespeichertAn" : "lGespeichertOhnePos") : "lGespeichertAus"), false);
    danach?.();
  };
  const feld = (txt, f) => el("div", {}, el("label", { class: "form-label small mb-1", for: f.id }, txt), f);
  const knopf = el("button", { type: "button", class: "btn btn-primary", onclick: sichern }, icon("fa-floppy-disk"), ` ${t("lSpeichern")}`);
  zeigStand();
  fuellen();
  return {
    ab,
    teile: [
      text,
      el("div", { class: "form-check form-switch" }, ein, el("label", { class: "form-check-label", for: ein.id }, t("lAn"))),
      feld(t("lAdresse"), url),
      feld(t("lName"), name),
      feld(t("lAlle"), alleSek),
      letzter,
      meldung,
      el("div", { class: "tk-m-knoepfe" }, knopf, schliessen && el("button", { type: "button", class: "btn btn-outline-secondary", onclick: schliessen }, t("lZu"))),
    ],
  };
}

// Dieselben Felder ohne Fenster, für die Seite „GPS“ im Konfigurator
export const liveKasten = (tr, wahl) => el("div", { class: "tk-live-kasten" }, felder(tr, "tk-lk", wahl).teile);

export function liveDialog(tr, danach) {
  const dlg = el("dialog", { class: "tk-waehler tk-manuell tk-live" });
  const zu = () => (f.ab(), dlg.remove());
  const f = felder(tr, "tk-l", { danach, schliessen: zu });
  dlg.append(el("h3", {}, `${t("lKnopf")} · ${tr.name}`), ...f.teile);
  dlg.addEventListener("cancel", zu);
  document.body.append(dlg);
  dlg.showModal();
}
