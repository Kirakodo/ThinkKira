// Bewegung im Programm (animation.css). Stufe „voll“ (Standard), „dezent“ (nur wenn etwas passiert) oder „aus“,
// einstellbar unter Gerät → App. Ohne eigene Wahl gilt die Systemeinstellung „Bewegung verringern“ = aus.
import logo from "../logo.svg?raw";

const KEY = "tk-anim";
const STUFEN = ["voll", "dezent", "aus"];

export function animStufe() {
  const s = localStorage.getItem(KEY);
  if (STUFEN.includes(s)) return s;
  return matchMedia("(prefers-reduced-motion: reduce)").matches ? "aus" : "voll";
}
export function animSetzen(s) {
  localStorage.setItem(KEY, s);
  document.documentElement.dataset.anim = animStufe();
}

// Die Oberfläche wird oft neu aufgebaut. Damit eine Animation dabei nicht von vorn beginnt:
// Dauer-Animationen im gemeinsamen Takt (7,2 s = Vielfaches aller Umläufe), einmalige ab ihrem Beginn weiter.
export const takt = () => `--seit:-${Date.now() % 7200}ms`;
export const seit = (ms) => `--seit:-${Date.now() - ms}ms`;

// Kinder nacheinander einblenden. beginn = Zeitpunkt des Seitenwechsels.
const DAUER = 900;
export function einblenden(kaesten, beginn) {
  if (Date.now() - beginn > DAUER) return;
  for (const k of kaesten) {
    k.classList.add("tk-rein");
    k.style.setProperty("--seit", `-${Date.now() - beginn}ms`);
    [...k.children].forEach((c, i) => c.style.setProperty("--n", Math.min(i, 8)));
    setTimeout(() => k.classList.remove("tk-rein"), DAUER); // sonst läuft es beim Aus- und Einblenden noch einmal
  }
}

// Zahl läuft hoch, wenn etwas Neues gezeigt wird (anderer Schlüssel), sonst steht sie sofort da
const zaehler = new WeakMap();
export function zaehle(el, schluessel, ziel, text) {
  const z = zaehler.get(el);
  if (z?.schluessel === schluessel) {
    z.ziel = ziel;
    z.text = text;
    if (!z.laeuft) el.textContent = text(ziel);
    return;
  }
  const n = { schluessel, ziel, text, laeuft: animStufe() !== "aus" };
  zaehler.set(el, n);
  if (!n.laeuft) return void (el.textContent = text(ziel));
  const start = performance.now();
  const schritt = (jetzt) => {
    if (zaehler.get(el) !== n) return;
    const x = Math.min(1, Math.max(0, (jetzt - start) / 800));
    n.laeuft = x < 1;
    el.textContent = text(n.ziel * (1 - (1 - x) ** 3));
    if (n.laeuft) requestAnimationFrame(schritt);
  };
  schritt(start);
}
export const zaehleStopp = (el) => zaehler.delete(el);

export function haken() {
  const d = document.createElement("template");
  d.innerHTML = '<svg class="tk-haken" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" pathLength="1"/><path d="M7 12.5l3.5 3.5L17 9" pathLength="1"/></svg>';
  return d.content.firstChild;
}

// Lichtpunkte auf den Leiterbahnen: Art, Abstand (Vielfaches von 40 px), Dauer, Versatz in s
const BAHNEN = [["q", 80, 9, 0], ["q", 320, 12, -5], ["q", 560, 10, -8], ["q", 800, 13, -3], ["h", 120, 11, -2], ["h", 480, 14, -7], ["h", 880, 12, -10], ["h", 1160, 10, -4]];

export function animEinrichten(fertig) {
  document.documentElement.dataset.anim = animStufe();
  const bild = document.querySelector("img.tk-logo");
  const d = document.createElement("template");
  d.innerHTML = logo.trim();
  const svg = d.content.querySelector("svg");
  if (bild && svg) {
    const klein = svg.cloneNode(true);
    klein.setAttribute("class", "tk-logo");
    klein.setAttribute("aria-hidden", "true");
    bild.replaceWith(klein);
  }
  const strom = document.createElement("div");
  strom.className = "tk-strom";
  strom.setAttribute("aria-hidden", "true");
  BAHNEN.forEach(([art, ort, dauer, versatz], i) => {
    const p = document.createElement("i");
    p.className = art;
    p.style.cssText = `${art === "q" ? "top" : "left"}:${ort}px;--d:${dauer}s;--w:${versatz}s;--f:var(--tk-${i % 2 ? "teal" : "blau"})`;
    strom.append(p);
  });
  document.body.prepend(strom);

  // Fenster im Hintergrund oder minimiert: Dauerbewegung anhalten (das PC-Programm läuft dort sonst ungebremst weiter)
  const ruhe = () => document.documentElement.toggleAttribute("data-ruhe", !document.hasFocus() || document.hidden);
  for (const e of ["focus", "blur"]) window.addEventListener(e, ruhe);
  document.addEventListener("visibilitychange", ruhe);

  // Startbild einmal je Programmstart (nicht nach dem Umschalten der Sprache, das lädt die Seite neu)
  if (!svg || animStufe() === "aus" || sessionStorage.getItem("tk-intro")) return;
  sessionStorage.setItem("tk-intro", "1");
  const intro = document.createElement("div");
  intro.className = "tk-intro";
  intro.setAttribute("aria-hidden", "true");
  const name = document.createElement("b");
  name.textContent = "ThinkKira";
  intro.append(svg, name);
  let offen = true;
  const ende = () => {
    if (!offen) return;
    offen = false;
    fertig();
  };
  intro.addEventListener("click", () => (intro.remove(), ende()));
  document.body.append(intro);
  setTimeout(ende, 1550);
  setTimeout(() => intro.remove(), 1950);
}
