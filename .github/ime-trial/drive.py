#!/usr/bin/env python3
"""Keyboard insets trial (#3222) on an Android 15 emulator (temporary, removed before merge).

Drives the debug build of the PR with adb and uiautomator against a seeded server
(scripts/preview.mjs on the runner, 10.0.2.2:8090 from the emulator), takes a
screenshot after every step and writes report.md. Every scenario is independent:
a failing step is recorded and the next scenario still runs.

    drive.py <pr> <apk> <preview/state.json> <out dir>
"""
import json
import re
import subprocess
import sys
import time
import traceback
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

PR, APK, STATE, OUT = sys.argv[1], sys.argv[2], sys.argv[3], Path(sys.argv[4])
PKG = "app.opentodo.debug"
SERVER = "http://10.0.2.2:8090"
HOST_BASE = "http://127.0.0.1:8090"
EMAIL, PASSWORD = "ada@example.com", "correct horse battery staple"
OUT.mkdir(parents=True, exist_ok=True)
state = json.loads(Path(STATE).read_text())
report: list[str] = []
counter = [0]


def log(msg: str) -> None:
    print(msg, flush=True)
    report.append(msg)


def adb(*args: str, check: bool = False, timeout: int = 60) -> str:
    r = subprocess.run(["adb", *args], capture_output=True, text=True, timeout=timeout)
    if check and r.returncode:
        raise RuntimeError(f"adb {' '.join(args)}: {r.stderr.strip() or r.stdout.strip()}")
    return r.stdout


def sh(cmd: str, timeout: int = 60) -> str:
    return adb("shell", cmd, timeout=timeout)


# ---- screen -----------------------------------------------------------------

def dump() -> list[dict]:
    for _ in range(4):
        raw = adb("exec-out", "uiautomator", "dump", "/dev/tty", timeout=30)
        start = raw.find("<?xml")
        end = raw.rfind("</hierarchy>")
        if start >= 0 and end > 0:
            try:
                root = ET.fromstring(raw[start:end + len("</hierarchy>")])
            except ET.ParseError:
                time.sleep(1)
                continue
            nodes = []
            for n in root.iter("node"):
                m = re.match(r"\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]", n.get("bounds", ""))
                if not m:
                    continue
                x1, y1, x2, y2 = map(int, m.groups())
                nodes.append({
                    "text": n.get("text", ""), "desc": n.get("content-desc", ""),
                    "id": n.get("resource-id", ""), "cls": n.get("class", ""), "pkg": n.get("package", ""),
                    "clickable": n.get("clickable") == "true", "focused": n.get("focused") == "true",
                    "password": n.get("password") == "true",
                    "x": (x1 + x2) // 2, "y": (y1 + y2) // 2, "w": x2 - x1, "h": y2 - y1,
                })
            return nodes
        time.sleep(1)
    return []


def texts(nodes: list[dict]) -> list[str]:
    out = []
    for n in nodes:
        for v in (n["text"], n["desc"]):
            if v and v not in out:
                out.append(v)
    return out


def shot(name: str) -> list[dict]:
    counter[0] += 1
    base = OUT / f"{counter[0]:02d}-{name}"
    png = subprocess.run(["adb", "exec-out", "screencap", "-p"], capture_output=True, timeout=30).stdout
    base.with_suffix(".png").write_bytes(png)
    nodes = dump()
    base.with_suffix(".txt").write_text(
        f"top: {top()}\n" + "\n".join(f"{n['cls']} | {n['text']!r} | {n['desc']!r} | {n['id']} | ({n['x']},{n['y']}) {n['w']}x{n['h']}" for n in nodes))
    report.append(f"  - shot `{base.name}.png`")
    return nodes


def find(nodes: list[dict], pattern: str, field: str = "any") -> dict | None:
    rx = re.compile(pattern, re.I)
    for n in nodes:
        vals = [n["text"], n["desc"]] if field == "any" else [n[field]]
        if any(v and rx.search(v) for v in vals) and n["w"] > 0 and n["h"] > 0:
            return n
    return None


def wait_for(pattern: str, timeout: float = 30, field: str = "any") -> dict | None:
    end = time.time() + timeout
    while time.time() < end:
        dismiss_system_dialogs()
        n = find(dump(), pattern, field)
        if n:
            return n
        time.sleep(1)
    return None


def tap(n: dict) -> None:
    sh(f"input tap {n['x']} {n['y']}")
    time.sleep(0.8)


def tap_text(pattern: str, timeout: float = 15) -> dict:
    n = wait_for(pattern, timeout)
    if not n:
        raise AssertionError(f"nothing on screen matches /{pattern}/")
    tap(n)
    return n


def type_text(s: str) -> None:
    esc = s.replace("\\", "\\\\").replace(" ", "%s").replace("'", "\\'").replace("&", "\\&").replace("(", "\\(").replace(")", "\\)")
    sh(f"input text '{esc}'")
    time.sleep(0.6)


def key(code: str) -> None:
    sh(f"input keyevent {code}")
    time.sleep(0.8)


def top() -> str:
    out = sh("dumpsys activity activities | grep -E 'topResumedActivity|mResumedActivity' | head -1")
    m = re.search(r"\{[^}]*\s([\w.]+/[\w.$]+)", out)
    return m.group(1) if m else out.strip()


def dismiss_system_dialogs() -> None:
    nodes = dump()
    for pat in (r"^(Allow|Don.t allow|OK|Got it|Close app|Wait)$",):
        n = find(nodes, pat)
        if n and n["pkg"] in ("com.android.permissioncontroller", "android", "com.google.android.permissioncontroller"):
            tap(n)


# ---- server -----------------------------------------------------------------

def api(path: str) -> dict:
    cookies = "; ".join(f"{c['name']}={c['value']}" for c in state["storageState"]["cookies"])
    req = urllib.request.Request(HOST_BASE + path, headers={"Cookie": cookies, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read())


def tasks() -> list[dict]:
    data = api("/api/v1/tasks?limit=500")
    return data.get("tasks", data if isinstance(data, list) else [])


def wait_task(title: str, timeout: float = 90) -> dict | None:
    end = time.time() + timeout
    while time.time() < end:
        for t in tasks():
            if t.get("title") == title:
                return t
        time.sleep(3)
    return None


# ---- scenarios ----------------------------------------------------------------

results: list[tuple[str, str, str]] = []


def scenario(name: str):
    def wrap(fn):
        def run():
            log(f"\n### {name}")
            try:
                note = fn() or ""
                results.append((name, "PASS", note))
                log(f"**PASS** {note}")
            except Exception as e:  # noqa: BLE001 - every failure is a finding
                try:
                    shot("failure")
                except Exception:  # noqa: BLE001
                    pass
                results.append((name, "FAIL", str(e)))
                log(f"**FAIL** {e}")
                print(traceback.format_exc(), flush=True)
        return run
    return wrap


def launch(component: str, data: str | None = None, action: str = "android.intent.action.VIEW", extra: str = "") -> str:
    cmd = f"am start -W -a {action} -n {PKG}/{component} {extra}"
    if data is not None:
        cmd += f" -d '{data}'"
    return sh(cmd)


def other_app() -> None:
    sh("am start -W -a android.settings.SETTINGS")
    time.sleep(2)


@scenario("Setup: connect to the seeded server and sign in")
def setup():
    adb("install", "-r", "-g", APK, check=True, timeout=240)
    sh(f"pm grant {PKG} android.permission.POST_NOTIFICATIONS")
    sh(f"am start -W -n {PKG}/app.opentodo.MainActivity")
    field = wait_for("EditText", 40, field="cls")
    shot("setup-screen")
    if not field:
        raise AssertionError("no server address field")
    signed = None
    for _ in range(6):
        field = find(dump(), "EditText", field="cls")
        if field and field["text"] != SERVER:
            tap(field)
            time.sleep(1)
            sh("input keyevent KEYCODE_MOVE_END; for i in $(seq 1 40); do input keyevent KEYCODE_DEL; done", timeout=90)
            type_text(SERVER)
            key("KEYCODE_ESCAPE")
            time.sleep(1.5)
        n = find(dump(), r"^(Connect anyway|Connect)$")
        if n:
            tap(n)
        signed = wait_for(r"^Password$|^Sign in$", 12)
        if signed:
            break
    if not signed:
        shot("no-sign-in")
        raise AssertionError("the sign-in page did not appear")
    shot("sign-in")
    nodes = dump()
    edits = [n for n in nodes if n["cls"] == "android.widget.EditText"]
    if len(edits) < 2:
        raise AssertionError(f"expected email and password fields, found {len(edits)}")
    tap(edits[0]); type_text(EMAIL)
    tap(edits[1]); type_text(PASSWORD)
    key("KEYCODE_ESCAPE")
    btn = [n for n in dump() if re.fullmatch(r"Sign in", n["text"] or n["desc"] or "") and n["cls"].endswith("Button")]
    if btn:
        tap(btn[0])
    else:
        tap_text(r"^Sign in$")
    if not wait_for(r"^(Today|Inbox|Upcoming)$", 60):
        shot("after-sign-in")
        raise AssertionError("the app did not open after sign-in")
    time.sleep(6)
    shot("signed-in")
    return f"top activity {top()}"


# ---- keyboard insets (#3222) ------------------------------------------------

def field_node(nodes: list[dict]) -> dict | None:
    return next((n for n in nodes if n["cls"] == "android.widget.EditText"), None)


def ime_top() -> int | None:
    """The keyboard window's top edge, from the window manager."""
    out = sh("dumpsys window windows | grep -A30 'InputMethod' | grep -m1 -E 'mFrame=|frame='")
    m = re.search(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", out)
    return int(m.group(2)) if m else None


def title_y(nodes: list[dict]) -> int | None:
    ys = [n["y"] for n in nodes if re.fullmatch(r"Today", n["text"] or n["desc"] or "") and n["h"] > 0]
    return min(ys) if ys else None


measures: dict[str, object] = {}


def scenarios_ime():
    @scenario("Today before quick add")
    def before():
        tap_text(r"^Today$")
        time.sleep(3)
        nodes = shot("today-before")
        measures["title_before"] = title_y(nodes)
        return f"Today title y={measures['title_before']}"

    @scenario("Quick add with the keyboard up")
    def open_add():
        n = wait_for(r"^Add task$", 15)
        if not n:
            raise AssertionError("no Add task button")
        tap(n)
        time.sleep(3)
        type_text("Milk tomorrow")
        time.sleep(2)
        nodes = shot("quick-add-keyboard")
        f = field_node(nodes)
        kb = ime_top()
        h = int(sh("wm size").strip().split()[-1].split("x")[1])
        measures["field_y"] = f and f["y"]
        measures["ime_top"] = kb
        gap = (kb - f["y"]) if f and kb else None
        measures["gap"] = gap
        return f"field y={f and f['y']}, keyboard top={kb}, screen h={h}, gap field→keyboard={gap}px"

    @scenario("Close quick add, Today again")
    def close():
        key("KEYCODE_BACK")
        time.sleep(1.5)
        key("KEYCODE_BACK")
        time.sleep(3)
        nodes = shot("today-after")
        measures["title_after"] = title_y(nodes)
        return f"Today title y before={measures['title_before']} after={measures['title_after']}"

    @scenario("Three more open/close rounds, then a row's hold menu")
    def rounds():
        for i in range(3):
            n = wait_for(r"^Add task$", 10)
            if n:
                tap(n)
                time.sleep(2.5)
                key("KEYCODE_BACK"); time.sleep(1)
                key("KEYCODE_BACK"); time.sleep(2)
        nodes = shot("today-after-rounds")
        measures["title_rounds"] = title_y(nodes)
        rows = [n for n in nodes if n["clickable"] and n["h"] > 80 and 400 < n["y"] < 1800 and (n["text"] or n["desc"])]
        if rows:
            r = rows[0]
            sh(f"input swipe {r['x']} {r['y']} {r['x']} {r['y']} 900")
            time.sleep(2)
            shot("row-menu")
            key("KEYCODE_BACK"); time.sleep(1.5)
        return f"Today title y after rounds={measures['title_rounds']}"

    for s in (before, open_add, close, rounds):
        s()


def main() -> None:
    sh("logcat -G 16M; logcat -c")
    log(f"# Keyboard insets trial: {PR}\n")
    log(f"Device: {sh('getprop ro.product.model').strip()}, Android {sh('getprop ro.build.version.release').strip()} (API {sh('getprop ro.build.version.sdk').strip()})")
    setup()
    if results[-1][1] == "PASS":
        scenarios_ime()
    summary = ["", "## Summary", "", "| Scenario | Result | Note |", "|---|---|---|"]
    summary += [f"| {n} | {r} | {note.replace('|', '/')[:400]} |" for n, r, note in results]
    summary += ["", "measures: " + json.dumps(measures)]
    (OUT / "report.md").write_text("\n".join(report + summary) + "\n")
    print("\n".join(summary))
    sh("logcat -d > /sdcard/trial-logcat.txt")
    adb("pull", "/sdcard/trial-logcat.txt", str(OUT / "logcat.txt"))


main()
