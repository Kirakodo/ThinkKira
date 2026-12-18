// Holt Versionen und Dateien direkt aus den GitHub-Releases der Firmware-Repos.
// PC: Download über das Hauptprogramm (kein CORS). Android: CapacitorHttp ist in capacitor.config.json an.

const API = "https://api.github.com/repos/";

async function holeJson(url) {
  if (window.thinkkira?.holeJson) return window.thinkkira.holeJson(url);
  const r = await fetch(url, { headers: { Accept: "application/vnd.github+json" } });
  if (!r.ok) throw new Error(`GitHub antwortet ${r.status}`);
  return r.json();
}

export async function neuestesRelease(geraet) {
  const rel = await holeJson(`${API}${geraet.repo}/releases/latest`);
  return {
    version: rel.tag_name,
    datum: rel.published_at,
    notizen: rel.body || "",
    dateien: Object.fromEntries((rel.assets || []).map((a) => [a.name, a.browser_download_url])),
  };
}

export async function ladeDatei(url) {
  if (window.thinkkira?.holeDatei) return window.thinkkira.holeDatei(url); // ArrayBuffer
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Download fehlgeschlagen (${r.status})`);
  return r.arrayBuffer();
}
