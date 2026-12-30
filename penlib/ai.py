"""The connection to the AI that reads the handwriting. Which AI this is, the settings say (settings.local.json, written by "pen.py connect").

Every connection does the same: ask(prompt, pictures, stop) gives back the answer in pieces of text, or raises AIError with a code that the page knows.
    openai     any service with the interface of OpenAI ("chat completions"): OpenAI, Gemini, OpenRouter, Mistral, Ollama, LM Studio and many more
    anthropic  the interface of Anthropic
    command    a program on this computer that takes a prompt and pictures, for example the command line of an AI agent
    chat       the agent in the chat answers by itself, with "pen.py wait" and "pen.py answer"
"""
import base64
import http.client
import json
import os
import re
import shutil
import socket
import ssl
import subprocess
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

from .course import ROOT, Problem

SETTINGS = ROOT / "settings.local.json"
KEYS = Path.home() / ".practice-by-pen" / "keys.json"      # not in this folder, so that no key is ever shared with it
MAIL = ROOT / ".pen" / "chat"
READ_FILE = "Read the file request.md in this folder and do exactly what it says. Print only the reply that it asks for."

# If an agent has started this program, these variables belong to its own session. A second agent that gives feedback must not take part in that session.
SESSION = re.compile(r"CLAUDECODE|AI_AGENT|CLAUDE_PID|CLAUDE_CODE_\w*(?:SESSION|ENTRYPOINT|SIMPLE|MESSAGING|SSE_PORT|CHILD)\w*")

# The ways that are prepared. "pen.py connect NAME" copies one of them into the settings; everything can be changed there. The models are examples from December 2026.
SERVICES = {
    "openai": {"kind": "openai", "url": "https://api.openai.com/v1", "model": "gpt-6.3-astra", "env": ["OPENAI_API_KEY"], "about": "OpenAI with an API key"},
    "anthropic": {"kind": "anthropic", "url": "https://api.anthropic.com/v1", "model": "claude-opus-5-6", "env": ["ANTHROPIC_API_KEY"], "about": "Anthropic with an API key"},
    "gemini": {"kind": "openai", "url": "https://generativelanguage.googleapis.com/v1beta/openai", "model": "gemini-3.8-flash", "env": ["GEMINI_API_KEY", "GOOGLE_API_KEY"], "about": "Google Gemini with an API key"},
    "openrouter": {"kind": "openai", "url": "https://openrouter.ai/api/v1", "env": ["OPENROUTER_API_KEY"], "about": "OpenRouter: many models with one key"},
    "mistral": {"kind": "openai", "url": "https://api.mistral.ai/v1", "env": ["MISTRAL_API_KEY"], "about": "Mistral with an API key"},
    "xai": {"kind": "openai", "url": "https://api.x.ai/v1", "env": ["XAI_API_KEY"], "about": "xAI with an API key"},
    "qwen": {"kind": "openai", "url": "https://dashscope-intl.aliyuncs.com/compatible-mode/v1", "env": ["DASHSCOPE_API_KEY"], "about": "Qwen (Alibaba Cloud) with an API key"},
    "ollama": {"kind": "openai", "url": "http://localhost:11434/v1", "model": "qwen3-vl:8b", "about": "a model on this computer with Ollama"},
    "lmstudio": {"kind": "openai", "url": "http://localhost:1234/v1", "about": "a model on this computer with LM Studio"},
    "service": {"kind": "openai", "about": "any other service with the interface of OpenAI: give --url and --model"},
    "codex": {"kind": "command", "name": "Codex", "command": ["codex", "exec", "--model", "{model}", "--image", "{pictures}", "--skip-git-repo-check", "--sandbox", "read-only", "--ephemeral", "-"], "about": "Codex on this computer, with its own sign-in"},
    "claude": {"kind": "command", "name": "Claude Code", "command": ["claude", "-p", "--model", "{model}", "--tools", "Read", "--no-session-persistence", "--strict-mcp-config", "--output-format", "text"], "about": "Claude Code on this computer, with its own sign-in"},
    "antigravity": {"kind": "command", "name": "Antigravity", "command": ["agy", "--model", "{model}", "-p", READ_FILE], "prompt": "file", "about": "Antigravity CLI on this computer, with its own sign-in"},
    "gemini-cli": {"kind": "command", "name": "Gemini CLI", "command": ["gemini", "--model", "{model}", "-p", READ_FILE], "prompt": "file", "about": "Gemini CLI on this computer, with its own sign-in or key"},
    "command": {"kind": "command", "about": "any other program: give it with --command (see docs/connect-an-ai.md)"},
    "chat": {"kind": "chat", "about": "you, the agent in this chat, answer by yourself: pen.py wait"},
    "none": {"kind": "none", "about": "no feedback; the hints and solutions in the exams still work"},
}


class AIError(Exception):
    def __init__(self, code, message=""):
        super().__init__(message or code)
        self.code, self.message = code, message


class Stop:
    """Somebody does not want the answer any more: closes the connection, or ends the program."""
    def __init__(self):
        self.flag, self.calls = threading.Event(), []

    def set(self):
        self.flag.set()
        for f in list(self.calls):
            try:
                f()
            except Exception:                             # it was over already
                pass

    def on(self, f):
        self.calls.append(f)
        if self.flag.is_set():
            f()


# ---------------------------------------------------------------- the settings, and the keys
def load():
    try:
        x = json.loads(SETTINGS.read_text(encoding="utf-8-sig"))
    except FileNotFoundError:
        return {}
    except ValueError as x:
        raise Problem(f"{SETTINGS.name} is not valid JSON: {x}") from None
    return x.get("ai") or {}


def save(ai):
    x = {}
    if SETTINGS.is_file():
        try:
            x = json.loads(SETTINGS.read_text(encoding="utf-8-sig"))
        except ValueError:
            shutil.copy(SETTINGS, SETTINGS.with_suffix(".old"))
    x["ai"] = ai
    SETTINGS.write_text(json.dumps(x, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def host_of(ai):
    return urllib.parse.urlsplit(ai.get("url") or "").netloc.lower()


def is_local(ai):
    h = urllib.parse.urlsplit(ai.get("url") or "").hostname or ""
    return h in ("localhost", "127.0.0.1", "::1") or h.endswith((".local", ".localhost")) or bool(re.fullmatch(r"(10\.\d+|192\.168|172\.(1[6-9]|2\d|3[01]))\.\d+\.\d+", h))


def _keys():
    try:
        return json.loads(KEYS.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def keep_key(ai, key):
    """Stores the key of a service in the home folder; an empty one removes it."""
    x = _keys()
    x.pop(host_of(ai), None)
    if key:
        x[host_of(ai)] = key
    KEYS.parent.mkdir(mode=0o700, exist_ok=True)
    f = os.open(KEYS, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(f, "w", encoding="utf-8") as h:
        json.dump(x, h)


def key_of(ai):
    """(the key, where it comes from), never shown anywhere. A key belongs to one address and is sent to no other."""
    names = [ai["key_env"]] if ai.get("key_env") else ai.get("env") or []
    if ai.get("key_env") and os.environ.get(ai["key_env"]):
        return os.environ[ai["key_env"]].strip(), "the variable " + ai["key_env"]
    if ai.get("key_command"):
        try:
            r = subprocess.run(ai["key_command"], shell=isinstance(ai["key_command"], str), capture_output=True, text=True, timeout=60)
        except (OSError, subprocess.TimeoutExpired) as x:
            raise AIError("wrong_key", f"The command for the key does not work: {x}") from None
        if r.returncode or not r.stdout.strip():
            raise AIError("wrong_key", "The command for the key gives no key.")
        return r.stdout.strip().split("\n")[0], "the command for the key"
    kept = _keys().get(host_of(ai))
    if kept:
        return kept, "your home folder"
    for n in names:
        if os.environ.get(n):
            return os.environ[n].strip(), "the variable " + n
    return "", ""


# ---------------------------------------------------------------- what the page is told
def describe(ai):
    kind = ai.get("kind", "none")
    if kind == "none":
        return {"on": False}
    name = "the agent in your chat" if kind == "chat" else ai.get("name") or ai.get("model") or "AI"
    where = "chat" if kind == "chat" else name if kind == "command" else host_of(ai)
    return {"on": True, "name": name + (f" ({ai['model']})" if kind == "command" and ai.get("model") else ""), "where": where,
            "max": int(ai.get("pictures", 5)), "auto": bool(ai.get("auto", kind != "chat")), "parallel": int(ai.get("parallel", 1 if kind == "chat" or is_local(ai) else 2))}


def ask(ai, prompt, pictures=(), stop=None):
    """The answer in pieces. pictures: PNG files as bytes"""
    stop, kind = stop or Stop(), ai.get("kind", "none")
    way = {"openai": _openai, "anthropic": _anthropic, "command": _command, "chat": _chat}.get(kind)
    if not way:
        raise AIError("other", "No AI is connected.")
    some = False
    for piece in _without_thoughts(way(ai, prompt, list(pictures), stop)):
        if stop.flag.is_set():
            raise AIError("cancelled")
        some = some or bool(piece.strip())
        yield piece
    if stop.flag.is_set():
        raise AIError("cancelled")
    if not some:
        raise AIError("empty", "The answer is empty.")


def _without_thoughts(pieces):
    """Some models write down their thoughts first, between <think> and </think>. They are no part of the answer."""
    held, state = "", "start"
    for p in pieces:
        if state == "open":
            yield p
            continue
        held += p
        if state == "start":
            t = held.lstrip()
            if t.startswith("<think>"):
                state = "thinking"
            elif "<think>".startswith(t):
                continue
            else:
                state = "open"
                yield held
                continue
        at = held.find("</think>")
        if at >= 0:
            state = "open"
            yield held[at + 8:].lstrip()
    if state == "start" and held:
        yield held


# ---------------------------------------------------------------- services in the web, or on this computer
def _problem(status, body):
    s = body[:1500]
    low = s.lower()
    if status in (401, 403):
        code = "wrong_key"
    elif status == 402 or re.search(r"insufficient_quota|credit balance|billing|usage limit", low):
        code = "usage_limit"
    elif status == 404 or re.search(r"model.{0,60}(not found|not exist|does not exist)|no such model", low):
        code = "no_model"
    elif status in (429, 529):
        code = "rate_limited"
    elif status == 413:
        code = "too_large"
    elif status in (400, 422, 500) and re.search(r"image|vision|multimodal", low):
        code = "no_images"
    else:
        code = "service"
    try:
        x = json.loads(body)
        x = x[0] if isinstance(x, list) and x else x
        x = x.get("error", x) if isinstance(x, dict) else x
        s = x.get("message", s) if isinstance(x, dict) else x if isinstance(x, str) else s
    except ValueError:
        pass
    return AIError(code, f"{status}: {str(s)[:600]}")


def _open(ai, path, head, body, stop):
    """Sends a request and gives back the open answer. Tries again if the service is only busy."""
    url = ai["url"].rstrip("/") + path

    def kept(cls):                                        # remembers the socket, so that "stop" can close it at any time
        class Kept(cls):
            def connect(self):
                super().connect()
                sock = self.sock
                stop.on(lambda: sock.shutdown(socket.SHUT_RDWR))
        return Kept

    class Plain(urllib.request.HTTPHandler):
        def http_open(self, r):
            return self.do_open(kept(http.client.HTTPConnection), r)

    class Safe(urllib.request.HTTPSHandler):
        def https_open(self, r):
            return self.do_open(kept(http.client.HTTPSConnection), r, context=ssl.create_default_context())

    class Stay(urllib.request.HTTPRedirectHandler):       # a key is not carried to another address
        def redirect_request(self, *a):
            return None
    opener = urllib.request.build_opener(Plain, Safe, Stay, *([urllib.request.ProxyHandler({})] if is_local(ai) else []))
    data = json.dumps(body).encode()
    for attempt in range(3):
        try:
            return opener.open(urllib.request.Request(url, data, {"Content-Type": "application/json", "Accept": "text/event-stream, application/json", "User-Agent": "practice-by-pen", **head}, method="POST"), timeout=float(ai.get("timeout", 300)))
        except urllib.error.HTTPError as x:
            text = x.read(20000).decode("utf-8", "replace")
            err = _problem(x.code, text)
            wait = x.headers.get("retry-after") or ""
            wait = float(wait) if re.fullmatch(r"[0-9.]+", wait) else 2 * (attempt + 1)
            if x.code not in (408, 409, 429, 500, 502, 503, 504, 529) or err.code not in ("rate_limited", "service") or attempt == 2 or wait > 20:
                raise err from None
        except (urllib.error.URLError, http.client.HTTPException, OSError) as x:
            if stop.flag.is_set():
                raise AIError("cancelled") from None
            why = getattr(x, "reason", x)
            if isinstance(why, ssl.SSLCertVerificationError):
                raise AIError("offline", f"{url}: the certificate could not be checked ({why.verify_message}). On a Mac, run \"Install Certificates.command\" in the folder of Python once.") from None
            if isinstance(why, (socket.timeout, TimeoutError)):
                raise AIError("timeout", f"{url} did not answer in time.") from None
            if attempt or isinstance(why, (socket.gaierror, ConnectionRefusedError)):
                raise AIError("offline", f"{url} cannot be reached: {why}") from None
            wait = 1
        if stop.flag.wait(wait):
            raise AIError("cancelled")
    raise AIError("offline", url)


def _events(answer, stop):
    """The pieces of data of an answer that comes bit by bit; or the whole answer, if the service does not do that."""
    try:
        if "json" in (answer.headers.get("content-type") or "") and "stream" not in answer.headers.get("content-type"):
            yield json.loads(answer.read().decode("utf-8"))
            return
        for row in answer:
            row = row.decode("utf-8", "replace").strip()
            if row.startswith("data:"):
                yield {"done": True} if row[5:].strip() == "[DONE]" else json.loads(row[5:])
    except (socket.timeout, TimeoutError):
        raise AIError("timeout", "The answer broke off.") from None
    except (OSError, http.client.HTTPException, ValueError, AttributeError) as x:
        raise AIError("cancelled" if stop.flag.is_set() else "offline", f"The answer broke off: {x}") from None
    finally:
        try:
            answer.close()
        except Exception:
            pass


def _key(ai):
    key, _ = key_of(ai)
    if not key and not is_local(ai):
        raise AIError("wrong_key", f"There is no key for {host_of(ai)}. The person who owns the key types it in with: python pen.py key")
    return key


def _b64(b):
    return base64.b64encode(b).decode()


def _openai(ai, prompt, pictures, stop):
    key, plain = _key(ai), lambda c: c if isinstance(c, str) else "".join(x.get("text", "") for x in c if isinstance(x, dict)) if isinstance(c, list) else ""
    detail = {"detail": "high"} if host_of(ai) == "api.openai.com" else {}
    content = [{"type": "image_url", "image_url": {"url": "data:image/png;base64," + _b64(p), **detail}} for p in pictures] + [{"type": "text", "text": prompt}]
    body = {"model": ai.get("model", ""), "stream": True, "messages": [{"role": "user", "content": content}], **ai.get("extra", {})}
    end = ""
    for x in _events(_open(ai, "/chat/completions", {"Authorization": "Bearer " + key} if key else {}, body, stop), stop):
        if x.get("error"):
            e = x["error"]
            raise _problem(int(e["code"]) if isinstance(e, dict) and str(e.get("code", "")).isdigit() else 0, json.dumps({"error": e}))
        c = (x.get("choices") or [{}])[0]
        yield plain((c.get("delta") or c.get("message") or {}).get("content"))
        end = c.get("finish_reason") or end or ("stop" if x.get("done") or c.get("message") else "")
    if end == "content_filter":
        raise AIError("refused", "The service has stopped the answer.")
    if not end and not stop.flag.is_set():
        raise AIError("offline", "The answer broke off.")


def _anthropic(ai, prompt, pictures, stop):
    key, model = _key(ai), ai.get("model", "")
    signed_in = "print-credentials" in str(ai.get("key_command", ""))      # "ant auth print-credentials --access-token" gives the token of a sign-in, not a key
    head = {**({"Authorization": "Bearer " + key} if signed_in else {"x-api-key": key}), "anthropic-version": "2026-10-21"}
    content = [{"type": "image", "source": {"type": "base64", "media_type": "image/png", "data": _b64(p)}} for p in pictures] + [{"type": "text", "text": prompt}]
    body = {"model": model, "max_tokens": 32000, "stream": True, "messages": [{"role": "user", "content": content}]}
    if re.match(r"claude-(fable|mythos|opus|sonnet|haiku)-5", model):
        body["output_config"] = {"effort": ai.get("effort", "medium")}
    if re.match(r"claude-(fable-5|opus-5|sonnet-5-[56])", model) and ai.get("fallback", True):
        body["fallbacks"] = "default"                     # if this model declines a request, another one of the service answers it
        head["anthropic-beta"] = "server-side-fallback-2026-07-01"
    body.update(ai.get("extra", {}))
    end = ""
    for x in _events(_open(ai, "/messages", head, body, stop), stop):
        t = x.get("type")
        if t == "error":
            e = x.get("error") or {}
            raise _problem({"overloaded_error": 529, "rate_limit_error": 429}.get(e.get("type"), 0), json.dumps(x))
        if t == "message":
            yield "".join(c.get("text", "") for c in x.get("content", []) if c.get("type") == "text")
            end = x.get("stop_reason") or end
        elif t == "content_block_delta" and (x.get("delta") or {}).get("type") == "text_delta":
            yield x["delta"]["text"]
        elif t == "message_delta":
            end = (x.get("delta") or {}).get("stop_reason") or end
    if end == "refusal":
        raise AIError("refused", "The model did not want to answer.")
    if not end and not stop.flag.is_set():
        raise AIError("offline", "The answer broke off.")


# ---------------------------------------------------------------- a program on this computer
def fill(command, model, names):
    """Puts the model and the pictures into a command. An option whose value is empty is left out, together with its name."""
    out = []
    for arg in command:
        if arg == "{each picture}":
            out += names
        elif "{model}" in arg or "{pictures}" in arg:
            value = {"{model}": model or "", "{pictures}": ",".join(names)}
            if any(k in arg and not v for k, v in value.items()):
                if out and out[-1].startswith("-") and arg in value:
                    out.pop()
                continue
            for k, v in value.items():
                arg = arg.replace(k, v)
            out.append(arg)
        else:
            out.append(arg)
    return out


def _command(ai, prompt, pictures, stop):
    command = ai.get("command") or []
    if not command:
        raise AIError("other", "The settings name no command.")
    programs = list(dict.fromkeys(p for p in [shutil.which(command[0])] + [shutil.which(command[0], path=d) for d in os.get_exec_path()] if p))
    if not programs:
        raise AIError("unavailable", f"The program {command[0]} was not found on this computer.")
    folder = Path(tempfile.mkdtemp(prefix="pen-"))        # it holds only this request, so an agent that looks around finds nothing else
    try:
        names = [f"picture-{i}.png" for i, _ in enumerate(pictures, 1)]
        for n, p in zip(names, pictures):
            (folder / n).write_bytes(p)
        if names and not any("{pictures}" in a or "{each picture}" in a for a in command):
            prompt = f"The pictures of this request are files in the current folder: {', '.join(names)}. Open every one of them and look at it before you answer.\n\n" + prompt
        by_file = ai.get("prompt") == "file"
        if by_file:
            (folder / "request.md").write_text(prompt, encoding="utf-8")
        own = {} if os.name == "nt" else {"start_new_session": True}
        env = {k: v for k, v in os.environ.items() if not SESSION.fullmatch(k)}
        for program in programs:                          # a shortcut of the Windows Store can lead nowhere: then the next program with this name
            try:
                p = subprocess.Popen([program] + fill(command[1:], ai.get("model"), names), cwd=folder, env=env, stdin=subprocess.DEVNULL if by_file else subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, **own)
                break
            except OSError:
                if program == programs[-1]:
                    raise

        def end():
            if p.poll() is None:
                if os.name == "nt":
                    subprocess.run(["taskkill", "/T", "/F", "/PID", str(p.pid)], capture_output=True)
                else:
                    os.killpg(p.pid, 9)
        stop.on(end)
        late = threading.Timer(float(ai.get("timeout", 600)), end)
        late.daemon = True
        late.start()
        errors = []
        t = threading.Thread(target=lambda: errors.append(p.stderr.read()), daemon=True)
        t.start()
        if not by_file:
            def give():
                try:
                    p.stdin.write(prompt.encode())
                    p.stdin.close()
                except OSError:                           # it has ended already
                    pass
            threading.Thread(target=give, daemon=True).start()
        said, begun = b"", time.time()
        while True:
            b = p.stdout.read1(65536)
            if not b:
                break
            said += b
            if len(said) > 2_000_000:
                end()
        code = p.wait()
        late.cancel()
        t.join(2)
        if stop.flag.is_set():
            raise AIError("cancelled")
        text, wrong = said.decode("utf-8", "replace"), (errors[0] if errors else b"").decode("utf-8", "replace")
        if code:
            if time.time() - begun >= float(ai.get("timeout", 600)) - 1:
                raise AIError("timeout", f"{command[0]} needed too long.")
            all_ = (text.strip() + "\n" + wrong.strip()).strip()[-800:]
            low = all_.lower()
            raise AIError("wrong_key" if re.search(r"log ?in|sign ?in|authenticat|unauthorized|api key|\b401\b", low) else "usage_limit" if re.search(r"usage limit|quota|credit", low) else "rate_limited" if re.search(r"rate.?limit|too many requests|\b429\b", low) else "service", f"{command[0]} ended with code {code}: {all_}")
        yield re.sub(r"\x1b\[[0-9;?]*[A-Za-z]", "", text)
    except OSError as x:
        raise AIError("unavailable", f"{command[0]} could not be started: {x}") from None
    finally:
        shutil.rmtree(folder, ignore_errors=True)


# ---------------------------------------------------------------- the agent in the chat: a small letter box of files
def _chat(ai, prompt, pictures, stop):
    MAIL.mkdir(parents=True, exist_ok=True)
    tidy_mail()
    name = f"{int(time.time())}-{uuid.uuid4().hex[:4]}"
    box, begun = MAIL / name, time.time()
    box.mkdir()
    try:
        for i, p in enumerate(pictures, 1):
            (box / f"picture-{i}.png").write_bytes(p)
        (box / "request.md").write_text(prompt, encoding="utf-8")
        (box / "ready").touch()
        while True:
            if (box / "answer.txt").is_file():
                yield (box / "answer.txt").read_text(encoding="utf-8")
                return
            if stop.flag.wait(0.2):
                raise AIError("cancelled")
            t = time.time()
            if not (box / "taken").is_file():
                if t - begun > 6 and not waiting():
                    raise AIError("nobody", 'No agent waits for work. The agent in the chat runs "python pen.py wait".')
            elif t - (box / "taken").stat().st_mtime > float(ai.get("timeout", 900)):
                raise AIError("timeout", "The agent in the chat has not answered.")
    finally:
        shutil.rmtree(box, ignore_errors=True)


def waiting():
    try:
        return time.time() - (MAIL / "waiting").stat().st_mtime < 4
    except OSError:
        return False


def tidy_mail():
    for d in MAIL.iterdir():
        if d.is_dir() and time.time() - d.stat().st_mtime > 7200:
            shutil.rmtree(d, ignore_errors=True)


def wait_for_request(minutes):
    """The next request (its folder), or None if none has come in this time"""
    MAIL.mkdir(parents=True, exist_ok=True)
    end = time.time() + minutes * 60
    while time.time() < end:
        (MAIL / "waiting").touch()
        for d in sorted(d for d in MAIL.iterdir() if d.is_dir() and (d / "ready").is_file() and not (d / "taken").is_file()):
            try:
                (d / "taken").touch(exist_ok=False)
            except OSError:                               # taken by another one, or withdrawn
                continue
            return d
        time.sleep(0.5)
    return None


def give_answer(name, text):
    box = MAIL / Path(name).name
    if not (box / "request.md").is_file():
        return False                                      # the student does not wait for it any more
    (box / "answer.part").write_text(text, encoding="utf-8")
    os.replace(box / "answer.part", box / "answer.txt")
    return True
