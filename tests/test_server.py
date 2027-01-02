"""The tool as a program of its own: new, check, serve, read, build; and who may reach the server."""
import http.client
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent), str(HERE / "lib")]
from checks import check, done  # noqa: E402

TMP = Path(tempfile.mkdtemp(prefix="pen-server-"))
ROOT = TMP / "repo"
for d in ("app", "penlib", "examples"):
    shutil.copytree(HERE.parent / d, ROOT / d, ignore=shutil.ignore_patterns("__pycache__", "work"))
shutil.copy(HERE.parent / "pen.py", ROOT)
ENV = {**os.environ, "HOME": str(TMP), "USERPROFILE": str(TMP), "PYTHONUTF8": "1"}
for v in [k for k in ENV if k.endswith("_API_KEY") or k.lower().endswith("_proxy")]:
    ENV.pop(v)


def pen(*a, code=0):
    r = subprocess.run([sys.executable, "pen.py", *a], cwd=ROOT, env=ENV, capture_output=True, text=True, encoding="utf-8", stdin=subprocess.DEVNULL, timeout=60)
    check("code of " + " ".join(a), r.returncode, code)
    return r.stdout + r.stderr


def free():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


# ---------- a new course ----------
check("no course yet", "There is no course yet" in pen("serve", code=1))
check("new", "Made " in pen("new", "Zell-Biologie Übung", "--course", "Zellbiologie", "--language", "German"))
folder = ROOT / "courses" / "zell-biologie-ubung"
check("its folder", sorted(p.name for p in folder.iterdir()), ["course.md", "exams", "figures"])
check("not twice", "is there already" in pen("new", "zell-biologie-übung", code=1))
out = pen("check", code=1)
check("an unfinished course", ("There is still a TODO" in out, "There is no exam yet" in out), (True, True))
(folder / "course.md").write_text("---\ncourse: Zellbiologie\nsubject: Biologie\nlanguage: Deutsch\n---\n\n- Nur deutsche Fachwörter.\n", encoding="utf-8")
png = b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR" + (900).to_bytes(4, "big") + (300).to_bytes(4, "big") + b"\x08\x02\0\0\0" + b"0" * 50
(folder / "figures" / "zelle.png").write_bytes(png)
(folder / "figures" / "klein.png").write_bytes(png[:16] + (200).to_bytes(4, "big") + png[20:])
(folder / "figures" / "nie.png").write_bytes(png)
(folder / "figures" / "bild.svg").write_text('<svg viewBox="0 0 9 9"><script/><image href="x.png"/></svg>', encoding="utf-8")
(folder / "figures" / "text.png").write_text("no picture", encoding="utf-8")
EXAM = """---
title: Klausur 1
minutes: 60
---

## Aufgabe 1: Die Zelle (6 Punkte)

![Eine Zelle](figures/zelle.png "eine Zelle mit Kern"){width=60%}

### 1.1 (2 Punkte)

Wie heißt der Kern?

A. Nukleus
B. Vakuole

#### Antwort: A

#### Lösung

Der Kern heißt Nukleus.

### 1.2 (4 Punkte)

Erkläre $\\frac{1}{2}$.

#### Lösung

Die Hälfte.
"""
(folder / "exams" / "klausur-1.md").write_text(EXAM, encoding="utf-8")
out = pen("check")
check("a good course", ("0 errors" in out, "klausur-1.md: 1 question, 6 points, 60 minutes. Parts: 1 choice, 1 open. 1 figure." in out, "nie.png:1: warning: No exam uses this figure." in out), (True, True, True))
(folder / "exams" / "klausur-10.md").write_text(EXAM.replace("Klausur 1", "Klausur 10") + "\n## Aufgabe 2 (1 Punkt)\n\n![a](figures/Zelle.png \"x\") ![b](figures/klein.png) ![c](https://x.org/a.png) ![d](figures/bild.svg \"x\") ![e](figures/text.png \"x\") ![f](../course.md) $\\foo{1$\n\n```svg\n<svg><g></svg>\n```\n\n#### Lösung\n\nx\n", encoding="utf-8")
(folder / "exams" / "klausur-2.md").write_text(EXAM.replace("Klausur 1", "Klausur 2"), encoding="utf-8")
out = pen("check", code=1)
for name, what in [("a capital letter", "Zelle.png"), ("a small picture", "klein.png has only 200 pixels for 200 points"), ("no description", "klein.png has no description"), ("a web address", "loads no pictures from the web"), ("a script", "a script does not run in a picture"), ("another file", "needs another file"),
                   ("no picture", "text.png is not a picture"), ("not a picture at all", "It must be a file of the kind"), ("a broken drawing", "not valid XML"), ("a broken formula", "the braces { } do not match in the formula"), ("an unknown command", "\\foo is not known")]:
    check("check finds " + name, what in out)
(folder / "exams" / "klausur-10.md").write_text(EXAM.replace("Klausur 1", "Klausur 10"), encoding="utf-8")

# ---------- the server ----------
port = free()
srv = subprocess.Popen([sys.executable, "pen.py", "serve", "--port", str(port)], cwd=ROOT, env=ENV, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8")
said = []
threading.Thread(target=lambda: [said.append(r) for r in srv.stdout], daemon=True).start()
for _ in range(100):
    if any("Ctrl+C" in r for r in said):
        break
    time.sleep(0.1)
check("it says where", f"http://127.0.0.1:{port}/zell-biologie-ubung/" in "".join(said) and "No AI is connected" in "".join(said))
B = "/zell-biologie-ubung/"


def ask(how, path, body=None, host="127.0.0.1", **head):
    c = http.client.HTTPConnection(host, port, timeout=10)
    c.putrequest(how, path, skip_host="Host" in head)
    data = body if isinstance(body, bytes) or body is None else json.dumps(body).encode()
    for k, v in {**({"Content-Length": str(len(data))} if data is not None else {}), **{k.replace("_", "-"): v for k, v in head.items()}}.items():
        c.putheader(k, v)
    c.endheaders(data)
    r = c.getresponse()
    b = r.read()
    c.close()
    return r.status, b, r.headers


status, b, h = ask("GET", "/")
check("one course: straight to it", (status, h["Location"]), (302, B))
status, b, h = ask("GET", B)
check("the page", (status, b'<meta name="pen-host" content="server">' in b, "script-src 'self' https://cdnjs" in h["Content-Security-Policy"], h["X-Content-Type-Options"]), (200, True, True, "nosniff"))
check("its programs", [ask("GET", B + f)[0] for f in ("app.js", "exam.js", "index.html", "nothing.js", "../pen.py")], [200, 200, 200, 404, 404])
x = json.loads(ask("GET", B + "api/course")[1])
check("the course", (x["course"]["meta"]["course"], x["course"]["notes"], [e["id"] for e in x["exams"]], x["ai"]), ("Zellbiologie", "- Nur deutsche Fachwörter.", ["klausur-1", "klausur-2", "klausur-10"], {"on": False}))
check("an exam", ask("GET", B + "api/exam/klausur-1")[1].decode("utf-8"), EXAM)
check("a figure", (ask("GET", B + "files/figures/zelle.png")[1] == png, ask("GET", B + "files/figures/zelle.png")[2]["Content-Type"]), (True, "image/png"))
for p in ("files/course.md", "files/../course.md", "files/figures/../../../pen.py", "files/%2e%2e/%2e%2e/%2e%2e/examples/sampler/figures/chloroplast.svg", "files/C:/Windows/x.png", "api/exam/nothing", "api/exam/..%2fcourse", "api/nothing", "api/doc/../course", "api/doc/a/b/c", "api/doc/A", "x"):
    check("not given away: " + p, ask("GET", B + p)[0], 404)
check("another name for this computer", [ask("GET", B, Host=n)[0] for n in (f"localhost:{port}", f"evil.example:{port}", "127.0.0.1")], [200, 403, 403])
doc = {"v": 1, "text": "é", "u": {}}
check("another web page cannot write", [ask("PUT", B + "api/doc/klausur-1", doc, Origin=o)[0] for o in ("https://evil.example", "null", f"http://127.0.0.1:{port + 1}")], [403, 403, 403])
check("and has written nothing", (folder / "work").exists(), False)


def listen(me, got):
    c = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
    c.request("GET", B + "api/live?me=" + me)
    r = c.getresponse()
    ready.append(me)
    try:
        while True:
            row = r.readline()
            if not row:
                return
            if row.startswith(b"data:"):
                got.append(json.loads(row[5:]))
    except OSError:
        pass


ready, one, two = [], [], []
for me, got in (("one", one), ("two", two)):
    threading.Thread(target=listen, args=(me, got), daemon=True).start()
while len(ready) < 2:
    time.sleep(0.05)
time.sleep(0.3)
check("save", ask("PUT", B + "api/doc/klausur-1", doc, Origin=f"http://127.0.0.1:{port}", X_Pen="one")[0], 200)
check("save a sheet", ask("PUT", B + "api/doc/klausur-1/ink/1.2-1", {"v": 1, "s": []})[0], 200)
check("read it", json.loads(ask("GET", B + "api/doc/klausur-1")[1]), {"data": doc})
check("nothing there yet", json.loads(ask("GET", B + "api/doc/klausur-2")[1]), {"data": None})
check("the files", sorted(str(p.relative_to(folder / "work")).replace("\\", "/") for p in (folder / "work").rglob("*") if p.is_file()), ["klausur-1.json", "klausur-1/ink/1.2-1.json"])
time.sleep(0.3)
check("the other device hears of it, the writer does not", ([x["p"] for x in one], [x["p"] for x in two]), (["klausur-1/ink/1.2-1"], ["klausur-1", "klausur-1/ink/1.2-1"]))
check("bad data", [ask("PUT", B + "api/doc/klausur-1", b"{no")[0], ask("PUT", B + "api/doc/klausur-1", b"x", Content_Length="99999999")[0]], [400, 413])
jpg = b"\xff\xd8\xff" + b"1" * 20
check("pictures", [ask("PUT", B + f"api/picture/klausur-1/question-1-page-{i}.jpg", jpg)[0] for i in (1, 2, 3)] + [ask("PUT", B + "api/picture/klausur-1/question-1-page-4.jpg", b"GIF89a")[0], ask("PUT", B + "api/picture/klausur-1/question-1.exe", jpg)[0]], [200, 200, 200, 400, 404])
ask("PUT", B + "api/picture/klausur-1/question-1?of=2", b"")
check("fewer pages now", sorted(p.name for p in (folder / "work/klausur-1/pictures").iterdir()), ["question-1-page-1.jpg", "question-1-page-2.jpg"])
status, b, _ = ask("POST", B + "api/ask", {"prompt": "x"})
check("no AI", (status, json.loads(b)["error"]["code"]), (200, "other"))
check("started twice", "It is running already" in pen("serve", "--port", str(port)))

# ---------- many at the same time ----------
fails = []


def many(i):
    for j in range(15):
        if ask("PUT", B + "api/doc/klausur-2", {"i": i, "j": j, "x": "y" * 20000})[0] != 200 or len(json.loads(ask("GET", B + "api/doc/klausur-2")[1])["data"]["x"]) != 20000:
            fails.append((i, j))


threads = [threading.Thread(target=many, args=(i,)) for i in range(6)]
[t.start() for t in threads]
[t.join() for t in threads]
check("a file is never half there", fails, [])
check("no rests", [p.name for p in (folder / "work").rglob("*.part")], [])

# ---------- reading the work ----------
saved = {"v": 1, "last": int(time.time() * 1000), "at": "1", "secs": {"1": 130}, "u": {"1": {"t": 5, "n": 1, "sig": "", "parts": {"1.1": {"s": "done", "p": 2, "say": "Richtig in Zeile [[1]].", "hint": ""}, "1.2": {"s": "wait", "p": 0, "say": "", "hint": ""}}, "lines": [{"k": "a", "n": 1, "p": "1.1", "ok": 1, "text": "Nukleus"}, {"k": "b", "n": 2, "p": "1.2", "ok": 0, "text": "$\\frac12$", "h": 1}]}},
         "shown": {"1.2": {"sol": 5}}, "asks": {"1": [{"t": 5, "u": "1", "q": "warum?", "a": "Darum.\nSo."}]}}
ask("PUT", B + "api/doc/klausur-1", saved)
ask("PUT", B + "api/doc/klausur-1/ink/1.2-1", {"v": 1, "s": ["abc|b2|" + "AAA" * 2 + "f"]})
out = pen("read")
check("the summary", ("klausur-1: Klausur 1. Last worked on" in out, "2 points for the parts with feedback, which have 2 of the 6 points" in out, "klausur-10: Klausur 10. Not started." in out), (True, True, True))
out = pen("read", "zell-biologie-ubung", "klausur-1")
for t in ("QUESTION 1: Die Zelle (6 points), about 2 min", "question-1-page-1.jpg", "1.1: complete, 2 of 2 points", "line 1, right, read as: Nukleus", "feedback: Richtig in Zeile 1.", "1.2: started, no feedback shown yet, has opened the solution", "line 2, WRONG", "Asked by hand", "answer: Darum. / So."):
    check("the report has: " + t, t in out)

# what the AI has read wrong, and what the student has said about it
saved["u"]["1"]["lines"] = [{"k": "a", "n": 1, "p": "1.1", "ok": 1, "text": "Nukleus", "no": ["Nukleon", "$N_u$"], "is": "Nukleus"}, {"k": "b", "n": 2, "p": "1.2", "ok": -2, "text": "xy", "no": ["xy"]}]
saved["asks"]["1"][0]["no"] = ["wann?"]
ask("PUT", B + "api/doc/klausur-1", saved)
ask("PUT", B + "api/doc/klausur-1/log/1", {"v": 1, "u": "1", "c": [{"t": 1, "by": "hand", "told": ["1.1"], "parts": {"1.1": {"s": "working", "p": 0}}}, {"t": 2, "by": "wrong", "n": 1, "p": "1.1", "text": "Nukleon", "is": "Nukleus"}, {"t": 3, "by": "again", "told": ["1.1"], "parts": {"1.1": {"s": "done", "p": 2}}}, {"t": 4, "by": "ask", "q": "warum?"}, {"t": 5, "by": "wrong", "q": "wann?"}, {"t": 6, "by": "clear"}, {"t": 7, "by": "back"}]})
out = pen("read", "zell-biologie-ubung", "klausur-1", "--history")
for t in ("line 1, right, read as: Nukleus | the student: this does not say Nukleon and not $N_u$, but: Nukleus\n", "line 2, unclear, read as: xy | the student: this does not say xy\n", "warum? | the student: this does not say wann?\n", ", line 1 as: Nukleon | the student: Nukleus\n", ", a question by hand as: wann?\n", "(after READ WRONG): 1.1 complete 2\n"):
    check("about wrong readings, the report has: " + t.strip(), t in out)
check("the history", [x.split()[0] for x in out.split("Asked by hand")[1].splitlines()[2:] if x.strip()][:6], ["Check", "READ", "Check", "READ", "Cleared", "Brought"])
check("a sheet as a picture", "1 strokes" in pen("ink", str(folder / "work/klausur-1/ink/1.2-1.json"), "--out", str(TMP / "ink.png")) and (TMP / "ink.png").read_bytes()[:4] == b"\x89PNG")

# ---------- one file ----------
out = pen("build", "--out", str(TMP / "one.html"))
text = (TMP / "one.html").read_text(encoding="utf-8")
inside = json.loads(text.split('id="course">', 1)[1].split("</script>", 1)[0])
check("one file", ("3 exams and 1 figure" in out, inside["files"]["figures/zelle.png"][:22], len(inside["exams"]), 'src="app.js"' in text, "<title>Zellbiologie – practice by pen</title>" in text, text.count("<script")), (True, "data:image/png;base64,", 3, False, True, 9))
srv.terminate()
srv.wait(10)

# ---------- for other devices ----------
lan = next((a[4][0] for a in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET) if not a[4][0].startswith("127.")), None)
if lan:
    port = free()
    srv = subprocess.Popen([sys.executable, "pen.py", "serve", "zell-biologie-ubung", "--lan", "--port", str(port)], cwd=ROOT, env=ENV, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8")
    link = ""
    while not link:
        row = srv.stdout.readline()
        link = row.split("?key=")[1].strip() if "?key=" in row else ""
    names = [lan] if ask("GET", "/ping")[0] == 200 else []
    try:
        socket.create_connection((lan, port), 3).close()
        reach = True
    except OSError:
        reach = False
    if reach and names:
        check("another device needs the link", [ask("GET", B, host=lan)[0], ask("GET", B + "?key=wrong", host=lan)[0], ask("PUT", B + "api/doc/klausur-1", doc, host=lan)[0]], [401, 401, 401])
        status, _, h = ask("GET", B + "?key=" + link, host=lan)
        check("with the link it gets a cookie", (status, h["Location"], "HttpOnly" in h["Set-Cookie"]), (302, B, True))
        cookie = h["Set-Cookie"].split(";")[0]
        check("and then it may", [ask("GET", B + "api/course", host=lan, Cookie=cookie)[0], ask("GET", B + "api/course", host=lan, Cookie="a=b; " + cookie)[0]], [200, 200])
        check("this computer needs none", ask("GET", B)[0], 200)
    srv.terminate()
    srv.wait(10)
# ---------- one address only, as for a private network ----------
try:
    socket.create_server(("127.0.0.2", 0)).close()
except OSError:
    pass                                                  # not every system has this second address
else:
    port = free()
    srv = subprocess.Popen([sys.executable, "pen.py", "serve", "zell-biologie-ubung", "--host", "127.0.0.2", "--port", str(port)], cwd=ROOT, env=ENV, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8")
    row = ""
    while "?key=" not in row:
        row = srv.stdout.readline()
    link = row.split("?key=")[1].strip()
    check("it needs the link there too", [ask("GET", B, host="127.0.0.2")[0], ask("GET", B + "?key=" + link, host="127.0.0.2")[0]], [401, 302])
    try:
        socket.create_connection(("127.0.0.1", port), 2).close()
        other = True
    except OSError:
        other = False
    check("and listens on this address only", other, False)
    srv.terminate()
    srv.wait(10)
shutil.rmtree(TMP, ignore_errors=True)
done("server")
