"""A course is a folder: course.md, exams/*.md, figures/*, and work/ with everything that the student writes."""
import re
import unicodedata
import xml.etree.ElementTree as XML
from pathlib import Path

from . import exam as E

ROOT = Path(__file__).resolve().parent.parent
COURSES = ROOT / "courses"
PICTURES = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".svg": "image/svg+xml"}
COLUMN = 471                                              # points: the width of the text on the paper
RESERVED = {"con", "prn", "aux", "nul"} | {f"{n}{i}" for n in ("com", "lpt") for i in range(10)}      # names that Windows does not allow for files


class Problem(Exception):
    """Something that the reader of the message can repair."""


def slug(text):
    """A name for addresses and files: only a-z, 0-9, "." and "-"."""
    s = unicodedata.normalize("NFKD", str(text)).encode("ascii", "ignore").decode().lower()
    s = re.sub(r"[^a-z0-9.]+", "-", s).strip("-.")[:60]
    if not s:                                             # a name in another script
        a = 5381
        for c in str(text):
            a = (a * 33 ^ ord(c)) & 0xFFFFFFFF
        s = f"x{a:x}"
    return "x-" + s if s.split(".")[0] in RESERVED else s


def read(path):
    try:
        return Path(path).read_text(encoding="utf-8-sig")
    except UnicodeDecodeError:
        raise Problem(f"{path} is not saved as UTF-8.") from None


def natural(name):
    return [(0, int(x), "") if x.isdigit() else (1, 0, x) for x in re.split(r"(\d+)", name.lower()) if x]


class Course:
    def __init__(self, folder):
        self.dir = Path(folder).resolve()
        self.name = slug(self.dir.name)
        self.work = self.dir / "work"

    def about(self):
        """What course.md says: the words at the top, and the notes for the AI."""
        file = self.dir / "course.md"
        if not file.is_file():
            return {}, ""
        text = read(file)
        m = re.match(r"\s*---[ \t]*\n.*?\n(?:---|\.\.\.)[ \t]*(?:\n|$)", re.sub(r"\r\n?", "\n", text), re.S)
        return E.parse(text)["meta"], (re.sub(r"\r\n?", "\n", text)[m.end():] if m else text).strip()

    def files(self):
        folder = self.dir / "exams"
        return sorted((f for f in folder.glob("*.md") if not f.name.startswith((".", "_")) and f.stem.lower() != "readme"), key=lambda f: natural(f.stem)) if folder.is_dir() else []

    def exams(self):
        """[{id, title, group, version, file, exam}] in the order of the file names"""
        meta, out = self.about()[0], []
        for f in self.files():
            x = E.parse(read(f), meta)
            out.append({"id": slug(f.stem), "title": x["title"], "group": x["meta"].get("group", ""), "version": x["version"], "file": f, "exam": x})
        return out

    def figure(self, src):
        """The file of a figure, or None. It must be a picture inside the folder of the course."""
        path = (self.dir / re.sub(r"^(?:\.{0,2}/)+", "", str(src).replace("\\", "/"))).resolve()
        if path.suffix.lower() not in PICTURES or self.dir not in path.parents or self.work in path.parents:
            return None
        return path if path.is_file() else None


def find(name=None):
    """The course with this name, or in this folder; without a name the only one that is there."""
    here = sorted(d for d in COURSES.iterdir() if (d / "exams").is_dir()) if COURSES.is_dir() else []
    if name:
        for d in (COURSES / name, Path(name)):
            if (d / "exams").is_dir():
                return Course(d)
        raise Problem(f'There is no course "{name}".' + (" There is: " + ", ".join(d.name for d in here) + "." if here else " Make one with: python pen.py new " + slug(name)))
    if len(here) == 1:
        return Course(here[0])
    raise Problem("Say which course you mean: " + ", ".join(d.name for d in here) if here else "There is no course yet. Make one with: python pen.py new NAME")


def every():
    return [Course(d) for d in sorted(COURSES.iterdir()) if (d / "exams").is_dir()] if COURSES.is_dir() else []


# ---------------------------------------------------------------- versions: the same exam with other numbers
def letter(x):
    """The version of an exam in the list of Course.exams(). A file without "version:" is version A."""
    return x["version"] or "A"


def families(exams):
    """Exams with the same title and group and other "version:" lines are versions of one exam: [[exam, ...], ...], version A first.
    The page puts them together in the same way (menu() in app/app.js)."""
    out = {}
    for x in exams:
        key = (x["group"], x["title"])
        while any(letter(y) == letter(x) for y in out.get(key, [])):      # two files with one title and one version stay apart
            key += ("",)
        out.setdefault(key, []).append(x)
    return [sorted(f, key=lambda x: natural(letter(x))) for f in out.values()]


def names(exams):
    """{id: what to call the exam}: its title, and the version if there are several"""
    return {x["id"]: x["title"] + (f", version {letter(x)}" if x["version"] or len(f) > 1 else "") for f in families(exams) for x in f}


def difference(first, other):
    """The first difference in the questions, parts or points of two exams, or nothing"""
    def parts(e):
        return {p["id"]: (p["points"], f"{'part' if p['label'] else 'question'} {p['id']}") for q in e["questions"] for p in q["parts"]}
    a, b = parts(first), parts(other)
    for k, (points, name) in b.items():
        if k not in a:
            return f"there is no {name} in the first one"
        if a[k][0] != points:
            return f"{name} has {E.num(points)} points, not {E.num(a[k][0])}"
    return next((f"{name} is missing" for k, (_, name) in a.items() if k not in b), "")


def version_problems(exams):
    out, titles = [], [(x["group"], x["title"]) for x in exams]

    def words(x):
        return re.sub(r"(?mi)^[ \t]*version[ \t]*:.*$", "", read(x["file"])).split()
    for first, *others in families(exams):
        for x in others:
            what = difference(first["exam"], x["exam"])
            if what:
                out.append((x["file"], 1, "warning", f"This version is not built like {first['file'].name}: {what}. Versions of one exam have the same questions, parts and points."))
            elif words(x) == words(first):
                out.append((x["file"], 1, "warning", f"This version is the same as {first['file'].name}: change the numbers."))
        if letter(first) != "A" and titles.count((first["group"], first["title"])) == 1:
            out.append((first["file"], 1, "warning", f'This is version {letter(first)}, but no other exam has the title "{first["title"]}". Versions of one exam have the same "title:" and "group:".'))
    seen = {}
    for x in exams:
        y = seen.setdefault((x["group"], x["title"], letter(x)), x)
        if y is not x and (x["version"] or y["version"]):
            out.append((x["file"], 1, "error", f'{y["file"].name} and {x["file"].name} are both version {letter(x)} of "{x["title"]}". Give one of them another "version:".'))
    return out


# ---------------------------------------------------------------- pictures
def picture(path):
    """(kind, width, height) of a picture file; kind is "" if it is none."""
    b = Path(path).read_bytes()
    if b[:8] == b"\x89PNG\r\n\x1a\n":
        return "png", int.from_bytes(b[16:20], "big"), int.from_bytes(b[20:24], "big")
    if b[:6] in (b"GIF87a", b"GIF89a"):
        return "gif", int.from_bytes(b[6:8], "little"), int.from_bytes(b[8:10], "little")
    if b[:3] == b"\xff\xd8\xff":
        i = 2
        while i + 9 < len(b):
            if b[i] != 0xFF:
                i += 1
                continue
            k = b[i + 1]
            if 0xC0 <= k <= 0xCF and k not in (0xC4, 0xC8, 0xCC):
                return "jpg", int.from_bytes(b[i + 7:i + 9], "big"), int.from_bytes(b[i + 5:i + 7], "big")
            i += 2 if k in (0xFF, 0x01) or 0xD0 <= k <= 0xD9 else 2 + int.from_bytes(b[i + 2:i + 4], "big")
        return "jpg", 0, 0
    if b[:4] == b"RIFF" and b[8:12] == b"WEBP":
        if b[12:16] == b"VP8X":
            return "webp", 1 + int.from_bytes(b[24:27], "little"), 1 + int.from_bytes(b[27:30], "little")
        if b[12:16] == b"VP8L":
            n = int.from_bytes(b[21:25], "little")
            return "webp", 1 + (n & 0x3FFF), 1 + (n >> 14 & 0x3FFF)
        return "webp", int.from_bytes(b[26:28], "little") & 0x3FFF, int.from_bytes(b[28:30], "little") & 0x3FFF
    if re.search(rb"<svg\b", b[:4000]):
        return "svg", 0, 0
    return "", 0, 0


def svg_problems(text):
    """What would be missing if this SVG is shown as a picture"""
    try:
        root = XML.fromstring(re.sub(r"^\s*(?:<\?xml[^>]*\?>)?", "", text.lstrip("\ufeff").replace("&nbsp;", "&#160;")).strip())
    except XML.ParseError as x:
        return [f"this SVG is not valid XML ({x})"]
    out = []
    if root.tag.split("}")[-1] != "svg":
        return ["this is no SVG"]
    if not root.get("viewBox") and not (root.get("width") and root.get("height")):
        out.append("this SVG has no size: give it a viewBox")
    tags = {e.tag.split("}")[-1] for e in root.iter() if isinstance(e.tag, str)}
    for t, why in (("script", "a script does not run in a picture"), ("foreignObject", "HTML inside a picture is not shown everywhere: use <text>")):
        if t in tags:
            out.append(f"this SVG has a <{t}>: {why}")
    links = [v for e in root.iter() for k, v in e.attrib.items() if k.split("}")[-1] == "href" and not v.startswith(("#", "data:"))] + re.findall(r"url\(\s*['\"]?(?!#|data:)([^)'\"]+)|@import\s+['\"]([^'\"]+)", text)
    if links:
        out.append("this SVG needs another file, which a picture cannot load: put everything into the SVG itself")
    return out


# ---------------------------------------------------------------- formulas
_known = None
BLOCKS = "array CD align align* gather gather* split darray matrix pmatrix bmatrix Bmatrix vmatrix Vmatrix matrix* pmatrix* bmatrix* Bmatrix* vmatrix* Vmatrix* smallmatrix subarray cases dcases rcases drcases aligned alignedat alignat alignat* gathered equation equation*".split()


def formula_problems(tex):
    """Mistakes because of which a formula would be shown as code"""
    global _known
    if _known is None:
        _known = set(" ".join(r for r in (Path(__file__).parent / "commands.txt").read_text(encoding="utf-8").split("\n") if not r.startswith("#")).split())
    out, open_, plain = [], 0, re.sub(r"\\[\\{}]", "  ", tex)
    for c in plain:
        open_ += (c == "{") - (c == "}")
        if open_ < 0:
            break
    if open_:
        out.append("the braces { } do not match")
    for m in re.finditer(r"\\(?:ce|pu)\s*\{", plain):     # chemistry has rules of its own
        depth, i = 1, m.end()
        while i < len(plain) and depth:
            depth += (plain[i] == "{") - (plain[i] == "}")
            i += 1
        plain = plain[:m.end()] + " " * (i - m.end()) + plain[i:]
    names = re.findall(r"\\([A-Za-z]+)", plain)
    if names.count("left") != names.count("right"):
        out.append(r"\left and \right do not match")
    begun, ended = re.findall(r"\\begin\s*\{([^}]*)\}", plain), re.findall(r"\\end\s*\{([^}]*)\}", plain)
    if sorted(begun) != sorted(ended):
        out.append(r"\begin and \end do not match")
    out += [f"the block {n} is not possible in a formula" + (": use array, or a Markdown table" if n.startswith("tabular") else "") for n in sorted(set(begun)) if n not in BLOCKS]
    own = set(re.findall(r"\\(?:def|newcommand|renewcommand|gdef)\s*\{?\\([A-Za-z]+)", plain))
    out += [f"\\{n} is not known" for n in dict.fromkeys(names) if n not in _known and n not in own]
    return out


# ---------------------------------------------------------------- the check of a course
def count(n, word):
    return f"{n} {word}{'' if str(n) == '1' else 's'}"


def check(course):
    """[(file, line, "error" or "warning", text)], and a line about every exam"""
    out, lines, used, ids = [], [], set(), {}
    meta, notes = course.about()
    file = course.dir / "course.md"
    if not file.is_file():
        out.append((file, 1, "error", "This file is missing. It names the course and tells the AI how to mark."))
    else:
        out += [(file, p["line"], p["level"], p["text"]) for p in E.parse(read(file))["problems"] if "key: value" in p["text"] or "---" in p["text"]]
        for k, why in (("course", "the name of the course"), ("subject", "the subject, for the AI"), ("language", "the language of the exams and of the feedback, for example English")):
            if not meta.get(k):
                out.append((file, 1, "warning", f'There is no "{k}:" at the top: {why}.'))
        if len(notes) > 4000:
            out.append((file, 1, "warning", f"The notes have {len(notes)} signs. They go to the AI with every check, so keep them under about 4000."))
    if not course.files():
        out.append((course.dir / "exams", 1, "error", "There is no exam yet: write exams/exam-1.md (see docs/exam-format.md)."))
    all_ = course.exams()
    out += version_problems(all_)
    several = {x["id"] for f in families(all_) if len(f) > 1 for x in f}
    for x in all_:
        f, e, text = x["file"], x["exam"], read(x["file"])
        rows = re.sub(r"\r\n?", "\n", text).split("\n")

        def line_of(s, start=1):
            return next((i for i, r in enumerate(rows, 1) if i >= start and s in r), start)
        if x["id"] in ids:
            out.append((f, 1, "error", f"{ids[x['id']]} and {f.name} get the same address. Give one of them another name."))
        ids[x["id"]] = f.name
        out += [(f, p["line"], p["level"], p["text"]) for p in e["problems"]]
        kinds, drawings = {"choice": 0, "blank": 0, "open": 0}, 0
        fields = [(1, "", e["intro"])]
        for q in e["questions"]:
            fields += [(q["line"], f"Question {q['n']}: ", q["before"]), (q["line"], f"Question {q['n']}: ", q["stem"])]
            for p in q["parts"]:
                kinds[p["kind"]] += 1
                fields += [(p["line"], f"{p['id']}: ", p[k]) for k in ["title", "text"] + E.LONG]
        for start, name, s in fields:
            for t in E.tokens(s):
                if t["t"] == "math":
                    out += [(f, line_of(t["s"].split("\n")[0][:40], start), "warning", f"{name}{why} in the formula {E.re.sub(chr(10), ' ', t['s'])[:70]}") for why in formula_problems(t["s"])]
            for g in E.figures(s):
                drawings += 1
                at = line_of(g["src"] or g["caption"] or "svg", start)
                out += [(f, at, level, name + why) for level, why in figure_problems(course, g, rows[at - 1], used)]
        minutes = e["meta"].get("minutes") or meta.get("minutes")
        parts = ", ".join(f"{n} {name}" for name, n in (("choice", kinds["choice"]), ("fill in", kinds["blank"]), ("open", kinds["open"])) if n)
        which = f'version {letter(x)} of "{x["title"]}", ' if x["id"] in several else ""
        lines.append(f"{f.name}: {which}{count(len(e['questions']), 'question')}, {count(E.num(e['points']), 'point')}{f', {minutes} minutes' if minutes else ''}. Parts: {parts or 'none'}. {count(drawings, 'figure')}.")
    folder = course.dir / "figures"
    if folder.is_dir():
        out += [(p, 1, "warning", "No exam uses this figure.") for p in sorted(folder.rglob("*")) if p.suffix.lower() in PICTURES and p.resolve() not in used]
    return out, lines


def figure_problems(course, g, row, used):
    src, what = g["src"], g["about"] or g["caption"]
    if not src:
        out = [("error", p) for p in svg_problems(g["s"])]
        return out + ([] if what else [("warning", "this drawing has no description: add <title> and <desc> to the SVG, so that an AI knows what it shows")])
    if re.match(r"[a-z]+:|//", src, re.I):
        return [("error", f"{src}: the page loads no pictures from the web. Save it in figures/ and name it there.")]
    path = course.figure(src)
    if not path:
        return [("error", f"The figure {src} is not there." + ("" if Path(src).suffix.lower() in PICTURES else " It must be a file of the kind " + ", ".join(sorted(PICTURES)) + "."))]
    used.add(path)
    out = []
    if path.name not in {p.name for p in path.parent.iterdir()} or path.name != Path(src).name:
        out.append(("error", f"The figure {src} has another spelling on the disk. Capital and small letters must be the same."))
    kind, w, h = picture(path)
    if not kind:
        return out + [("error", f"{src} is not a picture that a browser can show.")]
    if kind == "svg":
        out += [("error", f"{src}: {p}") for p in svg_problems(read(path))]
    elif w:
        m = re.search(re.escape(src) + r"[^{]*\{\s*width\s*=\s*([0-9.]+|page)", row)
        wide = min(w, COLUMN) if not m else 595 if m[1] == "page" else COLUMN * float(m[1]) / 100
        if w / max(1, wide) < 1.4:
            out.append(("warning", f"{src} has only {w} pixels for {round(wide)} points on the paper, so it looks blurred. Make it larger (pen.py figure ... --dpi 250), or show it smaller with {{width=..%}}."))
        if max(w, h) > 6000:
            out.append(("warning", f"{src} is very large ({w} x {h} pixels). 2000 pixels are enough."))
    if path.stat().st_size > 2_000_000:
        out.append(("warning", f"{src} has {path.stat().st_size / 1e6:.1f} MB. Make it smaller, for example as JPEG."))
    if not g["about"]:
        out.append(("warning", f'{src} has no description. Write it in quotation marks behind the file name: ![caption]({src} "what it shows, with all labels and numbers"). The AI needs it.'))
    return out
