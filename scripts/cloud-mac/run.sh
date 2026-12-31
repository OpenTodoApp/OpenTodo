#!/bin/bash
# The app in a simulator on a rented Mac (scripts/cloud-mac/README.md), through the iPhone
# walkthrough (scripts/ios-walkthrough.sh): a fresh seeded server on this Mac, the app signed in
# by its UI test, and the screenshots of each step.
#
#   scripts/cloud-mac/run.sh check [device]   go/no-go: does the app leave its launch picture? (stops after 10 min)
#   scripts/cloud-mac/run.sh test             make ios: unit tests on the simulator, then the unsigned device build
#   scripts/cloud-mac/run.sh shots [device]   the walkthrough light and dark into dist/cloud-mac/shots-<device>/
#
# DEVICE names a simulator ("iPhone 17 Pro", "iPhone Duo", "iPad Pro 13-inch (M5)"); default: the first iPhone.
set -euo pipefail
cd "$(dirname "$0")/../.."
what=${1:-check}
device=${2:-${DEVICE:-}}
out=dist/cloud-mac
mkdir -p "$out"

first_iphone() { xcrun simctl list devices available | sed -n 's/^ *//; s/ (.*//; /^iPhone/p' | head -1; }
udid_of() {
  xcrun simctl list devices available -j | jq -r --arg n "$1" \
    '[.devices | to_entries | sort_by(.key)[] | select(.key | test("iOS")) | .value[] | select(.name == $n)] | last | .udid // empty'
}
[ -n "$device" ] || device=$(first_iphone)
udid=$(udid_of "$device")
[ -n "$udid" ] || { echo "No simulator named \"$device\". Available:"; xcrun simctl list devices available | grep -E 'iPhone|iPad'; exit 1; }
echo "simulator: $device ($udid)"

case "$what" in
  test)
    SIM_ID=$udid make ios 2>&1 | tee "$out/test.log" | grep -E 'error:|Test Suite .* (passed|failed)|Executed|\*\* TEST' || true
    ;;
  check|shots)
    # check: one light run, enough to see whether the app leaves its launch picture and signs in
    # (the 27.2 runtime once never did in CI), stopped after 10 minutes. shots: light and dark.
    [ -x bin/opentodo ] || go build -o bin/opentodo ./cmd/opentodo
    label=$(echo "$device" | tr 'A-Z' 'a-z' | tr -c 'a-z0-9\n' '-' | tr -s '-' | sed 's/-$//')
    runs="$label|$device|light|large"
    [ "$what" = shots ] && runs="$runs
$label-dark|$device|dark|large"
    dir=$out/$what-$label
    if [ "$what" = check ]; then
      WALKTHROUGH_RUNS=$runs scripts/ios-walkthrough.sh "$dir" & run=$!
      ( sleep 600; kill $run 2>/dev/null ) & guard=$!
      wait $run || true
      kill $guard 2>/dev/null || true
      n=$(ls "$dir/screenshots" 2>/dev/null | wc -l | tr -d ' ')
      if [ "$n" -gt 1 ]; then echo "GO: $n screenshots, the app signed in and moved on ($dir)"; else
        echo "NO-GO: $n screenshots in 10 minutes; logs in $dir/logs, device log: xcrun simctl spawn $udid log show --last 15m"; exit 2; fi
    else
      WALKTHROUGH_RUNS=$runs scripts/ios-walkthrough.sh "$dir"
    fi
    ;;
  *) sed -n 2,12p "$0"; exit 1 ;;
esac
