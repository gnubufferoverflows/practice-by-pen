"""The page (app/exam.js) and the command line (penlib/exam.py) must read every exam in the same way."""
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from penlib import exam  # noqa: E402

NODE = r"""
const Exam = require(process.argv[1]); let s = "";
process.stdin.on("data", d => { s += d; }).on("end", () => console.log(JSON.stringify(JSON.parse(s).map(t => ({ exam: Exam.parse(t), split: Exam.split(t), tokens: Exam.tokens(t), figures: Exam.figures(t), words: Exam.words(t), labels: Exam.labels(t) })))));
"""


def same(a):                                          # 5.0 and 5 are the same number in JSON
    if isinstance(a, dict):
        return {k: same(v) for k, v in a.items() if v is not None and v is not False}
    if isinstance(a, (list, tuple)):
        return [same(x) for x in a]
    return int(a) if isinstance(a, float) and a == int(a) else a


def difference(a, b, at=""):
    if isinstance(a, dict) and isinstance(b, dict):
        for k in sorted(set(a) | set(b)):
            d = difference(a.get(k), b.get(k), f"{at}.{k}")
            if d:
                return d
        return None
    if isinstance(a, list) and isinstance(b, list):
        for i in range(max(len(a), len(b))):
            d = difference(a[i] if i < len(a) else None, b[i] if i < len(b) else None, f"{at}.{i}")
            if d:
                return d
        return None
    return None if a == b else f"{at}: page {a!r}, command line {b!r}"


def look(x, path):
    for k in path.split("."):
        x = x[int(k)] if isinstance(x, list) else x.get(k)
    return x


cases, checks, bad = [], 0, 0
for part in re.split(r"^=====\s*", (ROOT / "tests/cases/parsers.md").read_text(encoding="utf-8"), flags=re.M)[1:]:
    name, _, text = part.partition("\n")
    wants = re.findall(r"^expect: ([\w.]+) = (.*)$", text, flags=re.M)
    cases.append((name.strip(), re.sub(r"^expect: .*\n?", "", text, flags=re.M), wants))
for f in sorted((ROOT / "examples").glob("*/exams/*.md")) + sorted((ROOT / "examples").glob("*/course.md")):
    cases.append((f.relative_to(ROOT).as_posix(), f.read_text(encoding="utf-8"), []))
js = json.loads(subprocess.run(["node", "-e", NODE, str(ROOT / "app/exam.js")], input=json.dumps([c[1] for c in cases]), capture_output=True, text=True, encoding="utf-8", check=True).stdout)
for (name, text, wants), page in zip(cases, js):
    mine = {"exam": exam.parse(text), "split": exam.split(text), "tokens": exam.tokens(text), "figures": exam.figures(text), "words": exam.words(text), "labels": exam.labels(text)}
    for k in mine:
        checks += 1
        d = difference(same(page[k]), same(mine[k]))
        if d:
            bad += 1
            print(f"BAD  {name}: {k}{d}")
    for path, value in wants:
        checks += 1
        got = same(look(page["exam"], path))
        if got != json.loads(value):
            bad += 1
            print(f"BAD  {name}: {path} is {got!r}, expected {json.loads(value)!r}")
print(f"parsers: {checks} checks, {bad} bad")
sys.exit(1 if bad else 0)
