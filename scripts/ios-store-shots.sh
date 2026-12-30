#!/bin/bash
# Temporary: App Store screenshots of the iOS app in the Simulator against a demo server
# (OPENTODO_DEMO=true). No UI test: the Debug build takes the server at launch and the
# opentodo://open and opentodo://js links (DEBUG only), and the shots come from simctl io.
# RUNS="label|simulator|appearance|display;..." (display: screen id for the Duo, or empty)
set -u
out=${1:-dist/ios-store-shots}
port=18080
base=http://127.0.0.1:$port
work=$(mktemp -d)
mkdir -p "$out/screenshots" "$out/logs"
out=$(cd "$out" && pwd)
server=
stop_server() { if [ -n "$server" ]; then kill "$server" 2>/dev/null || true; wait "$server" 2>/dev/null || true; server=; fi; }
trap stop_server EXIT
start_server() {
  stop_server
  data=$(mktemp -d "$work/data.XXXX")
  OPENTODO_DEMO=true OPENTODO_ADDR=127.0.0.1:$port OPENTODO_DATA_DIR=$data OPENTODO_BASE_URL=$base bin/opentodo >> "$out/logs/server.log" 2>&1 &
  server=$!
  i=0; until curl -fs "$base/healthz" > /dev/null; do i=$((i + 1)); [ $i -lt 100 ] || { echo "the server did not start"; exit 1; }; sleep 0.2; done
}
[ -n "${XCODE:-}" ] && export DEVELOPER_DIR="$XCODE"
udid_of() {
  echo "$1" | tr ',' '\n' | while read -r spec; do
    n=${spec%@*}; rt=iOS; [ "$spec" != "$n" ] && rt=${spec#*@}
    xcrun simctl list devices available -j | jq -r --arg n "$n" --arg rt "$rt" \
      '[.devices | to_entries | sort_by(.key)[] | select(.key | test($rt)) | .value[] | select(.name == $n)] | last | .udid // empty'
  done | head -1
}
# The Debug app reads Documents/shot.txt twice a second (AppModel, temporary).
cmd() { docs=$(xcrun simctl get_app_container "$udid" "$bundle" data)/Documents; mkdir -p "$docs"; printf '%s' "$1" > "$docs/shot.tmp" && mv "$docs/shot.tmp" "$docs/shot.txt"; sleep 1.5; }
js() { cmd "js:$1"; }
go() { cmd "open:$1"; }

# Clicks the demo button, the start guide's Skip all and the reminder cards' Dismiss, every 400 ms.
AUTO='(()=>{const c=()=>{for(const b of document.querySelectorAll("button")){const t=(b.textContent||"").trim();if(/^Try the demo/.test(t)||t==="Skip all"||t==="Dismiss")b.click()}};c();if(!window.__shot)window.__shot=setInterval(c,400)})()'
PROJECT='fetch("/api/v1/projects").then(r=>r.json()).then(j=>{const p=j.projects.find(p=>p.name==="Home renovation");if(p)location.href="/project/"+p.id})'
TASK='fetch("/api/v1/tasks").then(r=>r.json()).then(j=>{const t=j.tasks.find(t=>t.title==="Get three quotes for the kitchen");if(t)location.href="/task/"+t.id})'

shot() {
  sleep "${2:-12}"
  js "$AUTO"; sleep 3
  if [ "$display" = both ]; then
    xcrun simctl io "$udid" screenshot --display=1 "$out/screenshots/$label-outer-$1.png"
    xcrun simctl io "$udid" screenshot --display=3 "$out/screenshots/$label-inner-$1.png"
  elif [ -n "$display" ]; then xcrun simctl io "$udid" screenshot --display="$display" "$out/screenshots/$label-$1.png"
  else xcrun simctl io "$udid" screenshot "$out/screenshots/$label-$1.png"; fi
  echo "  $label-$1"
}

xcodebuild -version
xcrun simctl list runtimes
xcrun simctl list devices available | grep -iE "duo|iphone 1[67]|-- iOS"
(cd mobile/ios && xcodebuild -project OpenTodo.xcodeproj -scheme OpenTodo -configuration Debug -derivedDataPath build \
  -destination 'generic/platform=iOS Simulator' build -quiet) > "$out/logs/build.log" 2>&1 || { tail -50 "$out/logs/build.log"; exit 1; }
app=$(find mobile/ios/build/Build/Products/Debug-iphonesimulator -maxdepth 1 -name 'OpenTodo.app' | head -1)
[ -n "$app" ] || { echo "no app built"; ls mobile/ios/build/Build/Products/*; exit 1; }
bundle=$(/usr/libexec/PlistBuddy -c 'Print CFBundleIdentifier' "$app/Info.plist")
echo "app $app ($bundle)"
(cd "$(dirname "$app")" && ditto -c -k --sequesterRsrc --keepParent OpenTodo.app "$out/OpenTodo-simulator.zip")

echo "$RUNS" | tr ';' '\n' > "$work/runs"
while IFS='|' read -r label name appearance display <&3; do
  [ -n "$label" ] || continue
  udid=$(udid_of "$name")
  [ -n "$udid" ] || { echo "no simulator $name"; continue; }
  echo "== $label: $name ($udid) $appearance display=${display:-default}"
  xcrun simctl shutdown "$udid" 2> /dev/null || true
  xcrun simctl erase "$udid"
  xcrun simctl boot "$udid"
  xcrun simctl bootstatus "$udid" -b > /dev/null
  xcrun simctl ui "$udid" appearance "$appearance"
  xcrun simctl status_bar "$udid" override --time 9:41 --dataNetwork wifi --wifiMode active --wifiBars 3 --cellularMode active --cellularBars 4 --batteryState charged --batteryLevel 100 || true
  if [ -n "$display" ] && [ "$display" != both ]; then
    xcrun simctl io "$udid" enumerate 2>&1 | grep -i -E "lcd|power|display" | head -12 || true
    other=1; [ "$display" = 1 ] && other=3
    xcrun simctl io "$udid" screenConfig --display="$other" power off || true
    xcrun simctl io "$udid" screenConfig --display="$display" power on || true
  fi
  sleep 20
  xcrun simctl install "$udid" "$app"
  start_server
  xcrun simctl launch "$udid" "$bundle" -OPENTODO_RESET -OPENTODO_SERVER "$base" ${LAUNCH_EXTRA:-} || echo "  launch failed"
  sleep 30
  js "$AUTO"
  shot 00-signin 20
  sleep 60
  js "$AUTO"; sleep 20
  apid=$(pgrep -f 'OpenTodo.app/OpenTodo$' | head -1); echo "  app pid $apid"
  [ -n "$apid" ] && sample "$apid" 3 -file "$out/logs/$label-sample-after-signin.txt" > /dev/null 2>&1 || true
  ps -o pid,stat,%cpu,command -p "$apid" 2>/dev/null || true
  for wp in $(pgrep -f 'com.apple.WebKit.WebContent' ); do ps -o pid,%cpu,command -p $wp | tail -1; done
  go /projects; shot 01-projects 30
  go /today; shot 02-today 30
  ( cd "$work" && python3 -m http.server 18090 --bind 127.0.0.1 > "$out/logs/$label-probe.log" 2>&1 ) & probe=$!
  sleep 2
  xcrun simctl openurl "$udid" "http://127.0.0.1:18090/?from=safari" || echo "  openurl failed"
  sleep 40
  xcrun simctl io "$udid" screenshot --display=1 "$out/screenshots/$label-outer-09-safari.png" 2>/dev/null || xcrun simctl io "$udid" screenshot "$out/screenshots/$label-09-safari.png"
  kill $probe 2>/dev/null || true
  echo "  safari probe requests: $(grep -c 'GET /' "$out/logs/$label-probe.log")"
  echo "  app requests to the server: $(grep -c . "$out/logs/server.log")"
  xcrun simctl spawn "$udid" log show --last 15m --style compact --predicate 'process BEGINSWITH "com.apple.WebKit" OR eventMessage CONTAINS[c] "GPUProcess" OR eventMessage CONTAINS[c] "WebContent"' > "$out/logs/$label-webkit.log" 2>&1 || true
  echo "  webkit log lines: $(wc -l < "$out/logs/$label-webkit.log")"
  xcrun simctl spawn "$udid" log show --last 15m --style compact --predicate 'process == "OpenTodo" AND (messageType == error OR messageType == fault OR eventMessage CONTAINS[c] "hang" OR eventMessage CONTAINS[c] "js")' > "$out/logs/$label-device.log" 2>&1 || true
  xcrun simctl spawn "$udid" log show --last 15m --style compact --predicate 'eventMessage CONTAINS[c] "OpenTodo" AND (messageType == error OR messageType == fault)' > "$out/logs/$label-system.log" 2>&1 || true
  xcrun simctl terminate "$udid" "$bundle" || true
  xcrun simctl shutdown "$udid" || true
done 3< "$work/runs"
stop_server
ls -la "$out/screenshots"
