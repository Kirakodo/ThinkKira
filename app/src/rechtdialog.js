// Impressum, Datenschutz und Nutzungsbedingungen direkt im Programm (Sven 28.12.2026: keine Weiterleitung, geht offline).
// Texte: recht/<Seite>.<de|en>.md. Kann: ## Überschrift, - Liste, **fett**, [Text](Adresse), Leerzeile = Absatz.
// [Text](recht:impressum) öffnet eine andere Seite im selben Fenster.
import { t, sprache } from "./sprache.js";

const TEXTE = import.meta.glob("./recht/*.md", { query: "?raw", import: "default", eager: true });
export const RECHT = [
  ["impressum", "rImpressum"],
  ["datenschutz", "rDatenschutz"],
  ["nutzungsbedingungen", "rNutzung"],
];

function el(tag, attr = {}, ...kinder) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attr)) {
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v != null) e.setAttribute(k, v);
  }
  e.append(...kinder.flat());
  return e;
}

function zeile(text, oeffnen) {
  const teile = [];
  let ab = 0;
  for (const m of text.matchAll(/\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)]+)\)/g)) {
    teile.push(text.slice(ab, m.index));
    if (m[1]) teile.push(el("b", {}, m[1]));
    else if (m[3].startsWith("recht:")) teile.push(el("button", { type: "button", class: "tk-r-link", onclick: () => oeffnen(m[3].slice(6)) }, m[2]));
    else teile.push(el("a", { href: m[3], target: "_blank", rel: "noopener" }, m[2]));
    ab = m.index + m[0].length;
  }
  return [...teile, text.slice(ab)].filter((x) => x !== "");
}

function bauen(md, oeffnen) {
  return md
    .replace(/\r/g, "")
    .trim()
    .split(/\n{2,}/)
    .filter((b) => !b.startsWith("# ")) // steht schon als Titel oben
    .map((b) => {
      const zeilen = b.split("\n");
      if (b.startsWith("## ")) return el("h4", {}, b.slice(3));
      if (zeilen.every((z) => z.startsWith("- "))) return el("ul", {}, zeilen.map((z) => el("li", {}, zeile(z.slice(2), oeffnen))));
      return el("p", {}, zeilen.flatMap((z, i) => (i ? [el("br"), ...zeile(z, oeffnen)] : zeile(z, oeffnen))));
    });
}

export function rechtDialog(seite = "impressum") {
  if (document.querySelector(".tk-recht")) return;
  const titel = el("h3", { id: "tk-recht-titel" });
  const inhalt = el("div", { class: "tk-r-text", tabindex: "0" });
  const reiter = el("div", { class: "tk-r-reiter" });
  const zeigen = (s) => {
    const [, name] = RECHT.find((r) => r[0] === s) || RECHT[0];
    titel.textContent = t(name);
    reiter.replaceChildren(...RECHT.map(([id, n]) => el("button", { type: "button", "aria-pressed": String(id === s), onclick: () => zeigen(id) }, t(n))));
    inhalt.replaceChildren(...bauen(TEXTE[`./recht/${s}.${sprache() === "en" ? "en" : "de"}.md`], zeigen));
    inhalt.scrollTop = 0;
  };
  const dlg = el("dialog", { class: "tk-waehler tk-recht", "aria-labelledby": "tk-recht-titel" }, titel, reiter, inhalt, el("button", { type: "button", class: "btn btn-outline-secondary", onclick: () => dlg.close() }, t("rZu")));
  zeigen(seite);
  dlg.addEventListener("close", () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}
