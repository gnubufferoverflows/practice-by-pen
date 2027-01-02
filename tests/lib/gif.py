"""Makes one moving picture of the pictures of tests/record.js, with a line of text above each: python gif.py FRAMES.json OUT.gif"""
import colorsys
import json
import sys
from collections import Counter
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
# One set of colours for all pictures, so that nothing flickers: the most frequent ones as they are, also the most frequent strong ones of each kind (a green tick is small), and a choice of all others
counts = Counter()
for s in (pictures[i * (len(pictures) - 1) // 5] for i in range(6)):
    counts.update({c: n for n, c in s.getcolors(s.width * s.height)})
often, strong = [c for c, _ in counts.most_common()], {}
for c in often:
    h, s, v = colorsys.rgb_to_hsv(*(x / 255 for x in c))
    if s > 0.35 and v > 0.3:
        strong.setdefault(round(h * 6) % 6, []).append(c)
keep = list(dict.fromkeys(often[:16] + [c for k in strong.values() for c in k[:5]]))
others = Image.new("RGB", (len(often), 1))
others.putdata(often)
colours = Image.new("P", (1, 1))
colours.putpalette([x for c in keep for x in c] + others.quantize(128 - len(keep), dither=Image.Dither.NONE).getpalette()[:3 * (128 - len(keep))])
flat = [p.quantize(palette=colours, dither=Image.Dither.NONE) for p in pictures]
flat[0].save(sys.argv[2], save_all=True, append_images=flat[1:], duration=[f["ms"] for f in frames], loop=0, optimize=False, disposal=1)
print(f"{Path(sys.argv[2]).name}: {len(flat)} pictures, {sum(f['ms'] for f in frames) / 1000:.0f} s, {flat[0].width} x {flat[0].height}, {Path(sys.argv[2]).stat().st_size / 1e6:.1f} MB")
