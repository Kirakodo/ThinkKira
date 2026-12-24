// Seite Firmware (Entwurf B, Sven 23.12.2026): alle Geräte untereinander, jedes mit eigenem Vorgang. Während eines
// Firmware bekommt, bleiben die anderen verbunden, bedienbar und können gleichzeitig aufgespielt werden.
// Wege: kabel = Loader-Werkzeug des Geräts per USB (nur PC, mit Prozent)
//       funk  = M5/SX: „upd|go“ auf Port 287, das Gerät lädt selbst aus GitHub; „upd|lan|url“ = Firmware kommt von hier
//       bruecke = GAT am Jarvis-Knoten (Pi): die Brücke lädt und spielt selbst auf
//       ble   = GAT: Bluetooth-Update (Nordic-DFU), nur in der Android-App
import { t } from "./sprache.js";
import { haken } from "./animation.js";
import { protokoll } from "./protokoll.js";
import { schritte, schrittNr, phaseAus, bewegt, zeitenMerken, restText } from "./schritte.js";
import { kann, istAndroid } from "./plattform.js";
import { holeBytes, neuesteVersion } from "./quelle.js";
import { GERAETE, geraet } from "./geraete.js";
import { brueckeUpdate, jarvisGeraet } from "./bruecke.js";
import { geraeteStand, geraetStand, reservieren, freigeben, istReserviert, versionMerken, neuAnmelden, beiAenderung, gemerkt, keyVon, anBruecke, portVergessen, fernWeg } from "./verbindung.js";
import { werkzeug, stil, leise, verwerfen, loaderListe, ungespeichert, setzeUngespeichert } from "./werkzeuge.js";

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
export const neuer = (a, b) => {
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
  const vorher = { ...v };
  Object.assign(v, x);
  bewegt(v, vorher);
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
  const v = { key, typ: g.id, name: s.name, art: s.art, weg, schritt: t("uVerbinde"), prozent: null, zustand: "laeuft", versuch: 1, seit: Date.now(), phaseSeit: Date.now() };
  v.phase = schritte(v)[0].id;
  vorgaenge.set(key, v);
  setzeUngespeichert(key, false);
  melden();
  try {
    let version;
    if (weg === "kabel") version = g.id === "m5" ? await kabel(v, g) : await nacheinander(`usb-${g.id}`, v, () => kabel(v, g));
    else if (weg === "bruecke") version = await bruecke(v, g);
    else if (weg === "ble") version = await nacheinander("ble", v, () => ble(v, g));
    else if (weg === "lan") version = await nacheinander("lan", v, (frei) => funk(v, g, frei));
    else version = await funk(v, g);
    version = vNorm(version) || versionen[g.id];
    if (version) versionMerken(key, version);
    zeitenMerken(v);
    setze(v, { zustand: "gut", prozent: null, schritt: t("uInstalliert").replace("{v}", version || "") });
  } catch (e) {
    console.warn("Firmware:", e);
    const nr = schrittNr(v);
    const wo = nr < 0 ? t("uFehler") : t("sFehlerBei").replace("{n}", nr + 1).replace("{m}", schritte(v).length).replace("{s}", schritte(v)[nr].titel);
    setze(v, { zustand: "schlecht", prozent: null, grenze: 0, schritt: `${wo} ${String(e?.message || e).replace(/^(Fehler|Error):\s*/, "")}` });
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

const fest = (text) => Object.assign(new Error(text), { fest: true }); // Nochmal versuchen hilft hier nicht

// Erster Versuch: M5 gleichzeitig, schnell. Klappt er nicht, startet das Gerät neu und bekommt genau einen zweiten
// Versuch allein und mit 115200 Baud (dabei muss der Anschluss nicht zwischendurch geschlossen und neu geöffnet werden).
async function kabel(v, g) {
  v.versuch = 1;
  await reservieren(v.key, g.id, { auto: true });
  try {
    try {
      await kabelVersuch(v, g);
    } catch (e) {
      protokoll(v.name, "Versuch 1:", e?.message, "|", v.schritt);
      if (e?.fest || g.id === "gat") throw e;
      v.versuch = 2;
      setze(v, { prozent: null, grenze: 0, phase: "laden", schritt: t("pZweiter") });
      await warte(4000); // Neustart abwarten, SX meldet sich mit neuem Anschluss an
      const andere = () => laufende().some((x) => x !== v && x.typ === g.id && x.weg === "kabel" && x.versuch === 1);
      await bis(() => !andere(), 10 * 60000);
      const zweiter = () => (setze(v, { schritt: t("pZweiter") }), kabelVersuch(v, g, 115200));
      await (g.id === "m5" ? nacheinander("usb-m5", v, zweiter) : zweiter());
    }
    protokoll(v.name, "fertig");
  } catch (e) {
    protokoll(v.name, "abgebrochen:", e?.message);
    throw e;
  } finally {
    freigeben(v.key);
  }
}

// So lange darf sich nichts bewegen (weder Meldung noch Prozent), dann gilt der Vorgang als hängengeblieben
const STILL = { laden: 90000, verbinden: 40000, schreiben: 120000, neustart: 60000 };

async function kabelVersuch(v, g, tempo = 0) {
  const r = await reservieren(v.key, g.id, { auto: true });
  if (!lager.isConnected) document.body.append(lager);
  let w = null;
  let gut = false;
  try {
    w = await loaderFuer(g, v.key);
    await w.fertig;
    if (w.fehler) throw fest(w.fehler);
    w.tempo = tempo;
    w.auto = true;
    w.falsch = false;
    leise(w, true);
    const u = () => teile(w.box);
    // bis(), das bei Stillstand aufgibt
    const laeuftBis = async (pruefen, ms) => {
      let letzter = "";
      let seit = Date.now();
      const x = await bis(() => {
        const s = `${statusText(u())}|${u().prozent}`;
        if (s !== letzter) (letzter = s), (seit = Date.now());
        const still = STILL[v.phase] || 90000;
        setze(v, { grenze: still }); // Anzeige: greift in … s ein
        return pruefen() || (Date.now() - seit > still && "still");
      }, ms);
      if (!x || x === "still") throw Object.assign(new Error(t("pHaengt")), { haengt: true });
      return x;
    };
    if (!u().da) {
      const stecker = await bis(() => u().stecker, 8000);
      // M5 und SX: Der Loader liest das Gerät nach dem Verbinden erst aus und startet es dafür zweimal neu. Beim
      // automatischen Aufspielen unnötig, das Installieren liest selbst noch einmal.
      if (g.id !== "gat" && w.serial) w.serial.stand.auslassen = true;
      stecker?.click();
      await bis(() => u().da || r.fehlt || schlecht(u()), 60000);
      if (!u().da) throw r.fehlt ? fest(t("pKeinKabel").replace("{name}", v.name)) : new Error(schlecht(u()) ? statusText(u()) : t("uKeineAntwort"));
    }
    if (g.id === "gat") setze(v, { phase: "verbinden" });
    await laeuftBis(() => !u().beschaeftigt || void setze(v, { schritt: statusText(u()) || v.schritt }), 180000);
    if (w.serial) w.serial.stand.auslassen = false;
    if (g.id === "gat" && schlecht(u())) throw new Error(statusText(u()));
    quelleWaehlen(w.box, "neu");
    if (!(await bis(() => u().installieren && !u().installieren.disabled, 20000))) throw fest(t("offline"));
    await warte(300); // Loader prüft nach der Auswahl, ob die Version ein Löschen verlangt
    if (u().loeschen?.checked) throw fest(t("pLoeschen"));
    protokoll(v.name, "aufspielen", tempo || "");
    u().installieren.click();
    await bis(() => u().beschaeftigt, 3000);
    let geklickt = 0;
    let geschrieben = false;
    // Meldung des Loaders -> Schritt, nie zurück. Prozent nur beim Schreiben (der Loader zeigt sonst feste Zwischenwerte)
    const stand = (x) => {
      const reihe = schritte(v).map((s) => s.id);
      const p = phaseAus(statusText(x));
      const phase = p && reihe.indexOf(p) > reihe.indexOf(v.phase) ? p : v.phase;
      return { schritt: statusText(x) || v.schritt, phase, prozent: phase === "schreiben" ? x.prozent : null };
    };
    await laeuftBis(() => {
      const x = u();
      if (!x.status?.classList.contains("alert-success") && !schlecht(x)) setze(v, stand(x));
      if (x.klick && geklickt++ % 30 === 5) x.klick.click(); // GAT: Update-Anschluss nehmen
      return !x.beschaeftigt;
    }, 25 * 60000).catch((e) => {
      if (v.phase !== "neustart") throw e;
      geschrieben = true; // Firmware ist komplett drauf, nur die Rückmeldung nach dem Neustart fehlt
    });
    if (w.falsch) throw fest(t("pFalsch"));
    if (geschrieben) return;
    if (!u().status?.classList.contains("alert-success")) throw new Error(statusText(u()) || t("uKeineAntwort"));
    gut = true;
  } finally {
    if (w?.falsch && r.port) portVergessen(r.port), (r.port = null);
    if (w && gut) {
      teile(w.box).trennen?.click();
      leise(w, false);
      w.auto = false;
      w.tempo = 0;
      await w.serial?.aufraeumen();
    } else if (w) await verwerfen(w); // Anschluss frei, Gerät startet neu, nächstes Mal mit frischem Werkzeug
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
    setze(v, { phase: "verbinden", schritt: t("uLanSende") });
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
        return setze(v, { phase: lan ? "uebertragen" : "installieren", schritt: t(lan ? "uLanStart" : "uStartet") });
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
      link.ohneKnoten = true; // sonst dauert das Anmelden über WLAN bei vielen Knoten zu lange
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
            setze(v, { phase: "installieren", schritt: t("uLanFertig") });
            return frei(); // Datei ist beim Gerät: das nächste darf
          }
          if (st.abrufe > 0) setze(v, { schritt: t("uLanHolt") });
        }
      })();
  });
}

// ---------- GAT an der Pi-Brücke ----------
async function bruecke(v, g) {
  const ha = v.art === "fern"; // unterwegs über Home Assistant
  const e = ha ? { bruecke: "ha" } : gemerkt().find((x) => x.art === "bruecke" && keyVon(x) === v.key);
  if (!e) throw new Error(t("bWeg"));
  setze(v, { schritt: t(ha ? "h_bStartet" : "bStartet") });
  await reservieren(v.key, g.id); // Verbindung des Programms beenden, die Brücke braucht das Gerät allein
  try {
    await brueckeUpdate(e.bruecke, ha ? v.key : anBruecke(e), (j) => setze(v, { phase: j.prozent >= 90 ? "neustart" : j.prozent >= 50 ? "schreiben" : j.prozent >= 15 ? "verbinden" : "laden", schritt: j.schritt || v.schritt }));
  } finally {
    freigeben(v.key);
  }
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
    await gatUpdate(ziel, zip, (schritt, anteil) => setze(v, { phase: /^(start|senden)$/.test(schritt) ? "schreiben" : /^(pruefen|fertig)$/.test(schritt) ? "neustart" : "verbinden", schritt: t(SCHRITT[schritt] || schritt), prozent: schritt === "senden" ? Math.round(anteil * 100) : null }));
  } finally {
    freigeben(v.key);
  }
}

// ---------- Neueste Versionen ----------
export const versionen = {}; // Gerätetyp -> "v1.2.3" (oder Text „nicht erreichbar“)
const versionHoerer = new Set();
let geholt = 0; // letzter Versuch
let geprueft = 0; // letztes Mal, dass GitHub für alle geantwortet hat
export async function versionenHolen(mindestens = 30000) {
  if (Date.now() - geholt < mindestens) return;
  geholt = Date.now();
  const alle = await Promise.all(
    GERAETE.map((g) =>
      neuesteVersion(g)
        .catch(() => ({ version: versionen[g.id] || t("offline"), frisch: false }))
        .then(({ version, frisch }) => {
          if (versionen[g.id] !== version) {
            versionen[g.id] = version;
            versionHoerer.forEach((fn) => fn());
            melden();
          }
          return frisch;
        }),
    ),
  );
  if (alle.every(Boolean)) geprueft = Date.now();
  melden();
}
// Von selbst nach neuer Firmware suchen: Seite Firmware offen alle 2 Minuten, sonst alle 15, dazu wenn das Programm oder die
// App wieder nach vorne kommt. Im Hintergrund nicht.
export function versionenBeobachten(beiNeu) {
  versionHoerer.add(beiNeu);
  versionenHolen();
  setInterval(() => !document.hidden && versionenHolen(seite?.isConnected ? 2 * 60000 : 15 * 60000), 30000);
  document.addEventListener("visibilitychange", () => !document.hidden && versionenHolen());
}

// Der Loader merkt sich die neueste Version, die es bei seinem Start gab: gibt es inzwischen eine neuere, frisch laden
async function loaderFuer(g, key) {
  const alt = loaderListe().find((x) => x.key === key && x.g.id === g.id);
  if (alt && alt.neueste !== versionen[g.id] && !teile(alt.box).da && !teile(alt.box).beschaeftigt) await verwerfen(alt, false);
  const w = werkzeug(g, "loader", key, lager);
  w.neueste ??= versionen[g.id];
  return w;
}

// ---------- Seite ----------
const ART_ICON = { wlan: "fa-wifi", ble: "fa-bluetooth-b", serial: "fa-usb", bruecke: "fa-server", fern: "fa-house-signal" };
const ART_TEXT = { wlan: "wlan", ble: "bluetooth", serial: "usb", bruecke: "bruecke", fern: "fern" };
const kurz = (g) => g?.name.replace(/^ThinkKira\s*/i, "") || "";
const offen = { key: null, teil: null }; // aufgeklapptes „Mehr“ und darin der Bereich „Mit Kabel“
const zeilen = new Map(); // key -> { el, … }
let seite = null;
let teileDerSeite = null;

// In Jarvis entscheidet der Weg, über den Jarvis das Gerät erreicht: am USB spielt Jarvis auf, sonst laden M5 und SX selbst
const wegJarvis = (s) => {
  const weg = jarvisGeraet(anBruecke({ art: "bruecke", id: s.id || "" }))?.weg;
  return !weg || weg === "usb" ? "bruecke" : s.geraet === "gat" ? null : "funk";
};
// Über Home Assistant genauso: am USB (immer das GAT) spielt Home Assistant auf
const wegFern = (s) => (s.geraet === "gat" || fernWeg(s.key) === "usb" ? "bruecke" : "funk");
const wegFuer = (s) => (s.art === "bruecke" ? wegJarvis(s) : s.art === "fern" ? wegFern(s) : s.geraet === "gat" ? (kann().usb ? "kabel" : istAndroid() ? "ble" : null) : s.art === "serial" ? "kabel" : "funk");
const hatUpdate = (s) => !!s.geraet && s.verbunden && !laufend(s.key) && !istReserviert(s.key) && !!wegFuer(s) && neuer(versionen[s.geraet], s.version);
const liestVersion = (s) => !!s.geraet && s.verbunden && !s.version && !laufend(s.key) && !istReserviert(s.key);
// Knopf „Aktualisieren“ in der Zeile und Zahl bei „Alle aktualisieren“: immer dieselben Geräte
const aktualisierbar = (s) => hatUpdate(s) || (liestVersion(s) && !!wegFuer(s));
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
    setInterval(() => laufende().length && melden(), 1000); // Restzeit zählt weiter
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
    unten = el("div"),
    leiste = el("ol", { class: "tk-fw-schritte" }),
    detail = el("small", { class: "tk-fw-detail" });
  const e = el("div", { class: "tk-fw-lauf", role: "status" }, el("div", { class: "tk-fw-zeile" }, text, stand), unten, leiste, detail);
  const schreibe = (x, s) => x.textContent !== s && (x.textContent = s);
  e.zeigen = (v) => {
    const alle = v.hand ? [] : schritte(v);
    const nr = v.hand ? -1 : schrittNr(v);
    const laeuft = v.zustand === "laeuft" && nr >= 0;
    schreibe(text, laeuft ? t("sSchritt").replace("{n}", nr + 1).replace("{m}", alle.length).replace("{s}", alle[nr].titel) : v.schritt);
    schreibe(stand, laeuft ? [v.prozent != null && `${v.prozent} %`, restText(v)].filter(Boolean).join(" · ") : kurzStand(v));
    const sig = laeuft ? `${v.typ}${nr}/${alle.length}` : "";
    if (leiste.dataset.sig !== sig) {
      leiste.dataset.sig = sig;
      leiste.replaceChildren(...(laeuft ? alle.map((s, i) => el("li", { class: i < nr ? "gut" : i === nr ? "an" : "" }, icon(i < nr ? "fa-circle-check" : i === nr ? "fa-circle-dot" : "fa-circle"), el("span", {}, s.titel))) : []));
    }
    // Bewegt sich nichts, sagen, seit wann und wann das Programm eingreift
    const still = laeuft && v.seit ? Math.floor((Date.now() - v.seit) / 1000) : 0;
    const warnt = v.weg === "kabel" && still >= 15;
    detail.classList.toggle("still", warnt);
    schreibe(detail, !laeuft ? "" : warnt ? t("sStill").replace("{n}", still).replace("{m}", Math.max(0, Math.round((v.grenze || 0) / 1000) - still)) : v.schritt);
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
  const alle = stand.filter(aktualisierbar);
  const n = stand.filter((s) => s.verbunden).length;
  const uhr = geprueft ? new Date(geprueft).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
  const sig = [n, alle.length, stand.length, laufende().length, uhr].join();
  if (teileDerSeite.kopf.dataset.sig !== sig) {
    teileDerSeite.kopf.dataset.sig = sig;
    teileDerSeite.kopf.replaceChildren(
      ...(stand.length
        ? [
            el("div", {}, el("span", {}, n === 1 ? t("pAnzahl1") : t("pAnzahl").replace("{n}", n)), uhr ? el("small", { class: "tk-fw-uhr" }, t("pGeprueft").replace("{uhr}", uhr)) : null),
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
  const alle = geraeteStand().filter(aktualisierbar);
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
    const update = aktualisierbar(s);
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
          !s.verbunden && !an && !auf ? ` · ${t("gVerbindet")}` : liestVersion(s) ? ` · ${t("pLiestVersion")}` : null,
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
    esp && s.verbunden && s.art !== "fern" && kannBereitstellen() ? ["fa-house-signal", "uOhneInternet", "pOhneInternetText", los("lan")] : null,
    /^(bruecke|fern)$/.test(s.art) && s.verbunden && wegFuer(s) === "bruecke" ? ["fa-rotate", "pNeuAuf", s.art === "fern" ? "h_bNeuAufText" : "bNeuAufText", los("bruecke")] : null,
    !esp && s.verbunden && !/^(bruecke|fern)$/.test(s.art) && istAndroid() ? ["fa-rotate", "pNeuAuf", "pNeuAufText", los("ble")] : null,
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
  const w = await loaderFuer(g, key);
  if (offen.key !== key || offen.teil !== teil) return; // inzwischen etwas anderes angetippt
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
  if (w?.serial) w.serial.aufraeumen({ wecken: schlecht(teile(w.box)) }).finally(() => freigeben(key));
  else freigeben(key);
}

// Von Hand gestartete Vorgänge (Auslesen, Aufspielen, Sicherung) genauso anzeigen wie die automatischen
function handBeobachten() {
  for (const { key, g, box, serial } of loaderListe()) {
    const v = vorgaenge.get(key);
    if (aktiv(v) && !v.hand) continue;
    const u = teile(box);
    if (u.beschaeftigt) {
      const s = geraetStand(key);
      if (!aktiv(v)) vorgaenge.set(key, { key, typ: g.id, name: s?.name || g.name, art: "serial", weg: "kabel", hand: true, schritt: statusText(u), prozent: u.prozent, zustand: "laeuft" }), melden();
      else setze(v, { schritt: statusText(u), prozent: u.prozent });
    } else if (v?.hand) {
      vorgaenge.delete(key);
      // Nach einem Fehler steht das Gerät im Lade-Modus: neu starten. Sonst nur sicherstellen, dass der Anschluss zu ist
      serial?.aufraeumen({ wecken: schlecht(u) });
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
