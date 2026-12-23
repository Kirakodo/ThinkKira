// Seite Firmware (Entwurf B, Sven 23.12.2026): alle Geräte untereinander, jedes mit eigenem Vorgang. Während eines
// Firmware bekommt, bleiben die anderen verbunden, bedienbar und können gleichzeitig aufgespielt werden.
// Wege: kabel = Loader-Werkzeug des Geräts per USB (nur PC, mit Prozent)
//       funk  = M5/SX: „upd|go“ auf Port 287, das Gerät lädt selbst aus GitHub; „upd|lan|url“ = Firmware kommt von hier
//       ble   = GAT: Bluetooth-Update (Nordic-DFU), nur in der Android-App
import { t } from "./sprache.js";
import { haken } from "./animation.js";
import { kann, istAndroid } from "./plattform.js";
import { holeBytes, neuesteVersion } from "./quelle.js";
import { GERAETE, geraet } from "./geraete.js";
import { geraeteStand, geraetStand, reservieren, freigeben, istReserviert, versionMerken, neuAnmelden, beiAenderung, gemerkt, keyVon } from "./verbindung.js";
import { werkzeug, stil, leise, loaderListe, ungespeichert, setzeUngespeichert } from "./werkzeuge.js";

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
const vNorm = (v) => (v ? "v" + String(v).replace(/^v/, "") : "");
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
// Warten, bis pruefen() etwas liefert; undefined, wenn die Zeit um ist
async function bis(pruefen, ms) {
  const ende = Date.now() + ms;
  for (;;) {
    const x = pruefen();
    if (x) return x;
    if (Date.now() > ende) return undefined;
    await warte(100);
  }
}
const neuer = (a, b) => {
  const [x, y] = [a, b].map((v) => (/^v?(\d+)\.(\d+)\.(\d+)/.exec(v || "") || []).slice(1).map(Number));
  if (!x.length || !y.length) return false;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
};

// Firmware im Heimnetz bereitstellen (PC: Hauptprogramm, Android: Plugin TkNetz) – für Geräte ohne Internet
const netzPlugin = () => window.Capacitor?.Plugins?.TkNetz;
const kannBereitstellen = () => !!window.thinkkira?.bereitstellen || (istAndroid() && !!netzPlugin());
const bereitstellen = (a) => (window.thinkkira?.bereitstellen ? window.thinkkira.bereitstellen(a) : netzPlugin().bereitstellen(a));
const bereitstellung = () => (window.thinkkira?.bereitstellung ? window.thinkkira.bereitstellung() : netzPlugin().bereitstellung());

// ---------- Vorgänge ----------
const vorgaenge = new Map(); // key -> { key, typ, name, weg, schritt, prozent, zustand: wartet|laeuft|gut|schlecht, hand }
const hoerer = new Set();
export const beiVorgang = (fn) => hoerer.add(fn);
const melden = () => hoerer.forEach((fn) => fn());
const aktiv = (v) => v?.zustand === "wartet" || v?.zustand === "laeuft";
export const laufend = (key) => (aktiv(vorgaenge.get(key)) ? vorgaenge.get(key) : null);
export const laufende = () => [...vorgaenge.values()].filter(aktiv);
export const kurzStand = (v) => (v.zustand === "wartet" ? t("pWartet") : v.prozent != null ? `${v.prozent} %` : t("pLaeuft"));

function setze(v, x) {
  if (Object.entries(x).every(([k, w]) => v[k] === w)) return;
  Object.assign(v, x);
  melden();
}

// Gleichartige Vorgänge, die sich stören würden, nacheinander: GAT und SX melden sich beim Aufspielen per USB mit neuem
// Anschluss an (zwei gleiche wären nicht zu unterscheiden), Bluetooth-Update geht nur einzeln, und im WLAN gibt das
// Programm immer nur eine Datei weiter. M5 haben einen festen USB-Chip und laufen gleichzeitig.
const ketten = new Map();
async function nacheinander(name, v, fn) {
  const vorher = ketten.get(name);
  let fertig;
  const ich = new Promise((r) => (fertig = r));
  ketten.set(name, vorher ? vorher.then(() => ich) : ich);
  if (vorher) {
    setze(v, { zustand: "wartet", schritt: t("pWartetText") });
    await vorher;
  }
  setze(v, { zustand: "laeuft", schritt: t("uVerbinde") });
  try {
    return await fn(fertig);
  } finally {
    fertig();
    if (ketten.get(name) === ich) ketten.delete(name);
  }
}

async function starten(key, weg) {
  if (laufend(key)) return;
  const s = geraetStand(key) || vorgaenge.get(key);
  const g = geraet(s?.geraet || s?.typ);
  if (!g) return;
  if (offen.key === key) klappeZu();
  const v = { key, typ: g.id, name: s.name, art: s.art, weg, schritt: t("uVerbinde"), prozent: null, zustand: "laeuft" };
  vorgaenge.set(key, v);
  setzeUngespeichert(key, false);
  melden();
  try {
    let version;
    if (weg === "kabel") version = g.id === "m5" ? await kabel(v, g) : await nacheinander(`usb-${g.id}`, v, () => kabel(v, g));
    else if (weg === "ble") version = await nacheinander("ble", v, () => ble(v, g));
    else if (weg === "lan") version = await nacheinander("lan", v, (frei) => funk(v, g, frei));
    else version = await funk(v, g);
    version = vNorm(version) || versionen[g.id];
    if (version) versionMerken(key, version);
    setze(v, { zustand: "gut", prozent: null, schritt: t("uInstalliert").replace("{v}", version || "") });
  } catch (e) {
    console.warn("Firmware:", e);
    setze(v, { zustand: "schlecht", prozent: null, schritt: `${t("uFehler")} ${String(e?.message || e).replace(/^(Fehler|Error):\s*/, "")}` });
  }
}

// ---------- Mit Kabel: Loader-Werkzeug bedienen ----------
const lager = el("div", { hidden: true }); // geladene Loader, die gerade nicht gezeigt werden
const teile = (box) => {
  const q = (s) => box.querySelector(s);
  const balken = q(".progress");
  return {
    stecker: q(".tk-devbar button:has(> .fa-plug)"),
    trennen: q(".tk-devbar > .d-flex:first-child button:has(> .fa-times)"),
    da: !!q(".tk-devbar .text-bg-success"),
    beschaeftigt: !!q("button:has(> .fa-info-circle)")?.disabled,
    installieren: q("button:has(> .fa-download)"),
    klick: [...box.querySelectorAll("button.btn-warning")].find((b) => !b.hidden),
    loeschen: q('input[id$="erase"]'),
    status: q('[role="status"]'),
    prozent: balken && !balken.hidden && !balken.classList.contains("d-none") ? parseInt(balken.firstChild?.style.width, 10) || 0 : null,
  };
};
const statusText = (u) => u.status?.textContent.trim() || "";
const schlecht = (u) => u.status?.classList.contains("alert-danger");

async function kabel(v, g) {
  const r = await reservieren(v.key, g.id, { auto: true });
  let w = null;
  try {
    if (!lager.isConnected) document.body.append(lager);
    w = werkzeug(g, "loader", v.key, lager);
    await w.fertig;
    if (w.fehler) throw new Error(w.fehler);
    leise(w, true);
    const u = () => teile(w.box);
    if (!u().da) {
      const stecker = await bis(() => u().stecker, 8000);
      stecker?.click();
      await bis(() => u().da || r.fehlt || schlecht(u()), 60000);
      if (!u().da) throw new Error(schlecht(u()) ? statusText(u()) : t("pKeinKabel").replace("{name}", v.name));
    }
    // Der Loader liest das Gerät nach dem Verbinden zuerst aus
    if (!(await bis(() => !u().beschaeftigt || void setze(v, { schritt: statusText(u()) || v.schritt }), 120000))) throw new Error(t("uKeineAntwort"));
    if (schlecht(u())) throw new Error(statusText(u()));
    setze(v, { schritt: t("uVerbinde") });
    quelleWaehlen(w.box, "neu");
    if (!(await bis(() => u().installieren && !u().installieren.disabled, 20000))) throw new Error(statusText(u()) || t("offline"));
    await warte(300); // Loader prüft nach der Auswahl, ob die Version ein Löschen verlangt
    if (u().loeschen?.checked) throw new Error(t("pLoeschen"));
    u().installieren.click();
    await bis(() => u().beschaeftigt, 3000);
    let geklickt = 0;
    const fertig = await bis(() => {
      const x = u();
      if (!x.status?.classList.contains("alert-success")) setze(v, { schritt: statusText(x) || v.schritt, prozent: x.prozent });
      if (x.klick && geklickt++ % 30 === 5) x.klick.click(); // GAT: Update-Anschluss nehmen
      return !x.beschaeftigt;
    }, 15 * 60000);
    if (!fertig) throw new Error(t("uKeineAntwort"));
    if (!u().status?.classList.contains("alert-success")) throw new Error(statusText(u()) || t("uKeineAntwort"));
  } finally {
    if (w && !teile(w.box).beschaeftigt) teile(w.box).trennen?.click();
    if (w) leise(w, false);
    freigeben(v.key);
  }
}

// ---------- Ohne Kabel: M5 und SX laden selbst ----------
// Das Gerät startet dabei neu und meldet sich nicht von selbst zurück. Deshalb regelmäßig nach der Version fragen; bleibt
// es stumm, meldet sich das Programm neu an. Fertig, sobald die neue Version antwortet.
async function funk(v, g, frei) {
  const lan = !!frei;
  const { KiraLink } = await import("./geraet/live.js");
  let quelle = null;
  if (lan) {
    setze(v, { schritt: t("uLaedt") });
    const e = gemerkt().find((x) => keyVon(x) === v.key && (x.ip || x.host));
    quelle = await bereitstellen({ quelle: `https://github.com/${g.repo}/releases/latest/download/${g.dateien.update}`, name: g.dateien.update, geraet: geraetStand(v.key)?.ip || e?.ip || e?.host || "" });
    setze(v, { schritt: t("uLanSende") });
  }
  return new Promise((ok, nein) => {
    const beginn = Date.now();
    let link = null,
      verbindet = 0,
      gesendet = 0,
      laeuft = 0, // seit wann das Gerät aktualisiert
      gehoert = Date.now(),
      weg = false,
      zurueck = 0,
      alt = vNorm(geraetStand(v.key)?.version),
      neu = versionen[g.id] || "",
      ende = false;
    const schluss = (fehler, version) => {
      if (ende) return;
      ende = true;
      clearInterval(timer);
      link?.disconnect().catch(() => {});
      if (fehler) nein(new Error(fehler));
      else ok(version);
    };
    const antwort = (text) => {
      if (ende || !text.startsWith("u|")) return;
      const [, zustand, version, neueste, ...rest] = text.split("|");
      const jetzt = Date.now();
      gehoert = jetzt;
      if (neueste) neu = vNorm(neueste);
      if (zustand === "err" || zustand === "error") {
        const f = rest.join("|");
        return schluss(lan && /upd\|check oder upd\|go/.test(f) ? t("uLanAlt") : f || t("uKeineAntwort"));
      }
      if (zustand === "start") {
        alt = vNorm(version) || alt;
        laeuft ||= jetzt;
        return setze(v, { schritt: t(lan ? "uLanStart" : "uStartet") });
      }
      if (!laeuft) return void (zustand === "none" && schluss("", version));
      const ist = vNorm(version);
      if (ist !== alt || (weg && ist === neu)) return schluss("", ist);
      if (!weg) return;
      // Nach dem Neustart noch die alte Version: M5 hat nicht installiert; SX lädt im laufenden Betrieb, mehr Zeit geben
      zurueck ||= jetzt;
      if (jetzt - zurueck > (g.id === "m5" ? 30000 : 180000)) schluss(t("uNichtInstalliert").replace("{v}", ist));
    };
    const verbinden = async (s) => {
      if (link?.connected || Date.now() - verbindet < 20000) return;
      verbindet = Date.now();
      gehoert = Date.now();
      await link?.disconnect().catch(() => {});
      link = new KiraLink(antwort, (_txt, da) => {
        if (!da) return;
        gehoert = Date.now();
        verbindet = 0;
        if (gesendet) return link.send("upd");
        gesendet = Date.now();
        link.send(lan ? `upd|lan|${quelle.url}` : "upd|go");
      });
      await link.connect("host", s.id).catch((e) => !laeuft && schluss(e?.message || String(e)));
    };
    const pruefen = () => {
      const jetzt = Date.now();
      if (jetzt - beginn > 15 * 60000 || (!laeuft && jetzt - beginn > 60000)) return schluss(t("uKeineAntwort"));
      const s = geraetStand(v.key);
      if (!s?.verbunden) {
        if (laeuft) weg = true;
        verbindet = 0;
        return;
      }
      if (!link?.connected) return void verbinden(s);
      if (!laeuft || jetzt - laeuft < 9000) return; // Neustart kommt erst nach 4 s
      if (jetzt - gehoert > 20000) {
        weg = true;
        gehoert = jetzt;
        neuAnmelden(s.id);
      } else link.send("upd");
    };
    const timer = setInterval(pruefen, 5000);
    pruefen();
    if (lan)
      (async () => {
        while (!ende) {
          await warte(2000);
          const st = await bereitstellung().catch(() => null);
          if (!st || ende) continue;
          if (st.fertig > 0) {
            setze(v, { schritt: t("uLanFertig") });
            return frei(); // Datei ist beim Gerät: das nächste darf
          }
          if (st.abrufe > 0) setze(v, { schritt: t("uLanHolt") });
        }
      })();
  });
}

// ---------- GAT per Bluetooth (Android) ----------
async function ble(v, g) {
  const SCHRITT = { verbinden: "uVerbinde", koppeln: "uKoppeln", neustart: "uNeustart", bootloader: "uBootloader", start: "uLoeschen", senden: "uSenden", pruefen: "uPruefen", fertig: "uFertig" };
  const { gatWaehlen, gatUpdate } = await import("./geraet/ble-dfu.js");
  const e = gemerkt().find((x) => keyVon(x) === v.key && x.art === "ble" && x.bleId);
  const ziel = e ? { id: e.bleId, name: e.name } : await gatWaehlen();
  setze(v, { schritt: t("uLaedt") });
  const zip = await holeBytes(`https://github.com/${g.repo}/releases/latest/download/${g.dateien.update}`);
  await reservieren(v.key, g.id); // Verbindung des Programms beenden, sonst stört sie das Update
  try {
    await warte(1500);
    await gatUpdate(ziel, zip, (schritt, anteil) => setze(v, { schritt: t(SCHRITT[schritt] || schritt), prozent: schritt === "senden" ? Math.round(anteil * 100) : null }));
  } finally {
    freigeben(v.key);
  }
}

// ---------- Neueste Versionen ----------
export const versionen = {}; // Gerätetyp -> "v1.2.3" (oder Text „nicht erreichbar“)
let geholt = 0;
export async function versionenHolen(fertig = () => {}) {
  if (Date.now() - geholt < 5 * 60000) return;
  geholt = Date.now();
  await Promise.all(
    GERAETE.map((g) =>
      neuesteVersion(g)
        .then((v) => (versionen[g.id] = v))
        .catch(() => ((versionen[g.id] ||= t("offline")), (geholt = 0)))
        .finally(() => (melden(), fertig())),
    ),
  );
}

// ---------- Seite ----------
const ART_ICON = { wlan: "fa-wifi", ble: "fa-bluetooth-b", serial: "fa-usb" };
const ART_TEXT = { wlan: "wlan", ble: "bluetooth", serial: "usb" };
const kurz = (g) => g?.name.replace(/^ThinkKira\s*/i, "") || "";
const offen = { key: null, teil: null }; // aufgeklapptes „Mehr“ und darin der Bereich „Mit Kabel“
const zeilen = new Map(); // key -> { el, … }
let seite = null;
let teileDerSeite = null;

const wegFuer = (s) => (s.geraet === "gat" ? (kann().usb ? "kabel" : istAndroid() ? "ble" : null) : s.art === "serial" ? "kabel" : "funk");
const hatUpdate = (s) => !!s.geraet && s.verbunden && !laufend(s.key) && !istReserviert(s.key) && !!wegFuer(s) && neuer(versionen[s.geraet], s.version);
const sicher = (l) => {
  const u = l.filter((s) => ungespeichert(s.key)).map((s) => s.name);
  return confirm((l.length > 1 ? t("pSicherAlle").replace("{n}", l.length) : t("uSicher")) + (u.length ? `\n\n${t("pSicherUngespeichert").replace("{namen}", u.join(", "))}` : ""));
};

export function firmwareSeite(leer) {
  if (!seite) {
    teileDerSeite = { leer: el("div"), kopf: el("div", { class: "tk-fw-kopf" }), liste: el("div", { class: "tk-fw-liste" }), neu: neuBereich() };
    seite = el("div", { class: "tk-fw" }, teileDerSeite.leer, teileDerSeite.kopf, teileDerSeite.liste, teileDerSeite.neu);
    beiVorgang(zeichnen);
    beiAenderung(zeichnen);
    setInterval(handBeobachten, 500);
  }
  teileDerSeite.leer.replaceChildren(leer);
  zeichnen();
  versionenHolen();
  return seite;
}
// Seite verlassen: offenen Kabel-Bereich schließen, das Gerät verbindet sich wieder. Was läuft, läuft weiter.
export function firmwareVerlassen() {
  if (seite) klappeZu();
}

// Balken bzw. Datenfluss mit Text (auch für die gesperrten Werkzeugseiten)
export function fortschritt(v) {
  const text = el("span"),
    stand = el("b"),
    unten = el("div");
  const e = el("div", { class: "tk-fw-lauf", role: "status" }, el("div", { class: "tk-fw-zeile" }, text, stand), unten);
  e.zeigen = (v) => {
    if (text.textContent !== v.schritt) text.textContent = v.schritt;
    const s = kurzStand(v);
    if (stand.textContent !== s) stand.textContent = s;
    const art = v.zustand === "wartet" ? "" : v.prozent != null ? "balken" : "fluss";
    if (unten.dataset.art !== art) {
      unten.dataset.art = art;
      unten.className = { balken: "tk-fw-balken", fluss: "tk-fluss", "": "" }[art];
      unten.replaceChildren(...(art === "balken" ? [el("i")] : art === "fluss" ? [icon("fa-cloud-arrow-down"), el("span"), icon("fa-microchip")] : []));
    }
    if (art === "balken") unten.firstChild.style.width = `${v.prozent}%`;
  };
  e.zeigen(v);
  return e;
}

function zeichnen() {
  if (!seite?.isConnected && zeilen.size) return;
  const stand = geraeteStand();
  // Vorgänge ohne sichtbares Gerät (z. B. Update abgebrochen, Gerät weg) stehen lassen, damit „Nochmal“ geht
  for (const v of vorgaenge.values())
    if (!v.key.startsWith("neu:") && !stand.some((s) => s.key === v.key) && (aktiv(v) || v.zustand === "schlecht")) stand.push({ key: v.key, name: v.name, geraet: v.typ, art: v.art, version: "", verbunden: false });
  const da = new Set(stand.map((s) => s.key));
  for (const [k, z] of zeilen)
    if (!da.has(k)) {
      if (offen.key === k) klappeZu();
      z.el.remove();
      zeilen.delete(k);
    }
  stand.forEach((s, i) => {
    if (!zeilen.has(s.key)) zeilen.set(s.key, neueZeile(s.key));
    const z = zeilen.get(s.key);
    if (teileDerSeite.liste.children[i] !== z.el) teileDerSeite.liste.insertBefore(z.el, teileDerSeite.liste.children[i] || null);
    z.zeigen(s);
  });
  teileDerSeite.leer.hidden = !!stand.length;
  const alle = stand.filter(hatUpdate);
  const n = stand.filter((s) => s.verbunden).length;
  const sig = [n, alle.length, stand.length, laufende().length].join();
  if (teileDerSeite.kopf.dataset.sig !== sig) {
    teileDerSeite.kopf.dataset.sig = sig;
    teileDerSeite.kopf.replaceChildren(
      ...(stand.length
        ? [
            el("span", {}, n === 1 ? t("pAnzahl1") : t("pAnzahl").replace("{n}", n)),
            alle.length > 1
              ? el("button", { type: "button", class: "btn btn-primary", onclick: alleAktualisieren }, icon("fa-download"), ` ${t("pAlle").replace("{n}", alle.length)}`)
              : !alle.length && stand.every((s) => s.verbunden && s.version && !laufend(s.key))
                ? el("span", { class: "tk-u-status gut" }, t("pAllesAktuell"))
                : null,
          ].filter(Boolean)
        : []),
    );
  }
}

function alleAktualisieren() {
  const alle = geraeteStand().filter(hatUpdate);
  if (alle.length && sicher(alle)) alle.forEach((s) => starten(s.key, wegFuer(s)));
}

function neueZeile(key) {
  const ic = el("span", { class: "tk-fw-ic" }),
    text = el("div", { class: "tk-fw-text" }),
    knoepfe = el("div", { class: "tk-fw-knoepfe" }),
    unten = el("div", { class: "tk-fw-unten" }),
    mehr = el("div", { class: "tk-fw-mehr", hidden: true });
  const z = { el: el("section", { class: "tk-fw-g" }, ic, text, knoepfe, unten, mehr), mehr };
  let sig = "";
  let lauf = null;
  z.zeigen = (s) => {
    const v = vorgaenge.get(key);
    const an = aktiv(v);
    const g = geraet(s.geraet);
    const neu = versionen[s.geraet];
    const update = hatUpdate(s);
    const auf = offen.key === key;
    const jetzt = [s.name, s.art, s.version, s.verbunden, neu, update, an, v?.zustand, !an && v?.schritt, auf, s.reserviert, v?.hand].join("|");
    if (sig !== jetzt) {
      sig = jetzt;
      z.el.className = `tk-fw-g${an ? " lauf" : v?.zustand === "gut" ? " fertig" : v?.zustand === "schlecht" ? " fehler" : ""}`;
      ic.replaceChildren(icon(ART_ICON[s.art] || "fa-microchip"));
      const wohin = neuer(neu, s.version);
      text.replaceChildren(
        el("div", {}, el("b", {}, s.name || t("gVerbunden")), " ", el("span", { class: "tk-art" }, kurz(g))),
        el(
          "small",
          {},
          [t(ART_TEXT[s.art] || "usb"), vNorm(s.version)].filter(Boolean).join(" · "),
          wohin ? [" → ", el("span", { class: "neu" }, neu)] : s.version && /^v\d/.test(neu || "") ? ` · ${t("pAktuell")}` : neu && !/^v\d/.test(neu) ? ` · ${t("pOhneNeu")}` : null,
          !s.verbunden && !an && !auf ? ` · ${t("gVerbindet")}` : null,
        ),
      );
      const nochmal = v?.zustand === "schlecht" && !v.hand;
      knoepfe.replaceChildren(
        ...(an || !g
          ? []
          : [
              nochmal || update ? el("button", { type: "button", class: "btn btn-primary", onclick: () => sicher([s]) && starten(key, nochmal ? v.weg : wegFuer(s)) }, t(nochmal ? "pNochmal" : "pAktualisieren")) : null,
              mehrPunkte(s).length ? el("button", { type: "button", class: "btn btn-outline-secondary", "aria-expanded": String(auf), onclick: () => (offen.key === key ? klappeZu() : klappeAuf(key)) }, `${t("pMehr")} `, icon(auf ? "fa-chevron-up" : "fa-chevron-down")) : null,
            ].filter(Boolean)),
      );
      unten.hidden = !v || (v.hand && auf);
      if (an) unten.replaceChildren((lauf = fortschritt(v)));
      else {
        lauf = null;
        const st = v && !v.hand ? el("div", { class: `tk-u-status ${v.zustand}` }, v.schritt) : null;
        if (v?.zustand === "gut") st?.prepend(haken());
        unten.replaceChildren(...(st ? [st] : []));
      }
      mehr.hidden = !auf;
    }
    if (an) lauf?.zeigen(v);
  };
  return z;
}

// ---------- „Mehr“ ----------
const zeileKnopf = (ic, titel, text, onclick, attr = {}) =>
  el("button", { type: "button", class: "tk-zeile", onclick, ...attr }, icon(ic), el("span", { class: "tk-z-text" }, el("b", {}, t(titel)), el("small", {}, t(text))), icon("fa-chevron-right tk-z-pfeil"));

function mehrPunkte(s) {
  const esp = s.geraet === "m5" || s.geraet === "sx";
  const los = (weg) => () => sicher([s]) && starten(s.key, weg);
  return [
    esp && s.verbunden && s.art === "serial" ? ["fa-wifi", "pOhneKabel", "pOhneKabelText", los("funk")] : null,
    esp && s.verbunden && kannBereitstellen() ? ["fa-house-signal", "uOhneInternet", "pOhneInternetText", los("lan")] : null,
    !esp && s.verbunden && istAndroid() ? ["fa-rotate", "pNeuAuf", "pNeuAufText", los("ble")] : null,
    kann().usb ? "kabel" : null,
  ].filter(Boolean);
}
function klappeAuf(key) {
  klappeZu();
  const s = geraeteStand().find((x) => x.key === key) || { key, geraet: vorgaenge.get(key)?.typ };
  const punkte = mehrPunkte(s);
  offen.key = key;
  zeilen.get(key).mehr.replaceChildren(
    el("div", { class: "tk-liste" }, punkte.filter((p) => p !== "kabel").map(([ic, a, b, fn]) => zeileKnopf(ic, a, b, fn))),
    ...(punkte.includes("kabel") ? [el("div", { class: "tk-label" }, t("kabelTitel").toUpperCase()), kabelListe(key, geraet(s.geraet))] : []),
  );
  if (vorgaenge.get(key)?.zustand === "gut") vorgaenge.delete(key);
  zeichnen();
}
function klappeZu() {
  if (!offen.key) return;
  kabelZu();
  if (offen.key.startsWith("neu:")) teileDerSeite.neu.zu();
  offen.key = null;
  zeichnen();
}

// „Mit Kabel“: Jede Zeile klappt nur ihren eigenen Bereich direkt darunter auf, mit den Aktionen dazu (CSS: data-kabel)
function kabelListe(key, g) {
  const z = (ic, titel, text, teil) => zeileKnopf(ic, titel, text, (e) => kabelAuf(key, g, teil, e.currentTarget), { "aria-expanded": "false", "data-teil": teil });
  return el("div", { class: "tk-liste tk-kabel" }, z("fa-microchip", "kabelNeu", "kabelNeuText", "neu"), z("fa-clock-rotate-left", "kabelAlt", "kabelAltText", "alt"), z("fa-floppy-disk", "kabelSicher", "kabelSicherText", "sicher"));
}
async function kabelAuf(key, g, teil, zeile) {
  const schon = offen.teil === teil;
  const wechsel = !!offen.teil;
  if (schon) return kabelZu();
  offen.teil = teil;
  stil(g.id);
  const w = werkzeug(g, "loader", key, lager);
  zeile.parentNode.querySelectorAll(".tk-zeile").forEach((x) => x.setAttribute("aria-expanded", String(x === zeile)));
  w.box.querySelector(".tk-kabel-schritt")?.remove();
  w.box.dataset.kabel = teil;
  w.box.hidden = false;
  zeile.after(w.box);
  w.box.prepend(
    el(
      "div",
      { class: "tk-kabel-schritt" },
      icon("fa-circle-info"),
      el("span", {}, t({ neu: "kabelSchrittNeu", alt: "kabelSchrittAlt", sicher: "kabelSchrittSicher" }[teil])),
      el("button", { type: "button", class: "btn btn-sm btn-outline-info tk-kabel-suchen", onclick: () => stecken(w.box) }, icon("fa-rotate"), ` ${t("kabelSuchen")}`),
    ),
  );
  requestAnimationFrame(() => zeile.scrollIntoView({ behavior: "smooth", block: "start" }));
  quelleWaehlen(w.box, teil);
  if (wechsel && istReserviert(key)) return;
  await reservieren(key, g.id); // nur dieses Gerät gibt seinen USB-Anschluss ab
  await w.fertig;
  if (offen.key === key && offen.teil) stecken(w.box);
}
async function stecken(box) {
  if (teile(box).da) return;
  (await bis(() => teile(box).stecker, 3000))?.click();
}
function kabelZu() {
  if (!offen.teil) return;
  offen.teil = null;
  const w = loaderListe().find((x) => x.key === offen.key);
  seite.querySelectorAll(".tk-kabel .tk-zeile").forEach((x) => x.setAttribute("aria-expanded", "false"));
  if (w) {
    delete w.box.dataset.kabel;
    w.box.querySelector(".tk-kabel-schritt")?.remove();
    w.box.hidden = true;
    lager.append(w.box);
  }
  handFrei(offen.key);
}
// Loader gibt den Anschluss zurück, sobald dort nichts mehr läuft
function handFrei(key) {
  const w = loaderListe().find((x) => x.key === key);
  if (w && teile(w.box).beschaeftigt) return; // handBeobachten macht weiter
  if (w) teile(w.box).trennen?.click();
  freigeben(key);
}

// Von Hand gestartete Vorgänge (Auslesen, Aufspielen, Sicherung) genauso anzeigen wie die automatischen
function handBeobachten() {
  for (const { key, g, box } of loaderListe()) {
    const v = vorgaenge.get(key);
    if (aktiv(v) && !v.hand) continue;
    const u = teile(box);
    if (u.beschaeftigt) {
      const s = geraetStand(key);
      if (!aktiv(v)) vorgaenge.set(key, { key, typ: g.id, name: s?.name || g.name, art: "serial", weg: "kabel", hand: true, schritt: statusText(u), prozent: u.prozent, zustand: "laeuft" }), melden();
      else setze(v, { schritt: statusText(u), prozent: u.prozent });
    } else if (v?.hand) {
      vorgaenge.delete(key);
      if (!(offen.key === key && offen.teil)) handFrei(key);
      melden();
    }
  }
}

// „Neu aufspielen“ = neueste Version, „Ältere Version“ = erste ältere aus der Liste (Liste lädt evtl. noch)
function quelleWaehlen(box, teil, versuch = 0) {
  if (teil === "sicher") return;
  const s = box.querySelector('select[id$="-src"]');
  const opt = teil === "neu" ? s?.options[0] : s?.querySelector("optgroup option");
  if (!opt) return void (versuch < 10 && setTimeout(() => box.dataset.kabel === teil && quelleWaehlen(box, teil, versuch + 1), 800));
  if (s.value !== opt.value) {
    s.value = opt.value;
    s.dispatchEvent(new Event("change", { bubbles: true }));
  }
}

// ---------- Neues Gerät mit Kabel ----------
function neuBereich() {
  if (!kann().usb) return el("div");
  const inhalt = el("div", { class: "tk-fw-mehr", hidden: true });
  const knopf = el("button", { type: "button", class: "tk-neu", "aria-expanded": "false", onclick: () => (inhalt.hidden ? auf() : klappeZu()) }, icon("fa-plus"), ` ${t("pNeuesGeraet")}`);
  let typ = GERAETE[0];
  const auf = (g = typ) => {
    klappeZu();
    typ = g;
    offen.key = `neu:${g.id}`;
    inhalt.hidden = false;
    knopf.setAttribute("aria-expanded", "true");
    inhalt.replaceChildren(
      el("div", { class: "tk-label" }, t("pNeuTyp").toUpperCase()),
      el("div", { class: "tk-seg", role: "tablist" }, GERAETE.map((x) => el("button", { type: "button", role: "tab", class: x === g ? "an" : "", "aria-selected": String(x === g), onclick: () => x !== g && auf(x) }, el("span", {}, kurz(x))))),
      kabelListe(offen.key, g),
    );
  };
  const b = el("div", { class: "tk-fw-neu" }, knopf, inhalt);
  b.zu = () => {
    inhalt.hidden = true;
    knopf.setAttribute("aria-expanded", "false");
  };
  return b;
}
