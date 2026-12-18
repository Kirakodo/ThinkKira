// Geräteauswahl im PC-Programm (USB-Port oder Bluetooth-Gerät).
// Electron hat keinen eigenen Auswahl-Dialog, daher zeigen wir die Liste hier.
export function waehlerEinrichten() {
  if (!window.thinkkira) return;
  const dlg = document.createElement("dialog");
  dlg.className = "tk-waehler";
  document.body.append(dlg);
  window.thinkkira.beiGeraeteliste(({ art, liste }) => {
    dlg.innerHTML = `<h3>${art === "usb" ? "USB-Anschluss" : "Bluetooth-Gerät"} wählen</h3>`;
    if (!liste.length) dlg.insertAdjacentHTML("beforeend", "<p>Suche läuft …</p>");
    for (const g of liste) {
      const b = document.createElement("button");
      b.textContent = g.name;
      b.onclick = () => { window.thinkkira.waehle(g.id); dlg.close(); };
      dlg.append(b);
    }
    const ab = document.createElement("button");
    ab.textContent = "Abbrechen";
    ab.onclick = () => { window.thinkkira.waehle(""); dlg.close(); };
    dlg.append(ab);
    if (!dlg.open) dlg.showModal();
  });
}
