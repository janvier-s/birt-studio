# /// script
# requires-python = ">=3.10"
# dependencies = ["fonttools", "uharfbuzz"]
# ///
"""Draws the name of each downloadable font and its English sample with the font itself, for the gallery in Settings > Fonts.

Run it after a change in server/font-catalog.mjs: uv run scripts/draw-font-titles.py
The font files come from the pinned commit of the catalogue and are checked against its SHA-256.
"""
import hashlib
import io
import json
import subprocess
import urllib.request
from pathlib import Path

import uharfbuzz as hb
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "web/src/lib/font-titles.ts"
READ = "import('./server/font-catalog.mjs').then((c) => console.log(JSON.stringify([c.FONT_SOURCE, c.FONT_CATALOG])))"
source, catalog = json.loads(subprocess.check_output(["node", "-e", READ], cwd=ROOT))

ENGLISH = "Invoice no. 2026, 1,234.50 €"

titles, samples = [], []
for font in catalog:
    # Its letters are bars: the sample in font-samples.ts shows it better than its name
    if font["kind"] == "barcode":
        continue
    name, _, _, _, sha = font["files"][0]
    with urllib.request.urlopen(f"{source}{font['id']}/{name}") as answer:
        data = answer.read()
    if hashlib.sha256(data).hexdigest() != sha:
        raise SystemExit(f"{name} is not the expected file")
    shape = TTFont(io.BytesIO(data))
    glyphs, order = shape.getGlyphSet(), shape.getGlyphOrder()
    scale = 1000 / shape["head"].unitsPerEm
    for words, lines in ((font["family"], titles), (ENGLISH, samples)):
        text = hb.Buffer()
        text.add_str(words)
        text.guess_segment_properties()
        hb.shape(hb.Font(hb.Face(data)), text)
        pen, x = SVGPathPen(glyphs, ntos=lambda n: str(round(n))), 0
        for info, at in zip(text.glyph_infos, text.glyph_positions):
            if info.codepoint == 0:
                raise SystemExit(f"{name} lacks a character of {words!r}")
            glyphs[order[info.codepoint]].draw(TransformPen(pen, (scale, 0, 0, -scale, (x + at.x_offset) * scale, -at.y_offset * scale)))
            x += at.x_advance
        lines.append(f"  {font['id']}: [{round(x * scale)}, '{pen.getCommands()}'],")

OUT.write_text(
    "// Made by scripts/draw-font-titles.py from the fonts themselves (SIL Open Font License): do not edit.\n"
    "// The name of each font in its own letters: [width, path], for a size of 1000, with the line at 0\n"
    "export const FONT_TITLES: Record<string, readonly [number, string]> = {\n" + "\n".join(titles) + "\n};\n"
    "// The English sample. The French one, with the heights of the line, is in font-samples.ts\n"
    "export const ENGLISH_SAMPLES: Record<string, readonly [number, string]> = {\n" + "\n".join(samples) + "\n};\n"
)
print(f"{len(titles)} fonts drawn, {OUT.stat().st_size} bytes")
