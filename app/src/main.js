import "./style.css";
import { GERAETE } from "./geraete.js";
import { neuestesRelease } from "./firmware.js";
import { plattformName, kann } from "./plattform.js";
import { waehlerEinrichten } from "./waehler.js";

const $ = (s) => document.querySelector(s);

function karte(g) {
  const k = document.createElement("article");
  k.className = "tk-karte";
  k.innerHTML = `
    <h2>${g.name}</h2>
    <p class="tk-klein">${g.board}</p>
    <p>Neueste Firmware: <strong data-version>…</strong></p>
    <div class="tk-knoepfe">
      <button data-aktion="installieren">Installieren / Update</button>
      <button data-aktion="konfigurieren">Konfigurieren</button>
      <button data-aktion="designer">Designer</button>
      <button data-aktion="karte">Karten</button>
    </div>`;
  neuestesRelease(g)
    .then((r) => (k.querySelector("[data-version]").textContent = r.version))
    .catch(() => (k.querySelector("[data-version]").textContent = "nicht erreichbar"));
  k.addEventListener("click", (e) => {
    const a = e.target.closest("button")?.dataset.aktion;
    if (a) $("#tk-meldung").textContent = `${g.name}: „${a}“ kommt in Phase 2.`;
  });
  return k;
}

function start() {
  waehlerEinrichten();
  const k = kann();
  $("#tk-plattform").textContent =
    `v${__TK_VERSION__} · ${plattformName()} · USB ${k.usb ? "ja" : "nein"} · Bluetooth ${k.bluetooth ? "ja" : "nein"}`;
  const liste = $("#tk-geraete");
  GERAETE.forEach((g) => liste.append(karte(g)));
}

start();
