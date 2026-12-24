// Erkennt, wo die Oberfläche läuft: PC-Programm (Electron), Android (Capacitor), in Jarvis, in Home Assistant oder Browser.
export const istPC = () => typeof window.thinkkira !== "undefined";
export const istAndroid = () => window.Capacitor?.getPlatform?.() === "android";

// Jarvis liefert die Oberfläche selbst aus (tka_* in server/hud/hud_server.py, Repo Jarvis_AMP). Alles läuft über Jarvis:
// Geräte, Firmware-Dateien und Updates. Eigenes USB, Bluetooth oder WLAN des Browsers bleibt aus.
const JARVIS = "/j/tk/app/";
// In Home Assistant genauso, dort heißt die Gegenstelle custom_components/thinkkira/app.py (Repo ThinkKiraHA). istJarvis() gilt
// für beide, istHA() nur dort, wo etwas anders heißt.
export const istHA = () => location.pathname.startsWith("/thinkkira_app/");
export const istJarvis = () => location.pathname.startsWith(JARVIS) || istHA();

// Anfrage an Jarvis oder Home Assistant. Home Assistant braucht die Anmeldung der umgebenden Seite (panel.js).
export function hausFetch(pfad, init) {
  if (!istHA()) return fetch(JARVIS + "api/" + pfad, init);
  const hass = window.parent !== window && window.parent.thinkkiraHass?.();
  if (!hass) return Promise.reject(new Error("Bitte über das Menü von Home Assistant öffnen."));
  return hass.fetchWithAuth("/api/thinkkira/app/" + pfad, init);
}
// Firmware-Dateien und Wetter, von Jarvis oder Home Assistant geholt (suche = "?asset=…")
export const hausFirmware = (geraet, suche, init, holen = fetch) => (istHA() ? hausFetch(`fw/${geraet}${suche}`, init) : holen(`/j/tk/${geraet}/fw${suche}`, init));

export function plattformName() {
  if (istPC()) return "PC";
  if (istAndroid()) return "Android";
  if (istHA()) return "Home Assistant";
  if (istJarvis()) return "Jarvis";
  return "Browser";
}

// Was auf dieser Plattform geht. Android-WebView kann kein Web Serial → USB nur am PC.
export function kann() {
  const pc = istPC();
  if (istJarvis()) return { usb: false, bluetooth: false, wlan: true };
  return {
    usb: pc || (!istAndroid() && "serial" in navigator),
    bluetooth: pc || istAndroid() || "bluetooth" in navigator,
    wlan: true,
  };
}
