"""Makes one file out of a course: the page with all exams and figures inside. It opens without a server, and it can be published as a page."""
import base64
import html
import json
import re

from .course import PICTURES, ROOT, Problem

APP = ROOT / "app"


def page(course):
    meta, notes = course.about()
    exams = [{"id": x["id"], "title": x["title"], "group": x["group"], "version": x["version"], "text": x["file"].read_text(encoding="utf-8-sig")} for x in course.exams()]
    if not exams:
        raise Problem("This course has no exam yet.")
    files, all_ = {}, "\n".join(x["text"] for x in exams)
    for src in dict.fromkeys(re.findall(r"!\[(?:[^\]\\]|\\.)*\]\(\s*<?([^\s)>]+)", all_)):
        f = course.figure(src)
        if f:
            files[src] = f"data:{PICTURES[f.suffix.lower()]};base64,{base64.b64encode(f.read_bytes()).decode()}"
    inside = json.dumps({"course": {"meta": meta, "notes": notes}, "exams": exams, "files": files}, ensure_ascii=False).replace("<", "\\u003c").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
    text = (APP / "index.html").read_text(encoding="utf-8")
    name = html.escape(meta.get("course") or "Practice by pen")
    text = re.sub(r"<title>.*?</title>", lambda m: f"<title>{name} – practice by pen</title>", text, count=1, flags=re.S)
    text = text.replace('<script src="exam.js"></script>', f'<script type="application/json" id="course">{inside}</script>\n<script src="exam.js"></script>', 1)

    def script(m):
        code = (APP / m[1]).read_text(encoding="utf-8")
        return "<script>\n" + re.sub(r"</(script)", r"<\\/\1", code, flags=re.I).replace("<!--", "<\\!--") + "</script>"
    out = re.sub(r'<script src="([a-z]+\.js)"></script>', script, text)
    if 'src="exam.js"' in out or 'id="course"' not in out:
        raise Problem("The page in app/index.html has a form that this tool does not know.")
    return out, len(exams), len(files)
