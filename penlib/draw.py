"""Draws handwriting as a PNG, without any other program. For work that is stored somewhere else than in the local server, for example by a Claude artifact.

A stroke is stored as a text, "id|colour width|points" (see app/ink.js): the first point has x and y with three signs each and the pressure with one,
then every step has two signs for x, two for y and one for the pressure. All lengths are tenths of a point on the paper."""
import math
import re
import struct
import zlib

ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
VALUE = {c: i for i, c in enumerate(ABC)}
COLOR = {"b": (29, 63, 174), "k": (23, 23, 26), "q": (154, 31, 176)}
WIDTH = {"1": 0.9, "2": 1.35, "3": 2.1}
STROKE = re.compile(r"\b([0-9a-z]+)\|([bkq])([123])\|([A-Za-z0-9_-]+)")


def decode(text):
    m = STROKE.fullmatch(text)
    if not m or len(m[4]) < 7 or (len(m[4]) - 7) % 5:
        return None
    v = [VALUE[c] for c in m[4]]
    x, y = (v[0] << 12 | v[1] << 6 | v[2]) - 50000, (v[3] << 12 | v[4] << 6 | v[5]) - 50000
    pts = [(x / 10, y / 10, v[6])]
    for i in range(7, len(v), 5):
        x += (v[i] << 6 | v[i + 1]) - 2048
        y += (v[i + 2] << 6 | v[i + 3]) - 2048
        pts.append((x / 10, y / 10, v[i + 4]))
    return {"id": m[1], "color": COLOR[m[2]], "width": WIDTH[m[3]], "question": m[2] == "q", "points": pts}


def strokes(text):
    """All strokes that stand anywhere in a text, for example in a JSON file"""
    return [s for s in (decode(m[0]) for m in STROKE.finditer(text)) if s]


def png(w, h, rows):
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(b"".join(b"\0" + bytes(r) for r in rows), 6)) + chunk(b"IEND", b"")


def draw(list_, scale=2.0, margin=12):
    """A picture of the strokes on white paper: (the PNG, its place on the sheet [x0, y0, x1, y1])"""
    pts = [p for s in list_ for p in s["points"]]
    if not pts:
        return None, None
    x0, y0 = min(p[0] for p in pts) - margin, min(p[1] for p in pts) - margin
    x1, y1 = max(p[0] for p in pts) + margin, max(p[1] for p in pts) + margin
    scale = min(scale, 4000 / max(x1 - x0, y1 - y0))
    w, h = max(1, round((x1 - x0) * scale)), max(1, round((y1 - y0) * scale))
    rows = [bytearray(b"\xff" * (3 * w)) for _ in range(h)]
    for s in list_:
        ink = {}                                          # how much of a pixel this stroke covers; overlaps inside one stroke do not get darker
        p = [((x - x0) * scale, (y - y0) * scale, s["width"] * (0.5 + f / 63) * scale / 2) for x, y, f in s["points"]]
        for (ax, ay, ar), (bx, by, br) in zip(p, p[1:] or p):
            r, dx, dy = max(ar, br) + 1, bx - ax, by - ay
            length = dx * dx + dy * dy
            for y in range(max(0, int(min(ay, by) - r)), min(h, int(max(ay, by) + r) + 2)):
                for x in range(max(0, int(min(ax, bx) - r)), min(w, int(max(ax, bx) + r) + 2)):
                    px, py = x + 0.5 - ax, y + 0.5 - ay
                    t = max(0.0, min(1.0, (px * dx + py * dy) / length)) if length else 0.0
                    c = ar + (br - ar) * t + 0.5 - math.hypot(px - t * dx, py - t * dy)
                    if c > 0:
                        k = (y, x)
                        c = c if c < 1 else 1.0
                        if c > ink.get(k, 0):
                            ink[k] = c
        cr, cg, cb = s["color"]
        for (y, x), c in ink.items():
            row, i = rows[y], 3 * x
            row[i], row[i + 1], row[i + 2] = round(row[i] + (cr - row[i]) * c), round(row[i + 1] + (cg - row[i + 1]) * c), round(row[i + 2] + (cb - row[i + 2]) * c)
    return png(w, h, rows), [round(v) for v in (x0, y0, x1, y1)]
