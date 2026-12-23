// Seite „Ortung“: Wo sind meine Geräte? Karte mit allen Geräten und eigenem Standort, Entfernung und Richtung,
// „Piepen“ (Befehl find|sek ab M5 0.9.6 / SX 0.8.4 / GAT 0.9.8), Hinführen (Karten-App) und Teilen.
// Position des Geräts: Befehl „pos“ (M5/GAT: P|lat_i|lon_i|fix|sats|zeit), sonst die Meshtastic-Position des
// eigenen Knotens (SX). Ohne Fix: letzte bekannte Position (wird je Gerät gemerkt).
// Verbindung: je verbundenem Gerät eine eigene KiraLink „host“ auf die zentrale Verbindung (ThinkKiraHost.transport(id)).
// Gemerkte, aber nicht verbundene Geräte stehen mit ihrer letzten Position grau in der Liste.
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { zaehle, zaehleStopp, takt } from "./animation.js";
import { t } from "./sprache.js";
import { istAndroid } from "./plattform.js";
import { alle, gemerkt, beiAenderung, keyVon } from "./verbindung.js";
import { geraet as geraetVon } from "./geraete.js";
import { ZEITEN, kannWeiterleiten, adresseGueltig, adresseErgaenzen, ohneSchluessel, einstellung, stand as liveStand, speichern as liveSpeichern, beiStand } from "./weiterleiten.js";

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

// ---------- Rechnen ----------
const rad = (d) => (d * Math.PI) / 180;
export function entfernung(a, b) {
  const R = 6371000;
  const dLat = rad(b.lat - a.lat),
    dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export function richtung(a, b) {
  const y = Math.sin(rad(b.lon - a.lon)) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon - a.lon));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}
const meter = (m) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0).replace(".", t("dezimal"))} km`);
const himmel = (g) => t("himmel").split(",")[Math.round(g / 45) % 8];
function vorZeit(sek) {
  if (sek < 60) return t("oVorSek").replace("{n}", Math.max(1, Math.round(sek)));
  if (sek < 3600) return t("oVorMin").replace("{n}", Math.round(sek / 60));
  if (sek < 86400) return t("oVorStd").replace("{n}", Math.round(sek / 3600));
  return t("oVorTag").replace("{n}", Math.round(sek / 86400));
}

// ---------- Seite ----------
let seite = null; // eine Seite für alle Geräte (bleibt beim Seitenwechsel erhalten)

export function ortungSeite() {
  if (!seite) seite = baue();
  seite.zeigen();
  return seite.box;
}
export function ortungVerstecken() {
  seite?.weg();
}

const kurz = (gid) => (geraetVon(gid)?.name || "").replace(/^ThinkKira\s*/i, "");

function baue() {
  const tracker = new Map(); // id -> Gerät auf der Karte
  let auswahl = null; // id des Geräts im Blatt
  let meinPos = null; // {lat, lon, genau}
  let abfrage = null;
  let gps = null;
  let sichtbar = false;
  let ersteAnsicht = true;

  // Karte
  let dreh = null; // Winkel des Pfeils, läuft über 360° weiter, damit er immer den kurzen Weg nimmt
  const kartenBox = el("div", { class: "tk-o-karte" });
  const knopfZentrieren = el("button", { type: "button", class: "tk-o-rund", title: t("oZentrieren"), onclick: () => ansicht(true) }, icon("fa-crosshairs"));
  const kartenRahmen = el("div", { class: "tk-o-rahmen" }, kartenBox, el("div", { class: "tk-o-schwebe" }, knopfZentrieren));
  let karte = null,
    mIch = null,
    kreisIch = null,
    linie = null;

  // Blatt: gewähltes Gerät groß, darunter alle Geräte
  const titel = el("div", { class: "tk-o-titel" });
  const gross = el("div", { class: "tk-o-gross" }, "–");
  const pfeil = el("div", { class: "tk-o-pfeil", hidden: true }, icon("fa-location-arrow"));
  const unter = el("div", { class: "tk-o-unter" });
  const quelle = el("div", { class: "tk-o-quelle" });
  const status = el("div", { class: "tk-u-status" });
  const knoepfe = el("div", { class: "tk-o-knoepfe" });
  const liste = el("div", { class: "tk-o-liste" });
  const blatt = el("div", { class: "tk-panel tk-o-blatt" }, titel, el("div", { class: "tk-o-kopf" }, pfeil, el("div", {}, gross, unter)), quelle, status, knoepfe, liste);
  const box = el("div", { class: "tk-ortung" }, kartenRahmen, blatt);

  const zeig = (text, art = "") => {
    status.className = `tk-u-status ${art}`;
    status.textContent = text;
    status.hidden = !text;
  };
  const host = () => window.ThinkKiraHost;
  const knopf = (txt, ic, fn, cls = "btn-outline-primary", attr = {}) => el("button", { type: "button", class: `btn ${cls}`, onclick: fn, ...attr }, icon(ic), el("span", {}, txt));
  const gew = () => tracker.get(auswahl);

  // ---------- ein Gerät ----------
  function neuerTracker(e) {
    const SPEICHER = `tk-ort-${e.id}`;
    const tr = {
      id: e.id,
      name: e.name || e.host || e.id,
      geraet: e.geraet,
      key: keyVon(e),
      pos: JSON.parse(localStorage.getItem(SPEICHER) || "null"), // {lat, lon, zeit(ms), fix, sats, quelle}
      link: null,
      verbindet: false,
      verbunden: false,
      posAntwort: false,
      findAktiv: 0,
      findTimer: null,
      marker: null,
    };
    tr.neuePos = (p) => {
      if (!p || (!p.lat && !p.lon) || Math.abs(p.lat) > 90 || Math.abs(p.lon) > 180) return;
      tr.pos = p;
      localStorage.setItem(SPEICHER, JSON.stringify(p));
      allesZeigen();
    };
    tr.antwort = (text) => {
      const [art, ...w] = text.split("|");
      if (art === "P") {
        tr.posAntwort = true;
        const [lat, lon, fix, sats, zeit] = w.map(Number);
        if (lat || lon) {
          const z = zeit > 1600000000 ? zeit * 1000 : Date.now();
          tr.neuePos({ lat: lat / 1e7, lon: lon / 1e7, fix: !!fix, sats, zeit: fix ? Date.now() : Math.min(z, Date.now()), quelle: "pos" });
        } else allesZeigen();
      } else if (art === "F") {
        clearTimeout(tr.findTimer);
        tr.findAktiv = Number(w[0]) || 0;
        if (tr.id === auswahl) zeig(tr.findAktiv ? tr.text("oPiept").replace("{n}", tr.findAktiv) : "", tr.findAktiv ? "laeuft" : "");
        if (tr.findAktiv) tr.findTimer = setTimeout(() => ((tr.findAktiv = 0), tr.id === auswahl && zeig(""), allesZeigen()), tr.findAktiv * 1000);
        allesZeigen();
      }
    };
    // Meshtastic-Position des eigenen Knotens (SX hat kein „pos“; auch Ersatz für ältere Firmware)
    tr.knotenPos = () => {
      const l = tr.link;
      if (!l?.myNode) return;
      const n = l.nodes?.get(l.myNode);
      const p = n?.position;
      const lat = p?.latitudeI ?? p?.latitude_i,
        lon = p?.longitudeI ?? p?.longitude_i;
      if (!lat && !lon) return;
      if (tr.posAntwort && tr.pos?.quelle === "pos") return; // „pos“ ist genauer
      const zeit = p.time ? p.time * 1000 : (n.lastHeard || 0) * 1000 || Date.now();
      tr.neuePos({ lat: lat / 1e7, lon: lon / 1e7, fix: Date.now() - zeit < 120000, sats: p.satsInView || 0, zeit: Math.min(zeit, Date.now()), quelle: "mesh" });
    };
    tr.abfragen = () => {
      if (!tr.link?.connected) return;
      tr.link.send("pos");
      tr.knotenPos();
    };
    // Das SX hat keinen Tongeber: dort „Blinken“ statt „Piepen“
    tr.text = (key) => t(tr.geraet === "sx" ? key + "Sx" : key);
    tr.findIcon = () => (tr.geraet === "sx" ? "fa-lightbulb" : tr.findAktiv ? "fa-volume-xmark" : "fa-volume-high");
    tr.piepen = () => {
      if (!tr.link?.connected) return;
      const sek = tr.findAktiv ? 0 : 30;
      tr.link.send(`find|${sek}`);
      clearTimeout(tr.findTimer);
      // Ältere Firmware antwortet nicht
      tr.findTimer = setTimeout(() => tr.id === auswahl && zeig(t("oPiepenAlt"), "schlecht"), 4000);
    };
    tr.verbinden = async () => {
      if (tr.link?.connected || tr.verbindet || !tr.verbunden) return;
      tr.verbindet = true;
      try {
        const { KiraLink } = await import("./geraet/live.js");
        const l = new KiraLink(tr.antwort, (txt, ok) => {
          if (ok) {
            tr.abfragen();
            allesZeigen();
          } else if (!/verbinde/.test(txt)) {
            if (tr.link === l) tr.link = null;
            allesZeigen();
          }
        });
        l.onNodes = tr.knotenPos;
        tr.link = l;
        await l.connect("host", tr.id);
      } catch (err) {
        tr.link = null;
        if (tr.id === auswahl) zeig(`${t("uFehler")} ${err?.message || err}`, "schlecht");
      } finally {
        tr.verbindet = false;
      }
    };
    tr.trennen = () => {
      tr.link?.disconnect().catch(() => {});
      tr.link = null;
    };
    return tr;
  }

  // Liste der Geräte abgleichen: verbundene + gemerkte (mit letzter Position)
  function abgleichen() {
    const verb = alle().filter((x) => x.verbunden);
    const ids = new Set();
    for (const v of verb) {
      ids.add(v.id);
      if (!tracker.has(v.id)) tracker.set(v.id, neuerTracker(v));
      const tr = tracker.get(v.id);
      tr.verbunden = true;
      tr.name = v.name || tr.name;
      tr.geraet = v.geraet || tr.geraet;
      tr.key = v.key;
      if (sichtbar) tr.verbinden();
    }
    for (const e of gemerkt()) {
      if (ids.has(e.id)) continue;
      ids.add(e.id);
      if (!tracker.has(e.id)) tracker.set(e.id, neuerTracker(e));
      const tr = tracker.get(e.id);
      tr.verbunden = false;
      if (tr.link) tr.trennen();
    }
    for (const [id, tr] of tracker)
      if (!ids.has(id)) {
        tr.trennen();
        tr.marker?.remove();
        tracker.delete(id);
      }
    // Auswahl: bleibt, sonst das aktive Gerät, sonst das erste mit Position
    if (!tracker.has(auswahl)) auswahl = host()?.id || verb[0]?.id || [...tracker.values()].find((x) => x.pos)?.id || [...tracker.keys()][0] || null;
    allesZeigen();
  }

  function waehlen(id) {
    if (id === auswahl) return;
    auswahl = id;
    zeig("");
    allesZeigen();
    ansicht(true);
  }

  // Live-Standort des GAT: Adresse, Name, Abstand
  function liveDialog(tr) {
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
      knoepfeZeigen();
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

  // ---------- Anzeige ----------
  function abstand(tr) {
    if (!tr.pos) return t("oKeinePos");
    if (!meinPos) return vorZeit((Date.now() - tr.pos.zeit) / 1000);
    return `${meter(entfernung(meinPos, tr.pos))} · ${himmel(richtung(meinPos, tr.pos))}`;
  }

  function listeZeigen() {
    if (tracker.size < 2) return liste.replaceChildren();
    liste.replaceChildren(
      el("div", { class: "tk-label" }, t("oAlle").toUpperCase()),
      ...[...tracker.values()].map((tr) =>
        el(
          "div",
          { class: `tk-o-zeile${tr.id === auswahl ? " aktiv" : ""}${tr.verbunden ? "" : " aus"}` },
          el(
            "button",
            { type: "button", class: "tk-o-wahl", onclick: () => waehlen(tr.id) },
            el("span", { class: `tk-punkt${tr.verbunden ? "" : " aus"}` }),
            el("span", { class: "tk-v-text" }, el("b", {}, tr.name), el("small", {}, [kurz(tr.geraet), abstand(tr)].filter(Boolean).join(" · "))),
          ),
          tr.link?.connected
            ? el("button", { type: "button", class: `btn btn-sm ${tr.findAktiv ? "btn-warning" : "btn-outline-primary"}`, title: tr.text(tr.findAktiv ? "oPiepenAus" : "oPiepen"), "aria-label": tr.text(tr.findAktiv ? "oPiepenAus" : "oPiepen"), onclick: () => ((auswahl = tr.id), tr.piepen(), allesZeigen()) }, icon(tr.findIcon()))
            : null,
        ),
      ),
    );
  }

  function knoepfeZeigen() {
    const tr = gew();
    const ok = !!tr?.pos;
    knoepfe.replaceChildren(
      ...[
        tr?.link?.connected
          ? knopf(tr.text(tr.findAktiv ? "oPiepenAus" : "oPiepen"), tr.findIcon(), tr.piepen, tr.findAktiv ? "btn-warning piept" : "btn-primary")
          : knopf(t("gZumStart"), "fa-link", () => host()?.verbindenZeigen(), "btn-outline-primary"),
        knopf(t("oHinfuehren"), "fa-route", hinfuehren, "btn-outline-primary", { disabled: !ok }),
        knopf(t("oTeilen"), "fa-share-nodes", teilen, "btn-outline-primary", { disabled: !ok }),
        tr?.link?.connected ? knopf(t("oAktualisieren"), "fa-rotate", tr.abfragen, "btn-outline-secondary") : null,
        tr?.verbunden && kannWeiterleiten(tr.geraet) ? knopf(t("lKnopf"), "fa-tower-broadcast", () => liveDialog(tr), einstellung(tr.key).an ? "btn-primary" : "btn-outline-primary") : null,
      ].filter(Boolean),
    );
  }

  function blattZeigen() {
    const tr = gew();
    titel.replaceChildren(...(tr ? [el("b", {}, tr.name), el("span", { class: "tk-chip" }, kurz(tr.geraet) || "?")] : []));
    titel.hidden = !tr;
    const p = tr?.pos;
    if (!p || !meinPos) zaehleStopp(gross);
    if (!p) {
      gross.textContent = "–";
      unter.textContent = tr?.link?.connected ? t("oSucht") : t("oKeinePos");
      quelle.textContent = "";
      pfeil.hidden = true;
    } else {
      if (meinPos) {
        const d = entfernung(meinPos, p),
          r = richtung(meinPos, p);
        zaehle(gross, tr.id, d, meter);
        unter.textContent = `${himmel(r)} · ${Math.round(r)}°`;
        pfeil.hidden = false;
        const ziel = r - 45; // Symbol zeigt von Haus aus nach Nordost
        if (dreh === null) {
          dreh = ziel - 150; // erstes Mal: schwingt ein
          pfeil.firstChild.style.transform = `rotate(${dreh}deg)`;
          void pfeil.offsetWidth;
        }
        dreh += ((((ziel - dreh + 180) % 360) + 360) % 360) - 180;
        pfeil.firstChild.style.transform = `rotate(${dreh}deg)`;
      } else {
        gross.textContent = `${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}`;
        unter.textContent = t(gps === "fehler" ? "oKeinStandort" : "oStandortSucht");
        pfeil.hidden = true;
      }
      const teile = [p.fix ? t("oFix") : t("oLetzte"), vorZeit((Date.now() - p.zeit) / 1000)];
      if (p.sats) teile.push(`${p.sats} ${t("oSats")}`);
      if (meinPos?.genau) teile.push(`${t("oDu")} ±${Math.round(meinPos.genau)} m`);
      quelle.textContent = teile.join(" · ");
    }
    knoepfeZeigen();
    listeZeigen();
  }

  function allesZeigen() {
    blattZeigen();
    zeichnen();
  }

  function karteZeigen() {
    if (!karte) {
      karte = L.map(kartenBox, { zoomControl: false, attributionControl: true }).setView([51.16, 10.45], 5);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(karte);
      L.control.zoom({ position: "topright" }).addTo(karte);
    }
    setTimeout(() => karte.invalidateSize(), 50);
    zeichnen();
  }

  function zeichnen() {
    if (!karte) return;
    for (const tr of tracker.values()) {
      if (!tr.pos) {
        tr.marker?.remove();
        tr.marker = null;
        continue;
      }
      const ll = [tr.pos.lat, tr.pos.lon];
      const klasse = `tk-o-mgeraet${tr.pos.fix && tr.verbunden ? "" : " alt"}${tr.id === auswahl ? " gewaehlt" : ""}${tr.findAktiv ? " piept" : ""}`;
      const name = tracker.size > 1 ? `<span class="tk-o-mname">${tr.name.replace(/[<>&"]/g, "")}</span>` : "";
      const ic = L.divIcon({ className: "", html: `<div class="${klasse}" style="${takt()}"><i class="fa-solid fa-microchip"></i>${name}</div>`, iconSize: [34, 34], iconAnchor: [17, 17] });
      if (!tr.marker) tr.marker = L.marker(ll, { icon: ic, title: tr.name }).addTo(karte).on("click", () => waehlen(tr.id));
      else tr.marker.setLatLng(ll).setIcon(ic);
      tr.marker.setZIndexOffset(tr.id === auswahl ? 1000 : 0);
    }
    if (meinPos) {
      const ll = [meinPos.lat, meinPos.lon];
      if (!mIch) {
        mIch = L.circleMarker(ll, { radius: 8, color: "#fff", weight: 2, fillColor: "#2dd4bf", fillOpacity: 1 }).addTo(karte);
        kreisIch = L.circle(ll, { radius: meinPos.genau || 0, color: "#2dd4bf", weight: 1, fillOpacity: 0.08 }).addTo(karte);
      } else {
        mIch.setLatLng(ll);
        kreisIch.setLatLng(ll).setRadius(meinPos.genau || 0);
      }
    }
    const p = gew()?.pos;
    if (p && meinPos) {
      const pts = [
        [meinPos.lat, meinPos.lon],
        [p.lat, p.lon],
      ];
      if (!linie) linie = L.polyline(pts, { color: "#3b82f6", weight: 3, dashArray: "6 8" }).addTo(karte);
      else linie.setLatLngs(pts);
    } else if (linie) {
      linie.remove();
      linie = null;
    }
    if (ersteAnsicht && [...tracker.values()].some((x) => x.pos)) {
      ersteAnsicht = false;
      ansicht(false, true);
    }
  }

  // Ansicht: gewähltes Gerät + ich; beim ersten Mal alle Geräte
  function ansicht(sanft, alleZeigen = false) {
    if (!karte) return;
    const geraete = alleZeigen ? [...tracker.values()].map((x) => x.pos) : [gew()?.pos];
    const pts = [...geraete, meinPos].filter(Boolean).map((p) => [p.lat, p.lon]);
    if (!pts.length) return;
    if (pts.length === 1) karte.setView(pts[0], Math.max(karte.getZoom(), 16), { animate: sanft });
    else karte.fitBounds(pts, { padding: [50, 50], maxZoom: 18, animate: sanft });
  }

  function hinfuehren() {
    const tr = gew();
    if (!tr?.pos) return;
    const { lat, lon } = tr.pos;
    if (istAndroid()) location.href = `geo:${lat},${lon}?q=${lat},${lon}(${encodeURIComponent(tr.name)})`;
    else window.open(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}&travelmode=walking`, "_blank");
  }

  async function teilen() {
    const tr = gew();
    if (!tr?.pos) return;
    const { lat, lon } = tr.pos;
    const url = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=18/${lat}/${lon}`;
    const text = `${tr.name}: ${lat.toFixed(6)}, ${lon.toFixed(6)}`;
    try {
      if (navigator.share) return await navigator.share({ title: tr.name, text, url });
    } catch (e) {
      if (e?.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      zeig(t("oKopiert"), "gut");
    } catch {
      zeig(`${text} – ${url}`);
    }
  }

  // Eigener Standort (Handy-GPS; am PC je nach System)
  function standortStarten() {
    if (gps !== null || !navigator.geolocation) {
      if (!navigator.geolocation) gps = "fehler";
      return;
    }
    gps = navigator.geolocation.watchPosition(
      (p) => {
        meinPos = { lat: p.coords.latitude, lon: p.coords.longitude, genau: p.coords.accuracy };
        allesZeigen();
      },
      () => {
        navigator.geolocation.clearWatch(gps);
        gps = "fehler";
        blattZeigen();
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 },
    );
  }
  function standortStoppen() {
    if (typeof gps === "number") navigator.geolocation.clearWatch(gps);
    if (gps !== "fehler") gps = null;
  }

  beiAenderung(() => abgleichen());

  zeig("");
  return {
    box,
    zeigen() {
      sichtbar = true;
      karteZeigen();
      standortStarten();
      abgleichen();
      for (const tr of tracker.values()) tr.abfragen();
      clearInterval(abfrage);
      abfrage = setInterval(() => {
        for (const tr of tracker.values()) tr.abfragen();
        blattZeigen(); // „vor … s“ weiterzählen
      }, 10000);
    },
    weg() {
      if (!sichtbar) return;
      sichtbar = false;
      clearInterval(abfrage);
      standortStoppen();
    },
  };
}
