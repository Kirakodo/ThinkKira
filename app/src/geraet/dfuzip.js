// Übernommen aus Kirakodo/ThinkKiraGAT web/config/src/dfu.js (unzip, readDfuZip). Änderungen zuerst dort.
// SPDX-License-Identifier: GPL-3.0-only
// ---------- ZIP lesen (nur das Nötigste: Zentralverzeichnis, „stored“ und „deflate“) ----------
export async function unzip(buf) {
  const u8 = new Uint8Array(buf);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--)
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  if (eocd < 0) throw new Error("ZIP-Datei kaputt");
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const files = {};
  for (let n = 0; n < count; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error("ZIP-Verzeichnis kaputt");
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true),
      xlen = dv.getUint16(p + 30, true),
      clen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nlen));
    const lstart = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
    const raw = u8.subarray(lstart, lstart + csize);
    if (method === 0) files[name] = raw.slice();
    else if (method === 8) files[name] = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
    else throw new Error("ZIP-Verfahren nicht unterstützt");
    p += 46 + nlen + xlen + clen;
  }
  return files;
}

// Aus der DFU-ZIP die Anwendung (bin + dat) holen
export async function readDfuZip(buf) {
  const files = await unzip(buf);
  const man = JSON.parse(new TextDecoder().decode(files["manifest.json"]));
  const app = man.manifest?.application;
  if (!app) throw new Error("In der ZIP ist keine Anwendung.");
  return { bin: files[app.bin_file], dat: files[app.dat_file] };
}

