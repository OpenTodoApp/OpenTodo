#!/usr/bin/env bash
# The browser end-to-end checks (`make e2e`, and CI's End-to-end layout leg, whose
# Playwright image has no make): each script starts bin/opentodo on a fresh data
# directory and a free port itself (scripts/lib/harness.mjs) and prints the server's
# output when it fails; then the network audit. Expects bin/opentodo and bin/ot; needs
# Playwright with Chromium.
set -euo pipefail
unset OPENTODO_URL # every script needs a fresh server of its own

for s in e2e-smoke e2e-views e2e-offline e2e-sidebar e2e-language e2e-revoked e2e-mcp-decrypt e2e-habits e2e-phone e2e-network; do
  echo "== $s"
  node "scripts/$s.mjs"
done
