#!/usr/bin/env python3
"""Practice by pen: the tool for the agent that sets up a course, and for starting the page.

    python pen.py COMMAND --help      shows what a command can do
    AGENTS.md                         says how to make a course, step by step
"""
import argparse
import getpass
import os
import re
import shutil
import socket
import sys
import time
import webbrowser
from pathlib import Path

if sys.version_info < (3, 9):
    sys.exit("Python 3.9 or newer is needed.")
sys.dont_write_bytecode = True
from penlib import ai as AI  # noqa: E402
from penlib import build, course as C, figure, server, work  # noqa: E402

ROOT = C.ROOT
TEMPLATE = """---
course: {course}
subject: {subject}
level: {level}
language: {language}
conditions: {conditions}
---

TODO Replace this text by notes for the AI that gives the feedback, at most about 4000 characters. They go along with every check, so write only what it cannot know:

- the words and the notation of this course, if they differ from the usual ones
- which methods are expected, and which are not allowed
- how the real exam is marked, for example whether spelling, units or a missing reason cost points
"""


def short(path):
    try:
        return str(Path(path).resolve().relative_to(Path.cwd()))
    except ValueError:
        return str(path)


def new(a):
    folder = C.COURSES / C.slug(a.name)
    if (folder / "course.md").exists():
        raise C.Problem(f"{short(folder)} is there already.")
    for d in ("exams", "figures"):
        (folder / d).mkdir(parents=True, exist_ok=True)
    (folder / "course.md").write_text(TEMPLATE.format(course=a.course or a.name, subject=a.subject or "TODO", level=a.level or "TODO", language=a.language or "English", conditions=a.conditions or "TODO closed book or open book, calculator, minutes"), encoding="utf-8")
    print(f"Made {short(folder)}. Next:\n  1. Fill in {short(folder / 'course.md')}.\n  2. Write the exams as {short(folder / 'exams')}{os.sep}exam-1.md, exam-2.md ... (see docs/exam-format.md), and put the pictures into {short(folder / 'figures')}.\n  3. python pen.py check {folder.name}")


def check(a):
    bad = 0
    for c in [C.find(a.course)] if a.course else C.every() or [C.find()]:
        found, lines = C.check(c)
        if "TODO" in c.about()[1] or any("TODO" in v for v in c.about()[0].values()):
            found.insert(0, (c.dir / "course.md", 1, "error", "There is still a TODO in this file."))
        errors = sum(level == "error" for _, _, level, _ in found)
        bad += errors
        for f, line, level, text in found:
            print(f"{short(f)}:{line}: {level}: {text}")
        print(f"{c.name}: {C.count(errors, 'error')}, {C.count(len(found) - errors, 'warning')}" + ("" if errors else ". The page can show this course."))
        for text in lines:
            print("  " + text)
    return 1 if bad else 0


def cut(a):
    source = Path(a.source)
    if not source.is_file():
        raise C.Problem(f"There is no file {source}.")
    if not a.box and not a.whole:
        out = Path(a.out or C.ROOT / ".pen" / f"{C.slug(source.stem)}-page-{a.page}.png")
        out.parent.mkdir(parents=True, exist_ok=True)
        w, h = figure.show(source, a.page, out, a.dpi or 110)
        print(f"{short(out)}: page {a.page}, {w} x {h}, with a grid. Look at it, then cut out a figure with:\n  python pen.py figure \"{a.source}\" --page {a.page} --box LEFT,TOP,RIGHT,BOTTOM --out courses/NAME/figures/figure.png")
        return
    if not a.out:
        raise C.Problem("Say where the picture goes: --out courses/NAME/figures/figure.png")
    out = Path(a.out)
    (w, h), part = figure.cut(source, a.page, None if a.whole else figure.numbers(a.box), out, a.dpi or 220)
    print(f"{short(out)}: {w} x {h} pixels. Look at it: is everything there, and nothing else? In the exam, in its size on the page:\n  ![caption](figures/{out.name} \"what it shows, with all labels and numbers\"){{width={'page' if a.whole else str(part) + '%'}}}")


# ---------------------------------------------------------------- the AI
def connect(a):
    now = AI.load()
    if not a.way:
        d = AI.describe(now)
        print("Connected now: " + (f"{d['name']} ({d['where']})" if d["on"] else "no AI") + "\n\nWays to connect one:")
        for k, x in AI.SERVICES.items():
            there = x["kind"] == "command" and x.get("command") and shutil.which(x["command"][0]) and "is on this computer" or next((f"{n} is set" for n in x.get("env", []) if os.environ.get(n)), "")
            print(f"  {k:12} {x['about']}{'  <- ' + there if there else ''}")
        print("\npython pen.py connect WAY [--model NAME]     then: python pen.py test-ai\nThe model must be able to read pictures. More: docs/connect-an-ai.md")
        return
    if a.way not in AI.SERVICES:
        raise C.Problem(f'There is no way "{a.way}". There is: ' + ", ".join(AI.SERVICES))
    s = {k: v for k, v in AI.SERVICES[a.way].items() if k != "about"}
    for k in ("model", "url", "name", "key_env", "key_command", "pictures", "parallel", "effort", "timeout"):
        if getattr(a, k) is not None:
            s[k] = getattr(a, k)
    if a.command:
        s["command"] = a.command
    if a.prompt_file:
        s["prompt"] = "file"
    if a.no_auto:
        s["auto"] = False
    if s["kind"] in ("openai", "anthropic") and (not s.get("url") or not s.get("model")):
        raise C.Problem("Give " + " and ".join(k for k in ("--url", "--model") if not s.get(k[2:])) + ". Look up which model of this service can read pictures.")
    if s.get("url") and not re.match(r"https://", s["url"]) and not AI.is_local(s):
        raise C.Problem("The address must begin with https://, because the key and the handwriting go there.")
    if s["kind"] == "command" and not s.get("command"):
        raise C.Problem("Give the command as the last thing: --command PROGRAM OPTION ... {each picture}")
    AI.save(s)
    print(f"Saved in {AI.SETTINGS.name}: {a.way}" + (f", model {s['model']}" if s.get("model") else "") + ".")
    if s["kind"] in ("openai", "anthropic") and not AI.is_local(s) and not AI.key_of(s)[0]:
        print(f"There is no key for {AI.host_of(s)} yet. The person who owns it types it in, in a terminal of their own:\n  python pen.py key")
    if s["kind"] == "command" and not shutil.which(s["command"][0]):
        print(f"The program {s['command'][0]} is not on this computer yet.")
    print("Next: python pen.py wait" if s["kind"] == "chat" else "" if s["kind"] == "none" else "Next: python pen.py test-ai")


def key(a):
    s = AI.load()
    if s.get("kind") not in ("openai", "anthropic"):
        raise C.Problem("The connected AI needs no key. Choose a service first: python pen.py connect")
    if a.remove:
        AI.keep_key(s, "")
        print(f"The key for {AI.host_of(s)} is removed.")
        return
    if not sys.stdin.isatty():
        raise C.Problem("Only the person who owns the key types it in, in a terminal of their own: python pen.py key")
    k = getpass.getpass(f"Paste the key for {AI.host_of(s)}, then press Enter (it stays invisible): ").strip()
    if not k:
        raise C.Problem("Nothing was typed, so nothing is changed.")
    AI.keep_key(s, k)
    print(f"Saved in {AI.KEYS}. It is sent only to {AI.host_of(s)}. Next: python pen.py test-ai")


def test_ai(a):
    s, folder = AI.load(), ROOT / "penlib" / "test"
    d = AI.describe(s)
    if not d["on"]:
        raise C.Problem("No AI is connected. See: python pen.py connect")
    print(f"Asking {d['name']} to read two lines of handwriting ...", flush=True)
    t = time.time()
    try:
        text = "".join(AI.ask(s, (folder / "request.md").read_text(encoding="utf-8"), [f.read_bytes() for f in sorted(folder.glob("picture-*.png"))]))
    except AI.AIError as x:
        advice = {"wrong_key": "Is the key right, or does the program have to sign in again?", "no_model": "Look up the right name of the model.", "no_images": "This model cannot read pictures. Choose another one.", "usage_limit": "The plan or the credit of this service is used up.",
                  "offline": "Is there a connection to the internet, and does the sandbox of the agent allow it?", "nobody": 'With "chat" you are the AI: run "python pen.py wait" in a second shell first.', "unavailable": "Is the program installed?"}.get(x.code, "")
        raise C.Problem(f"It did not work ({x.code}). {x.message}\n{advice}".strip()) from None
    rows = {m[1]: (m[2].strip(), m[3].lower(), m[4].strip()) for m in re.finditer(r"^\W*LINE\s+(\d+)\s*\|([^|]*)\|\s*(\w+)[^|]*\|(.*)$", text, re.M | re.I)}
    parts = set(re.findall(r"^\W*PART\s+([\d.]+)\s*\|\s*(?:empty|working|done)\s*\|\s*[\d.]+", text, re.M | re.I))
    one, two = rows.get("1", ("", "", "")), rows.get("2", ("", "", ""))
    results = [("It reads the word", "paris" in one[2].lower(), f'line 1 is "paris", and it has read "{one[2]}"'), ("It reads what is really there", "33" in two[2] and "43" not in two[2], f'line 2 is "17 + 26 = 33", and it has read "{two[2]}"'),
               ("It finds the mistake", one[1] == "right" and two[1] == "wrong", f'line 1 should be right and line 2 wrong, and it says "{one[1]}" and "{two[1]}"'), ("It answers in the agreed form", parts == {"1.1", "1.2"} and "SAY" in text, "the rows PART, SAY and HINT are missing or different")]
    for name, ok, why in results:
        print(f"  {'yes' if ok else 'NO '}  {name}{'' if ok else ': ' + why}")
    print(f"It took {time.time() - t:.0f} seconds.")
    if all(ok for _, ok, _ in results):
        print("Good. This AI can give the feedback.")
        return 0
    print("\nThe whole answer was:\n" + text[:3000] + "\n\nThis AI is not good enough for the feedback. Choose a stronger model that can read pictures, or connect another one.")
    return 1


# ---------------------------------------------------------------- the page
def serve(a):
    courses = [C.find(a.course)] if a.course else C.every() or [C.find()]
    for c in courses:
        errors = sum(level == "error" for _, _, level, _ in C.check(c)[0])
        if errors:
            print(f"{c.name} has {C.count(errors, 'error')}: python pen.py check {short(c.dir) if c.dir.parent != C.COURSES else c.name}")
    try:
        at = socket.gethostbyname(a.host) if a.host else "127.0.0.1"
    except OSError:
        raise C.Problem(f"There is no address {a.host}.") from None
    other = server.running(a.port, at)
    path = f"/{courses[0].name}/" if len(courses) == 1 else "/"
    if other == str(ROOT):
        key = f"?key={server.lan_key()}" if a.host else ""
        print(f"It is running already: http://{at}:{a.port}{path}{key}")
        if a.open:
            webbrowser.open(f"http://{at}:{a.port}{path}{key}")
        return 0
    if other is not None:
        raise C.Problem(f"Another program uses the port {a.port}. Take another one: --port {a.port + 1}")
    try:
        s = server.Server(a.port, None if not a.course else courses, a.lan, keep=a.keep, host=a.host)
    except OSError:
        raise C.Problem(f"This computer cannot listen on {at}, port {a.port}. Is it an address of this computer, and is that network on?") from None
    d = AI.describe(AI.load())
    print("Practice by pen: " + ", ".join(c.about()[0].get("course") or c.name for c in courses))
    mine = f"http://{at}:{s.port}{path}" + (f"?key={s.key}" if a.host else "")
    if a.host:
        print(f"  Here and on your other devices:  {mine}")
        print("  This link is only for you. Whoever has it can see and change your work.")
    else:
        print(f"  On this computer:  {mine}")
    if a.lan and not a.host:
        for x in server.addresses() or ["ADDRESS-OF-THIS-COMPUTER"]:
            print(f"  On a tablet in the same network:  http://{x}:{s.port}{path}?key={s.key}")
        print("  This link is only for you. Whoever has it can see and change your work.")
    print(f"  Feedback by {d['name']}" + (f" ({d['where']})" if d["where"] not in (d["name"], "chat") else "") if d["on"] else "  No AI is connected, so there is no feedback: python pen.py connect")
    print("  The work is saved in " + ", ".join(short(c.work) for c in courses) + "\n  To stop: Ctrl+C", flush=True)
    if a.open:
        webbrowser.open(mine)
    try:
        s.serve_forever()
    except KeyboardInterrupt:
        print("Stopped.")


def make(a):
    c = C.find(a.course)
    text, exams, files = build.page(c)
    out = Path(a.out or ROOT / "dist" / f"{c.name}.html")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(text, encoding="utf-8")
    print(f"{short(out)}: {C.count(exams, 'exam')} and {C.count(files, 'figure')} in one file, {out.stat().st_size / 1e6:.1f} MB. It opens in any browser, and it is also the page for a Claude artifact (see docs/connect-an-ai.md).")


# ---------------------------------------------------------------- the work of the student
def read(a):
    c = C.find(a.course)
    if not a.exam:
        print("\n".join(work.summary(c)) + "\nMore about one of them: python pen.py read " + c.name + " EXAM [--question 2] [--history]")
    else:
        print(work.report(c, C.slug(a.exam), a.question, a.history))


def ink(a):
    out = Path(a.out or ROOT / ".pen" / (C.slug(Path(a.file).stem) + ".png"))
    out.parent.mkdir(parents=True, exist_ok=True)
    n, at = work.drawing(Path(a.file), out)
    print(f"{short(out)}: {n} strokes, from {at[0]},{at[1]} to {at[2]},{at[3]} on the sheet (points)")


# ---------------------------------------------------------------- the agent in the chat gives the feedback itself
def wait(a):
    d = AI.wait_for_request(a.minutes)
    if not d:
        print("Nobody has asked for anything yet. To go on waiting, run the same command again: python pen.py wait")
        return
    pictures = sorted(d.glob("picture-*.png"), key=lambda f: int(re.search(r"\d+", f.name)[0]))
    print(f"A request has come: {d.name}\n1. Read {short(d / 'request.md')}\n2. Look at the pictures: {', '.join(short(p) for p in pictures) or 'none'}\n3. Write your reply, exactly in the form that the request asks for, into {short(d / 'reply.txt')}\n4. Run: python pen.py answer {d.name}      (this sends it and waits for the next request)\nThe student is waiting, so be quick.")


def answer(a):
    box = AI.MAIL / Path(a.id).name
    if a.file == "-":
        text = sys.stdin.read()
    else:
        f = Path(a.file) if a.file else box / "reply.txt"
        if not f.is_file():
            raise C.Problem(f"There is no file {short(f)}." if box.is_dir() else "This request is over: the student has stopped it, or it took too long. Go on with: python pen.py wait")
        text = f.read_text(encoding="utf-8-sig")
    print("Sent." if AI.give_answer(a.id, text) else "The student does not wait for this answer any more.", flush=True)
    if not a.no_wait:
        wait(a)


def main():
    for s in (sys.stdout, sys.stderr):
        if hasattr(s, "reconfigure"):
            s.reconfigure(encoding="utf-8", errors="replace")
    p = argparse.ArgumentParser(prog="pen.py", description="Practice exams on paper that you write on with a digital pen. How to make a course: AGENTS.md")
    sub = p.add_subparsers(dest="do", metavar="COMMAND", required=True)

    def add(name, run, about):
        q = sub.add_parser(name, help=about, description=about)
        q.set_defaults(run=run)
        return q
    q = add("new", new, "make the folder for a course")
    q.add_argument("name", help="a short name for the folder, for example cell-biology")
    for k, h in (("course", "the full name of the course"), ("subject", "the subject"), ("level", "for example: second year at university"), ("language", "the language of the exams and of the feedback"), ("conditions", "for example: closed book, no calculator, 90 minutes")):
        q.add_argument("--" + k, help=h)
    q = add("check", check, "look for mistakes in the exams, the formulas and the figures")
    q.add_argument("course", nargs="?", help="the name of a course, or a folder")
    q = add("figure", cut, "show a page of a PDF or picture with a grid, or cut a figure out of it")
    q.add_argument("source", help="the PDF or picture")
    q.add_argument("--page", type=int, default=1)
    q.add_argument("--box", help="left,top,right,bottom in the numbers of the grid")
    q.add_argument("--whole", action="store_true", help="take the whole page")
    q.add_argument("--out", help="where the picture goes")
    q.add_argument("--dpi", type=int, help="how sharp (220 for a figure)")
    q = add("connect", connect, "choose the AI that reads the handwriting; without a name: what is possible")
    q.add_argument("way", nargs="?", help="for example openai, anthropic, gemini, ollama, codex, claude, chat, none")
    for k, h in (("model", "the name of the model; it must be able to read pictures"), ("url", "the address of the service, for example https://.../v1"), ("name", "the name that the page shows"), ("key-env", "the environment variable that holds the key"), ("key-command", "a command that prints the key, for example of a password manager"), ("effort", "for anthropic: low, medium, high")):
        q.add_argument("--" + k, help=h)
    for k, h in (("pictures", "how many pictures one request may have (5)"), ("parallel", "how many requests at the same time (2)"), ("timeout", "seconds until a request is given up")):
        q.add_argument("--" + k, type=int, help=h)
    q.add_argument("--no-auto", action="store_true", help="feedback only when the student asks for it")
    q.add_argument("--prompt-file", action="store_true", help="for a program: the prompt is the file request.md in its folder, not its input")
    q.add_argument("--command", nargs=argparse.REMAINDER, help='for a program: the command and its options; must be the last option. {each picture} stands for the file names, {pictures} for the same with commas, {model} for the model')
    q = add("key", key, "type in the key for the service (only the person who owns it does this)")
    q.add_argument("--remove", action="store_true")
    add("test-ai", test_ai, "can the connected AI read handwriting and answer in the right form?")
    q = add("serve", serve, "start the page")
    q.add_argument("course", nargs="?", help="only this course")
    q.add_argument("--port", type=int, default=8765)
    q.add_argument("--host", metavar="ADDRESS", help="listen on this address of the computer only, for example its Tailscale address, with a secret link")
    q.add_argument("--lan", action="store_true", help="also for other devices in the same network, for example a tablet, with a secret link")
    q.add_argument("--open", action="store_true", help="open it in the browser")
    q.add_argument("--keep", metavar="FOLDER", help="for looking for a mistake: keep every request to the AI in this folder")
    q = add("build", make, "make one HTML file out of a course")
    q.add_argument("course", nargs="?")
    q.add_argument("--out")
    q = add("read", read, "what the student has written, and the feedback")
    q.add_argument("course", nargs="?")
    q.add_argument("exam", nargs="?")
    q.add_argument("--question", help="only this question")
    q.add_argument("--history", action="store_true", help="every check, too")
    q = add("ink", ink, "draw the handwriting in a stored file, for example one of a Claude artifact")
    q.add_argument("file")
    q.add_argument("--out")
    q = add("wait", wait, "for the agent in the chat: wait until the student wants feedback (after: connect chat)")
    q.add_argument("--minutes", type=float, default=8)
    q = add("answer", answer, "for the agent in the chat: send the reply to a request, then wait for the next one")
    q.add_argument("id")
    q.add_argument("file", nargs="?", help="the reply; without it reply.txt in the folder of the request; - for the input")
    q.add_argument("--no-wait", action="store_true")
    q.add_argument("--minutes", type=float, default=8)
    a = p.parse_args()
    try:
        return a.run(a) or 0
    except C.Problem as x:
        print(x, file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        return 130


if __name__ == "__main__":
    sys.exit(main())
