"""What the student has done, as a text for the agent in the chat. The page stores it in the folder "work" of the course."""
import json
import re
import time

from . import draw
from .course import Problem, names
from .exam import num
from .server import fetch

STATE = {"empty": "not started", "working": "unfinished", "done": "complete", "wait": "started, no feedback shown yet"}
JUDGED = {1: "right", 0: "WRONG", -1: "open", -2: "unclear", 2: "question"}
WHY = {"hand": "asked for", "again": "after READ WRONG"}


def load(path):
    try:
        d = json.loads(fetch(path) or b"null")
    except ValueError:
        raise Problem(f"{path} cannot be read.") from None
    return d if isinstance(d, dict) else None


def about(course, exam):
    """What the page has stored about one exam"""
    d = load(course.work / (exam + ".json"))
    return d and {**{k: {} for k in ("u", "secs", "shown", "asks")}, **d}


def clock(ms):
    return time.strftime("%Y-%m-%d %H:%M", time.localtime(ms / 1000)) if ms else "never"


def plain(s):
    return re.sub(r"\s*\n\s*", " / ", re.sub(r"\[\[(\d+)\]\]", r"\1", str(s or "")).strip())


def said(x):
    """What the student has said about the way in which a line or a question by hand was read"""
    return " | the student: this does not say " + " and not ".join(plain(t) or "(nothing)" for t in x["no"]) + (f", but: {plain(x['is'])}" if x.get("is") else "") if x.get("no") else ""


def ink(folder, exam):
    """{sheet: number of strokes}"""
    out = {}
    d = folder / exam / "ink"
    for f in sorted(d.glob("*.json")) if d.is_dir() else []:
        n = len(((load(f) or {}).get("s")) or [])
        if n:
            out[f.stem] = n
    return out


def summary(course):
    """One line for every exam"""
    out, exams = [], course.exams()
    called = names(exams)
    for x in exams:
        d, e = about(course, x["id"]), x["exam"]
        if not d:
            out.append(f"{x['id']}: {called[x['id']]}. Not started.")
            continue
        got, seen, of = score(e, d)
        out.append(f"{x['id']}: {called[x['id']]}. Last worked on {clock(d.get('last'))}. " + (f"{num(got)} points for the parts with feedback, which have {num(of)} of the {num(e['points'])} points." if seen else "No feedback yet."))
    return out


def shown(x):
    return bool(x) and x.get("s") not in ("empty", "wait")


def score(e, d, q=None):
    got, seen, of = 0, False, 0
    for y in e["questions"]:
        if q and y["n"] != q:
            continue
        for p in y["parts"]:
            r = (d["u"].get(p["id"] if y["separate"] else y["n"]) or {}).get("parts", {}).get(p["id"])
            if shown(r):
                got, seen, of = got + r["p"], True, of + p["points"]
    return got, seen, of


def report(course, exam, only=None, history=False):
    """Everything about the work on one exam; only: the number of a question"""
    exams = course.exams()
    x = next((x for x in exams if x["id"] == exam), None)
    if not x:
        raise Problem(f'There is no exam "{exam}". There is: ' + ", ".join(x["id"] for x in exams))
    e, d, out, name = x["exam"], about(course, exam), [], names(exams)[exam]
    if not d:
        return f"{name}: nothing has been written yet."
    sheets, (got, seen, of) = ink(course.work, exam), score(e, d)
    out.append(f"{name} ({exam})")
    out.append(f"Last worked on: {clock(d.get('last'))}, at question {d.get('at')}." + (f" So far {num(got)} points, for parts with {num(of)} of the {num(e['points'])} points." if seen else ""))
    out.append('"read as" is what the AI for the feedback has read. It can be wrong: look at the pictures before you call something a mistake.')
    for q in e["questions"]:
        n = q["n"]
        if only and n != str(only):
            continue
        units = [(p["id"], [p]) for p in q["parts"]] if q["separate"] else [(n, q["parts"])]
        used = [s for s in sheets if re.sub(r"-\d+$", "", s) in {"q" + n, *(p["id"] for p in q["parts"])}]
        secs = d["secs"].get(n, 0)
        rec_any = any(d["u"].get(u) for u, _ in units)
        if not used and not rec_any and not only:
            continue
        out += ["", f"QUESTION {n}{': ' + q['title'] if q['title'] else ''} ({num(q['points'])} points)" + (f", about {max(1, round(secs / 60))} min" if secs else "")]
        pictures = sorted((course.work / exam / "pictures").glob(f"question-{n}-page-*.jpg"), key=lambda f: int(re.search(r"(\d+)\.jpg$", f.name)[1]))
        if pictures:
            out.append("Pictures of the pages: " + ", ".join(str(f) for f in pictures))
        elif used:
            out.append('There is no picture of these pages yet. The page makes them about 15 seconds after the last change, while it is open. Or: pen.py ink FILE for ' + ", ".join(str(course.work / exam / "ink" / (s + ".json")) for s in used))
        for uid, parts in units:
            r = d["u"].get(uid) or {"parts": {}, "lines": []}
            for p in parts:
                y, own = r["parts"].get(p["id"]) or {}, [l for l in r["lines"] if len(parts) == 1 or l.get("p") == p["id"]]
                opened = [name for k, name in (("hint", "the hint"), ("sol", "the solution")) if (d["shown"].get(p["id"]) or {}).get(k)]
                wrote = any(re.sub(r"-\d+$", "", s) == p["id"] for s in used)
                if not y and not own and not opened and not wrote:
                    continue
                out.append(f"  {p['id'] if p['label'] else 'Answer'}: {STATE.get(y.get('s'), 'written, not checked yet')}" + (f", {num(y['p'])} of {num(p['points'])} points" if shown(y) else "") + (f", has opened {' and '.join(opened)}" if opened else ""))
                for l in own:
                    out.append(f"      line {l['n']}, {JUDGED.get(l['ok'], '?')}, read as: {plain(l['text'])}{said(l)}")
                if shown(y) and y.get("say"):
                    out.append(f"      feedback: {plain(y['say'])}")
        for a in d["asks"].get(n, []):
            out += [f"  Asked by hand ({clock(a.get('t'))}): {plain(a.get('q')) or '(not readable)'}{said(a)}", f"      answer: {plain(a.get('a'))}"]
        if history:
            for uid, _ in units:
                for c in (load(course.work / exam / "log" / (uid + ".json")) or {}).get("c", []):
                    by = c.get("by")
                    if by == "ask":
                        continue
                    if by in ("clear", "back"):
                        out.append(f"  {'Cleared' if by == 'clear' else 'Brought back'} {clock(c['t'])}")
                        continue
                    if by == "wrong":
                        what = f"line {c['n']} as: {plain(c.get('text')) or '(nothing)'}" if "n" in c else f"a question by hand as: {plain(c.get('q')) or '(nothing)'}"
                        out.append(f"  READ WRONG {clock(c['t'])}, {what}" + (f" | the student: {plain(c['is'])}" if c.get("is") else ""))
                        continue
                    out.append(f"  Check {clock(c['t'])} ({WHY.get(by, 'after a pause')}): " + "; ".join(f"{k} {STATE.get(v['s'], v['s'])} {num(v['p'])}{'' if k in c.get('told', []) else ' (not shown)'}" for k, v in c.get("parts", {}).items() if v["s"] != "empty"))
    if len(out) < 5:
        out.append("Nothing has been written" + (f" for question {only}" if only else "") + " yet.")
    return "\n".join(out)


def drawing(source, target):
    """Draws the strokes of a stored sheet: any text file with strokes in it"""
    list_ = draw.strokes(source.read_text(encoding="utf-8"))
    data, at = draw.draw(list_)
    if not data:
        raise Problem(f"There is no handwriting in {source}.")
    target.write_bytes(data)
    return len(list_), at

