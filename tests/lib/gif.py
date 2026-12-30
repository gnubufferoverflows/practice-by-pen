"""Makes one moving picture of the pictures of tests/record.js, with a line of text above each: python gif.py FRAMES.json OUT.gif"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

BAR = 44


def font(size):
    for name in ("seguisb.ttf", "segoeui.ttf", "Arial.ttf", "DejaVuSans.ttf", "/System/Library/Fonts/Helvetica.ttc"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default(size)


frames, letters, pictures = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8")), font(20), []
for f in frames:
    shot = Image.open(f["file"]).convert("RGB")
    whole = Image.new("RGB", (shot.width, shot.height + BAR), (31, 41, 55))
    whole.paste(shot, (0, BAR))
    ImageDraw.Draw(whole).text((shot.width / 2, BAR / 2), f["caption"], fill="white", font=letters, anchor="mm")
    pictures.append(whole)
# one set of colours for all pictures, from several of them side by side, so that nothing flickers
some = [pictures[i * (len(pictures) - 1) // 5] for i in range(6)]
sheet = Image.new("RGB", (some[0].width * 3, some[0].height * 2))
for i, s in enumerate(some):
    sheet.paste(s, (i % 3 * s.width, i // 3 * s.height))
colours = sheet.quantize(96, dither=Image.Dither.NONE)
flat = [p.quantize(palette=colours, dither=Image.Dither.NONE) for p in pictures]
flat[0].save(sys.argv[2], save_all=True, append_images=flat[1:], duration=[f["ms"] for f in frames], loop=0, optimize=False, disposal=1)
print(f"{Path(sys.argv[2]).name}: {len(flat)} pictures, {sum(f['ms'] for f in frames) / 1000:.0f} s, {flat[0].width} x {flat[0].height}, {Path(sys.argv[2]).stat().st_size / 1e6:.1f} MB")
