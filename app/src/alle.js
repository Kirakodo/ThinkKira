// „Alle Geräte“ (Sven 26.12.2026, Entwurf B): Einstellungen, die es auf mehreren Geräten gibt, einmal ändern und an alle
// senden. Es zählt, dass es die Einstellung gibt, nicht der gleiche Wert. Übertragen wird nur das Geänderte. Ist ein Gerät
// nicht da, wird die Änderung vorgemerkt und beim nächsten Verbinden gesendet.
import { gemerkt, keyVon, geraeteStand, leitungFuer, beiAenderung, istReserviert } from "./verbindung.js";
import { laufend } from "./firmware.js";
import { ungespeichert, einstellungenVeraltet } from "./werkzeuge.js";
import { geraet } from "./geraete.js";
import { geraetLesen, geraetSchreiben, kernLaden } from "./alle-geraet.js";
import { seiten, alleFelder, passend, pruefen, wertText, zusammen, kannModell } from "./alle-felder.js";
import { t } from "./sprache.js";

const KEY = "tk-alle-offen"; // { Gerät: { werte, zeit } }
const breit = window.matchMedia("(min-width: 900px)");

function el(tag, attr = {}, ...kinder) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attr)) {
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...kinder.flat(3).filter((k) => k != null && k !== false && k !== ""));
  return e;
}
const icon = (n) => el("i", { class: `${n === "fa-bluetooth-b" ? "fa-brands" : "fa-solid"} ${n}`, "aria-hidden": "true" });
const kurzTyp = (typ) => (geraet(typ)?.name || typ || "").replace(/^ThinkKira\s*/i, "");
const undListe = (l) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} ${t("xUnd")} ${l.at(-1)}`);

let P = null; // Protobuf, wird beim ersten Öffnen geladen
let box = null;
let seite = ""; // offene Unterseite, "" = nur die Liste (Handy)
let kannWeg = ""; // Fehler beim Laden der Bibliothek
const stand = new Map(); // key -> { S, laedt, fehler, leitung }
const werte = {}; // geändert, noch nicht gesendet: Feld -> Wert
const roh = {}; // Eingabe, die (noch) nicht gültig ist: Feld -> Text
const ohne = new Set(); // Geräte, die Sven abgewählt hat
const ergebnis = new Map(); // key -> { art: laeuft|gut|wartet|schlecht, text }
const erwartet = new Map(); // key -> { werte, rest }: muss beim nächsten Lesen so im Gerät stehen
let sendet = false;

// ---------- Geräte ----------
// Verbundene und alle gemerkten (jedes einmal). Ohne bekanntes Modell geht es nicht
export function alleGeraete() {
  const m = new Map();
  for (const x of geraeteStand()) if (geraet(x.geraet)) m.set(x.key, { key: x.key, name: x.name || geraet(x.geraet).name, typ: x.geraet, da: !!x.verbunden && !x.reserviert && !laufend(x.key), startet: !x.verbunden, firmware: !!laufend(x.key) });
  for (const x of gemerkt()) {
    const key = keyVon(x);
    if (!x.hw || !geraet(x.geraet) || m.has(key)) continue;
    m.set(key, { key, name: x.name || geraet(x.geraet).name, typ: x.geraet, da: false });
  }
  return [...m.values()];
}
export const alleMoeglich = () => alleGeraete().length > 1;
// „SOS: Text“ statt nur „Text“: außerhalb seiner Seite sagt der Name eines Felds sonst zu wenig
function namen(felder) {
  const m = new Map();
  for (const f of felder) m.set(f.seite, [...(m.get(f.seite) ?? []), f.seite === "kanaele" ? `${t("xKanal")} ${f.id.split(".")[1]} ${f.titel}` : f.titel]);
  return [...m].map(([id, l]) => (id === "kanaele" ? "" : `${seiten(P).find((s) => s.id === id).titel}: `) + l.join(", ")).join("; ");
}
const gelesen = () => alleGeraete().filter((g) => stand.get(g.key)?.S);

function nachsehen() {
  const da = alleGeraete();
  for (const key of stand.keys()) if (!da.some((g) => g.key === key && (g.da || g.startet || g.firmware))) stand.delete(key);
  if (!box || box.hidden) return;
  for (const g of da) {
    const l = g.da && leitungFuer(g.key);
    const x = stand.get(g.key);
    if (l && !x?.laedt && x?.leitung !== l && !ungespeichert(g.key) && ergebnis.get(g.key)?.art !== "laeuft") lesen(g.key, l);
  }
}
async function lesen(key, leitung) {
  const x = { ...stand.get(key), laedt: true, fehler: "", leitung };
  stand.set(key, x);
  try {
    P ??= (await kernLaden()).Protobuf;
    x.S = await geraetLesen(key);
    kontrolle(key, x.S);
  } catch (e) {
    x.fehler = e?.message || String(e);
  }
  x.laedt = false;
  zeichnen();
}
// Nach dem Neustart: Hat das Gerät alles behalten?
function kontrolle(key, S) {
  const soll = erwartet.get(key);
  if (!soll) return;
  erwartet.delete(key);
  // Was gerade nicht zu lesen war (Antwort verloren), zählt nicht als Fehler
  const { gehen } = passend(P, S, soll.werte);
  const offen = alleFelder(P).filter((f) => f.id in gehen && !f.blind);
  ergebnis.set(key, offen.length ? { art: "schlecht", text: `${t("xNichtUebernommen")} ${namen(offen)}` } : { art: "gut", text: t("xUebernommen") + soll.rest });
}

// ---------- Vormerken ----------
const ram = new Map(); // key -> { werte, zeit }: mit Passwörtern, die nicht auf die Platte sollen
const versuch = new Map(); // key -> { leitung, ab, anzahl }
function offenLaden() {
  try {
    for (const [key, x] of Object.entries(JSON.parse(localStorage.getItem(KEY)) || {})) ram.set(key, x);
  } catch {}
}
function offenSpeichern() {
  const geheim = new Set(P ? alleFelder(P).filter((f) => f.geheim).map((f) => f.id) : []);
  const o = {};
  for (const [key, x] of ram) {
    const w = Object.fromEntries(Object.entries(x.werte).filter(([id]) => !geheim.has(id)));
    if (Object.keys(w).length) o[key] = { werte: w, zeit: x.zeit };
  }
  localStorage.setItem(KEY, JSON.stringify(o));
}
function vormerken(key, w) {
  ram.set(key, { werte: { ...ram.get(key)?.werte, ...w }, zeit: Date.now() });
  versuch.delete(key);
  offenSpeichern();
}
function vormerkungWeg(key, ids) {
  const x = ram.get(key);
  if (!x) return;
  for (const id of ids ?? Object.keys(x.werte)) delete x.werte[id];
  if (!Object.keys(x.werte).length) ram.delete(key);
  offenSpeichern();
}
async function nachholen() {
  for (const [key, x] of ram) {
    const l = leitungFuer(key);
    if (!l || istReserviert(key) || laufend(key) || ungespeichert(key) || ergebnis.get(key)?.art === "laeuft") continue;
    const v = versuch.get(key);
    // Erst kurz nach dem Verbinden (andere Seiten lesen auch gerade), nach einem Fehler in größeren Abständen
    if (v?.leitung !== l) {
      versuch.set(key, { leitung: l, ab: Date.now() + 4000, anzahl: v?.anzahl ?? 0 });
      continue;
    }
    if (Date.now() < v.ab) continue;
    v.ab = Date.now() + 60000 * 2 ** Math.min(v.anzahl++, 5);
    await senden(key, { ...x.werte });
  }
}

// ---------- Senden ----------
async function senden(key, w) {
  ergebnis.set(key, { art: "laeuft", text: t("xSendet") });
  zeichnen();
  try {
    P ??= (await kernLaden()).Protobuf;
    const r = await geraetSchreiben(key, w);
    vormerkungWeg(key, Object.keys(w));
    const x = stand.get(key);
    stand.set(key, { ...x, S: r.S, laedt: false, fehler: "", leitung: r.neustart ? x?.leitung ?? leitungFuer(key) : null }); // ohne Neustart gleich noch einmal lesen
    einstellungenVeraltet(key);
    const rest = r.fehlt.length ? `. ${t("xOhne")} ${namen(r.fehlt)}` : "";
    // Der M5 behält am USB beim Neustart seinen Anschluss: dann nach einer Weile von selbst nachlesen, ob alles angekommen ist
    if (r.neustart) setTimeout(() => stand.get(key)?.leitung === leitungFuer(key) && erwartet.has(key) && ((stand.get(key).leitung = null), nachsehen()), 20000);
    ergebnis.set(key, { art: "gut", text: t(r.neustart ? "xUebernommenNeustart" : "xUebernommen") + rest });
    erwartet.set(key, { werte: r.gehen, rest });
    return true;
  } catch (e) {
    if (!leitungFuer(key)) {
      vormerken(key, w);
      ergebnis.set(key, { art: "wartet", text: t("xVorgemerkt") });
      return true;
    }
    ergebnis.set(key, { art: "schlecht", text: e?.message || String(e) });
    return false;
  } finally {
    zeichnen();
    nachsehen();
  }
}
async function anAlle() {
  const w = { ...werte };
  const ziele = zeilen().filter((z) => z.an && !z.fest);
  if (sendet || !ziele.length || Object.keys(roh).length || zusammen(w)) return;
  sendet = true;
  ergebnis.clear();
  const erg = await Promise.all(
    ziele.map(({ g }) => {
      if (g.da) return senden(g.key, { ...w });
      vormerken(g.key, w);
      ergebnis.set(g.key, { art: "wartet", text: t("xVorgemerkt") });
      return true;
    }),
  );
  sendet = false;
  if (erg.every(Boolean)) for (const id in werte) delete werte[id];
  zeichnen();
}

// Zeilen „An alle Geräte senden“: was bei jedem Gerät passiert
function zeilen() {
  const w = { ...werte };
  const felder = P ? alleFelder(P).filter((f) => f.id in w) : [];
  return alleGeraete().map((g) => {
    const x = stand.get(g.key);
    const z = { g, an: !ohne.has(g.key), fest: false, text: "", art: "" };
    const e = ergebnis.get(g.key);
    if (e && (e.art !== "gut" || !felder.length)) Object.assign(z, { text: e.text, art: e.art });
    if (e?.art === "laeuft") return { ...z, fest: true };
    const fertig = !!z.text;
    if (g.da && ungespeichert(g.key)) return { ...z, fest: true, an: false, text: t("xErstSpeichern"), art: "wartet" };
    if (!g.da) {
      if (!felder.some((f) => kannModell(P, f, g.typ))) return { ...z, fest: true, an: false, text: fertig ? z.text : felder.length ? t("xKenntNicht") : ram.has(g.key) ? t("xVorgemerkt") : t("xNichtDa"), art: z.art || "wartet" };
      return fertig ? z : { ...z, text: t(g.firmware ? "xFirmware" : ram.has(g.key) ? "xVorgemerkt" : "xSpaeter"), art: "wartet" };
    }
    if (!x?.S) return { ...z, fest: true, an: false, text: x?.fehler || t("xLiest"), art: x?.fehler ? "schlecht" : "laeuft" };
    if (!felder.length) return { ...z, fest: true, text: fertig ? z.text : t("gVerbunden"), art: z.art || "gut" };
    const { gehen, fehlt } = passend(P, x.S, w);
    const grund = fehlt.find((f) => f.grund && f.lesen(x.S) !== undefined)?.grund;
    if (!Object.keys(gehen).length) return { ...z, fest: true, an: false, text: fehlt.length ? grund || t("xKenntNicht") : t("xSchonSo"), art: "" };
    if (fertig) return z;
    return { ...z, text: fehlt.length ? `${t("xOhne")} ${namen(fehlt)}` : t("gVerbunden"), art: fehlt.length ? "wartet" : "gut" };
  });
}

// ---------- Seite ----------
// Feld gibt es auf mindestens zwei Geräten (nicht verbundene zählen, wenn ihr Modell es kann)
function gibtEs(f) {
  let da = 0,
    n = 0;
  for (const g of alleGeraete()) {
    const S = stand.get(g.key)?.S;
    if (S ? f.lesen(S) !== undefined : kannModell(P, f, g.typ)) n++, S && da++;
  }
  return da > 0 && n > 1;
}
const kanaeleDa = () => {
  const aktiv = [0, 1, 2, 3, 4, 5, 6, 7].filter((i) => !i || werte[`ch.${i}.an`] || gelesen().some((g) => stand.get(g.key).S.ch[i]?.role));
  const frei = [1, 2, 3, 4, 5, 6, 7].find((i) => !aktiv.includes(i));
  return { aktiv, zeigen: new Set([...aktiv, frei]) };
};
function sicht() {
  const { zeigen } = kanaeleDa();
  return seiten(P)
    .map((s) => ({ ...s, gruppen: s.gruppen.filter((g) => g.kanal === undefined || zeigen.has(g.kanal)).map((g) => ({ ...g, felder: g.felder.filter(gibtEs) })).filter((g) => g.felder.length) }))
    .filter((s) => s.gruppen.length);
}
// Werte eines Felds: [[Wert, [Gerätenamen]], …], häufigster zuerst
function verteilung(f) {
  const m = new Map();
  for (const g of gelesen()) {
    const v = f.lesen(stand.get(g.key).S);
    if (v === undefined || v === null) continue;
    if (!m.has(v)) m.set(v, []);
    m.get(v).push(g.name);
  }
  return [...m].sort((a, b) => b[1].length - a[1].length);
}
// Modelle, die es können, wenn es nicht alle sind: „Nur M5 und SX“
function nur(felder) {
  const alle = new Set(),
    kann = new Set();
  for (const g of alleGeraete()) {
    alle.add(g.typ);
    const S = stand.get(g.key)?.S;
    if (felder.some((f) => (S ? f.lesen(S) !== undefined : kannModell(P, f, g.typ)))) kann.add(g.typ);
  }
  return kann.size && kann.size < alle.size ? t("xNur").replace("{typen}", undListe(["m5", "sx", "gat"].filter((x) => kann.has(x)).map(kurzTyp))) : "";
}
const geaendert = (felder) => felder.filter((f) => f.id in werte || f.id in roh);

function listenWert(s) {
  const felder = s.gruppen.flatMap((g) => g.felder);
  const n = geaendert(felder).length;
  if (n) return el("small", { class: "tk-x-neu" }, t("xGeaendert").replace("{n}", n));
  if (felder.some((f) => verteilung(f).length > 1)) return el("small", { class: "tk-x-ungleich" }, t("xUnterschiedlich"));
  const kurz = s.id === "kanaele" ? t("xAktiv").replace("{n}", kanaeleDa().aktiv.length) : s.kurz.map((id) => felder.find((f) => f.id === id)).filter(Boolean).map((f) => wertText(f, verteilung(f)[0]?.[0])).filter(Boolean).join(" · ");
  return el("small", {}, [kurz || t("xGleich"), nur(felder)].filter(Boolean).join(" · "));
}

function setze(f, v, text) {
  const fehler = pruefen(f, v);
  if (fehler) roh[f.id] = text;
  else delete roh[f.id];
  const jetzt = verteilung(f);
  const wieVorher = f.blind ? v === "" : jetzt.length === 1 && jetzt[0][0] === v;
  if (fehler || wieVorher) delete werte[f.id];
  else werte[f.id] = v;
  if (!sendet) ergebnis.clear();
  return fehler;
}

function feldBauen(f) {
  const id = `tk-x-${f.id.replace(/\W/g, "-")}`;
  const verteilt = verteilung(f);
  const ungleich = verteilt.length > 1 && !(f.id in werte);
  const v = f.id in werte ? werte[f.id] : verteilt.length === 1 ? verteilt[0][0] : undefined;
  const standText = el("span", { class: "tk-x-stand" });
  const meldung = el("div", { class: "invalid-feedback", id: `${id}-f` });
  const bisher = el("div", { class: "tk-x-bisher" });
  const wer = nur([f]);
  const zeigStand = () => {
    const neu = f.id in werte;
    standText.className = `tk-x-stand${neu ? " neu" : verteilt.length > 1 ? " ungleich" : ""}`;
    standText.textContent = neu ? t("xNeu") : f.blind ? "" : verteilt.length > 1 ? t("xUnterschiedlich") : verteilt.length && !f.geheim ? t("xGleich") : "";
    bisher.replaceChildren(...(verteilt.length > 1 || (neu && !f.blind && f.art !== "schalter") ? [`${t("xBisher")} `, ...verteilt.flatMap(([w, namen], i) => [i ? el("br") : "", `${namen.join(", ")}: ${wertText(f, w)}`])] : []), ...(wer ? [verteilt.length > 1 || neu ? el("br") : "", wer] : []));
  };
  let i;
  const aendern = (wert, text) => {
    const fehler = setze(f, wert, text);
    i.classList.toggle("is-invalid", !!fehler);
    meldung.textContent = fehler;
    zeigStand();
    nebenan();
  };
  if (f.art === "schalter") {
    i = el("input", { type: "checkbox", role: "switch", class: "form-check-input", id, checked: v === true });
    i.checked = v === true;
    i.indeterminate = ungleich;
    i.addEventListener("change", () => aendern(i.checked));
    zeigStand();
    return el("div", { class: "tk-x-feld" }, el("div", { class: "form-check form-switch" }, i, el("label", { class: "form-check-label", for: id }, f.titel), standText), bisher);
  }
  if (f.art === "wahl") {
    const liste = f.optionen.filter(([w, , nurLesen]) => !nurLesen || verteilt.some(([x]) => x === w));
    if (v !== undefined && !liste.some(([w]) => w === v)) liste.push([v, String(v)]);
    i = el("select", { class: "form-select", id }, ungleich || v === undefined ? el("option", { value: "", disabled: true, selected: true }, t("xUnterschiedlich")) : null, liste.map(([w, text, nurLesen]) => el("option", { value: String(w), selected: w === v, disabled: !!nurLesen }, text)));
    i.addEventListener("change", () => aendern(liste.find(([w]) => String(w) === i.value)[0]));
  } else {
    const text = roh[f.id] ?? (v === undefined || v === null ? "" : f.art === "zeilen" ? v.split(";").join("\n") : f.art === "zahl" ? wertText(f, v) : v);
    const attr = { id, class: "form-control", "aria-describedby": `${id}-f`, placeholder: ungleich ? t("xUnterschiedlich") : f.blind ? t("xLeerBleibt") : null, autocomplete: f.geheim ? "new-password" : "off", spellcheck: "false" };
    if (f.art === "zeilen") i = el("textarea", { ...attr, rows: "8" });
    else i = el("input", { ...attr, type: f.geheim && !f.offen ? "password" : f.art === "zahl" ? "number" : f.art === "zeit" ? "time" : f.url ? "url" : "text", step: f.art === "zahl" ? (f.komma ? "any" : "1") : null });
    i.value = text;
    i.addEventListener("input", () => {
      const s = i.value;
      aendern(f.art === "zahl" ? (s.trim() === "" ? NaN : Number(s)) : f.sauber ? f.sauber(s) : s, s);
    });
    if (f.id in roh) {
      i.classList.add("is-invalid");
      meldung.textContent = pruefen(f, f.art === "zahl" ? (text.trim() === "" ? NaN : Number(text)) : f.sauber ? f.sauber(text) : text);
    }
  }
  zeigStand();
  return el("div", { class: "tk-x-feld" }, el("div", { class: "tk-x-kopf" }, el("label", { for: id }, f.titel), standText), i, meldung, bisher);
}

function kastenBauen() {
  const felder = P ? alleFelder(P).filter((f) => f.id in werte) : [];
  const liste = zeilen();
  const interessant = felder.length || Object.keys(roh).length || ergebnis.size || ram.size;
  if (!interessant) return null;
  const n = liste.filter((z) => z.an && !z.fest).length;
  const fehlt = Object.keys(roh).length ? t("xPruefen") : zusammen(werte);
  const geheimWartet = felder.some((f) => f.geheim) && liste.some((z) => z.an && !z.fest && !z.g.da);
  const zeile = (z) => {
    const b = el("input", { type: "checkbox", class: "form-check-input", id: `tk-x-g-${z.g.key.replace(/\W/g, "-")}`, disabled: z.fest || sendet, onchange: () => (b.checked ? ohne.delete(z.g.key) : ohne.add(z.g.key), nebenan()) });
    b.checked = felder.length ? z.an && !(z.fest && z.art !== "laeuft") : z.art === "gut" && ergebnis.has(z.g.key);
    const sym = z.art === "laeuft" ? el("span", { class: "tk-spin" }) : z.art === "gut" ? icon("fa-check") : z.art === "schlecht" ? icon("fa-triangle-exclamation") : z.art === "wartet" ? icon("fa-clock") : null;
    return el(
      "div",
      { class: `tk-x-zeile ${z.art}` },
      el("label", {}, felder.length ? b : null, el("span", { class: "tk-x-name" }, z.g.name, " ", el("small", {}, kurzTyp(z.g.typ))), el("span", { class: "tk-x-text" }, sym, " ", z.text)),
      ram.has(z.g.key) && !sendet && z.art !== "laeuft" ? el("button", { type: "button", class: "tk-gz-weg", title: t("xVormerkungWeg"), "aria-label": t("xVormerkungWeg"), onclick: () => (vormerkungWeg(z.g.key), ergebnis.delete(z.g.key), zeichnen()) }, icon("fa-trash-can")) : null,
    );
  };
  return el(
    "section",
    { class: "tk-x-senden", "aria-label": t("xSendenTitel") },
    el("h3", {}, icon("fa-layer-group"), t("xSendenTitel")),
    felder.length ? el("p", {}, `${t("xNurGeaendert")} `, el("b", {}, namen(felder))) : el("p", {}, t(sendet ? "xSendet" : ergebnis.size ? "xErgebnis" : fehlt ? "xPruefen" : "xWartetText")),
    el("div", { class: "tk-x-liste" }, liste.map(zeile)),
    geheimWartet ? el("p", { class: "tk-hinweis" }, t("xGeheim")) : null,
    fehlt && felder.length ? el("p", { class: "text-warning", role: "alert" }, fehlt) : null,
    felder.length || Object.keys(roh).length
      ? el(
          "div",
          { class: "tk-x-knoepfe" },
          el("button", { type: "button", class: "btn btn-outline-secondary", disabled: sendet, onclick: verwerfen }, t("xVerwerfen")),
          el("button", { type: "button", class: "btn btn-primary", disabled: sendet || !n || !!fehlt || !felder.length, onclick: anAlle }, icon("fa-paper-plane"), " ", n === 1 ? t("xAn1") : t("xAnN").replace("{n}", n)),
        )
      : null,
  );
}
function verwerfen() {
  for (const o of [werte, roh]) for (const id in o) delete o[id];
  ergebnis.clear();
  zeichnen();
}

// Liste links und Sende-Kasten neu, die Felder bleiben stehen (dort wird gerade getippt)
function nebenan() {
  if (!P || !box) return;
  for (const s of sicht()) box.querySelector(`[data-x="${s.id}"] small`)?.replaceWith(listenWert(s));
  const alt = box.querySelector(".tk-x-senden");
  const neu = kastenBauen();
  if (alt && neu) {
    const fokus = alt.contains(document.activeElement) && document.activeElement.id;
    alt.replaceWith(neu);
    if (fokus) document.getElementById(fokus)?.focus({ preventScroll: true });
  } else if (alt) alt.remove();
  else if (neu) box.querySelector(".tk-x-platz")?.append(neu);
}

function zeichnen() {
  if (!box || box.hidden) return;
  const fokus = box.contains(document.activeElement) ? document.activeElement : null;
  const merk = fokus?.id && { id: fokus.id, von: textfeld(fokus) ? fokus.selectionStart : null, bis: textfeld(fokus) ? fokus.selectionEnd : null };
  const rolle = box.querySelector(".tk-e-gruppen")?.scrollTop;
  box.replaceChildren(...bauen());
  if (rolle) box.querySelector(".tk-e-gruppen").scrollTop = rolle;
  if (merk) {
    const e = document.getElementById(merk.id);
    e?.focus({ preventScroll: true });
    if (e && merk.von !== null) e.setSelectionRange(merk.von, merk.bis);
  }
}
const textfeld = (e) => e.tagName === "TEXTAREA" || (e.tagName === "INPUT" && /^(text|url|password)$/.test(e.type));

function bauen() {
  const geraete = alleGeraete();
  const da = geraete.filter((g) => g.da || g.startet);
  if (kannWeg) return [el("div", { class: "alert alert-danger" }, kannWeg)];
  if (!da.length) return [el("div", { class: "tk-x-platz" }, ram.size ? kastenBauen() : null)]; // „Kein Gerät verbunden“ steht schon darüber
  if (!P || !gelesen().length) {
    const f = geraete.map((g) => stand.get(g.key)?.fehler).find(Boolean);
    const laedt = !f || geraete.some((g) => stand.get(g.key)?.laedt);
    return [el("p", { class: "tk-e-leer" }, laedt ? el("span", { class: "tk-spin" }) : null, " ", laedt ? t("xLiestAlle") : f, laedt ? null : el("button", { type: "button", class: "btn btn-sm btn-outline-info ms-2", onclick: neuLesen }, t("xNochmal")))];
  }
  const liest = geraete.filter((g) => g.da && !stand.get(g.key)?.S && !stand.get(g.key)?.fehler).map((g) => g.name);
  const alle = sicht();
  const pc = breit.matches;
  if (pc && !alle.some((s) => s.id === seite)) seite = alle[0]?.id ?? "";
  const offen = alle.find((s) => s.id === seite);
  const links = el(
    "div",
    { class: "tk-e-links", hidden: !pc && !!offen },
    el(
      "div",
      { class: "tk-e-gruppen" },
      el(
        "div",
        { class: "tk-e-gruppe" },
        el("h2", {}, t("xGilt")),
        liest.length ? el("p", { class: "tk-e-leer tk-x-liest" }, el("span", { class: "tk-spin" }), ` ${undListe(liest)}: ${t("xLiest")}`) : null,
        el(
          "div",
          { class: "tk-e-karte" },
          alle.map((s) => el("button", { type: "button", id: `tk-x-s-${s.id}`, class: `tk-e-zeile${pc && s.id === seite ? " aktiv" : ""}`, "data-x": s.id, "aria-current": pc && s.id === seite ? "true" : null, onclick: () => oeffnen(s.id) }, icon(s.ic), el("span", { class: "tk-e-text" }, el("b", {}, s.titel), listenWert(s)), el("i", { class: "fa-solid fa-chevron-right tk-e-pfeil", "aria-hidden": "true" }))),
        ),
      ),
    ),
  );
  const inhalt = el(
    "div",
    { class: "tk-e-inhalt" },
    offen
      ? [
          el("div", { class: "tk-e-kopf" }, pc ? null : el("button", { type: "button", class: "tk-e-zurueck", "aria-label": t("xZurueck"), onclick: () => oeffnen("") }, icon("fa-arrow-left")), el("h2", {}, offen.titel)),
          offen.hinweis ? el("p", { class: "tk-x-hinweis" }, offen.hinweis) : null,
          offen.gruppen.map((g) => el("fieldset", { "aria-label": g.titel ? null : offen.titel }, g.titel ? el("legend", {}, g.titel) : null, g.felder.map(feldBauen))),
        ]
      : null,
    el("div", { class: "tk-x-platz" }, kastenBauen()),
  );
  return [el("div", { class: `tk-e${pc ? " tk-e-pc" : ""}` }, links, inhalt)];
}
function oeffnen(id) {
  const war = seite;
  seite = id;
  zeichnen();
  window.scrollTo(0, 0);
  if (!breit.matches && !id) document.getElementById(`tk-x-s-${war}`)?.scrollIntoView({ block: "center" });
}
function neuLesen() {
  for (const x of stand.values()) x.leitung = null;
  nachsehen();
  zeichnen();
}

export function alleZeigen(bereich) {
  if (!box) {
    box = el("div", { class: "tk-alle", hidden: true });
    breit.addEventListener("change", zeichnen);
  }
  if (box.parentNode !== bereich) bereich.append(box);
  if (!box.hidden) return;
  box.hidden = false;
  if (!breit.matches) seite = "";
  if (!sendet) ergebnis.clear();
  for (const x of stand.values()) x.leitung = null; // am Gerät oder in seinen Einstellungen kann sich etwas geändert haben
  kernLaden()
    .then((m) => (P = m.Protobuf))
    .catch((e) => (kannWeg = `${t("fehler")} ${e.message}`))
    .finally(() => (nachsehen(), zeichnen()));
  zeichnen();
}
export function alleSeiteVerstecken() {
  if (box) box.hidden = true;
}
export function alleEinrichten() {
  offenLaden();
  let war = "";
  beiAenderung(() => {
    nachsehen();
    const jetzt = JSON.stringify(alleGeraete());
    if (jetzt !== war) zeichnen();
    war = jetzt;
  });
  setInterval(() => ram.size && nachholen().catch(console.error), 2000);
}
