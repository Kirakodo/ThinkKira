"""Bilder für thinkkira-setup.exe im ThinkKira-Look (Inno Setup, modern), wie bei Jarvis (client/installer/make_images.py).

Aufruf (vor ISCC, im CI): python desktop/installer/make_images.py  -> desktop/installer/build/*.bmp
Quelle: assets/logo.png. Farben wie Design C: Grund #0E1116, Panel #131A24, Elektro-Blau #3B82F6, Teal #2DD4BF.
"""
from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(__file__).resolve().parent / "build"
GRUND, PANEL, BLAU, TEAL, LINIE = (14, 17, 22), (19, 26, 36), (59, 130, 246), (45, 212, 191), (30, 58, 95)


def _logo(size: int) -> Image.Image:
    return Image.open(ROOT / "assets" / "logo.png").convert("RGBA").resize((size, size), Image.LANCZOS)


def gross(scale: int) -> Image.Image:
    w, h = 164 * scale, 314 * scale
    img = Image.new("RGB", (w, h), GRUND)
    d = ImageDraw.Draw(img)
    # Leiterbahnen wie im Design C
    s = scale
    for y0, x1, x2 in ((40, 50, 70), (250, 40, 60), (285, 90, 120)):
        d.line([(0, y0 * s), (x1 * s, y0 * s), (x2 * s, (y0 + 20) * s), (w, (y0 + 20) * s)], fill=LINIE, width=2 * s)
        d.ellipse([(x2 - 3) * s, (y0 + 17) * s, (x2 + 3) * s, (y0 + 23) * s], outline=TEAL, width=s)
    lg = _logo(int(w * 0.86))
    img.paste(lg, ((w - lg.width) // 2, int(h * 0.40) - lg.height // 2), lg)
    d.line([(w - 2 * s, 0), (w - 2 * s, h)], fill=BLAU, width=s)
    return img


def klein(scale: int) -> Image.Image:
    s = 55 * scale
    img = Image.new("RGB", (s, s), GRUND)
    lg = _logo(s)
    img.paste(lg, (0, 0), lg)
    return img


def main() -> None:
    OUT.mkdir(exist_ok=True)
    for sc in (1, 2):
        gross(sc).save(OUT / f"wizard-{sc}x.bmp")
        klein(sc).save(OUT / f"wizard-small-{sc}x.bmp")
    print("Bilder:", ", ".join(sorted(p.name for p in OUT.glob("*.bmp"))))


if __name__ == "__main__":
    main()
