import { t } from "./sprache.js";
import { usbListe, usbPortsFuer, portNehmen, reservierung } from "./verbindung.js";
import { geraet } from "./geraete.js";
import { werkzeugAnschluss, sicherSchliessen, neustart } from "./geraet/anschluss.js";

// USB-Auswahl mit Gerätenamen, wenn das Programm navigator.serial.requestPort() ruft („Gerät manuell hinzufügen“).
// Electron selbst kennt nur „USB Serial“ und kann zwei gleiche Geräte nicht unterscheiden.
const passt = (x, filters) => !filters?.length || filters.some((f) => parseInt(x.chip.slice(0, 4), 16) === f.usbVendorId && (f.usbProductId == null || parseInt(x.chip.slice(5), 16) === f.usbProductId));
let fenster = null; // Auswahlfenster des Browsers

function usbEinrichten() {
  const serial = navigator.serial;
  if (!serial) return;
  fenster = serial.requestPort.bind(serial);
  serial.requestPort = async (opt = {}) => {
    const holen = async () => (await usbListe(false)).filter((x) => passt(x, opt.filters));
    const liste = await holen();
    if (!liste.length) return fenster(opt);
    const port = await usbDialog(liste, holen);
    if (!port) throw keiner();
    return port;
  };
}
const keiner = () => new DOMException("No port selected by the user.", "NotFoundError");

// navigator.serial für das Werkzeug eines Geräts (werkzeuge.js): kennt nur den Anschluss dieses Geräts und solche, an
// denen noch kein anderes erkannt ist. Fragt nur nach, wenn nicht klar ist, welcher Anschluss es ist.
export function serialFuer(key, typ) {
  const echt = navigator.serial;
  if (!echt) return undefined;
  const stand = { tot: false, lader: null, auslassen: false };
  const huellen = new WeakMap(); // echter Anschluss -> der, den das Werkzeug bekommt
  const huelle = (port) => huellen.get(port) || (huellen.set(port, werkzeugAnschluss(port, stand)), huellen.get(port));
  let reihe = Promise.resolve();
  return {
    stand,
    // Vorgang zu Ende oder aufgegeben: Anschluss sicher schließen, hängendes Gerät aus dem Lade-Modus holen
    aufraeumen: ({ aufgeben = false, wecken = false } = {}) => {
      if (aufgeben) stand.tot = true;
      return (reihe = reihe.then(() => aufraeumen(wecken)).catch(() => {})); // nie zwei gleichzeitig am selben Anschluss
    },
    addEventListener: (...a) => echt.addEventListener(...a),
    removeEventListener: (...a) => echt.removeEventListener(...a),
    getPorts: async () => (await usbPortsFuer(key)).map(huelle),
    requestPort: async (opt) => huelle(await waehlen(opt)),
  };
  async function aufraeumen(wecken) {
    const lader = stand.lader;
    const port = lader || reservierung(key)?.port;
    stand.lader = null;
    if (!port) return;
    const da = (await echt.getPorts()).includes(port);
    if (!(da && wecken && lader && typ !== "gat" && (await neustart(port)))) await sicherSchliessen(port);
  }
  async function waehlen(opt = {}) {
    const r = reservierung(key);
    const suchen = async () => (await usbListe(false, await usbPortsFuer(key))).filter((x) => passt(x, opt.filters));
    // SX und GAT sind nach dem Auslesen kurz weg (Neustart) und kommen als neuer Anschluss wieder: darauf warten
    const ende = Date.now() + (r?.auto ? 15000 : r?.port ? 8000 : 0);
    let liste = await suchen();
    while (Date.now() < ende && !liste.some((x) => x.typ === typ || x.port === r.port)) {
      await new Promise((ok) => setTimeout(ok, 500));
      liste = await suchen();
    }
    if (r?.port && liste.some((x) => x.port === r.port)) return r.port;
    const passend = liste.filter((x) => x.typ === typ);
    if (passend.length === 1) return portNehmen(key, passend[0].port);
    if (!passend.length && r?.auto) {
      r.fehlt = true;
      throw keiner();
    }
    const holen = async () => (await usbListe(!opt.filters && !!passend.length, passend.length ? await usbPortsFuer(key) : undefined)).filter((x) => passt(x, opt.filters));
    const alle = await holen();
    const port = alle.length ? await usbDialog(alle, holen) : fenster ? await fenster(opt) : await echt.requestPort(opt);
    if (port) return portNehmen(key, port);
    if (r) r.fehlt = true;
    throw keiner();
  }
}

// Vor der PIN-Frage von Android: wo die PIN steht. Rückgabe: true = weiter
export function pinHinweis(name) {
  return new Promise((ok) => {
    const d = document.createElement("dialog");
    d.className = "tk-waehler tk-pin-hinweis";
    const fertig = (ja) => (d.close(), d.remove(), ok(ja));
    const h = document.createElement("h3");
    h.textContent = t("wPinTitel").replace("{name}", name || "Bluetooth");
    const texte = ["wPinHinweis", "wPinHinweis2"].map((k) => {
      const p = document.createElement("p");
      p.textContent = t(k);
      return p;
    });
    const weiter = document.createElement("button");
    weiter.textContent = t("wKoppeln");
    weiter.onclick = () => fertig(true);
    const ab = document.createElement("button");
    ab.textContent = t("abbrechen");
    ab.onclick = () => fertig(false);
    d.addEventListener("cancel", (e) => (e.preventDefault(), fertig(false)));
    d.append(h, ...texte, weiter, ab);
    document.body.append(d);
    d.showModal();
  });
}

function usbDialog(liste, holen) {
  return new Promise((ok) => {
    const d = document.createElement("dialog");
    d.className = "tk-waehler tk-usb-wahl";
    const fertig = (port) => {
      clearInterval(takt);
      d.close();
      d.remove();
      ok(port);
    };
    let stand = "";
    const zeigen = (neu) => {
      const s = neu.map((x) => x.chip + x.name + x.verbunden).join();
      if (s === stand) return;
      stand = s;
      const h = document.createElement("h3");
      h.textContent = t("wUsbTitel");
      const hilfe = document.createElement("p");
      hilfe.textContent = t("wUsbHilfe");
      const knoepfe = neu.map((x) => {
        const b = document.createElement("button");
        const typ = geraet(x.typ)?.name;
        const name = document.createElement("b");
        name.textContent = x.name || (typ ? t("wUsbNeu") : t("wUsbAnderes"));
        const info = document.createElement("small");
        info.textContent = [typ, x.verbunden && t("gVerbunden"), !typ && `USB ${x.chip}`].filter(Boolean).join(" · ");
        b.append(name, info);
        b.onclick = () => fertig(x.port);
        return b;
      });
      const ab = document.createElement("button");
      ab.textContent = t("abbrechen");
      ab.onclick = () => fertig(null);
      d.replaceChildren(h, hilfe, ...knoepfe, ab);
    };
    const takt = setInterval(async () => zeigen(await holen()), 1000); // Kabel ab- oder angesteckt
    d.addEventListener("cancel", (e) => (e.preventDefault(), fertig(null)));
    zeigen(liste);
    document.body.append(d);
    d.showModal();
  });
}

// Geräteauswahl im PC-Programm (USB-Port oder Bluetooth-Gerät).
// Electron hat keinen eigenen Auswahl-Dialog, daher zeigen wir die Liste hier.
export function waehlerEinrichten() {
  if (!window.thinkkira) return;
  usbEinrichten();
  const dlg = document.createElement("dialog");
  dlg.className = "tk-waehler";
  document.body.append(dlg);
  window.thinkkira.beiGeraeteliste(({ art, liste }) => {
    dlg.innerHTML = `<h3>${art === "usb" ? "USB-Anschluss" : "Bluetooth-Gerät"} wählen</h3>`;
    if (!liste.length) dlg.insertAdjacentHTML("beforeend", `<p>${t("wSucht")}</p>`);
    for (const g of liste) {
      const b = document.createElement("button");
      b.textContent = g.name;
      b.onclick = () => { window.thinkkira.waehle(g.id); dlg.close(); };
      dlg.append(b);
    }
    const ab = document.createElement("button");
    ab.textContent = t("abbrechen");
    ab.onclick = () => { window.thinkkira.waehle(""); dlg.close(); };
    dlg.append(ab);
    if (!dlg.open) dlg.showModal();
  });

  // Bluetooth-Kopplung: PIN eingeben (steht auf dem Bildschirm des Geräts) oder bestätigen
  const kdlg = document.createElement("dialog");
  kdlg.className = "tk-waehler";
  document.body.append(kdlg);
  window.thinkkira.beiKopplung?.(({ art, pin }) => {
    kdlg.replaceChildren();
    const h = document.createElement("h3");
    h.textContent = t("wKoppelnTitel");
    const p = document.createElement("p");
    const feld = document.createElement("input");
    feld.className = "form-control";
    feld.inputMode = "numeric";
    feld.maxLength = 6;
    feld.placeholder = "123456";
    if (art === "providePin") p.textContent = t("wPinEingeben");
    else p.textContent = art === "confirmPin" ? t("wPinBestaetigen").replace("{pin}", pin) : t("wKoppelnFrage");
    const ok = document.createElement("button");
    ok.textContent = t("wKoppeln");
    ok.onclick = () => { window.thinkkira.koppeln(true, art === "providePin" ? feld.value.trim() : ""); kdlg.close(); };
    const ab = document.createElement("button");
    ab.textContent = t("abbrechen");
    ab.onclick = () => { window.thinkkira.koppeln(false); kdlg.close(); };
    feld.addEventListener("keydown", (e) => e.key === "Enter" && ok.click());
    kdlg.append(h, p, ...(art === "providePin" ? [feld] : []), ok, ab);
    if (!kdlg.open) kdlg.showModal();
    if (art === "providePin") feld.focus();
  });
}
