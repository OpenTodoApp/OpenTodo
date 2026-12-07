#!/bin/sh
# Writes the native apps' Inter (native-kit D3) from the web app's: the same variable font,
# the same latin subset, as a TTF, which Android and iOS load. Run after the web font changes;
# scripts/tokens.test.mjs checks that both apps carry the same file and the font's licence.
set -eu
cd "$(dirname "$0")/.."
venv="${TMPDIR:-/tmp}/opentodo-fonttools"
[ -x "$venv/bin/python" ] || { python3 -m venv "$venv" && PIP_DISABLE_PIP_VERSION_CHECK=1 "$venv/bin/pip" -q install 'fonttools[woff]==4.55.3'; }
"$venv/bin/python" -I - <<'PY'
from fontTools.ttLib import TTFont
f = TTFont('web/src/assets/fonts/InterVariable-latin.woff2', recalcTimestamp=False)
f.flavor = None
for out in ('mobile/android/app/src/main/res/font/inter.ttf', 'mobile/ios/OpenTodo/Kit/Fonts/Inter.ttf'):
    f.save(out)
PY
cp web/src/assets/fonts/OFL.txt mobile/android/app/src/main/assets/licenses/Inter-OFL.txt
cp web/src/assets/fonts/OFL.txt mobile/ios/OpenTodo/Kit/Fonts/Inter-OFL.txt
