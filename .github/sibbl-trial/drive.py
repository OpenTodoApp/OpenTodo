#!/usr/bin/env python3
"""Trial of a contributor's Android PR on the CI emulator (temporary, not for main).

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
    time.sleep(4)
    shot("signed-in")
    return f"top activity {top()}"


def save_panel(title: str) -> None:
    """Type into the focused Quick Add line and save it."""
    nodes = dump()
    edit = next((n for n in nodes if n["cls"] == "android.widget.EditText" and n["focused"]), None) \
        or next((n for n in nodes if n["cls"] == "android.widget.EditText"), None)
    if edit and not edit["focused"]:
        tap(edit)
    type_text(title)
    shot("typed")
    nodes = dump()
    btn = find(nodes, r"^(Add|Add task|Save|Done)$")
    if btn:
        tap(btn)
    else:
        key("KEYCODE_ENTER")
    time.sleep(3)


# -- #2651 -------------------------------------------------------------------

def scenarios_2651():
    @scenario("2651 warm: with the app running, a launcher gesture opens the panel over another app, saves, returns to it")
    def warm():
        # ShortcutActivity is not exported (only the launcher's own shortcuts reach it), so a
        # gesture launcher's saved component stands in for it here.
        other_app()
        launch("app.opentodo.QuickAddOverlayActivity", "opentodo-open:/?add=")
        t = ""
        for _ in range(15):
            t = top()
            if "QuickAddPanelActivity" in t:
                break
            time.sleep(1)
        time.sleep(2)
        nodes = shot("panel-over-settings")
        if "QuickAddPanelActivity" not in t:
            raise AssertionError(f"top activity is {t}, not the panel")
        save_panel("Trial warm task")
        after = top()
        shot("after-save")
        task = wait_task("Trial warm task")
        if not task:
            raise AssertionError("the task never reached the server")
        if "settings" not in after.lower():
            return f"saved, but after saving the top activity is {after} (expected Settings)"
        return f"saved and synced; back on {after}"

    @scenario("2651 preset: gesture launcher (MainActivity) with project=Work lands in Work")
    def preset():
        other_app()
        launch("app.opentodo.MainActivity", f"opentodo-open:/?add=&project={state['work']}")
        time.sleep(5)
        shot("panel-project")
        t = top()
        if "QuickAddPanelActivity" not in t:
            raise AssertionError(f"top activity is {t}, not the panel")
        save_panel("Trial project task")
        task = wait_task("Trial project task")
        if not task:
            raise AssertionError("the task never reached the server")
        if task.get("project_id") != state["work"]:
            raise AssertionError(f"task landed in project {task.get('project_id')}, expected Work {state['work']}")
        return "task saved in Work"

    @scenario("2651 back: Back closes the panel without saving")
    def back():
        other_app()
        before = len(tasks())
        launch("app.opentodo.ShortcutActivity", "opentodo-open:/?add=")
        time.sleep(4)
        type_text("Trial discarded")
        key("KEYCODE_BACK")
        key("KEYCODE_BACK")
        time.sleep(2)
        shot("after-back")
        time.sleep(8)
        if any(t.get("title") == "Trial discarded" for t in tasks()):
            raise AssertionError("a discarded draft was saved")
        return f"nothing saved ({before} tasks before and after); top {top()}"

    @scenario("2651 cold: app killed, legacy launcher alias opens the panel")
    def cold():
        sh(f"am force-stop {PKG}")
        other_app()
        launch("app.opentodo.QuickAddOverlayActivity", "opentodo-open:/?add=")
        found = None
        for _ in range(20):
            if "QuickAddPanelActivity" in top() and find(dump(), "EditText", field="cls"):
                found = True
                break
            time.sleep(1)
        shot("cold-panel")
        if not found:
            raise AssertionError(f"no panel after a cold start; top {top()}")
        save_panel("Trial cold task")
        if not wait_task("Trial cold task"):
            raise AssertionError("the task never reached the server")
        return f"saved and synced; top after save {top()}"

    @scenario("2651 safety: a foreign link with an unknown parameter goes to the app, not the panel")
    def foreign():
        other_app()
        launch("app.opentodo.MainActivity", "opentodo-open:/?add=x&evil=1")
        time.sleep(4)
        shot("foreign-link")
        t = top()
        if "QuickAddPanelActivity" in t:
            raise AssertionError("the panel accepted an unknown parameter")
        return f"top {t}"

    for s in (warm, preset, back, cold, foreign):
        s()


# -- launcher widgets (2649, 2650) -----------------------------------------------

def home() -> None:
    key("KEYCODE_HOME")
    time.sleep(1.5)


def add_widget(app_label: str, widget_name: str) -> None:
    """Long-press the home screen, open Widgets, search the app and drag the widget to the home screen."""
    home()
    size = re.search(r"(\d+)x(\d+)", sh("wm size"))
    w, h = (int(size.group(1)), int(size.group(2))) if size else (1080, 2400)
    density = re.search(r"(\d+)", sh("wm density"))
    scale = (int(density.group(1)) / 160) if density else 1
    sh(f"input swipe {w // 2} {h // 2} {w // 2} {h // 2} 1500")
    time.sleep(1.5)
    tap_text(r"^Widgets$", 10)
    time.sleep(2)
    search = find(dump(), r"EditText", "cls")
    if search:
        tap(search)
        type_text(app_label)
        key("KEYCODE_ESCAPE")
        time.sleep(2)
    header = find(dump(), r"^OpenTodo", "text")
    if header and not any(n["id"].endswith("widget_name") for n in dump()):
        tap(header)
        time.sleep(2)
    for _ in range(5):
        nodes = dump()
        idx = next((i for i, n in enumerate(nodes) if n["id"].endswith("widget_name") and re.fullmatch(widget_name, n["text"])), None)
        if idx is not None:
            break
        sh(f"input swipe {w // 2} {int(h * 0.8)} {w // 2} {int(h * 0.5)} 400")
        time.sleep(1)
    shot("widget-picker")
    if idx is None:
        raise AssertionError(f"no widget named /{widget_name}/ in the picker")
    preview = next((n for n in reversed(nodes[:idx]) if n["id"].endswith("widget_preview")), nodes[idx])
    # The device works in pixels; uiautomator bounds are pixels too.
    x, y = preview["x"], preview["y"]
    tx, ty = w // 2, h // 3
    sh(f"input motionevent DOWN {x} {y}")
    time.sleep(1.6)
    for i in range(1, 11):
        sh(f"input motionevent MOVE {x + (tx - x) * i // 10} {y + (ty - y) * i // 10}")
        time.sleep(0.12)
    time.sleep(0.8)
    sh(f"input motionevent UP {tx} {ty}")
    time.sleep(4)


def scenarios_2649():
    @scenario("2649 shortcut presets: the Add task shortcut screen opens")
    def shortcut_screen():
        launch("app.opentodo.QuickAddConfigActivity", None, "android.intent.action.CREATE_SHORTCUT")
        time.sleep(4)
        nodes = shot("shortcut-config")
        if "QuickAddConfigActivity" not in top():
            raise AssertionError(f"top {top()}")
        return "texts: " + " · ".join(texts(nodes)[:30])

    @scenario("2649 shortcut presets: choose project Work, a label and a priority")
    def shortcut_pick():
        nodes = dump()
        for pat in (r"^Project", r"^Work$"):
            n = find(dump(), pat)
            if n:
                tap(n)
                time.sleep(1.5)
                shot("pick-" + re.sub(r"\W", "", pat))
        for pat in (r"^Priority", r"^(P1|Priority 1|p1)$"):
            n = find(dump(), pat)
            if n:
                tap(n)
                time.sleep(1.5)
                shot("pick-" + re.sub(r"\W", "", pat))
        nodes = shot("shortcut-config-filled")
        return "texts: " + " · ".join(texts(nodes)[:30])

    @scenario("2649 widget: place the Quick add widget and configure it")
    def widget():
        add_widget("OpenTodo", r"Quick add")
        nodes = shot("after-drop")
        opened_on_drop = "QuickAddConfigActivity" in top()
        if not opened_on_drop:
            pencil = find(nodes, r"Change widget settings")
            if not pencil:
                raise AssertionError(f"the configure screen did not open and there is no settings button; top {top()}")
            tap(pencil)
            time.sleep(4)
            shot("config-from-pencil")
            if "QuickAddConfigActivity" not in top():
                raise AssertionError(f"the widget settings button did not open the preset screen; top {top()}")
        for pat in (r"^Project$", r"^Work$", r"^P1$"):
            n = find(dump(), pat)
            if n:
                tap(n)
                time.sleep(1.5)
        shot("widget-config")
        tap_text(r"^Save$")
        time.sleep(4)
        home()
        time.sleep(3)
        nodes = shot("home-with-widget")
        cell = find(nodes, r"Work|Add task|Quick add")
        if not cell or cell["pkg"] != "com.google.android.apps.nexuslauncher":
            raise AssertionError("no Quick add widget on the home screen: " + " · ".join(texts(nodes)[:25]))
        tap(cell)
        time.sleep(8)
        nodes = shot("widget-tap")
        return (f"preset screen {'opened on drop' if opened_on_drop else 'did NOT open on drop, only from the widget settings button'}; "
                f"tapped widget -> top {top()}; texts: " + " · ".join(texts(nodes)[:25]))

    @scenario("2649 preset link: project, label, priority and date prefill the app's Quick Add")
    def preset_link():
        label = state.get("label", "")
        launch("app.opentodo.MainActivity", f"opentodo-open:/?add=Trial%20preset&project={state['work']}&label={label}&priority=1&due=tomorrow")
        time.sleep(8)
        nodes = shot("preset-prefill")
        return "texts: " + " · ".join(texts(nodes)[:30])

    for s in (shortcut_screen, shortcut_pick, widget, preset_link):
        s()


def habit_state() -> str:
    h = api(f"/api/v1/habits/{state['habit']}")
    return json.dumps(h)[:600]


def scenarios_2650():
    @scenario("2650 habit picker: refuses a widget id that is not a Habit widget")
    def picker():
        launch("app.opentodo.HabitPickActivity", None, "android.appwidget.action.APPWIDGET_CONFIGURE", "--ei appWidgetId 9999")
        time.sleep(4)
        shot("picker-foreign-id")
        if "HabitPickActivity" in top():
            raise AssertionError("the picker opened for a foreign widget id")
        return "closed at once"

    @scenario("2650 single Habit widget: place, pick the habit, see it on the home screen")
    def single():
        add_widget("OpenTodo", r"Habit")
        shot("after-drop")
        if "HabitPickActivity" in top():
            tap_text(r"Read ten pages", 15)
            ok = find(dump(), r"^(OK|Done|Save)$")
            if ok:
                tap(ok)
            time.sleep(4)
        time.sleep(6)
        home()  # leave the launcher's resize mode, which hides the widget's views
        time.sleep(3)
        nodes = shot("home-habit-widget")
        if not find(nodes, r"Read ten pages"):
            raise AssertionError("the widget does not show the habit; home texts: " + " · ".join(texts(nodes)[:25]))
        return "widget shows the habit"

    @scenario("2650 check-in from the widget reaches the server")
    def checkin():
        before = habit_state()
        nodes = dump()
        btn = find(nodes, r"check|done|mark|tick", "desc") or find(nodes, r"check|done|mark", "text")
        if not btn:
            raise AssertionError("no check-in control on the widget: " + " · ".join(texts(nodes)[:25]))
        tap(btn)
        time.sleep(3)
        shot("after-checkin")
        end = time.time() + 120
        after = before
        while time.time() < end:
            after = habit_state()
            if after != before:
                break
            time.sleep(5)
        time.sleep(5)
        shot("after-sync")
        if after == before:
            raise AssertionError("the habit on the server did not change in 2 minutes")
        return f"server habit changed: {after[:300]}"

    @scenario("2650 Habits list widget: place it")
    def listw():
        add_widget("OpenTodo", r"Habits")
        time.sleep(6)
        nodes = shot("home-habits-list")
        return "home texts: " + " · ".join(texts(nodes)[:25])

    @scenario("2650 offline check-in is replayed when the network is back")
    def offline():
        home()
        before = habit_state()
        sh("svc wifi disable; svc data disable")
        time.sleep(3)
        nodes = dump()
        btn = find(nodes, r"check|done|mark|tick", "desc") or find(nodes, r"check|done|mark", "text")
        if not btn:
            sh("svc wifi enable; svc data enable")
            raise AssertionError("no check-in control")
        tap(btn)
        time.sleep(3)
        shot("offline-tap")
        sh("svc wifi enable; svc data enable")
        end = time.time() + 180
        after = before
        while time.time() < end:
            after = habit_state()
            if after != before:
                break
            time.sleep(5)
        shot("online-again")
        if after == before:
            raise AssertionError("the offline tap never reached the server in 3 minutes")
        return "replayed"

    for s in (picker, single, checkin, listw, offline):
        s()


def main() -> None:
    sh("logcat -G 16M; logcat -c")
    log(f"# Emulator trial of PR #{PR}\n")
    log(f"Device: {sh('getprop ro.product.model').strip()}, Android {sh('getprop ro.build.version.release').strip()}")
    setup()
    if results[-1][1] == "PASS":
        {"2651": scenarios_2651, "2649": scenarios_2649, "2650": scenarios_2650}[PR]()
    summary = ["", "## Summary", "", "| Scenario | Result | Note |", "|---|---|---|"]
    summary += [f"| {n} | {r} | {note.replace('|', '/')[:400]} |" for n, r, note in results]
    (OUT / "report.md").write_text("\n".join(report + summary) + "\n")
    print("\n".join(summary))
    sh(f"logcat -d > /sdcard/trial-logcat.txt")
    adb("pull", "/sdcard/trial-logcat.txt", str(OUT / "logcat.txt"))


main()
