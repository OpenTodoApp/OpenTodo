#!/bin/sh
# The App Store screenshots of the iOS app (docs/ios-app.md "Store screenshots"):
# StoreShotsTests in the iOS Simulator against a fresh local demo server, on a 6.9-inch
# iPhone and a 13-inch iPad, light, English, the status bar at 9:41. The shots come out of
# each result bundle as <device>-<shot>.png at the size App Store Connect takes. Builds
# for the Simulator only: no signing. macOS with Xcode only.
#
#   scripts/ios-store-shots.sh [out-dir]      default dist/ios-store-shots; needs bin/opentodo
set -eu
out=${1:-dist/ios-store-shots}
port=18080
base=http://127.0.0.1:$port
work=$(mktemp -d)
rm -rf "$out" && mkdir -p "$out/screenshots" "$out/logs"
out=$(cd "$out" && pwd)

server=
stop_server() { if [ -n "$server" ]; then kill "$server" 2>/dev/null || true; wait "$server" 2>/dev/null || true; server=; fi; }
trap stop_server EXIT

# A fresh demo server per device: "Try the demo" gives each run the same sample sandbox.
start_server() {
  stop_server
  data=$(mktemp -d "$work/data.XXXX")
  OPENTODO_DEMO=true OPENTODO_ADDR=127.0.0.1:$port OPENTODO_DATA_DIR=$data OPENTODO_BASE_URL=$base bin/opentodo >> "$out/logs/server.log" 2>&1 &
  server=$!
  i=0; until curl -fs "$base/healthz" > /dev/null; do i=$((i + 1)); [ $i -lt 100 ] || { echo "the server did not start"; exit 1; }; sleep 0.2; done
}

# The newest available simulator with the first of these names (comma-separated).
udid_of() {
  echo "$1" | tr ',' '\n' | while read -r name; do
    xcrun simctl list devices available -j | jq -r --arg n "$name" \
      '[.devices | to_entries | sort_by(.key)[] | select(.key | test("iOS")) | .value[] | select(.name == $n)] | last | .udid // empty'
  done | head -1
}

export_shots() {
  dir=$(mktemp -d "$work/attachments.XXXX")
  xcrun xcresulttool export attachments --path "$2" --output-path "$dir" > /dev/null || { echo "  $1: no attachments exported"; return 0; }
  jq -r '.[].attachments[] | [.exportedFileName, .suggestedHumanReadableName] | @tsv' "$dir/manifest.json" |
    while IFS="$(printf '\t')" read -r file name; do
      shot=$(printf '%s' "$name" | sed -E 's/\.[A-Za-z]+$//; s/_[0-9]+_[0-9A-Fa-f-]{36}$//')
      case "$file" in
        *.png) cp "$dir/$file" "$out/screenshots/$1-$shot.png" ;;
        *) sips -s format png "$dir/$file" --out "$out/screenshots/$1-$shot.png" > /dev/null ;;
      esac
    done
}

echo "  building for testing"
(cd mobile/ios && xcodebuild -project OpenTodo.xcodeproj -scheme OpenTodo -configuration Debug -derivedDataPath build \
  -destination 'generic/platform=iOS Simulator' build-for-testing -quiet) > "$out/logs/build.log" 2>&1 || { tail -50 "$out/logs/build.log"; exit 1; }

# label|simulators, the first one available
for run in \
  "iphone-6.9|iPhone 18 Pro Max,iPhone 17 Pro Max,iPhone 16 Pro Max" \
  "ipad-13|iPad Pro 13-inch (M5),iPad Pro 13-inch (M4),iPad Pro 13-inch"; do
  label=${run%%|*}; names=${run#*|}
  udid=$(udid_of "$names")
  if [ -z "$udid" ]; then echo "  $label: none of $names on this Mac, skipped"; continue; fi
  echo "  $label: $udid"
  xcrun simctl shutdown "$udid" 2> /dev/null || true
  xcrun simctl erase "$udid"
  xcrun simctl boot "$udid"
  xcrun simctl bootstatus "$udid" -b > /dev/null
  xcrun simctl ui "$udid" appearance light
  xcrun simctl ui "$udid" content_size large
  xcrun simctl status_bar "$udid" override --time 9:41 --dataNetwork wifi --wifiMode active --wifiBars 3 \
    --cellularMode active --cellularBars 4 --batteryState charged --batteryLevel 100 || true
  start_server
  bundle=$work/$label.xcresult
  (cd mobile/ios && TEST_RUNNER_OPENTODO_STORE_SHOTS_URL=$base \
    xcodebuild -project OpenTodo.xcodeproj -scheme OpenTodo -configuration Debug -derivedDataPath build \
    -destination "id=$udid" -only-testing:OpenTodoUITests/StoreShotsTests -resultBundlePath "$bundle" \
    -testLanguage en -testRegion US test-without-building) > "$out/logs/$label.log" 2>&1 || echo "  $label: xcodebuild exited non-zero (see logs/$label.log)"
  export_shots "$label" "$bundle"
  grep -h -o 'store shots note: .*' "$out/logs/$label.log" | sort -u | sed "s/^/  $label: /" || true
  xcrun simctl shutdown "$udid" || true
done
stop_server
echo "  $(ls "$out/screenshots" | wc -l | tr -d ' ') screenshots in $out/screenshots"
