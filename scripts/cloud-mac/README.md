# A rented Mac for the iOS app

For a day of iOS work when no Mac is at hand: any provider's Mac in the cloud (bare metal or
VM, Apple silicon, macOS 27, Xcode 27). Nothing here depends on the provider, and nothing of
the person's goes on it: no Apple account, no signing key, no TestFlight. Builds are for the
simulator and unsigned; the App Store build stays in CI.

Size: 16 GB of memory and 256 GB of disk are enough for one iOS runtime and one simulator at a
time; 32 GB and 1 TB let an iPhone and an iPad run together and keep several runtimes.

## Once

1. Open a terminal on the Mac (SSH or the provider's remote desktop) and clone the repository.
2. `scripts/cloud-mac/setup.sh`: checks Xcode and the simulator runtimes (downloads one if
   there is none), installs Go, Node and jq, builds the server and the web app, installs
   Claude Code.
3. `claude remote-control` in the clone, signed in with the person's Claude account, so the
   work goes on from claude.ai.

## The loop

- `scripts/cloud-mac/run.sh check "iPhone 17 Pro"`: first, the go/no-go. The app must leave its
  launch picture and sign in within 10 minutes; CI once saw the iOS 27.2 simulator never do so.
- `scripts/cloud-mac/run.sh test`: `make ios`, the unit tests and the unsigned device build.
- `scripts/cloud-mac/run.sh shots "iPhone 17 Pro"`: the iPhone walkthrough light and dark; the
  screenshots go to `dist/cloud-mac/`.

## Before handing the Mac back

Push every branch, copy the screenshots out, then `rm -rf ~/.claude ~/.config/gh` and sign out
of everything. The provider wipes the machine; do not count on it.
