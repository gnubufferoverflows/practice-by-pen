"""Gets figures out of the materials: a page of a PDF as a picture with a grid, or a piece of it as a sharp picture."""
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

from .course import COLUMN, Problem

HOW = ("To cut pictures out of a file, Python needs PyMuPDF (python -m pip install pymupdf) or Pillow with the program pdftoppm (Poppler). "
       "If you cannot install them, make the picture in another way (a screenshot, an export, the student's own photo), or redraw it as SVG.")


def _tools():
    try:
        import pymupdf
        return "pymupdf", pymupdf
    except ImportError:
        pass
    try:
        import fitz                                       # the older name
        return "pymupdf", fitz
    except ImportError:
        pass
    try:
        import PIL.Image
        import PIL.ImageDraw
        return "pillow", PIL
    except ImportError:
        raise Problem(HOW) from None


def _page(source, page, dpi):
    """(the picture as a Pillow image or a pixmap, its width and height in points)"""
    kind, lib = _tools()
    is_pdf = source.read_bytes()[:1024].lstrip().startswith(b"%PDF")
    if kind == "pymupdf":
        doc = lib.open(source)
        if not 1 <= page <= len(doc):
            raise Problem(f"{source.name} has the pages 1 to {len(doc)}.")
        return "pymupdf", lib, doc, doc[page - 1]
    if not is_pdf:
        return "pillow", lib, None, lib.Image.open(source).convert("RGB")
    if not shutil.which("pdftoppm"):
        raise Problem(HOW)
    with tempfile.TemporaryDirectory() as d:
        r = subprocess.run(["pdftoppm", "-png", "-r", str(dpi), "-f", str(page), "-l", str(page), str(source), str(Path(d) / "p")], capture_output=True, text=True)
        files = list(Path(d).glob("*.png"))
        if r.returncode or not files:
            raise Problem(f"Page {page} of {source.name} cannot be read. {r.stderr.strip()[:300]}")
        with lib.Image.open(files[0]) as im:
            return "pillow", lib, None, im.convert("RGB")


def show(source, page, out, dpi=110):
    """The page with a grid in points, so that a box can be read off. Returns (width, height) of the page in points."""
    kind, lib, doc, p = _page(source, page, dpi)
    if kind == "pymupdf":
        w, h = p.rect.width, p.rect.height
        new = lib.open()
        q = new.new_page(width=w, height=h)
        q.insert_image(q.rect, pixmap=p.get_pixmap(dpi=200))
        s = q.new_shape()
        for v in range(0, int(w) + 1, 50):
            s.draw_line((v, 0), (v, h))
        for v in range(0, int(h) + 1, 50):
            s.draw_line((0, v), (w, v))
        s.finish(color=(0.85, 0.1, 0.1), width=0.4, stroke_opacity=0.55)
        for v in range(0, int(w), 50):
            for y in (8, h - 3):
                s.insert_text((v + 1, y), str(v), fontsize=7, color=(0.8, 0, 0))
        for v in range(50, int(h), 50):
            for x in (1, w - 18):
                s.insert_text((x, v - 1), str(v), fontsize=7, color=(0.8, 0, 0))
        s.commit()
        q.get_pixmap(dpi=dpi).save(out)
        return round(w), round(h)
    k = dpi / 72 if doc is not None or source.suffix.lower() == ".pdf" else 1
    d = lib.ImageDraw.Draw(p)
    step = 50 if k != 1 else max(50, round(max(p.size) / 20 / 50) * 50)
    for v in range(0, int(p.width / k) + 1, step):
        d.line([(v * k, 0), (v * k, p.height)], fill=(230, 90, 90))
        d.text((v * k + 2, 1), str(v), fill=(200, 0, 0))
    for v in range(step, int(p.height / k) + 1, step):
        d.line([(0, v * k), (p.width, v * k)], fill=(230, 90, 90))
        d.text((2, v * k - 11), str(v), fill=(200, 0, 0))
    p.save(out)
    return round(p.width / k), round(p.height / k)


def cut(source, page, box, out, dpi=220):
    """A piece of the page as a picture. Returns (width, height) in pixels, and how wide it is on the paper of the exam, in per cent of the text."""
    kind, lib, doc, p = _page(source, page, dpi)
    out.parent.mkdir(parents=True, exist_ok=True)
    jpg = out.suffix.lower() in (".jpg", ".jpeg")
    if kind == "pymupdf":
        r = p.rect if box is None else lib.Rect(*box) & p.rect
        if r.is_empty or r.width < 4 or r.height < 4:
            raise Problem(f"This box is not on the page, which goes from 0,0 to {p.rect.width:.0f},{p.rect.height:.0f}.")
        x = p.get_pixmap(dpi=dpi, clip=r, alpha=False)
        x.save(out, jpg_quality=88) if jpg else x.save(out)
        return (x.width, x.height), min(100, round(r.width / COLUMN * 100))
    k = dpi / 72 if source.suffix.lower() == ".pdf" else 1
    c = p if box is None else p.crop([round(v * k) for v in box])
    if min(c.size) < 4:
        raise Problem("This box is not on the page.")
    c.save(out, **({"quality": 88} if jpg else {}))
    return c.size, min(100, round(c.width / k / COLUMN * 100)) if k != 1 else 60


def numbers(text):
    v = [float(x) for x in re.split(r"[\s,;]+", text.strip()) if x]
    if len(v) != 4 or v[2] <= v[0] or v[3] <= v[1]:
        raise Problem("A box is written as left,top,right,bottom in the numbers of the grid, for example 60,120,420,380.")
    return v
