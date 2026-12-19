#!/usr/bin/env python3
"""Seeds the watch app's Today context on a watchOS simulator (temporary, App Store shots).

usage: watch-shots.py <plist-out> <set> <lang>
Writes the UserDefaults plist WatchStore reads at launch: suite group.app.open-todo,
key "today" -> {"today": JSON(WatchContext)}.
"""
import json, plistlib, sys

SETS = {
  "en": {
    "morning": [
      ("Call the plumber", "09:30", 1, False),
      ("Send the invoice to Studio Rossi", "11:00", 2, False),
      ("Lunch with Marta", "13:00", 4, False),
      ("Review the Q1 budget", "16:00", 3, False),
      ("Pick up the kids", "17:30", 4, False),
      ("Water the plants", None, 4, False),
    ],
    "afternoon": [
      ("Go for a run", "07:30", 4, True),
      ("Call the plumber", "09:30", 1, True),
      ("Send the invoice to Studio Rossi", "11:00", 2, True),
      ("Review the Q1 budget", "16:00", 3, False),
      ("Pick up the kids", "17:30", 4, False),
      ("Book the dentist", None, 3, False),
    ],
  },
  "it": {
    "morning": [
      ("Chiamare l'idraulico", "09:30", 1, False),
      ("Mandare la fattura a Studio Rossi", "11:00", 2, False),
      ("Pranzo con Marta", "13:00", 4, False),
      ("Rivedere il budget Q1", "16:00", 3, False),
      ("Prendere i bambini", "17:30", 4, False),
      ("Innaffiare le piante", None, 4, False),
    ],
    "afternoon": [
      ("Correre al parco", "07:30", 4, True),
      ("Chiamare l'idraulico", "09:30", 1, True),
      ("Mandare la fattura a Studio Rossi", "11:00", 2, True),
      ("Rivedere il budget Q1", "16:00", 3, False),
      ("Prendere i bambini", "17:30", 4, False),
      ("Prenotare il dentista", None, 3, False),
    ],
  },
}

def main():
    out, name, lang = sys.argv[1:4]
    rows = []
    for i, (title, time, prio, done) in enumerate(SETS[lang][name]):
        r = {"id": f"t{i}", "title": title, "priority": prio, "done": done}
        if time:
            r["detail"] = time
            r["time"] = time
        rows.append(r)
    ctx = {"rows": rows, "count": sum(1 for r in rows if not r["done"]), "locked": False,
           # Far in the future so no context from a (missing) phone replaces it.
           "at": 4102444800000.0}
    data = json.dumps(ctx).encode()
    with open(out, "wb") as f:
        plistlib.dump({"today": {"today": data}}, f, fmt=plistlib.FMT_BINARY)

main()
