"""Reads an exam file (Markdown, see docs/exam-format.md). app/exam.js does the same for the page; tests/test_parsers.py compares both."""
import re

HEAD = re.compile(r"^(#{1,6})\s+(.+?)\s*#*\s*$")
FENCE = re.compile(r"^\s{0,3}(`{3,}|~{3,})(.*)$")
QUESTION = re.compile(r"^(?:question|problem|exercise|task|aufgabe|frage|übung|exercice|problème|pregunta|ejercicio|problema|domanda|esercizio|questão|pergunta|exercício|vraag|opgave|oefening|问题|題目|题目|問題|问|题|問|題|문제)"
                      r"\s*(?:(?:no|nr)\.?\s*|[#№]\s*)?([0-9]+)(?![^\W_]|[.,][0-9])\s*[.:)、：]?\s*(.*)$", re.I)
NUMBERED = re.compile(r"^(?:第\s*([0-9]+)\s*[题題问問]|(?!(?:part|section|chapter|unit|teil|abschnitt|kapitel|partie|parte|sección|seção|sezione|deel|page|figure|table)\b)"
                      r"(?:[^\W\d_](?:[^\W\d_]|\.)*\s+)?([0-9]+)(?![^\W_]|[.,][0-9]))\s*[.:)、：]?\s*(.*)$", re.I)      # "3. Cells (10 points)": a question, too, if there are points
PART = re.compile(r"^(?:part\s+)?(?:([0-9]+)\.([0-9]+)(?![0-9.])[.:)]?|([0-9]+)?\s*\(([a-z])\)|([0-9]+)?([a-z])[.:)](?=\s|$)|([0-9]+)?([a-z])(?=\s*(?:$|[(\[])))\s*(.*)$")
# The names are English; the most usual words of other languages are understood, too, so that no solution is printed by mistake.
FIELDS = [("answer", "answer|antwort|réponse|respuesta|risposta|resposta|antwoord|答案|정답"), ("solution", "solution|lösung|solución|soluzione|solução|oplossing|uitwerking|解答|解析|풀이"),
          ("marking", "marking|bewertung|barème|评分标准|評分標準|採点基準|채점 기준"), ("hint", "hint|hinweis|tipp|indice|pista|suggerimento|dica|提示|ヒント|힌트"), ("space", "space"), ("paper", "paper"), ("check", "check")]
FIELD = re.compile(r"^(" + "|".join(w for _, w in FIELDS) + r")(?:s|\s+scheme|\s+notes?)?\s*(?:[:：]\s*(.*))?$", re.I)
BOLD = re.compile(r"^\*\*(" + "|".join(w for _, w in FIELDS[:3]) + r")s?\s*[:：]?\s*\*\*\s*[:：]?\s*(.*)$", re.I)
POINTS = [re.compile(r"\s*[(\[（]\s*([0-9]+(?:[.,][0-9]+)?)\s*(?:points?|pts?\.?|marks?|p\.?|punkte?|pkt\.?|puntos?|punt[io]|pontos?|punten|балл[а-я]*|分|點|点|점)?\s*[)\]）]\s*$", re.I),
          re.compile(r"\s*[-–—:,]?\s*([0-9]+(?:[.,][0-9]+)?)\s*(?:points?|pts?\.?|marks?|punkte?|puntos?|punt[io]|pontos?|punten|分|點|点|점)\s*$", re.I)]
OPTION = re.compile(r"^\s{0,3}(?:[-*+]\s+)?(?:\*\*)?\(?([A-Z])[.)](?:\*\*)?(?:\s+(\S.*)|\s*)$")
LOOSE = re.compile(r"^\s{0,3}(?:\*\*)?(?:\(?[a-h]\)|[0-9]{1,2}\.[0-9]{1,2}[.)]?)(?:\*\*)?\s+\S")
FIGURE = re.compile(r'!\[((?:[^\]\\]|\\.)*)\]\(\s*<?([^\s)>]+)>?(?:\s+"([^"]*)")?\s*\)(?:\{[^}]*\})?')
LONG = ["answer", "solution", "hint", "marking"]
PAPER = {"blank": "blank", "plain": "blank", "lines": "lines", "lined": "lines", "ruled": "lines", "grid": "grid", "squared": "grid", "squares": "grid", "dots": "dots", "dotted": "dots", "staff": "staff", "music": "staff"}
LINE, SIZE, TALLEST = 24, {"none": 0, "small": 72, "medium": 168, "large": 336}, 2400


def field_of(word):
    return next(k for k, words in FIELDS if word.lower() in words.split("|"))


def num(x):
    return str(int(x)) if x == int(x) else str(x)


def js_round(x):
    return int(x + 0.5)


def points(text):
    """'Cells (5 points)' -> ('Cells', 5)"""
    for r in POINTS:
        m = r.search(text)
        if m:
            return text[:m.start()].strip(), float(m[1].replace(",", "."))
    return text.strip(), None


def space(text):
    """'12 lines, grid' -> {'h': 288, 'paper': 'grid', 'odd': []}"""
    s, out = str(text).lower(), {"h": None, "paper": None, "odd": []}

    def take(pattern):
        nonlocal s
        m = re.search(pattern, s)
        if m:
            s = s.replace(m[0], " ", 1)
        return m
    m = take(r"([0-9]+(?:[.,][0-9]+)?)\s*(lines?|cm|mm|pages?)(?![A-Za-z0-9_])")
    if m:
        out["h"] = float(m[1].replace(",", ".")) * {"l": LINE, "c": 28.35, "m": 2.835, "p": 672}[m[2][0]]
    elif take(r"\bhalf\s+(?:a\s+)?page\b"):
        out["h"] = 336
    elif take(r"\b(?:(?:full|whole|one|a)\s+)?page\b"):
        out["h"] = 672
    else:
        m = take(r"\b(none|small|medium|large)\b")
        if m:
            out["h"] = SIZE[m[1]]
    for w in re.findall(r"[a-z]+", s):
        if w in PAPER:
            out["paper"] = PAPER[w]
        elif w not in ("and", "of", "with", "paper"):
            out["odd"].append(w)
    if out["h"] is not None:
        out["h"] = js_round(min(TALLEST, out["h"]))
    return out


def letters(answer):
    """'B', 'A, C', 'B. Ribosome' -> the letters"""
    m = re.match(r"^([A-Z](?:\s*(?:,|;|&|\+|/|and)\s*[A-Z])*)(?=[\s.:)]|$)", re.sub(r"[*$(]", " ", str(answer)).strip())
    return re.findall(r"[A-Z]", m[1]) if m else None


def version(s):
    """"b" and "B" are the same version; "" if the file has no such line"""
    s = str(s or "").strip()
    return s.upper() if len(s) == 1 else s


def clean(rows):
    return "" if rows is None else re.sub(r"^(?:[ \t]*\n)+|\s+$", "", "\n".join(rows))


def parse(source, course=None):
    rows = re.sub(r"\r\n?", "\n", str(source).lstrip("\ufeff")).split("\n")
    problems, meta, intro = [], {}, []
    X = {"title": "", "meta": meta, "intro": "", "questions": [], "problems": problems}

    def error(line, text):
        problems.append({"line": line, "level": "error", "text": text})

    def warn(line, text):
        problems.append({"line": line, "level": "warning", "text": text})
    i = 0
    while i < len(rows) and not rows[i].strip():
        i += 1
    if i < len(rows) and re.match(r"^---\s*$", rows[i]):          # the block at the top: "key: value"
        i += 1
        start = i
        while i < len(rows) and not re.match(r"^(---|\.\.\.)\s*$", rows[i]):
            m = re.match(r"^\s*([A-Za-z][A-Za-z0-9_ -]*?)\s*:\s*(.*?)\s*$", rows[i])
            if m:
                meta[m[1].lower()] = re.sub(r"^([\"'])(.*)\1$", r"\2", m[2])
            elif rows[i].strip() and not re.match(r"^\s*#", rows[i]):
                warn(i + 1, f'This line is not of the form "key: value": {rows[i].strip()}')
            i += 1
        if i >= len(rows):
            error(start, "The block at the top begins with --- but does not end with ---.")
            i = start
        else:
            i += 1
    X["title"] = meta.get("title") or ""
    X["version"] = version(meta.get("version"))

    q = p = fence = None
    body, level, before = intro, 0, []

    def new_part(pid, label, title, pts, line):
        nonlocal p, body
        p = {"id": pid, "label": label, "title": title, "points": pts, "line": line, "text": [], "answer": None, "solution": None, "hint": None, "marking": None, "space": None, "paper": None, "heads": []}
        q["parts"].append(p)
        body = p["text"]
        return p

    def own(line):                                    # a question without parts is one part
        x = new_part(q["n"], "", "", q["points"], line)
        x["text"], q["stem"], q["whole"] = q["stem"], [], True
        return x
    while i < len(rows):
        row, line = rows[i], i + 1
        i += 1
        f = FENCE.match(row)
        if f:
            if not fence:
                fence = f[1]
            elif f[1][0] == fence[0] and len(f[1]) >= len(fence) and not f[2].strip():
                fence = None
            body.append(row)
            continue
        h = None if fence else HEAD.match(row)
        if not h:
            b = None if fence or not q else BOLD.match(row)       # "**Answer:** B" instead of a heading, if this field is not there yet
            k = field_of(b[1]) if b else ""
            if b and not (p and p[k] is not None):
                x = p or own(line)
                body = x[k] = [b[2]] if b[2] else []
            else:
                body.append(row)
            continue
        text = re.sub(r"^\*\*(.*)\*\*$", r"\1", h[2]).strip()
        m = QUESTION.match(text)
        n, name = (m[1], m[2]) if m else (None, None)
        if not m and len(h[1]) == (level or 2):
            m = NUMBERED.match(text)
            if m:
                n, name = m[1] or m[2], m[3]
                m = m if points(name)[1] is not None else None
        if m:
            title, pts = points(name)
            q = {"n": str(int(n)), "title": re.sub(r"^[-–—:.\s]+", "", title), "points": pts, "line": line, "before": before, "stem": [], "parts": [], "space": None, "paper": None, "separate": None, "whole": False}
            if not level:
                level = len(h[1])
            X["questions"].append(q)
            p, before, body = None, [], q["stem"]
            continue
        m = FIELD.match(text) if q else None
        if m:
            k, value = field_of(m[1]), (m[2] or "").strip()
            if k in LONG:
                x = p or own(line)
                if x[k] is not None:
                    warn(line, f'{x["id"]} has the field "{m[1]}" twice.')
                body = x[k] = [value] if value else []
            else:
                x, name = p or q, p["id"] if p else "Question " + q["n"]
                if not value:
                    warn(line, 'Write the value behind the colon, for example "Space: 8 lines".')
                elif k == "check":
                    if re.search(r"together|whole", value, re.I):
                        q["separate"] = False
                    elif re.search(r"part|separate|each", value, re.I):
                        q["separate"] = True
                    else:
                        warn(line, f'Question {q["n"]}: "Check" can be "parts" or "together", not "{value}".')
                else:
                    s = space(value)
                    if s["odd"]:
                        warn(line, f'{name}: "{value}" is not understood completely ({", ".join(s["odd"])}).')
                    if s["h"] is not None:
                        x["space"] = s["h"]
                    if s["paper"]:
                        x["paper"] = s["paper"]
                body = p["text"] if p else q["stem"]
            continue
        m = PART.match(text) if q else None
        if m:
            number, letter = m[1] or m[3] or m[5] or m[7], m[4] or m[6] or m[8]
            title, pts = points(m[9])
            pid = f"{int(m[1])}.{int(m[2])}" if m[2] else q["n"] + letter
            if number and str(int(number)) != q["n"]:
                error(line, f'The part "{text}" stands under question {q["n"]}.')
            if q["whole"]:
                error(line, f'Question {q["n"]}: the part {pid} comes after an answer or a solution of the whole question.')
                q["whole"] = False
            new_part(pid, pid if m[2] else f"({letter})", re.sub(r"^[-–—:.\s]+", "", title), pts, line)
            continue
        if not q and not X["title"] and len(h[1]) == 1:
            X["title"] = text
            continue
        if not q and len(h[1]) == 1 and text == X["title"]:       # the title stands in the block at the top, too
            continue
        if q and len(h[1]) <= level:                              # a new section: it is printed above the next question
            before = [row]
            body, p = before, None
            continue
        if q and points(text)[1] is not None:
            error(line, f'The heading "{text}" is not understood. A question is "## Question 2 (10 points)", a part "### 2.1 (5 points)" or "### (a) (5 points)".')
        if p:
            p["heads"].append(text)
        body.append(row)
    if fence:
        error(len(rows), "A code block or figure (```) does not end.")

    # ---------- put it in order, and look for mistakes ----------
    X["intro"] = clean(intro)
    if not X["title"]:
        X["title"] = "Practice exam"
        warn(1, "The exam has no title.")
    if not X["questions"]:
        error(1, 'There is no question. A question begins with a heading such as "## Question 1 (20 points)".')
    if clean(before):
        warn(len(rows), 'Nothing follows after the heading "' + re.sub(r"^#+\s*", "", before[0]) + '".')
    X["paper"] = space(meta.get("paper") or (course or {}).get("paper") or "")["paper"] or "blank"
    seen = set()
    for k, q in enumerate(X["questions"]):
        n = q["n"]
        if not q["parts"]:
            q["parts"].append({"id": n, "label": "", "title": "", "points": q["points"], "line": q["line"], "text": q["stem"], "answer": None, "solution": None, "hint": None, "marking": None, "space": None, "paper": None, "heads": []})
            q["stem"], q["whole"] = [], True
        q["before"], q["stem"] = clean(q["before"]), clean(q["stem"])
        if n != str(k + 1):
            error(q["line"], f"Question {n} should be question {k + 1}: the questions are numbered 1, 2, 3 ...")
        total = 0
        for p in q["parts"]:
            for f in ["text"] + LONG:
                p[f] = clean(p[f])
            if p["id"] in seen:
                error(p["line"], f'The number {p["id"]} is there twice.')
            seen.add(p["id"])
            p.update(kind_of(p["text"]))
            if p["points"] is None:
                error(p["line"], f'Question {n} has no points: write "## Question {n} (10 points)".' if q["whole"] else f'{p["id"]} has no points: write them behind the number, "### {p["id"]} (5 points)".')
            else:
                total += p["points"]
                if p["points"] <= 0 or p["points"] * 2 % 1:
                    error(p["line"], f'{p["id"]}: {num(p["points"])} points are not possible. Use steps of 0.5.')
            if not p["text"] and not q["stem"] and not p["title"]:
                error(p["line"], f'{p["id"]} has no text.')
            first, keys = p["answer"].split("\n")[0], letters(p["answer"]) if p["options"] else None
            if p["kind"] == "choice":
                if not p["answer"]:
                    error(p["line"], f'{p["id"]} has no answer: write "#### Answer: B" below the options.')
                elif not keys:
                    error(p["line"], f'{p["id"]}: the answer of a choice question is a letter, not "{first}".')
                else:
                    for c in keys:
                        if not any(o["key"] == c for o in p["options"]):
                            error(p["line"], f'{p["id"]}: the answer is {c}, but there is no option {c}.')
            elif p["kind"] == "blank" and p["answer"]:
                count = len([x for x in re.split(r";|\n", p["answer"]) if x.strip()])
                if count > 1 and count != p["blanks"]:
                    warn(p["line"], f'{p["id"]} has {p["blanks"]} blank{"s" if p["blanks"] > 1 else ""} but {count} answers.')
            p["keys"] = (keys or []) if p["kind"] == "choice" else []
            heads = p.pop("heads")
            if not p["solution"]:
                head = f' The heading "{heads[-1]}" is printed as text.' if heads else ""
                if p["kind"] != "open" and p["answer"]:
                    warn(p["line"], f'{p["id"]} has an answer but no reason: add it below "#### Solution".{head}')
                else:
                    error(p["line"], f'{p["id"]} has no solution: write it below "#### Solution".{head}')
            if q["whole"] and len([r for r in p["text"].split("\n") if LOOSE.match(r)]) > 1:
                warn(p["line"], f'Question {n} has lines that look like parts. A part is a heading, "### {n}.1 (5 points)", and an option of a choice begins with a capital letter, "A. ...".')
            p["paper"] = p["paper"] or q["paper"] or X["paper"]
            h = p["space"] if p["space"] is not None else q["space"]
            if h is None:
                h = {"choice": 0, "blank": 28}.get(p["kind"])
            if h is None:
                h = -(-min(480, max(110, 70 + 13 * (p["points"] or 0))) // LINE) * LINE
            p["space"] = int(h)
            for f in ["text"] + LONG:
                for t in odd(p[f]):
                    warn(p["line"], f'{p["id"]}, {f}: {t}')
        for t in odd(q["stem"]) + odd(q["before"]):
            warn(q["line"], f"Question {n}: {t}")
        if q["points"] is None:
            q["points"] = total
        elif not q["whole"] and abs(total - q["points"]) > 1e-9:
            error(q["line"], f'Question {n} has {num(q["points"])} points, but its parts have {num(total)} together.')
        quick = all(p["kind"] != "open" for p in q["parts"])
        if q["separate"] is None:
            q["separate"] = len(q["parts"]) > 1 and (quick or len(q["parts"]) > 4)
    X["points"] = sum(q["points"] or 0 for q in X["questions"])
    problems.sort(key=lambda x: x["line"])
    return X


def kind_of(text):
    """The options of a choice question, or the number of blanks."""
    rows, options, fence, start, end = text.split("\n"), [], False, -1, -1
    for i, row in enumerate(rows):
        if FENCE.match(row):
            fence = not fence
            if start >= 0 and options:
                options[-1]["text"].append(row)
            continue
        m = None if fence else OPTION.match(row)
        if m and m[1] == chr(65 + len(options)) and (start < 0 or end < 0):
            if start < 0:
                start = i
            options.append({"key": m[1], "text": [m[2]] if m[2] else []})
            continue
        if start < 0 or end >= 0:
            continue
        if fence or (row.strip() and (re.match(r"^\s{2,}", row) or rows[i - 1].strip() or not any(x.strip() for x in options[-1]["text"]))):
            options[-1]["text"].append(re.sub(r"^\s{2,4}", "", row))
        elif row.strip():
            end = i
        else:
            options[-1]["text"].append("")
    real = len(options) > 1
    if end < 0:
        end = len(rows)
    lead = "\n".join(rows[:start]).strip() if real else text
    tail = "\n".join(rows[end:]).strip() if real else ""
    listed = [{"key": o["key"], "text": "\n".join(o["text"]).strip()} for o in options] if real else []
    blanks = sum(len(re.findall(r"_{3,}", t["s"])) for t in tokens(text) if t["t"] == "text")
    return {"kind": "choice" if real and not tail else "blank" if not real and blanks else "open", "options": listed, "lead": lead, "tail": tail, "blanks": blanks}


def odd(text):
    """A formula that begins and does not end, a figure that is not one."""
    out = []
    for t in tokens(text):
        if t["t"] != "text":
            continue
        s = t["s"]

        def cut(i):
            return re.sub(r"\s+", " ", s[i:i + 40]).strip()
        for m in re.finditer(r"(?<!\\)\$\$|\\\[|\\\(", s):
            out.append(f"a formula begins with {m[0]} and does not end: {cut(m.start())}")
        good = {m.start() for m in FIGURE.finditer(s)}
        for m in re.finditer(r"!\[", s):
            if m.start() not in good:
                out.append(f'this figure is not written as ![caption](figures/name.png "what it shows"): {cut(m.start())}')
    return out


def split(text):
    """Several exams in one text: each one begins with its own block '---, title: ...'."""
    rows, out, fence = re.sub(r"\r\n?", "\n", str(text)).split("\n"), [[]], None
    for i, row in enumerate(rows):
        f = FENCE.match(row)
        if f:
            if not fence:
                fence = f[1]
            elif f[1][0] == fence[0] and len(f[1]) >= len(fence) and not f[2].strip():
                fence = None
        if not fence and re.match(r"^---\s*$", row) and i + 1 < len(rows) and re.match(r"^\s*(title|course)\s*:", rows[i + 1], re.I) and any(x.strip() for x in out[-1]):
            out.append([])
        out[-1].append(row)
    return [x for x in ("\n".join(rows) for rows in out) if x.strip()]


def tokens(text):
    """Formulas, code and the text between them."""
    out, s, start, i = [], str(text), 0, 0

    def put(t, end):
        nonlocal start, i
        if i > start:
            out.append({"t": "text", "s": s[start:i]})
        out.append(t)
        start = i = end
    while i < len(s):
        c = s[i]
        if c == "\\":
            close = {"(": "\\)", "[": "\\]"}.get(s[i + 1:i + 2], "")
            end = s.find(close, i + 2) if close else -1
            if end > 0:
                put({"t": "math", "s": s[i + 2:end].strip(), "big": close == "\\]"}, end + 2)
            else:
                i += 2
        elif c == "`":
            run = re.match(r"`+", s[i:])[0]
            if len(run) > 2 and re.search(r"(^|\n)\s*$", s[:i]):
                m = re.compile(r"\n\s*" + run + "`*").search(s, i + 3)
                stop = m.end() if m else len(s)
                put({"t": "code", "s": s[i:stop], "fence": True}, stop)
                continue
            at = s.find(run, i + len(run))
            if at > 0 and not re.search(r"\n\s*\n", s[i:at]):
                put({"t": "code", "s": s[i + len(run):at].strip()}, at + len(run))
            else:
                i += len(run)
        elif c == "$":
            if s[i + 1:i + 2] == "$":
                end = s.find("$$", i + 2)
                if end > i + 2:
                    put({"t": "math", "s": s[i + 2:end].strip(), "big": True}, end + 2)
                else:
                    i += 2
                continue
            end = closing(s, i + 1) if s[i + 1:i + 2].strip() else -1
            if end > 0:
                put({"t": "math", "s": s[i + 1:end], "big": False}, end + 1)
            else:
                i += 1
        else:
            i += 1
    if start < len(s):
        out.append({"t": "text", "s": s[start:]})
    return out


def closing(s, i):
    while i < len(s):
        if s[i] == "\\":
            i += 2
            continue
        if s[i] == "\n" and re.match(r"\n\s*\n", s[i:i + 40]):    # not across paragraphs
            return -1
        if s[i] == "$":                                           # the next $ decides
            return i if s[i - 1].strip() and not re.match(r"[0-9]", s[i + 1:i + 2]) else -1
        i += 1
    return -1


def about_svg(svg):
    return " ".join(x for x in (re.sub(r"\s+", " ", m).strip() for m in re.findall(r"<(?:title|desc)[^>]*>([^<]*)<", str(svg), re.I)) if x)


def caption_of(s):                                      # the words behind ```svg
    return re.sub(r'^"(.*)"$', r"\1", re.sub(r"\{[^}]*\}\s*$", "", s).strip())


def figures(text):
    """[{src, caption, about}]; an SVG in the text itself has no src but s."""
    out = []
    for t in tokens(text):
        if t["t"] == "code" and t.get("fence"):
            m = re.match(r"^\s*`{3,}\s*svg\b[ \t]*([^\n]*)\n([\s\S]*)", t["s"])
            if m:
                out.append({"src": "", "caption": caption_of(m[1]), "about": about_svg(m[2]), "s": re.sub(r"\n\s*`{3,}\s*$", "", m[2])})
        elif t["t"] == "text":
            out += [{"src": m[2], "caption": re.sub(r"\\(.)", r"\1", m[1]), "about": m[3] or ""} for m in FIGURE.finditer(t["s"])]
    return out


def words(text):
    """The same text for an AI that gets no pictures: figures become words."""
    def note(caption, more):
        return "[Figure" + (": " + caption if caption else "") + ((("." if caption else ":") + " What it shows: " + more) if more else "") + "]"
    rows, out, i = str(text).split("\n"), [], 0
    while i < len(rows):
        f = re.match(r"^\s{0,3}(`{3,}|~{3,})\s*svg\b\s*(.*)$", rows[i])
        if f:
            i, inner = i + 1, []
            while i < len(rows) and not rows[i].strip().startswith(f[1]):
                inner.append(rows[i])
                i += 1
            out.append(note(caption_of(f[2]), about_svg("\n".join(inner))))
        else:
            out.append(FIGURE.sub(lambda m: note(m[1], m[3]), rows[i]))
        i += 1
    return "\n".join(out)


def labels(text):
    """'question=Aufgabe, points=Punkte' -> a dictionary"""
    pairs = [[y.strip() for y in x.split("=")] for x in re.split(r"[,;]", str(text or ""))]
    return {k.lower(): v for k, v in (x for x in pairs if len(x) == 2 and x[0] and x[1])}
