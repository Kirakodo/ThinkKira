// Erkennt, wo die Oberfläche läuft: PC-Programm (Electron), Android (Capacitor) oder Browser.
export const istPC = () => typeof window.thinkkira !== "undefined";
export const istAndroid = () => window.Capacitor?.getPlatform?.() === "android";

export function plattformName() {
  if (istPC()) return "PC";
  if (istAndroid()) return "Android";
  return "Browser";
}

// Was auf dieser Plattform geht. Android-WebView kann kein Web Serial → USB nur am PC.
export function kann() {
  const pc = istPC();
  return {
    usb: pc || (!istAndroid() && "serial" in navigator),
    bluetooth: pc || istAndroid() || "bluetooth" in navigator,
    wlan: true,
  };
}
