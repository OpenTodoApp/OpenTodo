#!/bin/sh
# Temporary: App Store screenshots of the iOS app in the Simulator against a demo server
# (OPENTODO_DEMO=true), iPhone 6.9" and iPad 13", light and dark, English.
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
start_server() {
  stop_server
  data=$(mktemp -d "$work/data.XXXX")
  OPENTODO_DEMO=true OPENTODO_ADDR=127.0.0.1:$port OPENTODO_DATA_DIR=$data OPENTODO_BASE_URL=$base bin/opentodo >> "$out/logs/server.log" 2>&1 &
  server=$!
  i=0; until curl -fs "$base/healthz" > /dev/null; do i=$((i + 1)); [ $i -lt 100 ] || { echo "the server did not start"; exit 1; }; sleep 0.2; done
}
udid_of() {
  xcrun simctl list devices available -j | jq -r --arg n "$1" \
    '[.devices | to_entries | sort_by(.key)[] | select(.key | test("iOS")) | .value[] | select(.name == $n)] | last | .udid // empty'
}
export_shots() {
  dir=$(mktemp -d "$work/attachments.XXXX")
  xcrun xcresulttool export attachments --path "$2" --output-path "$dir" > /dev/null || { echo "$1: no attachments"; return 0; }
  jq -r '.[].attachments[] | [.exportedFileName, .suggestedHumanReadableName] | @tsv' "$dir/manifest.json" |
    while IFS="$(printf '\t')" read -r file name; do
      step=$(printf '%s' "$name" | sed -E 's/\.[A-Za-z]+$//; s/_[0-9]+_[0-9A-Fa-f-]{36}$//')
      case "$file" in
        *.png) cp "$dir/$file" "$out/screenshots/$1-$step.png" ;;
        *) sips -s format png "$dir/$file" --out "$out/screenshots/$1-$step.png" > /dev/null 2>&1 || true ;;
      esac
    done
}
xcodebuild -version
(cd mobile/ios && xcodebuild -project OpenTodo.xcodeproj -scheme OpenTodo -configuration Debug -derivedDataPath build \
  -destination 'generic/platform=iOS Simulator' build-for-testing -quiet) > "$out/logs/build.log" 2>&1 || { tail -50 "$out/logs/build.log"; exit 1; }
for run in \
  "iphone63-light|iPhone 18 Pro|light" \
  "iphone69-light|iPhone 18 Pro Max|light" \
  "ipad13-light|iPad Pro 13-inch (M5)|light" \
  "duo-open-light|iPhone Duo|light" \
  "duo-folded-light|iPhone Duo|light" \
  "iphone63-dark|iPhone 18 Pro|dark" \
  "ipad13-dark|iPad Pro 13-inch (M5)|dark" \
  "duo-open-dark|iPhone Duo|dark"; do
  IFS='|' read -r label name appearance <<X
$run
X
  udid=$(udid_of "$name")
  [ -n "$udid" ] || { echo "no simulator $name"; continue; }
  echo "  $label: $name ($udid)"
  xcrun simctl shutdown "$udid" 2> /dev/null || true
  xcrun simctl erase "$udid"
  xcrun simctl boot "$udid"
  xcrun simctl bootstatus "$udid" -b > /dev/null
  xcrun simctl ui "$udid" appearance "$appearance"
  xcrun simctl status_bar "$udid" override --time 9:41 --dataNetwork wifi --wifiMode active --wifiBars 3 --cellularMode active --cellularBars 4 --batteryState charged --batteryLevel 100 || true
  case "$label" in
    duo-open-*) xcrun simctl io "$udid" enumerate | grep -i -E "lcd|display|screen" | head -20 || true
      xcrun simctl io "$udid" screenConfig --display=1 power off || true; xcrun simctl io "$udid" screenConfig --display=3 power on || true ;;
    duo-folded-*) xcrun simctl io "$udid" screenConfig --display=3 power off || true; xcrun simctl io "$udid" screenConfig --display=1 power on || true ;;
  esac
  sleep 3
  start_server
  dark=0; [ "$appearance" = dark ] && dark=1
  (cd mobile/ios && TEST_RUNNER_OPENTODO_STORE_SHOTS_URL=$base TEST_RUNNER_OPENTODO_STORE_SHOTS_DARK=$dark \
    xcodebuild -project OpenTodo.xcodeproj -scheme OpenTodo -configuration Debug -derivedDataPath build \
    -destination "id=$udid" -only-testing:OpenTodoUITests/WalkthroughTests/testStoreShots -resultBundlePath "$work/$label.xcresult" \
    test-without-building) > "$out/logs/$label.log" 2>&1 || echo "  $label: xcodebuild exited non-zero"
  export_shots "$label" "$work/$label.xcresult"
  case "$label" in duo-*) for d in 1 3; do xcrun simctl io "$udid" screenshot --display=$d "$out/screenshots/$label-zz-host-display$d.png" || true; done ;; esac
  grep -h -o 'walkthrough note: .*' "$out/logs/$label.log" | sort -u || true
  xcrun simctl shutdown "$udid" || true
done
stop_server
ls -la "$out/screenshots"
