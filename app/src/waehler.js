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

  // Bluetooth-Kopplung: PIN eingeben (steht auf dem Bildschirm des Geräts) oder bestätigen
  const kdlg = document.createElement("dialog");
  kdlg.className = "tk-waehler";
  document.body.append(kdlg);
  window.thinkkira.beiKopplung?.(({ art, pin }) => {
    kdlg.replaceChildren();
    const h = document.createElement("h3");
    h.textContent = "Bluetooth koppeln";
    const p = document.createElement("p");
    const feld = document.createElement("input");
    feld.className = "form-control";
    feld.inputMode = "numeric";
    feld.maxLength = 6;
    feld.placeholder = "123456";
    if (art === "providePin") p.textContent = "PIN eingeben. Sie steht auf dem Bildschirm des Geräts.";
    else p.textContent = art === "confirmPin" ? `Zeigt das Gerät die PIN ${pin}? Dann bestätigen.` : "Gerät koppeln?";
    const ok = document.createElement("button");
    ok.textContent = "Koppeln";
    ok.onclick = () => { window.thinkkira.koppeln(true, art === "providePin" ? feld.value.trim() : ""); kdlg.close(); };
    const ab = document.createElement("button");
    ab.textContent = "Abbrechen";
    ab.onclick = () => { window.thinkkira.koppeln(false); kdlg.close(); };
    feld.addEventListener("keydown", (e) => e.key === "Enter" && ok.click());
    kdlg.append(h, p, ...(art === "providePin" ? [feld] : []), ok, ab);
    if (!kdlg.open) kdlg.showModal();
    if (art === "providePin") feld.focus();
  });
}
