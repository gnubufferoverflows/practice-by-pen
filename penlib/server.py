"""The local server: gives the page the exams, stores the work as files in the folder of the course, and passes the pages on to the AI."""
import base64
import html
import http.server
import json
import os
import queue
import re
import secrets
import socket
import socketserver
import sys
import threading
import time
import urllib.parse
import urllib.request
from pathlib import Path

from . import VERSION, ai as AI
from .course import PICTURES, ROOT, Problem, every

APP = ROOT / "app"
DOC = re.compile(r"^[a-z0-9][a-z0-9.-]{0,79}(?:/(?:ink|log)/[A-Za-z0-9][A-Za-z0-9.-]{0,39})?$")
PIC = re.compile(r"^([a-z0-9][a-z0-9.-]{0,79})/(question-[0-9]{1,3})(?:-page-([0-9]{1,3})\.jpg)?$")
CSP = ("default-src 'none'; script-src 'self' https://cdnjs.cloudflare.com; style-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com; font-src 'self' data: https://cdnjs.cloudflare.com; "
       "img-src 'self' data: blob:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'")
LOCAL = ("127.0.0.1", "localhost", "[::1]")


def store(path, data):
    """Writes a file so that it is never half there."""
    path.parent.mkdir(parents=True, exist_ok=True)
    part = path.with_name(f"{path.name}.{secrets.token_hex(4)}.part")
    part.write_bytes(data)
    for i in range(20):
        try:
            os.replace(part, path)
            return
        except PermissionError:                           # Windows: a virus scanner or a cloud drive holds the old file for a moment
            if i == 19:
                raise
            time.sleep(0.05)


def fetch(path):
    """Reads a file that another request may be replacing at this moment; None if there is none."""
    for i in range(20):
        try:
            return path.read_bytes()
        except FileNotFoundError:
            return None
        except PermissionError:
            if i == 19:
                raise
            time.sleep(0.05)


def addresses():
    """The addresses of this computer in the local network"""
    out = []
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("10.255.255.255", 1))                  # nothing is sent, this only shows which network would be used
        out.append(s.getsockname()[0])
        s.close()
    except OSError:
        pass
    try:
        out += [a[4][0] for a in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET)]
    except OSError:
        pass
    return [a for a in dict.fromkeys(out) if re.match(r"(10|192\.168|172\.(1[6-9]|2\d|3[01]))\.", a)] or [a for a in dict.fromkeys(out) if not a.startswith("127.")]


def lan_key():
    """The secret part of the link for other devices. It stays the same, so that a bookmark on the tablet goes on working."""
    f = ROOT / ".pen" / "link-key"
    if f.is_file() and f.read_text().strip():
        return f.read_text().strip()
    f.parent.mkdir(exist_ok=True)
    f.write_text("".join(secrets.choice("abcdefghjkmnpqrstuvwxyz23456789") for _ in range(12)))
    try:
        f.chmod(0o600)
    except OSError:
        pass
    return f.read_text().strip()


class Server(http.server.ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = os.name != "nt"                 # on Windows two servers would share the port

    def server_bind(self):                                # not the one of HTTPServer, which looks up this computer's name: on a Mac that can take half a minute
        socketserver.TCPServer.server_bind(self)
        self.server_name, self.server_port = self.server_address[:2]

    def __init__(self, port, courses=None, lan=False, settings=None, keep=None, host=None):
        lan = lan or bool(host)                           # host: one address of this computer only, for example the one of a private network
        self.given, self.lan, self.key, self.settings, self.keep = courses, lan, lan_key() if lan else "", settings, keep
        self.address = socket.gethostbyname(host) if host else ""
        self.live, self.lock, self.turn, self.docs = {}, threading.Lock(), threading.Semaphore(4), threading.Lock()
        super().__init__((self.address or ("0.0.0.0" if lan else "127.0.0.1"), port), Handler)
        self.port = self.server_address[1]
        self.hosts = {f"{h}:{self.port}" for h in LOCAL}
        if host:
            full = socket.getfqdn(self.address).lower()    # also the name that the network gives this address
            self.hosts |= {f"{h}:{self.port}" for h in (self.address, host.lower(), full, full.split(".")[0])}
        elif lan:
            name = socket.gethostname().lower()
            self.hosts |= {f"{h}:{self.port}" for h in [*addresses(), name, name + ".local"]}

    def courses(self):
        return {c.name: c for c in (self.given if self.given is not None else every())}

    def ai(self):
        return self.settings if self.settings is not None else AI.load()

    def tell(self, course, me, p, data):
        with self.lock:
            for who, q in self.live.get(course, []):
                if who != me:
                    q.put((p, data))

    def handle_error(self, request, client_address):
        if not isinstance(sys.exc_info()[1], (ConnectionError, TimeoutError)):      # a closed tab is no error
            super().handle_error(request, client_address)


class No(Exception):
    def __init__(self, code, text):
        super().__init__(text)
        self.code = code


class Handler(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version, sys_version = "practice-by-pen", ""
    timeout = 120

    def log_message(self, *a):
        pass

    # ---------- answers ----------
    def give(self, body, kind="application/json", code=200, **more):
        body = body if isinstance(body, bytes) else body.encode("utf-8") if isinstance(body, str) else json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        for k, v in {"Content-Type": kind, "Content-Length": str(len(body)), "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Content-Security-Policy": CSP, **{k.replace("_", "-"): v for k, v in more.items()}}.items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def stream(self, kind):
        self.send_response(200)
        for k, v in {"Content-Type": kind, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Connection": "close"}.items():
            self.send_header(k, v)
        self.end_headers()
        self.close_connection = True

    def body(self, most):
        n = self.headers.get("Content-Length", "")
        if not n.isdigit() or int(n) > most:
            self.close_connection = True
            raise No(413 if n.isdigit() else 411, "This is too large.")
        return self.rfile.read(int(n))

    # ---------- who may ask ----------
    def guard(self):
        """Only the page itself, and only somebody who has the link. Other web pages must not reach this server through the browser."""
        host = (self.headers.get("Host") or "").lower()
        if host not in self.server.hosts:
            raise No(403, "This address is not allowed here.")
        origin = self.headers.get("Origin")
        if origin and origin.lower() not in {"http://" + h for h in self.server.hosts} or self.headers.get("Sec-Fetch-Site") == "cross-site" and self.command != "GET":
            raise No(403, "Another web page may not do this.")
        if not self.server.lan or (not self.server.address and self.client_address[0] in ("127.0.0.1", "::1")):      # with one address only, everybody needs the link
            return False
        want, query = self.server.key, urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query)
        if secrets.compare_digest(query.get("key", [""])[0], want):
            return True
        if not any(secrets.compare_digest(c.strip(), "pen=" + want) for c in (self.headers.get("Cookie") or "").split(";")):
            time.sleep(0.4)
            raise No(401, "This link is not valid. Open the page with the whole link that the program on the computer shows.")
        return False

    def do_GET(self):
        self.answer("GET")

    def do_HEAD(self):
        self.answer("GET")

    def do_PUT(self):
        self.answer("PUT")

    def do_POST(self):
        self.answer("POST")

    def answer(self, how):
        try:
            u = urllib.parse.urlsplit(self.path)
            path = urllib.parse.unquote(u.path)
            if self.guard():                              # the key goes from the link into a cookie
                return self.give("", "text/plain", 302, Location=urllib.parse.quote(path), Set_Cookie=f"pen={self.server.key}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax")
            if path == "/ping":                           # "pen.py serve" asks whether this port is its own
                return self.give({"pen": VERSION, "root": str(ROOT)} if self.client_address[0] in ("127.0.0.1", self.server.address) else {"pen": VERSION})
            courses = self.server.courses()
            if path == "/":
                if len(courses) == 1:
                    return self.give("", "text/plain", 302, Location="/" + next(iter(courses)) + "/")
                return self.give(front(courses), "text/html; charset=utf-8")
            name, _, rest = path[1:].partition("/")
            if name not in courses:
                raise No(404, "This course is not here.")
            if "/" not in path[1:]:
                return self.give("", "text/plain", 302, Location=f"/{name}/")
            self.course(how, courses[name], rest, urllib.parse.parse_qs(u.query))
        except No as x:
            self.give(str(x), "text/plain; charset=utf-8", x.code)
        except Problem as x:
            self.give(str(x), "text/plain; charset=utf-8", 500)
        except (ConnectionError, TimeoutError):
            raise
        except OSError as x:                              # the disk is full, the folder is not allowed ...
            print(f"{time.strftime('%H:%M')}  {x}", flush=True)
            self.give(str(x), "text/plain; charset=utf-8", 500)

    # ---------- one course ----------
    def course(self, how, c, rest, query):
        if how == "GET" and rest in ("", "index.html"):
            text = (APP / "index.html").read_text(encoding="utf-8").replace("<head>", '<head>\n<meta name="pen-host" content="server">', 1)
            return self.give(text, "text/html; charset=utf-8")
        if how == "GET" and re.fullmatch(r"[a-z]+\.js", rest) and (APP / rest).is_file():
            return self.give((APP / rest).read_bytes(), "text/javascript; charset=utf-8")
        if how == "GET" and rest.startswith("files/"):
            f = c.figure(rest[6:])
            if not f:
                raise No(404, "This figure is not here.")
            return self.give(f.read_bytes(), PICTURES[f.suffix.lower()], Content_Security_Policy="default-src 'none'; style-src 'unsafe-inline'; sandbox")
        if not rest.startswith("api/"):
            raise No(404, "This is not here.")
        do, _, at = rest[4:].partition("/")
        if (how, do) == ("GET", "course"):
            meta, notes = c.about()
            return self.give({"course": {"meta": meta, "notes": notes}, "exams": [{k: x[k] for k in ("id", "title", "group", "version")} for x in c.exams()], "ai": AI.describe(self.server.ai())})
        if (how, do) == ("GET", "exam"):
            for x in c.exams():
                if x["id"] == at:
                    return self.give(x["file"].read_text(encoding="utf-8-sig"), "text/plain; charset=utf-8")
            raise No(404, "This exam is not here.")
        if do == "doc" and DOC.match(at):
            f = c.work / (at + ".json")
            if how == "GET":
                with self.server.docs:
                    old = fetch(f)
                return self.give(b'{"data":' + (old or b"null") + b"}")
            data = self.body(4_000_000)
            try:
                value = json.loads(data)
            except ValueError:
                raise No(400, "This is no JSON.") from None
            with self.server.docs:
                store(f, data)
            self.server.tell(c.name, self.headers.get("X-Pen", ""), at, value)
            return self.give({"ok": True})
        if (how, do) == ("PUT", "picture") and PIC.match(at):
            exam, question, page = PIC.match(at).groups()
            folder, data = c.work / exam / "pictures", self.body(20_000_000)
            if page:
                if data[:3] != b"\xff\xd8\xff":
                    raise No(400, "This is no JPEG.")
                store(folder / f"{question}-page-{page}.jpg", data)
            of = int(query.get("of", ["999"])[0]) if query.get("of", ["999"])[0].isdigit() else 999
            for old in folder.glob(question + "-page-*.jpg") if folder.is_dir() else []:      # the question has fewer pages now
                if int(re.search(r"(\d+)\.jpg$", old.name)[1]) > of:
                    old.unlink()
            return self.give({"ok": True})
        if (how, do) == ("GET", "live"):
            return self.news(c, query.get("me", [""])[0])
        if (how, do) == ("POST", "ask"):
            return self.ask(c)
        raise No(404, "This is not here.")

    def news(self, c, me):
        """Tells the page what another device has written."""
        q = queue.Queue()
        entry = (me, q)
        with self.server.lock:
            self.server.live.setdefault(c.name, []).append(entry)
        try:
            self.stream("text/event-stream")
            self.wfile.write(b"retry: 2000\n\n: ok\n\n")
            while True:
                try:
                    p, data = q.get(timeout=15)
                    self.wfile.write(b"data: " + json.dumps({"p": p, "data": data}).encode() + b"\n\n")
                except queue.Empty:
                    self.wfile.write(b": still here\n\n")
        except OSError:
            pass
        finally:
            with self.server.lock:
                self.server.live[c.name].remove(entry)

    def ask(self, c):
        try:
            x = json.loads(self.body(60_000_000))
            prompt, pictures = str(x["prompt"]), [base64.b64decode(b) for b in x.get("images", [])]
        except (ValueError, KeyError, TypeError):
            raise No(400, "This request is not complete.") from None
        self.stream("application/x-ndjson")
        settings, stop, q, begun, said = self.server.ai(), AI.Stop(), queue.Queue(), time.time(), []

        def work():
            try:
                with self.server.turn:
                    for piece in AI.ask(settings, prompt, pictures, stop):
                        q.put({"add": piece})
                q.put({"end": True})
            except AI.AIError as y:
                q.put({"error": {"code": y.code, "message": y.message}})
            except Exception as y:                        # a mistake in a connection must not leave the page waiting
                q.put({"error": {"code": "other", "message": f"{type(y).__name__}: {y}"}})
        threading.Thread(target=work, daemon=True).start()
        try:
            while True:
                try:
                    out = q.get(timeout=3)
                except queue.Empty:
                    self.wfile.write(b"\n")               # an empty line now and then: this shows whether the page is still there
                    continue
                said.append(out.get("add", ""))
                self.wfile.write(json.dumps(out).encode() + b"\n")
                if "end" in out or "error" in out:
                    break
        except OSError:                                   # the student has pressed "Stop" or closed the page
            stop.set()
            out = {"error": {"code": "cancelled", "message": ""}}
        error = out.get("error")
        if error and error["code"] != "cancelled":
            print(f"{time.strftime('%H:%M')}  The AI did not answer: {error['code']}. {error['message'][:500]}", flush=True)
        if self.server.keep:
            keep_request(self.server.keep, prompt, pictures, "".join(said), error, time.time() - begun)


def keep_request(folder, prompt, pictures, answer, error, seconds):
    """For looking for a mistake: everything that went to the AI and came back"""
    d = Path(folder) / time.strftime("%Y%m%d-%H%M%S")
    while d.exists():
        d = d.with_name(d.name + "x")
    d.mkdir(parents=True)
    for i, p in enumerate(pictures, 1):
        (d / f"picture-{i}.png").write_bytes(p)
    (d / "request.md").write_text(prompt, encoding="utf-8")
    (d / "answer.txt").write_text(f"{answer}\n\n({seconds:.1f} s{', ' + json.dumps(error) if error else ''})\n", encoding="utf-8")


def front(courses):
    rows = "".join(f'<p><a href="/{n}/">{html.escape(c.about()[0].get("course") or n)}</a></p>' for n, c in courses.items()) or "<p>There is no course yet.</p>"
    return ('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Practice by pen</title>'
            '<style>body{font:18px/1.5 system-ui,sans-serif;max-width:32em;margin:12vh auto;padding:0 20px;color-scheme:light dark}a{color:#1d3fae}@media(prefers-color-scheme:dark){a{color:#a9b9ff}}</style>'
            f"<h1>Practice by pen</h1>{rows}</html>")


def running(port, address="127.0.0.1"):
    """Whether this program runs on the port already: the folder it belongs to, "" for something else, None for a free port"""
    try:
        with socket.create_connection((address, port), 1):
            pass
    except OSError:
        return None
    try:
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(f"http://{address}:{port}/ping", timeout=3) as r:
            return json.loads(r.read()).get("root", "")
    except (OSError, ValueError):
        return ""


