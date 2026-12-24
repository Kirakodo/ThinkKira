// Erkennt, wo die Oberfläche läuft: PC-Programm (Electron), Android (Capacitor), im Fenster Geräte von Jarvis oder Browser.
export const istPC = () => typeof window.thinkkira !== "undefined";
export const istAndroid = () => window.Capacitor?.getPlatform?.() === "android";

// Jarvis liefert die Oberfläche selbst aus (tka_* in server/hud/hud_server.py, Repo Jarvis_AMP). Alles läuft über Jarvis:
// Geräte, Firmware-Dateien und Updates. Eigenes USB, Bluetooth oder WLAN des Browsers bleibt aus.
export const JARVIS = "/j/tk/app/";
export const istJarvis = () => location.pathname.startsWith(JARVIS);

export function plattformName() {
  if (istPC()) return "PC";
  if (istAndroid()) return "Android";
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
