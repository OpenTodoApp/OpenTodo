#!/bin/bash
# A rented Mac, any provider (scripts/cloud-mac/README.md): checks Xcode and the simulators,
# installs what the build needs (Go, Node, jq), builds the server and the web app once, and
# installs Claude Code. No Apple account, no signing key, nothing of the person's on it.
#
#   scripts/cloud-mac/setup.sh            run from a clone of the repository
set -euo pipefail
cd "$(dirname "$0")/../.."
say() { printf '\n== %s\n' "$*"; }

say "Machine"
sw_vers
sysctl -n machdep.cpu.brand_string
echo "memory: $(( $(sysctl -n hw.memsize) / 1073741824 )) GB, free disk: $(df -g / | awk 'NR==2 {print $4}') GB"

say "Xcode"
if ! xcodebuild -version 2>/dev/null; then
  echo "No Xcode. Install it from the App Store or with the provider's image, open it once, then run this again."
  exit 1
fi
major=$(xcodebuild -version | awk 'NR==1 {split($2, v, "."); print v[1]}')
[ "$major" -ge 27 ] || echo "WARNING: Xcode $major; the App Store build uses Xcode 27 (iOS 27 SDK)."
sudo xcodebuild -license accept 2>/dev/null || echo "(license: accept it in Xcode if the build asks)"
xcodebuild -runFirstLaunch >/dev/null 2>&1 || true

say "Simulators"
runtimes=$(xcrun simctl list runtimes available | grep -c '^iOS' || true)
if [ "$runtimes" -eq 0 ]; then
  echo "No iOS simulator runtime: downloading one (about 8 GB)."
  xcodebuild -downloadPlatform iOS
fi
xcrun simctl list runtimes available | grep '^iOS'
echo "iPhones and iPads:"
xcrun simctl list devices available | grep -E 'iPhone|iPad' | sed 's/^ */  /' | head -30

say "Tools"
need() { command -v "$1" >/dev/null 2>&1; }
[ -x /opt/homebrew/bin/brew ] && eval "$(/opt/homebrew/bin/brew shellenv)"
if ! need brew && { ! need go || ! need node || ! need jq; }; then
  echo "Installing Homebrew (for Go, Node and jq)."
  NONINTERACTIVE=1 /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
  eval "$(/opt/homebrew/bin/brew shellenv)"
fi
need go || brew install go
if ! need node; then brew install node@22 && brew link --overwrite node@22; fi
need jq || brew install jq
go version; node --version; jq --version

say "Server and web app"
make web
go build -o bin/opentodo ./cmd/opentodo
ls -lh bin/opentodo

say "Claude Code"
need claude || npm install -g @anthropic-ai/claude-code
claude --version
cat <<'NEXT'

Ready. To let Claude work here from claude.ai:
  cd "$(pwd)" && claude remote-control
then sign in when it asks (the person's own Claude account), and approve the session there.
Simulator and screenshots: scripts/cloud-mac/run.sh (see the README).
NEXT
