// Kleines Protokoll für USB und Firmware, damit sich ein Fehler nachlesen lässt.
// PC: Datei firmware.log im Programmordner (%APPDATA%\ThinkKira), sonst nur in der Konsole. Keine Zugangsdaten hineinschreiben.
export function protokoll(...teile) {
  const text = teile.map((x) => String(x ?? "")).join(" ");
  console.info("[Firmware]", text);
  window.thinkkira?.protokoll?.(text);
}
