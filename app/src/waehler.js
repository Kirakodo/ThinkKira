import { t } from "./sprache.js";
import { usbListe } from "./verbindung.js";
import { geraet } from "./geraete.js";

// USB-Auswahl mit Gerätenamen: Programm und Loader rufen navigator.serial.requestPort(), die Liste kommt von hier.
// Electron selbst kennt nur „USB Serial“ und kann zwei gleiche Geräte nicht unterscheiden.
let wunsch = null; // { typ }: „Mit Kabel“ für diesen Gerätetyp, ohne Fenster, wenn genau ein passendes Gerät steckt
export const usbWunsch = (typ) => (wunsch = typ ? { typ, bis: Date.now() + 15000 } : null);

function usbEinrichten() {
  const serial = navigator.serial;
  if (!serial) return;
  const fenster = serial.requestPort.bind(serial);
  const anschluesse = serial.getPorts.bind(serial);
  let gewaehlt = null;
  serial.requestPort = async (opt = {}) => {
    const w = wunsch && Date.now() < wunsch.bis ? wunsch : null;
    wunsch = null;
    const holen = async () =>
      (await usbListe(!!w)).filter((x) => !opt.filters?.length || opt.filters.some((f) => parseInt(x.chip.slice(0, 4), 16) === f.usbVendorId && (f.usbProductId == null || parseInt(x.chip.slice(5), 16) === f.usbProductId)));
    const liste = await holen();
    if (!liste.length) return fenster(opt);
    const passend = w && liste.filter((x) => x.typ === w.typ);
    const port = passend?.length === 1 ? passend[0].port : await usbDialog(liste, holen);
    if (!port) throw new DOMException("No port selected by the user.", "NotFoundError");
    return (gewaehlt = port);
  };
  // Der Loader nimmt nach einem Neustart den ersten Anschluss mit gleichem Chip. Bei zwei gleichen Geräten wäre das
  // vielleicht das falsche: gewählten Anschluss zuerst, dann neu aufgetauchte, zuletzt die anderen erkannten Geräte.
  serial.getPorts = async () => {
    const ports = await anschluesse();
    if (!gewaehlt || ports.length < 2) return ports;
    const erkannt = new Set((await usbListe(false, ports)).filter((x) => x.name).map((x) => x.port));
    const rang = (p) => (p === gewaehlt ? 0 : erkannt.has(p) ? 2 : 1);
    return [...ports].sort((a, b) => rang(a) - rang(b));
  };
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
