"""The connections to an AI, against stand-ins: a web service, a program, and an agent in the chat."""
import atexit
import http.server
import json
import os
import shutil
import socketserver
import sys
import tempfile
import threading
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent), str(HERE / "lib")]
from checks import check, code_of, done  # noqa: E402
from penlib import ai as A  # noqa: E402

TMP = Path(tempfile.mkdtemp(prefix="pen-test-"))
atexit.register(shutil.rmtree, TMP, ignore_errors=True)
A.KEYS, A.MAIL, A.SETTINGS = TMP / "home" / "keys.json", TMP / "chat", TMP / "settings.local.json"
for v in ("OPENAI_API_KEY", "ANTHROPIC_API_KEY"):
    os.environ.pop(v, None)
PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 40
seen, plan, closed = [], [], []                           # plan: what the service does next


class Service(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):
        pass

    def do_POST(self):
        x = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        seen.append({"path": self.path, "head": dict(self.headers.items()), "x": x})
        how = plan.pop(0) if plan else "good"
        if isinstance(how, tuple):                        # (status, body, headers)
            b = json.dumps(how[1]).encode()
            self.send_response(how[0])
            for k, v in {"Content-Type": "application/json", "Content-Length": str(len(b)), **(how[2] if len(how) > 2 else {})}.items():
                self.send_header(k, v)
            self.end_headers()
            self.wfile.write(b)
            return
        claude = self.path.endswith("/messages")
        pieces = {"good": ["LINE 1 | 1.1 ", "| right | paré\n", "PART 1.1 | done | 1"], "thinks": ["<thi", "nk>LINE 9 | no", "</think>\n", "LINE 1 | ok"]}.get(how, ["LINE 1"])
        if how == "whole":
            b = json.dumps({"type": "message", "content": [{"type": "text", "text": "whole"}], "stop_reason": "end_turn"} if claude else {"choices": [{"message": {"content": "whole"}, "finish_reason": "stop"}]}).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(b)))
            self.end_headers()
            self.wfile.write(b)
            return
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Transfer-Encoding", "chunked")
        self.end_headers()

        def put(s):
            b = s.encode()
            for i in range(0, len(b), 7):                 # in small bits, also in the middle of a letter
                c = b[i:i + 7]
                self.wfile.write(b"%x\r\n%s\r\n" % (len(c), c))
                self.wfile.flush()
        for p in pieces:
            put(("event: content_block_delta\ndata: " + json.dumps({"type": "content_block_delta", "delta": {"type": "text_delta", "text": p}}, ensure_ascii=False) if claude else "data: " + json.dumps({"choices": [{"delta": {"content": p}}]}, ensure_ascii=False)) + "\n\n")
        if how == "hangs":
            try:
                for _ in range(100):
                    time.sleep(0.1)
                    put(": still here\n\n")
            except OSError:
                closed.append(time.time())
            return
        if how == "breaks":
            self.connection.close()
            return
        if how == "error":
            put('event: error\ndata: {"type":"error","error":{"type":"overloaded_error","message":"busy"}}\n\n' if claude else 'data: {"error":{"code":429,"message":"slow down"}}\n\n')
        end = "refusal" if how == "refuses" and claude else "content_filter" if how == "refuses" else "end_turn" if claude else "stop"
        put(f'data: {{"type":"message_delta","delta":{{"stop_reason":"{end}"}}}}\n\n' if claude else f'data: {{"choices":[{{"delta":{{}},"finish_reason":"{end}"}}]}}\n\ndata: [DONE]\n\n')
        self.wfile.write(b"0\r\n\r\n")


class Many(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True

    def handle_error(self, *a):
        pass


srv = Many(("127.0.0.1", 0), Service)
threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{srv.server_address[1]}/v1"

# ---------- web services ----------
for kind in ("openai", "anthropic"):
    s = {"kind": kind, "url": url, "model": "claude-opus-5-6" if kind == "anthropic" else "m", "key_env": "PEN_TEST_KEY"}
    os.environ["PEN_TEST_KEY"] = "secret-1"
    check(kind + ": the answer", code_of(A.ask, s, "read this", [PNG, PNG]), "LINE 1 | 1.1 | right | paré\nPART 1.1 | done | 1")
    r = seen[-1]
    if kind == "openai":
        check("openai: request", (r["path"], r["head"].get("Authorization"), r["x"]["stream"], [c["type"] for c in r["x"]["messages"][0]["content"]], r["x"]["messages"][0]["content"][0]["image_url"]["url"][:22]), ("/v1/chat/completions", "Bearer secret-1", True, ["image_url", "image_url", "text"], "data:image/png;base64,"))
    else:
        h = {k.lower(): v for k, v in r["head"].items()}
        check("anthropic: request", (r["path"], h["x-api-key"], h["anthropic-version"], h["anthropic-beta"], r["x"]["fallbacks"], r["x"]["output_config"], [c["type"] for c in r["x"]["messages"][0]["content"]]), ("/v1/messages", "secret-1", "2026-10-21", "server-side-fallback-2026-07-01", "default", {"effort": "medium"}, ["image", "image", "text"]))
    for how, want in [(["whole"], "whole"), (["thinks"], "LINE 1 | ok"), (["refuses"], "refused"), (["error"], "rate_limited"), (["breaks"], "offline"),
                      ([(401, {"error": {"message": "bad key"}})], "wrong_key"), ([(404, {"error": {"message": "nothing"}})], "no_model"), ([(400, {"error": {"message": "this model has no vision"}})], "no_images"), ([(413, {})], "too_large"),
                      ([(402, {})], "usage_limit"), ([(429, {"error": {"message": "You exceeded your quota: insufficient_quota"}})], "usage_limit"), ([(400, {"error": {"message": "The model x does not exist"}})], "no_model"), ([(400, {"error": {"message": "odd"}})], "service"),
                      ([(429, {}, {"Retry-After": "0"}), "good"], "LINE 1 | 1.1 | right | paré\nPART 1.1 | done | 1"), ([(503, {}, {"Retry-After": "0"})] * 3, "service"), ([(429, {}, {"Retry-After": "90"})], "rate_limited"), ([(302, {}, {"Location": url + "/elsewhere"})], "service")]:
        plan[:] = how
        check(f"{kind}: {how[0] if isinstance(how[0], str) else how[0][0]} {len(how)}", code_of(A.ask, s, "x"), want)
    n = len(seen)
    plan[:], stop, t = ["hangs"], A.Stop(), time.time()
    threading.Timer(0.4, stop.set).start()
    check(kind + ": stopped", code_of(A.ask, s, "x", (), stop), "cancelled")
    check(kind + ": at once", time.time() - t < 2, True)
    time.sleep(0.4)
    check(kind + ": and the connection is closed", len(closed), 1)
    closed.clear()
(TMP / "print-credentials.py").write_text("print('token-7')")
check("a sign-in instead of a key", code_of(A.ask, {"kind": "anthropic", "url": url, "model": "claude-opus-5-6", "key_command": [sys.executable, str(TMP / "print-credentials.py")]}, "x")[:6], "LINE 1")
head = {k.lower(): v for k, v in seen[-1]["head"].items()}
check("is sent as a token", (head.get("authorization"), "x-api-key" in head), ("Bearer token-7", False))
check("nobody listens", code_of(A.ask, {"kind": "openai", "url": "http://127.0.0.1:9/v1", "model": "m"}, "x"), "offline")
check("no connection", code_of(A.ask, {}, "x"), "other")

# ---------- keys ----------
del os.environ["PEN_TEST_KEY"]
far = {"kind": "openai", "url": "https://api.example.com/v1", "model": "m", "env": ["OPENAI_API_KEY"]}
check("no key, no request", code_of(A.ask, far, "x"), "wrong_key")
A.keep_key(far, "abc")
check("a saved key", A.key_of(far), ("abc", "your home folder"))
check("only for its own address", A.key_of({**far, "url": "https://api.example.org/v1"}), ("", ""))
os.environ["OPENAI_API_KEY"] = "env"
check("the saved key comes first", A.key_of(far)[0], "abc")
A.keep_key(far, "")
check("then the usual variable", A.key_of(far)[0], "env")
check("a command for the key", A.key_of({**far, "key_command": [sys.executable, "-c", "print('from-safe')"]})[0], "from-safe")
check("a command that fails", code_of(A.key_of, {**far, "key_command": [sys.executable, "-c", "raise SystemExit(3)"]}), "wrong_key")
A.save({"kind": "openai", "url": url, "model": "m"})
check("the settings", (A.load()["url"], "key" in A.SETTINGS.read_text()), (url, False))
check("what the page is told", (A.describe(A.load()), A.describe({}), A.describe({"kind": "chat"})["auto"], A.describe({**A.SERVICES["codex"], "model": "m"})["name"]), ({"on": True, "name": "m", "where": url[7:-3], "max": 5, "auto": True, "parallel": 1}, {"on": False}, False, "Codex (m)"))
check("local or not", [A.is_local({"url": u}) for u in ("http://localhost:1/v1", "http://192.168.1.4/v1", "https://api.openai.com/v1", "https://10.example.com")], [True, True, False, False])

# ---------- a program ----------
prog = TMP / "agent.py"
prog.write_text('''
import os, sys, time
a, p = sys.argv[1:], sys.stdin.buffer.read().decode("utf-8")
if a[0] == "say": print("LINE 1 |", a[1:], "|", sorted(os.listdir(".")), "|", p[-6:], "|", "picture-1.png" in p[:200])
if a[0] == "file": print(open("request.md", encoding="utf-8").read()[-6:], repr(p))
if a[0] == "env": print(sorted(k for k in os.environ if k in ("CLAUDECODE", "CLAUDE_CODE_SESSION_ID", "CLAUDE_CODE_OAUTH_TOKEN")))
if a[0] == "fail": print("Invalid API key. Please run /login"); sys.exit(1)
if a[0] == "limit": print("You have reached your usage limit", file=sys.stderr); sys.exit(1)
if a[0] == "hang": print("x", flush=True); time.sleep(30)
if a[0] == "loud": sys.stderr.write("y" * 300000); print("done")
''', encoding="utf-8")


def program(*args, **more):
    return {"kind": "command", "command": [sys.executable, str(prog), *args], **more}


check("the prompt as input, the pictures as options", code_of(A.ask, program("say", "--model", "{model}", "--image", "{pictures}"), "…é end", [PNG, PNG]).strip(), "LINE 1 | ['--image', 'picture-1.png,picture-2.png'] | ['picture-1.png', 'picture-2.png'] | …é end | False")
check("without options the prompt names the files", code_of(A.ask, program("say"), "…é end", [PNG]).strip(), "LINE 1 | [] | ['picture-1.png'] | …é end | True")
os.environ.update({"CLAUDECODE": "1", "CLAUDE_CODE_SESSION_ID": "x", "CLAUDE_CODE_OAUTH_TOKEN": "keep"})
check("it does not belong to the session of another agent", code_of(A.ask, program("env"), "x").strip(), "['CLAUDE_CODE_OAUTH_TOKEN']")
direct, win = program("env")["command"], os.name == "nt"
for d, name, text in (("broken", "helper.exe" if win else "helper", "no program"), ("good", "helper.cmd" if win else "helper", f'@"{direct[0]}" "{direct[1]}" %*\n' if win else f'#!/bin/sh\nexec "{direct[0]}" "{direct[1]}" "$@"\n')):
    (TMP / d).mkdir()
    (TMP / d / name).write_text(text)
    (TMP / d / name).chmod(0o755)
os.environ["PATH"] = os.pathsep.join([str(TMP / "broken"), str(TMP / "good"), os.environ["PATH"]])
check("a program that does not start: the next one with its name", code_of(A.ask, {**program("env"), "command": ["helper", *direct[2:]]}, "x").strip(), "['CLAUDE_CODE_OAUTH_TOKEN']")
check("the prompt as a file", code_of(A.ask, program("file", prompt="file"), "…é end", [PNG]).strip(), "…é end ''")
check("a missing sign-in", code_of(A.ask, program("fail"), "x"), "wrong_key")
check("the limit of a plan", code_of(A.ask, program("limit"), "x"), "usage_limit")
check("much noise", code_of(A.ask, program("loud"), "x").strip(), "done")
check("no such program", code_of(A.ask, {"kind": "command", "command": ["there-is-no-such-program"]}, "x"), "unavailable")
stop, t = A.Stop(), time.time()
threading.Timer(0.6, stop.set).start()
check("a program is stopped", (code_of(A.ask, program("hang"), "x", (), stop), time.time() - t < 6), ("cancelled", True))
check("a program that needs too long", code_of(A.ask, program("hang", timeout=1), "x"), "timeout")
check("nothing is left behind", [d for d in Path(tempfile.gettempdir()).glob("pen-*") if (d / "request.md").exists() or list(d.glob("picture-*"))], [])

# ---------- the agent in the chat ----------


def agent():
    d = A.wait_for_request(0.2)
    got.append((d / "request.md").read_text(encoding="utf-8") + str(len(list(d.glob("*.png")))))
    got.append(A.give_answer(d.name, "LINE 1 | é"))


got = []
threading.Thread(target=agent, daemon=True).start()
time.sleep(0.7)
check("the chat answers", (code_of(A.ask, {"kind": "chat"}, "read ", [PNG, PNG]), got), ("LINE 1 | é", ["read 2", True]))
check("the letter box is empty again", [d for d in A.MAIL.iterdir() if d.is_dir()], [])
check("an answer that comes too late", A.give_answer("1-aaaa", "x"), False)
check("nobody has asked", A.wait_for_request(0.005), None)
os.utime(A.MAIL / "waiting", (time.time() - 60,) * 2)
t = time.time()
check("nobody waits in the chat", (code_of(A.ask, {"kind": "chat"}, "x"), 5 < time.time() - t < 9), ("nobody", True))
srv.shutdown()
done("ai")
