"""Draws the emulator's own 8 x 16 characters as a web font, so labels match the old computer's screen.

Run once: pip install fonttools brotli && python3 src/web/fonts/make-vga.py
"""
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

HERE = Path(__file__).parent
FONTS = (HERE / "../../engine/fonts.bin").resolve().read_bytes()
START = 256 * 8 + 256 * 14  # after the 8 x 8 and 8 x 14 characters
PIXEL = 64
BASELINE = 12  # rows above the baseline

controls = " ☺☻♥♦♣♠•◘○◙♂♀♪♫☼►◄↕‼¶§▬↨↑↓→←∟↔▲▼"
letters = controls + "".join(bytes([code]).decode("cp437") for code in range(32, 256))
letters = letters[:127] + "⌂" + letters[128:]


def draw(rows):
    pen = TTGlyphPen(None)
    for y, row in enumerate(rows):
        x = 0
        while x < 8:
            if not row >> (7 - x) & 1:
                x += 1
                continue
            start = x
            while x < 8 and row >> (7 - x) & 1:
                x += 1
            top, bottom = (BASELINE - y) * PIXEL, (BASELINE - y - 1) * PIXEL
            pen.moveTo((start * PIXEL, bottom))
            pen.lineTo((start * PIXEL, top))
            pen.lineTo((x * PIXEL, top))
            pen.lineTo((x * PIXEL, bottom))
            pen.closePath()
    return pen.glyph()


glyphs, characters = {".notdef": TTGlyphPen(None).glyph()}, {}
for code, letter in enumerate(letters):
    if ord(letter) in characters:
        continue
    glyphs[f"c{code}"] = draw(FONTS[START + code * 16:START + code * 16 + 16])
    characters[ord(letter)] = f"c{code}"
characters[0xA0] = characters[0x20]

font = FontBuilder(16 * PIXEL, isTTF=True)
font.setupGlyphOrder(list(glyphs))
font.setupCharacterMap(characters)
font.setupGlyf(glyphs)
font.setupHorizontalMetrics({name: (8 * PIXEL, 0) for name in glyphs})
font.setupHorizontalHeader(ascent=BASELINE * PIXEL, descent=-(16 - BASELINE) * PIXEL)
font.setupNameTable({"familyName": "Attic VGA", "styleName": "Regular", "licenseDescription": "GPL-2.0-only. Drawn from the character set in DOSBox."})
font.setupOS2(sTypoAscender=BASELINE * PIXEL, sTypoDescender=-(16 - BASELINE) * PIXEL, usWinAscent=BASELINE * PIXEL, usWinDescent=(16 - BASELINE) * PIXEL)
font.setupPost(isFixedPitch=1)
font.font.recalcTimestamp = False
font.font["head"].created = font.font["head"].modified = 0
font.font.flavor = "woff2"
font.save(HERE / "attic-vga.woff2")
