// App-Update wie bei Jarvis/ChallengeMe: beim Start, beim Zurückkehren und alle 6 Stunden version.json aus dem
// Release prüfen. Ist eine neuere Version da, zeigt die Leiste oben „Update verfügbar“ mit „Jetzt installieren“.
// Android: Plugin TkUpdate lädt die APK und öffnet den Paket-Installer. PC: thinkkira-setup.exe still installieren.
import { t } from "./sprache.js";
import { istAndroid, istPC } from "./plattform.js";
import { holeBytes } from "./quelle.js";
import { laufende } from "./firmware.js";

const REL = "https://github.com/Kirakodo/ThinkKira/releases/download/";
const plugin = () => window.Capacitor?.Plugins?.TkUpdate;
let leiste = null;
let spaeter = "";
let beiFortschritt = () => {};

const neuer = (a, b) => {
  const x = String(a).replace(/^v/, "").split(/[.-]/).map(Number),
    y = String(b).replace(/^v/, "").split(/[.-]/).map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
};

async function pruefen() {
  try {
    if (istAndroid() && plugin()) {
      const [info, ich] = await Promise.all([holeBytes(REL + "android-app/version.json").then((b) => JSON.parse(new TextDecoder().decode(b))), plugin().version()]);
      return info.versionCode > ich.versionCode ? { version: info.versionName, url: info.url } : null;
    }
    if (istPC() && window.thinkkira.programm) {
      const p = await window.thinkkira.programm();
      if (p.art === "dev") return null;
      const info = JSON.parse(new TextDecoder().decode(await holeBytes(REL + "pc-programm/version.json")));
      return neuer(info.version, p.version) ? { version: info.version, url: info.url, portable: p.art === "portable" } : null;
    }
  } catch (e) {
    console.warn("App-Update prüfen:", e);
  }
  return null;
}

function zeigen(neu) {
  leiste?.remove();
  leiste = null;
  if (!neu || spaeter === neu.version) return;
  const text = document.createElement("span");
  text.className = "tk-au-text";
  text.innerHTML = `<b>${t("auVerfuegbar")}</b> v${String(neu.version).replace(/^v/, "")}`;
  const balken = document.createElement("div");
  balken.className = "tk-au-balken";
  balken.hidden = true;
  balken.append(document.createElement("div"));
  const los = document.createElement("button");
  los.type = "button";
  los.className = "btn btn-sm btn-primary";
  los.textContent = t("auInstallieren");
  const weg = document.createElement("button");
  weg.type = "button";
  weg.className = "btn btn-sm btn-outline-secondary";
  weg.textContent = t("auSpaeter");
  weg.onclick = () => {
    spaeter = neu.version;
    zeigen(null);
  };
  const status = (s) => (text.innerHTML = s);
  los.onclick = async () => {
    if (laufende().length) return alert(t("pWarten")); // Neustart würde das Aufspielen abbrechen
    los.disabled = true;
    try {
      if (istPC()) {
        status(t("auPcLaeuft"));
        balken.hidden = false;
        window.thinkkira.beiPcUpdate?.((d) => {
          balken.firstChild.style.width = `${d.pct}%`;
          status(`${t("auLaedt")} ${d.pct} %`);
          if (d.pct >= 100) status(t("auPcLaeuft"));
        });
        await window.thinkkira.pcUpdate();
      } else {
        balken.hidden = false;
        await plugin().installieren({ url: neu.url });
      }
    } catch (e) {
      status(`${t("auFehler")} ${e?.message || e}`);
      los.disabled = false;
    }
  };
  beiFortschritt = (d) => {
      balken.firstChild.style.width = `${d.pct}%`;
      if (d.phase === "laden") status(`${t("auLaedt")} ${d.pct} %`);
      else if (d.phase === "installieren" || d.phase === "bestaetigen") status(t("auInstalliert"));
      else if (d.phase === "aktuell") zeigen(null);
      else if (d.phase === "abgebrochen") {
        status(t("auAbgebrochen"));
        los.disabled = false;
      } else if (d.phase === "fehler") {
        status(`${t("auFehler")} ${d.msg}`);
        balken.hidden = true;
        los.disabled = false;
      }
    };
  leiste = document.createElement("div");
  leiste.className = "tk-appupdate";
  const knoepfe = document.createElement("div");
  knoepfe.className = "tk-au-knoepfe";
  knoepfe.append(los, weg);
  const icon = document.createElement("i");
  icon.className = "fa-solid fa-circle-arrow-up";
  leiste.append(icon, text, knoepfe, balken);
  const kopf = document.querySelector(".tk-kopf");
  if (kopf) kopf.after(leiste);
  else document.body.prepend(leiste);
}

// Von Hand prüfen (Start → Status → „Programm aktualisieren“): Ergebnis zurück, Leiste oben zeigt das Update
export async function appUpdateSuchen() {
  spaeter = "";
  const neu = await pruefen();
  zeigen(neu);
  return neu;
}
export const appUpdateMoeglich = () => (istAndroid() && !!plugin()) || (istPC() && !!window.thinkkira?.programm);

export function appUpdateEinrichten() {
  if (!(istAndroid() && plugin()) && !istPC()) return;
  if (istAndroid() && plugin()) plugin().addListener("fortschritt", (d) => beiFortschritt(d));
  let zuletzt = 0;
  const lauf = async () => {
    if (Date.now() - zuletzt < 60_000) return;
    zuletzt = Date.now();
    zeigen(await pruefen());
  };
  lauf();
  setInterval(lauf, 6 * 3600_000);
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && lauf());
}
