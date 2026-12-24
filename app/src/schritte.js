// Schritte und Restzeit eines Firmware-Vorgangs (Sven 24.12.2026: sehen, welcher Schritt läuft, wo es hängt, wie lange noch)
// Dauern in Sekunden sind Startwerte. Nach jedem erfolgreichen Aufspielen merkt sich das Programm die echten Zeiten.
import { t } from "./sprache.js";

const PLAN = {
  "kabel:m5": { laden: 6, verbinden: 8, schreiben: 75, neustart: 15 },
  "kabel:m5:langsam": { laden: 3, verbinden: 8, schreiben: 240, neustart: 15 },
  "kabel:sx": { laden: 6, verbinden: 8, schreiben: 60, neustart: 5 },
  "kabel:sx:langsam": { laden: 3, verbinden: 8, schreiben: 90, neustart: 5 },
  "kabel:gat": { verbinden: 12, laden: 5, schreiben: 60, neustart: 20 },
  funk: { verbinden: 6, installieren: 120 },
  lan: { laden: 5, verbinden: 6, uebertragen: 40, installieren: 60 },
  bruecke: { laden: 8, verbinden: 15, schreiben: 45, neustart: 25 },
  ble: { laden: 5, verbinden: 25, schreiben: 150, neustart: 10 },
};
const TITEL = { laden: "sLaden", verbinden: "sVerbinden", schreiben: "sSchreiben", neustart: "sNeustart", uebertragen: "sUebertragen", installieren: "sInstallieren" };

const planName = (v) => (v.weg === "kabel" ? `kabel:${v.typ}${v.versuch === 2 ? ":langsam" : ""}` : v.weg);
const KEY = "tk-dauer";
const gemessen = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}");
  } catch {
    return {};
  }
};
const dauern = (v) => ({ ...PLAN[planName(v)], ...gemessen()[planName(v)] });

export const schritte = (v) => Object.keys(PLAN[planName(v)] || {}).map((id) => ({ id, titel: t(TITEL[id]) }));
export const schrittNr = (v) => schritte(v).findIndex((s) => s.id === v.phase);

// Welcher Schritt gehört zur Meldung des Loader-Werkzeugs? null = unverändert
export function phaseAus(text) {
  if (/^(Neustart|Sprache|Fertig|Warte auf den (Neustart|Start)|Frage die laufende|Restart|Language|Setting the (device )?language|Waiting for)/i.test(text)) return "neustart";
  if (/geschrieben|aufgespielt|gelöscht|writing|written|flashing|erasing/i.test(text)) return "schreiben";
  if (/Firmware wird geladen|firmware.*(loading|download)|(loading|downloading) firmware/i.test(text)) return "laden";
  if (/^(Verbinde|Lese|Gerät wechselt|Connect|Reading|Device switches|Switching)/i.test(text)) return "verbinden";
  return null;
}

// Bei jeder Änderung aufrufen: hält fest, wann sich zuletzt etwas bewegt hat und wie lange jeder Schritt gedauert hat
export function bewegt(v, vorher) {
  const jetzt = Date.now();
  if (v.schritt !== vorher.schritt || v.prozent !== vorher.prozent || v.phase !== vorher.phase || v.zustand !== vorher.zustand) v.seit = jetzt;
  if (v.phase === vorher.phase) return;
  if (vorher.phase) (v.zeiten ||= {})[vorher.phase] = (jetzt - v.phaseSeit) / 1000;
  v.phaseSeit = jetzt;
}
export function zeitenMerken(v) {
  const alle = gemessen();
  const n = planName(v);
  const alt = dauern(v);
  const neu = { ...v.zeiten, ...(v.phase && { [v.phase]: (Date.now() - v.phaseSeit) / 1000 }) };
  alle[n] = Object.fromEntries(Object.keys(alt).map((id) => [id, Math.round(neu[id] ? (alt[id] + neu[id]) / 2 : alt[id])]));
  localStorage.setItem(KEY, JSON.stringify(alle));
}

// Geschätzte Restzeit in Sekunden, null = länger als erwartet
export function rest(v) {
  const d = dauern(v);
  const ids = Object.keys(d);
  const i = ids.indexOf(v.phase);
  if (i < 0) return null;
  const war = (Date.now() - v.phaseSeit) / 1000;
  let jetzt = d[v.phase] - war;
  // Prozent vorhanden: aus dem echten Tempo rechnen, am Anfang noch mit dem üblichen Wert gemischt
  if (v.prozent > 0) {
    const echt = (war / v.prozent) * (100 - v.prozent);
    const g = Math.min(1, v.prozent / 15);
    jetzt = g * echt + (1 - g) * Math.max(jetzt, 0);
  } else if (jetzt < -0.5 * d[v.phase] - 5) return null;
  return Math.max(0, jetzt) + ids.slice(i + 1).reduce((s, id) => s + d[id], 0);
}
export function restText(v) {
  const s = rest(v);
  if (s == null) return t("sLaenger");
  if (s < 5) return t("sGleich");
  const r = s < 60 ? Math.ceil(s / 5) * 5 : Math.ceil(s / 10) * 10;
  return t("sNoch").replace("{z}", r < 60 ? `${r} s` : `${Math.floor(r / 60)}:${String(r % 60).padStart(2, "0")} min`);
}
