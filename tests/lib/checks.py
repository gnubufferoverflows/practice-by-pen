"""A small count of checks, in the same form as in the tests of the page."""
import os
import sys
import traceback

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
os.environ["PYTHONUTF8"] = "1"                           # also for the programs that a test starts

n = bad = 0


def check(name, got, want=True):
    global n, bad
    n += 1
    if got != want:
        bad += 1
        print("BAD ", name, "| got", repr(got)[:600], "| expected", repr(want)[:600])


def code_of(f, *a, **k):
    """Runs f and gives back the code of its AIError, or what it returned"""
    try:
        r = f(*a, **k)
        return "".join(r) if hasattr(r, "__next__") else r
    except Exception as x:
        if hasattr(x, "code"):
            return x.code
        traceback.print_exc()
        return f"{type(x).__name__}: {x}"


def done(name):
    print(f"{name}: {n} checks, {bad} bad")
    sys.exit(1 if bad else 0)
