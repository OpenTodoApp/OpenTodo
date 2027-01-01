#!/bin/sh
# Path filters for CI (OpenSpec site-bundle D7). Reads changed file names on
# stdin and prints `code=true|false` and `docs=true|false` for $GITHUB_OUTPUT.
# Conservative: anything that can change the binary, the web app or the CI
# itself counts as code (skills/ and docs/openapi.json are embedded in the binary, scripts/deploy*
# generate and check the deploy/ templates); docs/ and the changelog (CHANGELOG.md and
# its fragments in changelog.d/) count as docs. templates/ is compiled into the web app (template-library).
# mobile/android is the Android app (native-shells D9), with its store listing in fastlane/, and mobile/ios the iOS app
# (ios-shell D7): each has its own answer, so an iOS-only change does not run the
# Android job. Both also run when the workflow or this filter changes; iOS is
# separate because a macOS runner costs ten times an Ubuntu one, which is also why
# a Makefile edit deliberately starts the other jobs but not that one — a broken
# `make ios` shows up with the next mobile/ios change. Tiered CI (ci-speed): on a pull
# request `ui` gates the workbench checks (Storybook a11y and visual), `layout` the
# one browser layout and end-to-end job, `a11y` the accessibility gate on real screens,
# `extension`, `obsidian` and `skill` their packages;
# every one of them is true when the workflow or this filter changes.
# `go` gates the static checks of the Go code (ci-shorter-pr D2). A visual baseline alone is no code: it turns on only the `ui` checks (ci-less-waste D2).
# Cases: scripts/repo-checks.test.mjs.
set -eu
files=$(cat)
baselines='^web/src/ui/__screenshots__/[^/]+\.png$'
code_files=$(printf '%s\n' "$files" | grep -vE "$baselines" || true)
code=false
docs=false
mobile=false
if printf '%s\n' "$code_files" | grep -qE '^(internal/|cmd/|docs/openapi\.(go|json)$|web/|extension/|deploy/|skills/|go\.(mod|sum)$|Dockerfile|\.dockerignore$|docker-compose\.yml$|Makefile$|\.playwright-version$|\.github/|templates/|scripts/(lib/|e2e\.sh$|e2e-layout|e2e-safe-area|e2e-smoke|e2e-views|e2e-offline|cli-smoke|ui-check|coolify|deploy|ci-changes|repo-checks|templates-|release/|bundle-budget))'; then
  code=true
fi
if printf '%s\n' "$files" | grep -qE '^(docs/|website/|CHANGELOG\.md$|changelog\.d/|README\.md$|openspec/|scripts/(site-bundle|e2e-docs|screenshots|docs-screenshots))'; then
  docs=true
fi
if printf '%s\n' "$files" | grep -qE '^(mobile/android/|fastlane/|\.github/workflows/ci\.yml$|scripts/ci-changes\.sh$)'; then
  mobile=true
fi
# Changes to CI itself run every tier, so a workflow edit is tested by its own run.
ci='\.github/workflows/ci\.yml$|scripts/ci-changes\.sh$'
match() { printf '%s\n' "$code_files" | grep -qE "^($1|$ci)" && echo true || echo false; }
ui=$(match '\.playwright-version$|web/src/|web/public/|web/\.storybook/|web/index\.html$|web/package(-lock)?\.json$|web/vite\.config\.ts$|scripts/ui-check/')
if printf '%s\n' "$files" | grep -qE "$baselines"; then ui=true; fi
layout=$(match 'web/|internal/|cmd/opentodo/|templates/|go\.(mod|sum)$|Makefile$|\.playwright-version$|scripts/(e2e|ux-audit/|lib/)')
# The accessibility gate on real screens (accessibility-aa D1): the web app and the audit scripts.
a11y=$(match 'web/|scripts/ux-audit/|scripts/lib/|\.playwright-version$')
extension=$(match 'extension/|Makefile$')
# The Obsidian plugin (obsidian-plugin task 6.4): its folder and the shared code it bundles.
obsidian=$(match 'obsidian/|web/src/lib/nlp/|web/src/lib/e2eeEnvelope\.ts$|web/src/lib/crypto\.ts$|web/src/lib/hlc\.ts$|web/src/lib/recurrence\.ts$|web/src/lib/i18n/format\.ts$|web/src/lib/taskOrigin\.ts$|web/src/lib/ids\.ts$|web/src/lib/moduleState\.ts$|web/src/lib/types\.ts$|web/src/lib/theme/|web/src/lib/colourMath\.ts$|web/src/generated/opSchema\.ts$|internal/vault/testdata/|internal/origin/testdata/|internal/httpapi/sync_handlers\.go$|Makefile$')
skill=$(match 'skills/|Makefile$')
# The TestFlight job's archive script is checked by the iOS job (ios-distribution D9).
ios=$(match 'mobile/ios/|scripts/release/ios-testflight\.sh$')
echo "code=$code"
echo "go=$(match '.*\.go$|docs/openapi\.json$|(.*/)?go\.(mod|sum|work)$|Makefile$')"
echo "docs=$docs"
echo "mobile=$mobile"
echo "ui=$ui"
echo "layout=$layout"
echo "a11y=$a11y"
echo "extension=$extension"
echo "obsidian=$obsidian"
echo "skill=$skill"
echo "ios=$ios"
