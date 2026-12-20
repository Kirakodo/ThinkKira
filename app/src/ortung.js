// Seite „Ortung“: Wo ist mein Gerät? Karte mit Gerät und eigenem Standort, Entfernung und Richtung,
// „Piepen“ (Befehl find|sek ab M5 0.9.6 / SX 0.8.4 / GAT 0.9.8), Hinführen (Karten-App) und Teilen.
// Position des Geräts: Befehl „pos“ (M5/GAT: P|lat_i|lon_i|fix|sats|zeit), sonst die Meshtastic-Position des
// eigenen Knotens (SX). Ohne Fix: letzte bekannte Position (wird je Gerät gemerkt).
// Verbindung: die zentrale Verbindung des Programms (window.ThinkKiraHost) über KiraLink „host“.
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { t } from "./sprache.js";
import { istAndroid } from "./plattform.js";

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
const seiten = new Map(); // Gerät -> Element (bleibt beim Seitenwechsel erhalten)

export function ortungSeite(g) {
  if (!seiten.has(g.id)) seiten.set(g.id, baue(g));
  const s = seiten.get(g.id);
  s.zeigen();
  return s.box;
}
export function ortungVerstecken() {
  for (const s of seiten.values()) s.weg();
}

function baue(g) {
  const SPEICHER = `tk-ort-${g.id}`;
  let link = null;
  let verbindet = false;
  let geraetPos = JSON.parse(localStorage.getItem(SPEICHER) || "null"); // {lat, lon, zeit(ms), fix, sats, quelle}
  let meinPos = null; // {lat, lon, genau}
  let posAntwort = false; // Gerät kennt „pos“
  let findAktiv = 0;
  let findTimer = null;
  let abfrage = null;
  let gps = null;
  let sichtbar = false;
  let ersteAnsicht = true;

  // Karte
  const kartenBox = el("div", { class: "tk-o-karte" });
  const knopfZentrieren = el("button", { type: "button", class: "tk-o-rund", title: t("oZentrieren"), onclick: () => ansicht(true) }, icon("fa-crosshairs"));
  const kartenRahmen = el("div", { class: "tk-o-rahmen" }, kartenBox, el("div", { class: "tk-o-schwebe" }, knopfZentrieren));
  let karte = null,
    mGeraet = null,
    mIch = null,
    kreisIch = null,
    linie = null;

  // Blatt unten
  const gross = el("div", { class: "tk-o-gross" }, "–");
  const pfeil = el("div", { class: "tk-o-pfeil", hidden: true }, icon("fa-location-arrow"));
  const unter = el("div", { class: "tk-o-unter" });
  const quelle = el("div", { class: "tk-o-quelle" });
  const status = el("div", { class: "tk-u-status" });
  const knoepfe = el("div", { class: "tk-o-knoepfe" });
  const blatt = el("div", { class: "tk-panel tk-o-blatt" }, el("div", { class: "tk-o-kopf" }, pfeil, el("div", {}, gross, unter)), quelle, status, knoepfe);
  const box = el("div", { class: "tk-ortung" }, kartenRahmen, blatt);

  const zeig = (text, art = "") => {
    status.className = `tk-u-status ${art}`;
    status.textContent = text;
    status.hidden = !text;
  };
  const host = () => window.ThinkKiraHost;
  const knopf = (txt, ic, fn, cls = "btn-outline-primary", attr = {}) => el("button", { type: "button", class: `btn ${cls}`, onclick: fn, ...attr }, icon(ic), el("span", {}, txt));

  function knoepfeZeigen() {
    const ok = !!geraetPos;
    knoepfe.replaceChildren(...[
      link?.connected
        ? knopf(findAktiv ? t("oPiepenAus") : t("oPiepen"), findAktiv ? "fa-volume-xmark" : "fa-volume-high", piepen, findAktiv ? "btn-warning" : "btn-primary")
        : knopf(t("gVerbinden"), "fa-link", () => host()?.verbindenZeigen(), "btn-primary"),
      knopf(t("oHinfuehren"), "fa-route", hinfuehren, "btn-outline-primary", { disabled: !ok }),
      knopf(t("oTeilen"), "fa-share-nodes", teilen, "btn-outline-primary", { disabled: !ok }),
      link?.connected ? knopf(t("oAktualisieren"), "fa-rotate", abfragen, "btn-outline-secondary") : null,
    ].filter(Boolean));
  }

  function blattZeigen() {
    if (!geraetPos) {
      gross.textContent = "–";
      unter.textContent = link?.connected ? t("oSucht") : t("oKeinePos");
      quelle.textContent = "";
      pfeil.hidden = true;
      return knoepfeZeigen();
    }
    if (meinPos) {
      const d = entfernung(meinPos, geraetPos),
        r = richtung(meinPos, geraetPos);
      gross.textContent = meter(d);
      unter.textContent = `${himmel(r)} · ${Math.round(r)}°`;
      pfeil.hidden = false;
      pfeil.firstChild.style.transform = `rotate(${r - 45}deg)`; // Symbol zeigt von Haus aus nach Nordost
    } else {
      gross.textContent = `${geraetPos.lat.toFixed(5)}, ${geraetPos.lon.toFixed(5)}`;
      unter.textContent = t(gps === "fehler" ? "oKeinStandort" : "oStandortSucht");
      pfeil.hidden = true;
    }
    const alter = (Date.now() - geraetPos.zeit) / 1000;
    const teile = [];
    teile.push(geraetPos.fix ? t("oFix") : t("oLetzte"));
    teile.push(vorZeit(alter));
    if (geraetPos.sats) teile.push(`${geraetPos.sats} ${t("oSats")}`);
    if (meinPos?.genau) teile.push(`${t("oDu")} ±${Math.round(meinPos.genau)} m`);
    quelle.textContent = teile.join(" · ");
    knoepfeZeigen();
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
    if (geraetPos) {
      const ll = [geraetPos.lat, geraetPos.lon];
      const ic = L.divIcon({ className: "", html: `<div class="tk-o-mgeraet${geraetPos.fix ? "" : " alt"}"><i class="fa-solid fa-microchip"></i></div>`, iconSize: [34, 34], iconAnchor: [17, 17] });
      if (!mGeraet) mGeraet = L.marker(ll, { icon: ic, title: g.name }).addTo(karte);
      else mGeraet.setLatLng(ll).setIcon(ic);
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
    if (geraetPos && meinPos) {
      const pts = [
        [meinPos.lat, meinPos.lon],
        [geraetPos.lat, geraetPos.lon],
      ];
      if (!linie) linie = L.polyline(pts, { color: "#3b82f6", weight: 3, dashArray: "6 8" }).addTo(karte);
      else linie.setLatLngs(pts);
    }
    if (ersteAnsicht && geraetPos) {
      ersteAnsicht = false;
      ansicht(false);
    }
  }

  function ansicht(sanft) {
    if (!karte) return;
    const pts = [geraetPos, meinPos].filter(Boolean).map((p) => [p.lat, p.lon]);
    if (!pts.length) return;
    if (pts.length === 1) karte.setView(pts[0], Math.max(karte.getZoom(), 16), { animate: sanft });
    else karte.fitBounds(pts, { padding: [50, 50], maxZoom: 18, animate: sanft });
  }

  function neuePos(p) {
    if (!p || (!p.lat && !p.lon) || Math.abs(p.lat) > 90 || Math.abs(p.lon) > 180) return;
    geraetPos = p;
    localStorage.setItem(SPEICHER, JSON.stringify(p));
    blattZeigen();
    zeichnen();
  }

  // Antworten vom Gerät
  function antwort(text) {
    const [art, ...w] = text.split("|");
    if (art === "P") {
      posAntwort = true;
      const [lat, lon, fix, sats, zeit] = w.map(Number);
      if (lat || lon) {
        const z = zeit > 1600000000 ? zeit * 1000 : Date.now();
        neuePos({ lat: lat / 1e7, lon: lon / 1e7, fix: !!fix, sats, zeit: fix ? Date.now() : Math.min(z, Date.now()), quelle: "pos" });
      } else blattZeigen();
    } else if (art === "F") {
      clearTimeout(findTimer);
      findAktiv = Number(w[0]) || 0;
      zeig(findAktiv ? t("oPiept").replace("{n}", findAktiv) : "", findAktiv ? "laeuft" : "");
      if (findAktiv) findTimer = setTimeout(() => ((findAktiv = 0), zeig(""), knoepfeZeigen()), findAktiv * 1000);
      knoepfeZeigen();
    }
  }

  // Meshtastic-Position des eigenen Knotens (SX hat kein „pos“; auch Ersatz für ältere Firmware)
  function knotenPos() {
    if (!link?.myNode) return;
    const n = link.nodes?.get(link.myNode);
    const p = n?.position;
    const lat = p?.latitudeI ?? p?.latitude_i,
      lon = p?.longitudeI ?? p?.longitude_i;
    if (!lat && !lon) return;
    if (posAntwort && geraetPos?.quelle === "pos") return; // „pos“ ist genauer
    const zeit = p.time ? p.time * 1000 : (n.lastHeard || 0) * 1000 || Date.now();
    neuePos({ lat: lat / 1e7, lon: lon / 1e7, fix: Date.now() - zeit < 120000, sats: p.satsInView || 0, zeit: Math.min(zeit, Date.now()), quelle: "mesh" });
  }

  function abfragen() {
    if (!link?.connected) return;
    link.send("pos");
    knotenPos();
  }

  function piepen() {
    if (!link?.connected) return;
    const sek = findAktiv ? 0 : 30;
    link.send(`find|${sek}`);
    clearTimeout(findTimer);
    // Ältere Firmware antwortet nicht
    findTimer = setTimeout(() => zeig(t("oPiepenAlt"), "schlecht"), 4000);
  }

  function hinfuehren() {
    if (!geraetPos) return;
    const { lat, lon } = geraetPos;
    if (istAndroid()) location.href = `geo:${lat},${lon}?q=${lat},${lon}(${encodeURIComponent(g.name)})`;
    else window.open(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}&travelmode=walking`, "_blank");
  }

  async function teilen() {
    if (!geraetPos) return;
    const { lat, lon } = geraetPos;
    const url = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=18/${lat}/${lon}`;
    const text = `${g.name}: ${lat.toFixed(6)}, ${lon.toFixed(6)}`;
    try {
      if (navigator.share) return await navigator.share({ title: g.name, text, url });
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
        blattZeigen();
        zeichnen();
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

  async function verbinden() {
    if (link?.connected || verbindet || !host()?.verbunden) return;
    verbindet = true;
    try {
      const { KiraLink } = await import("./geraet/live.js");
      const l = new KiraLink(antwort, (txt, ok) => {
        if (ok) {
          abfragen();
          blattZeigen();
        } else if (!/verbinde/.test(txt)) {
          if (link === l) link = null;
          blattZeigen();
        }
      });
      l.onNodes = knotenPos;
      link = l;
      await l.connect("host");
    } catch (e) {
      link = null;
      zeig(`${t("uFehler")} ${e?.message || e}`, "schlecht");
    } finally {
      verbindet = false;
    }
  }

  host()?.beiAenderung?.((s) => {
    if (s.verbunden && sichtbar) verbinden();
    else if (!s.verbunden && link) {
      link.disconnect().catch(() => {});
      link = null;
      blattZeigen();
    }
  });

  zeig("");
  blattZeigen();
  return {
    box,
    zeigen() {
      sichtbar = true;
      karteZeigen();
      standortStarten();
      if (host()?.verbunden) verbinden().then(abfragen);
      clearInterval(abfrage);
      abfrage = setInterval(() => {
        abfragen();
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
