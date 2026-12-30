"""Cutting figures out of a PDF or a picture: with PyMuPDF and with Pillow and pdftoppm, whichever is on this computer."""
import shutil
import struct
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent), str(HERE / "lib")]
from checks import check, done  # noqa: E402
from penlib import course as C, figure as F  # noqa: E402

TMP = Path(tempfile.mkdtemp(prefix="pen-figure-"))
# a page of 400 x 300 points with a black square from 100,50 to 200,150 (from the top left)
parts = [b"<</Type/Catalog/Pages 2 0 R>>", b"<</Type/Pages/Count 1/Kids[3 0 R]>>", b"<</Type/Page/Parent 2 0 R/MediaBox[0 0 400 300]/Contents 4 0 R/Resources<<>>>>", b"<</Length 24>>stream\n100 150 100 100 re f     \nendstream"]
data, at = b"%PDF-1.4\n", []
for i, p in enumerate(parts, 1):
    at.append(len(data))
    data += b"%d 0 obj\n%s\nendobj\n" % (i, p)
xref = len(data)
data += b"xref\n0 5\n0000000000 65535 f \n" + b"".join(b"%010d 00000 n \n" % a for a in at) + b"trailer\n<</Size 5/Root 1 0 R>>\nstartxref\n%d\n%%%%EOF\n" % xref
pdf = TMP / "exam.pdf"
pdf.write_bytes(data)


def size(f):
    return struct.unpack(">II", f.read_bytes()[16:24])


def dark(f):
    """The part of the picture that is black"""
    try:
        import PIL.Image
        with PIL.Image.open(f) as im:
            h = im.convert("L").histogram()
        return round(sum(h[:100]) / sum(h), 2)
    except ImportError:
        import pymupdf
        s = pymupdf.Pixmap(pymupdf.csGRAY, pymupdf.Pixmap(str(f))).samples
        return round(sum(v < 100 for v in s) / len(s), 2)


def problem(f, *a):
    try:
        f(*a)
        return ""
    except C.Problem as x:
        return str(x)


ways = []
for name, block in (("PyMuPDF", []), ("Pillow and pdftoppm", ["pymupdf", "fitz"])):
    old = {k: sys.modules.get(k) for k in block}
    sys.modules.update({k: None for k in block})
    try:
        kind = F._tools()[0]
    except C.Problem:
        kind = ""
    if kind == ("pymupdf" if not block else "pillow") and (not block or shutil.which("pdftoppm")):
        ways.append(name)
        check(name + ": the page with a grid", ([abs(a - b) < 2 for a, b in zip(F.show(pdf, 1, TMP / "page.png", 110), (400, 300))], size(TMP / "page.png")[0] in range(605, 618)), ([True, True], True))
        px, part = F.cut(pdf, 1, [100, 50, 200, 150], TMP / "a.png", 144)
        check(name + ": the square alone", (abs(px[0] - 200) < 3, abs(px[1] - 200) < 3, part, dark(TMP / "a.png") > 0.96), (True, True, 21, True))
        px, part = F.cut(pdf, 1, [50, 0, 250, 200], TMP / "sub" / "b.png", 144)
        check(name + ": with room around it", (part, dark(TMP / "sub" / "b.png")), (42, 0.25))
        F.cut(pdf, 1, None, TMP / "whole.jpg", 72)
        check(name + ": a whole page as JPEG", (TMP / "whole.jpg").read_bytes()[:3], b"\xff\xd8\xff")
        check(name + ": a page that is not there", "page" in problem(F.show, pdf, 7, TMP / "x.png").lower())
        check(name + ": out of a picture", (lambda r: (r[0][0] > 20, 0 < r[1] <= 100))(F.cut(TMP / "a.png", 1, [10, 10, 60, 60], TMP / "c.png")), (True, True))
    for k, v in old.items():
        if v is None:
            sys.modules.pop(k, None)
        else:
            sys.modules[k] = v
sys.modules.update({k: None for k in ("pymupdf", "fitz", "PIL", "PIL.Image", "PIL.ImageDraw")})
check("without any of them it says what to do", "pip install pymupdf" in problem(F.show, pdf, 1, TMP / "x.png"))
check("a box", F.numbers(" 1,2; 30 40.5 "), [1, 2, 30, 40.5])
check("a wrong box", [bool(problem(F.numbers, t)) for t in ("1,2,3", "5,5,1,9", "1,9,5,5")], [True, True, True])
shutil.rmtree(TMP, ignore_errors=True)
print("tried:", ", ".join(ways) or "nothing to cut with is on this computer")
done("figure")
