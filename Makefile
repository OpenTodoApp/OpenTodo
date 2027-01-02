VERSION ?= $(shell git describe --tags --always --dirty 2>/dev/null || echo dev)
LDFLAGS := -s -w -X main.version=$(VERSION)

CLI_PLATFORMS := linux/amd64 linux/arm64 darwin/amd64 darwin/arm64 windows/amd64 windows/arm64 freebsd/amd64

# The extension's two store packages (OpenSpec change extension-v2, design D7):
# extension/build.mjs writes them from extension/manifest.src.json.
EXT_ZIPS := dist/opentodo-browser-extension-chrome.zip dist/opentodo-browser-extension-firefox.zip
# Pinned development tool, fetched by npx; never a dependency of the repository.
WEB_EXT := web-ext@10.7.0
SKILL_ZIP := dist/opentodo-agent-skill.zip
MCP_SKILL_ZIP := dist/opentodo-mcp-skill.zip

.PHONY: assistant-eval bridge-contract tokens-native preview shots news news-check brand-icons site-bundle all web server cli cli-release cli-packages server-packages cli-smoke skill extension obsidian obsidian-e2e obsidian-review test-obsidian android ios ios-archive build run dev test test-go test-web test-extension check lint staticcheck deadcode modernize gosec gosec-sarif govulncheck govulncheck-sarif workflow-lint deps-audit clean docker openspec-validate layout-check safe-area-check ux-audit docs docs-check templates templates-check docs-screenshots screens docs-site-check coolify-check coolify-smoke deploy-check release-prepare perf storybook proposal-shots ui-check ui-baselines ui-lint web-lint i18n-check i18n-status repo-check bundle-budget fmt-check ci-checks e2e e2e-signed

all: build

## Build the web app into internal/web/dist (embedded by the Go binary). With
## WEB_SIGNING_KEY=<private key file> the build trusts that key alone and is signed
## with it (OpenSpec signed-web-app D11; `go run ./cmd/websign keygen -out <file>`).
WEB_SIGNING_KEY ?=
web:
	cd web && npm ci --no-audit --no-fund && WEB_SIGNING_KEY="$(WEB_SIGNING_KEY)" npm run build
	@if [ -n "$(WEB_SIGNING_KEY)" ]; then WEB_SIGNING_KEY="$(WEB_SIGNING_KEY)" go run ./cmd/websign sign internal/web/dist; fi

## Build the server binary (expects `make web` to have run).
server:
	CGO_ENABLED=0 go build -trimpath -ldflags="$(LDFLAGS)" -o bin/opentodo ./cmd/opentodo

## Build the `ot` command-line client for this machine (not part of the container image).
cli:
	CGO_ENABLED=0 go build -trimpath -ldflags="$(LDFLAGS)" -o bin/ot ./cmd/ot

## Cross-compile `ot` for every release platform into dist/.
cli-release:
	@mkdir -p dist
	@for p in $(CLI_PLATFORMS); do \
	  os=$${p%/*}; arch=$${p#*/}; ext=""; [ "$$os" = windows ] && ext=.exe; \
	  echo "  ot $$os/$$arch"; \
	  CGO_ENABLED=0 GOOS=$$os GOARCH=$$arch go build -trimpath -ldflags="$(LDFLAGS)" -o dist/ot-$$os-$$arch$$ext ./cmd/ot || exit 1; \
	done

## The Linux packages of `ot` (.deb, .rpm, .apk for amd64 and arm64) into dist/, as the
## release ships them (OpenSpec change ot-package-managers D3; nfpm at one version).
cli-packages:
	@mkdir -p dist
	@for arch in amd64 arm64; do CGO_ENABLED=0 GOOS=linux GOARCH=$$arch go build -trimpath -ldflags="$(LDFLAGS)" -o dist/ot-linux-$$arch ./cmd/ot || exit 1; done
	scripts/release/linux-packages.sh $(VERSION) dist

## The Linux packages of the server (.deb and .rpm for amd64 and arm64) into dist/, as the
## release ships them (OpenSpec change server-packages D2). `make web` first.
server-packages:
	@mkdir -p dist
	@for arch in amd64 arm64; do CGO_ENABLED=0 GOOS=linux GOARCH=$$arch go build -trimpath -ldflags="$(LDFLAGS)" -o dist/opentodo-linux-$$arch ./cmd/opentodo || exit 1; done
	scripts/release/server-packages.sh $(VERSION) dist

## End-to-end check of the CLI against a freshly started local server.
cli-smoke: server cli
	./scripts/cli-smoke.sh

## Zip the agent skills into dist/ for the release: the CLI skill
## (skills/opentodo-cli/SKILL.md, also embedded in `ot skill`) and the MCP skill
## (skills/opentodo-mcp/SKILL.md, also in the Claude Code plugin).
skill:
	@mkdir -p dist && rm -f $(SKILL_ZIP) $(MCP_SKILL_ZIP)
	cd skills && zip -q -X ../$(SKILL_ZIP) opentodo-cli/SKILL.md
	cd skills && zip -q -X ../$(MCP_SKILL_ZIP) opentodo-mcp/SKILL.md
	@echo "  $(SKILL_ZIP) ($$(wc -c < $(SKILL_ZIP)) bytes)"
	@echo "  $(MCP_SKILL_ZIP) ($$(wc -c < $(MCP_SKILL_ZIP)) bytes)"

## Test the browser extension, build its Chrome and Firefox packages into dist/
## (refusing host permissions, content scripts or a version missing from
## extension/CHANGELOG.md) and lint the Firefox one with web-ext, which fails on
## errors only. web-ext reads every manifest as Firefox's, so the Chrome package is
## checked by extension/build.test.js instead. Not part of the container image.
extension: test-extension
	node extension/build.mjs
	npx --yes $(WEB_EXT) lint --source-dir dist/extension-firefox --output text

## The Obsidian plugin (obsidian-plugin): type-check, unit tests and the build of
## obsidian/dist (main.js, manifest.json, styles.css), which fails above the size
## budget or when the bundle needs a Node or Electron module. The tests use web/'s
## TypeScript, vitest and happy-dom, so web/node_modules is installed first.
obsidian:
	@test -d web/node_modules || (cd web && npm ci --no-audit --no-fund)
	cd obsidian && npm ci --no-audit --no-fund
	cd obsidian && npm run check && npm test && npm run build

## The plugin against a real server (obsidian/e2e.test.ts): expects bin/opentodo
## (make build) and `make obsidian` to have installed obsidian/node_modules.
obsidian-e2e:
	cd obsidian && ../web/node_modules/.bin/vitest run --config vitest.e2e.config.mjs

## The checks of Obsidian's community directory (obsidian-plugin D14) on what the
## release repository receives: npm ci, npm audit and npm run build there give
## obsidian/dist byte for byte, it type-checks, and Obsidian's ESLint rules report
## no error. Needs the network (npm) and `make obsidian` first.
obsidian-review:
	cd obsidian/review && npm ci --no-audit --no-fund
	node obsidian/review/review.mjs

## The Android app (native-shells): unit tests, lint, the AndroidX-only dependency
## check, translations, store metadata and a debug APK. Needs JDK 17+ and the
## Android SDK (ANDROID_HOME); not part of `make check`. See mobile/README.md.
android:
	@command -v java >/dev/null 2>&1 || { echo "make android needs a JDK 17+ and the Android SDK (see mobile/README.md)"; exit 1; }
	cd mobile/android && ./gradlew --no-daemon :app:testDebugUnitTest :app:lintDebug :app:checkDependencies :app:checkTranslations :app:checkStoreMetadata :app:assembleDebug :app:assembleDebugAndroidTest
	@echo "  mobile/android/app/build/outputs/apk/debug/app-debug.apk ($$(wc -c < mobile/android/app/build/outputs/apk/debug/app-debug.apk) bytes)"

## The iOS app (ios-shell): unit tests on a simulator, an unsigned device build,
## the version and the no-third-party-dependency check. Needs Xcode 16 or newer
## with an iOS simulator runtime; the project comes from `xcodegen generate` and
## is committed, so xcodegen is only needed after editing project.yml. Not part of
## `make check`. See docs/ios-app.md.
## SIM=iPhone 16 overrides the simulator `make ios` uses; the first installed one otherwise.
IOS_VERSION = $(patsubst v%,%,$(shell git describe --tags --abbrev=0 2>/dev/null || echo 0.0.0-dev))
IOS_BUILD = $(shell echo '$(IOS_VERSION)' | awk -F. '{printf "%d", $$1*10000+$$2*100+$$3}')
ios:
	@command -v xcodebuild >/dev/null 2>&1 || { echo "make ios needs Xcode 16 or newer (see docs/ios-app.md)"; exit 1; }
	@sim=$${SIM:-$$(xcrun simctl list devices available 2>/dev/null | sed -n 's/^[[:space:]]*//; s/ (.*//; /^iPhone/p' | head -1)}; \
	  test -n "$$sim" || { echo "make ios needs an iOS simulator runtime (Xcode > Settings > Components)"; exit 1; }; \
	  dest="name=$$sim"; if [ -n "$$SIM_ID" ]; then dest="id=$$SIM_ID"; fi; \
	  echo "  simulator: $$sim ($$dest)"; \
	  cd mobile/ios && xcodebuild -project OpenTodo.xcodeproj -scheme OpenTodo -configuration Debug \
	    -derivedDataPath build -destination "platform=iOS Simulator,$$dest" \
	    OPENTODO_VERSION=$(IOS_VERSION) CURRENT_PROJECT_VERSION=$(IOS_BUILD) test || exit 1
	cd mobile/ios && xcodebuild -project OpenTodo.xcodeproj -scheme OpenTodo -configuration Release \
	  -derivedDataPath build -destination 'generic/platform=iOS' CODE_SIGNING_ALLOWED=NO \
	  OPENTODO_VERSION=$(IOS_VERSION) CURRENT_PROJECT_VERSION=$(IOS_BUILD) build
	@app=mobile/ios/build/Build/Products/Release-iphoneos/OpenTodo.app; \
	  test -f "$$app/OpenTodo" || { echo "no app binary at $$app"; exit 1; }; \
	  echo "  $$app ($$(du -sk $$app | cut -f1) KB), version $(IOS_VERSION) build $(IOS_BUILD)"; \
	  third=$$(otool -L $$app/OpenTodo | tail -n +2 | grep -vE '/System/Library/|/usr/lib/|@rpath/libswift|@executable_path/Frameworks|/usr/lib/swift/' || true); \
	  if [ -n "$$third" ]; then echo "third-party libraries:"; echo "$$third"; exit 1; fi; \
	  echo "  no third-party libraries (native-shells D1)"

## The first half of the TestFlight upload (ios-distribution D9): a Release archive built
## unsigned and signed ad hoc with each target's entitlements, which the TestFlight job then
## signs for the App Store (scripts/release/ios-testflight.sh). APPLE_TEAM_ID names the team in
## the entitlements; a placeholder otherwise. CI runs it on every iOS change, with a re-upload build
## number (.1) so the rewrite the signing job does before it signs is checked too.
ios-archive:
	scripts/release/ios-testflight.sh build mobile/ios/build/OpenTodo.xcarchive $(IOS_VERSION) $(IOS_BUILD)
	scripts/release/ios-testflight.sh adhoc mobile/ios/build/OpenTodo.xcarchive $(IOS_VERSION) $(IOS_BUILD).1 $(APPLE_TEAM_ID)

build: web server

## Layout check (mobile-layout): every screen and overlay at 360/390/768 px in
## Chromium and WebKit against a throwaway server on a free port. Needs Playwright
## (npm i -g playwright@$$(cat .playwright-version) && playwright install chromium webkit);
## ENGINES=chromium limits it to one engine.
layout-check: build
	node scripts/e2e-layout.mjs layout-report

## Safe-area check (GitHub issue 973): every screen and overlay of the layout check as
## the installed app on a phone with a Dynamic Island, portrait and landscape, with the
## insets emulated; fails when a control sits under the island, the home indicator or a
## rounded side. ENGINES=webkit sets the app's safe-area tokens instead.
safe-area-check: build
	node scripts/e2e-safe-area.mjs safe-area-report

## See the app (ui-workbench): a seeded server on http://127.0.0.1:8090 (PREVIEW_PORT)
## that keeps running; sign in as ada@example.com. `make shots` photographs its screens:
## SCREENS=today,inbox:task-detail,/settings/you WIDTHS=1280,390 THEMES=light,dark, into
## shots/; LIST=1 names the screens. Needs Playwright with Chromium.
preview: build
	node scripts/preview.mjs

shots:
	node scripts/shot.mjs

## See the app (ui-workbench): a seeded server on http://127.0.0.1:8090 (PREVIEW_PORT)
## that keeps running; sign in as ada@example.com. `make shots` photographs its screens:
## SCREENS=today,inbox:task-detail,/settings/you WIDTHS=1280,390 THEMES=light,dark, into
## shots/; LIST=1 names the screens. Needs Playwright with Chromium.
preview: build
	node scripts/preview.mjs

shots:
	node scripts/shot.mjs

## Interface audit (ux-audit-three-widths): every screen of scripts/ux-audit/screens.json
## at 360/768/1280 px, light and dark, English and German, against a throwaway server
## on a free port; writes ux-audit-report/index.html and report.json. Needs Playwright
## with Chromium. ONLY, WIDTHS, THEMES, LANGS, CONCURRENCY, OUT_DIR narrow it, TEXT_SIZE=20
## (or 24) sets the browser's text size;
## UX_AUDIT_STRICT=1 fails on budget, overflow and story-coverage findings.
ux-audit: build
	node scripts/ux-audit/tour.mjs
	@echo "report: $${OUT_DIR:-ux-audit-report}/index.html"

## Assistant eval (assistant-eval): recorded scenarios against a real model
## provider through the turn route, on a throwaway server per scenario. Costs
## tokens, so never in CI. Needs ASSISTANT_EVAL_PROVIDER, ASSISTANT_EVAL_KEY and
## for most providers ASSISTANT_EVAL_MODEL (docs/assistant-eval.md); writes
## eval-report/report.md and report.json, and fails when a scenario fails.
assistant-eval: build
	node scripts/assistant-eval/run.mjs

## Design workbench (design-language): Storybook on http://localhost:6006.
storybook:
	cd web && npm run storybook

## UI gates over the static workbench: axe-core (WCAG 2.2 AA) on every story in light
## and dark, then visual regression against the ui-baselines branch plus this checkout's
## new or changed baselines in web/src/ui/__screenshots__. Needs Playwright
## and @playwright/test $(PLAYWRIGHT_VERSION) installed globally (as CI does); override
## PLAYWRIGHT_NODE_PATH to use another install.
PLAYWRIGHT_VERSION := $(shell cat .playwright-version)
# The image CI's UI check runs in, pinned by digest (OpenSpec ci-release-gates).
PLAYWRIGHT_IMAGE := mcr.microsoft.com/playwright:v$(PLAYWRIGHT_VERSION)-noble@sha256:f1e7e01021efd65dd1a2c56064be399f3e4de00fd021ac561325f2bfbb2b837a
PLAYWRIGHT_NODE_PATH ?= $(shell npm root -g)
ui-check:
	cd web && npm run build-storybook
	node scripts/ui-check/a11y.mjs
	node scripts/ui-check/motion.mjs
	node scripts/ui-check/baselines.mjs fetch
	cd scripts/ui-check && NODE_PATH=$(PLAYWRIGHT_NODE_PATH) node $(PLAYWRIGHT_NODE_PATH)/@playwright/test/cli.js test -c playwright.config.ts

## Shots of a design proposal (docs/design-system.md "Proposing a design"): every story under
## Proposals/<NAME> in the workbench, at 1280 and 390 px, light and dark, in shots/proposals/<NAME>/.
## Needs Playwright with Chromium.
proposal-shots:
	@test -n "$(NAME)" || { echo "usage: make proposal-shots NAME=<change>"; exit 2; }
	cd web && npm run build-storybook
	NAME=$(NAME) node scripts/ui-check/proposal-shots.mjs

## Regenerate the visual baselines inside the pinned Playwright image, because font
## rendering differs per OS, and copy the new or changed ones to web/src/ui/__screenshots__
## to commit. web/node_modules stays the host's (anonymous volume). Without Docker, run the
## "UI baselines" workflow on your branch and commit its artifact instead.
ui-baselines:
	node scripts/ui-check/baselines.mjs fetch
	docker run --rm -v "$(CURDIR)":/work -v /work/web/node_modules -w /work \
	  $(PLAYWRIGHT_IMAGE) bash -euc '\
	    npm i -g --no-audit --no-fund @playwright/test@$(PLAYWRIGHT_VERSION) >/dev/null; \
	    cd web && npm ci --no-audit --no-fund >/dev/null && npm run build-storybook; \
	    cd ../scripts/ui-check && NODE_PATH=$$(npm root -g) playwright test -c playwright.config.ts --update-snapshots=changed; \
	    chown -R $(shell id -u):$(shell id -g) /work/web/.ui-baselines'
	node scripts/ui-check/baselines.mjs collect

## Run the production binary locally on :8080 with ./data.
run: build
	./bin/opentodo

## Development: Go API on :8080 plus Vite dev server on :5173 with hot reload.
dev:
	@echo "Starting API on :8080 and Vite on :5173 (Ctrl+C stops both)"
	@trap 'kill 0' INT; \
	  go run ./cmd/opentodo & \
	  (cd web && npm run dev) & \
	  wait

test: test-go test-web test-extension test-obsidian

test-go:
	go test ./...

test-web:
	cd web && npm test && npm run test:perf

test-extension:
	cd extension && npm test
	node --test scripts/brand-icons.test.mjs

test-obsidian: obsidian

lint:
	go vet ./...
	cd web && npm run typecheck

## Static analysis of the Go code (test-integrity), pinned so CI and laptops agree.
## Needs the web build in internal/web/dist (make web), like go test. The tool is built
## with the go.mod toolchain (not the minimum Go it asks for), because it must read the
## standard library of the Go that compiles the code.
STATICCHECK_VERSION := v0.8.2
staticcheck: deadcode modernize
	GOTOOLCHAIN=$$(go env GOVERSION) go run honnef.co/go/tools/cmd/staticcheck@$(STATICCHECK_VERSION) ./...

## Dead Go code, a ratchet at zero: no function may be unreachable from the commands and
## the tests (`deadcode -test`). The tool exits 0 with findings, so any output fails.
## Built with the go.mod toolchain like staticcheck; CI runs it through `make staticcheck`.
## web/node_modules is left out: an npm package may ship Go files (flatted does), which
## `./...` would otherwise count as ours once `npm ci` has run.
DEADCODE_VERSION := v0.52.0
deadcode:
	@out=$$(GOTOOLCHAIN=$$(go env GOVERSION) go run golang.org/x/tools/cmd/deadcode@$(DEADCODE_VERSION) -test $$(go list ./... | grep -v /node_modules/)) || exit 1; \
	if [ -n "$$out" ]; then echo "$$out"; echo "deadcode: the functions above are unreachable; delete them"; exit 1; fi

## The modernize analyzer (golang.org/x/tools), a ratchet at zero like deadcode: it exits
## non-zero on any finding, in production and test code. The same command with -fix
## applies them. Built with the go.mod toolchain; CI runs it through `make staticcheck`.
MODERNIZE_VERSION := v0.52.0
modernize:
	GOTOOLCHAIN=$$(go env GOVERSION) go run golang.org/x/tools/go/analysis/passes/modernize/cmd/modernize@$(MODERNIZE_VERSION) $$(go list ./... | grep -v /node_modules/)

## gosec, security static analysis of the Go code, pinned like staticcheck. Two rule
## classes are left out as false positives for this code base (2026-10 audit): G101
## (constants named like secrets, such as KeyClientSecret, that hold no credential)
## and G304 (files opened from the operator's configuration and the data directory).
## `make gosec` prints the rest; CI (.github/workflows/security.yml) runs gosec-sarif
## and sends the findings to code scanning, where those on main are the baseline and a
## pull request that adds one is flagged.
GOSEC_VERSION := v2.30.0
GOSEC := GOTOOLCHAIN=$$(go env GOVERSION) go run github.com/securego/gosec/v2/cmd/gosec@$(GOSEC_VERSION) -exclude=G101,G304 -exclude-generated
gosec:
	$(GOSEC) -quiet ./...
gosec-sarif:
	$(GOSEC) -quiet -no-fail -fmt sarif -out gosec.sarif ./...

## govulncheck, known vulnerabilities in the Go modules and the standard library that
## the code actually calls, pinned like gosec. `make govulncheck` fails on any; CI runs
## govulncheck-sarif and sends them to code scanning like gosec, so an advisory
## published against main shows on the Security tab without blocking unrelated pull
## requests, and the weekly run catches new ones for unchanged code.
GOVULNCHECK_VERSION := v1.11.0
GOVULNCHECK := GOTOOLCHAIN=$$(go env GOVERSION) go run golang.org/x/vuln/cmd/govulncheck@$(GOVULNCHECK_VERSION)
govulncheck:
	$(GOVULNCHECK) ./...
govulncheck-sarif:
	$(GOVULNCHECK) -format sarif ./... > govulncheck.sarif

## workflow-lint, static analysis of the GitHub workflows (zizmor: script injection,
## credentials, cache poisoning, risky triggers), pinned like gosec. CI fails on a high
## finding; a reviewed exception is a `# zizmor: ignore[rule] reason` comment on its line.
## deps-audit, known vulnerabilities in the web app's shipped npm packages (high and up).
ZIZMOR_VERSION := 1.33.1
workflow-lint:
	pipx run zizmor==$(ZIZMOR_VERSION) --offline --min-severity high .github/
deps-audit:
	cd web && npm audit --omit=dev --audit-level=high

## The OpenSpec CLI at an exact version (CI runs it through this target; Dependabot does not
## see npx, so bump it by hand).
OPENSPEC_VERSION := 1.13.2
openspec-validate:
	npx --yes @fission-ai/openspec@$(OPENSPEC_VERSION) validate --all --strict

## Everything CI runs.
## Documentation (user-documentation): build the docs site into dist/docs-site, regenerate the in-app help
## bundle web/src/generated/help.json (not committed; `npm run help` builds only that) and the keyboard
## and roadmap guides' tables from docs/.
docs: templates
	cd web && npm run docs:build

## The template library (template-library): templates/ compiled into
## web/src/generated/templates.json for the app and the site bundle.
templates:
	node scripts/templates-build.mjs

## What's new entries (news/README.md, OpenSpec whats-new): writes web/src/generated/news.json.
news:
	node scripts/news-build.mjs

## The entries valid, the changelog rule kept, and the compiled files current.
news-check:
	node --test scripts/news-check.test.mjs
	node scripts/news-build.mjs --check

## Every template valid (templates/README.md), its tests, and the compiled file current.
templates-check:
	node --test scripts/templates-check.test.mjs
	node scripts/templates-check.mjs
	node scripts/templates-build.mjs --check

## Front matter, links, anchors, images, spec coverage, help ids, generated files.
docs-check:
	cd web && npm run docs:check

## Screenshots of the user guide (docs/images/*.webp, light and dark) from the seeded
## demo data. Needs Playwright with Chromium (CHROMIUM_PATH to use another binary).
HASH := \#
DOCS_VERSION := $(shell sed -n 's/^$(HASH)$(HASH) \[\([0-9][0-9.]*\)\].*/\1/p' CHANGELOG.md | head -1)
docs-screenshots: web
	CGO_ENABLED=0 go build -trimpath -ldflags="-s -w -X main.version=$(DOCS_VERSION)" -o bin/opentodo-docs ./cmd/opentodo
	OPENTODO_BIN=bin/opentodo-docs node scripts/docs-screenshots.mjs
	$(MAKE) docs

## Before/after screenshots of the core screens (ux-overhaul O4): the seeded demo fixture at
## 1280×800 and 390×844, light and dark, as PNGs in dist/screens/ (OUT_DIR to write elsewhere).
screens: web
	CGO_ENABLED=0 go build -trimpath -ldflags="-s -w -X main.version=$(DOCS_VERSION)" -o bin/opentodo-docs ./cmd/opentodo
	OPENTODO_BIN=bin/opentodo-docs node scripts/screens.mjs

## Site bundle (site-bundle): docs site, screenshots, tokens, icons, changelog and
## manifest for the website repository, in dist/opentodo-site-bundle-<version>/ and
## its .tar.gz. VERSION defaults to `git describe`.
site-bundle: build
	node scripts/site-bundle.mjs --bin bin/opentodo $(if $(SITE_VERSION),--version $(SITE_VERSION),)

## Docs website in a browser: sideways scrolling, axe-core, search, no-JS (needs
## Playwright with Chromium and `npm ci` in web/ for axe-core).
docs-site-check:
	node scripts/e2e-docs.mjs docs-report

## Coolify one-click template (deploy/coolify/): conventions, release tag, variables, upstream copies;
## `docker compose config` when Docker is available.
coolify-check:
	node --test scripts/coolify-template-check.test.mjs scripts/site-bundle.test.mjs
	node scripts/coolify-template-check.mjs

## Also starts the template's image with Docker and probes it (pulls ghcr.io/opentodoapp/opentodo).
coolify-smoke:
	node scripts/coolify-template-check.mjs --smoke

## Every platform template in deploy/ against deploy/deploy.json and its platform's rules
## (Coolify, Unraid); see deploy/README.md.
deploy-check:
	node --test scripts/coolify-template-check.test.mjs scripts/deploy/*.test.mjs scripts/site-bundle.test.mjs scripts/release/*.test.mjs
	node scripts/deploy/mirror.mjs --check
	node scripts/deploy-check.mjs

## Every edit a release needs, for VERSION=x.y.z (RELEASING.md): the version in the templates,
## docs, web/package.json and its lockfile, the changelog heading and the upstream/ copies.
release-prepare:
	@test -n "$(VERSION)" || { echo "usage: make release-prepare VERSION=x.y.z"; exit 2; }
	node scripts/release/prepare.mjs $(VERSION)
	node scripts/bridge-contract.mjs --release

## The bridge contract (mobile/contract/README.md): regenerates the TypeScript, Kotlin and Swift from the schema.
bridge-contract:
	node scripts/bridge-contract.mjs

## The native kit's tokens (native-kit D1): Tokens.kt and Tokens.swift from web/src/index.css and the theme reference.
tokens-native:
	node scripts/tokens.mjs

## CI path filter cases, the shared Go toolchain (go.mod, Dockerfile, CI) and compose defaults;
## the Go/TypeScript contract index (docs/contracts.md);
## the brand rasters rendered from the current brand.svg (sidebar-v2 D3);
## the bridge contract's generator test and generated files (mobile/contract/README.md);
## the native kit's tokens (native-kit D1).
repo-check:
	node --test scripts/bridge-contract.test.mjs
	node scripts/bridge-contract.mjs --check
	node --test scripts/tokens.test.mjs
	node scripts/tokens.mjs --check
	node --test scripts/native-icons.test.mjs
	node scripts/native-icons.mjs --check
	node --test scripts/native-parity.test.mjs scripts/contact-sheet.test.mjs
	node scripts/native-parity.mjs
	node --test scripts/lib/*.test.mjs scripts/repo-checks.test.mjs scripts/ci-tested.test.mjs scripts/security-review.test.mjs scripts/brand-icons.test.mjs scripts/contracts.test.mjs scripts/bundle-budget.test.mjs scripts/release/play-upload.test.mjs scripts/release/extension-stores.test.mjs scripts/release/appstore.test.mjs scripts/release/collect-assets.test.mjs scripts/release/check-public-image.test.mjs scripts/release/check-tag-origin.test.mjs scripts/release/check-release-request.test.mjs scripts/release/check-newest-tag.test.mjs scripts/perf/budgets.test.mjs scripts/android-a11y.test.mjs scripts/accessibility.test.mjs scripts/release/accessibilityAudit.test.mjs

## The time benchmark of the performance budgets (docs/performance.md): builds the app,
## the server and the 10,000-task account, then measures every server, desktop and
## phone-profile budget PERF_RUNS times (default 5) and fails when a median is over
## (scripts/perf/run.sh). Reports in perf-report/. Needs Playwright with Chromium, and
## Linux for the server's memory.
perf: web server
	scripts/perf/run.sh

## The web app's first load (entry chunk and its static imports, gzip) against web/bundle-budget.json;
## expects `make web`. CI runs it in the Web build job.
bundle-budget:
	node scripts/bundle-budget.mjs

## Every brand raster (app icons, favicon, extension icons) from web/src/ui/icons/brand.svg.
brand-icons:
	node scripts/brand-icons.mjs

check: lint web-lint staticcheck deadcode modernize test fmt-check ui-lint i18n-check docs-check templates-check news-check openspec-validate deploy-check repo-check

## The parts of `make check` that CI runs in its Checks job (the others run in the web,
## server and extension jobs; scripts/repo-checks.test.mjs keeps the two lists whole).
ci-checks: fmt-check ui-lint i18n-check templates-check news-check openspec-validate deploy-check repo-check

## gofmt gate: no Go file may need formatting.
fmt-check:
	@out=$$(gofmt -l cmd internal skills); if [ -n "$$out" ]; then echo "gofmt needed:"; echo "$$out"; exit 1; fi

## Browser end-to-end checks (two devices, offline edits converging, saved views, the
## decrypting MCP bridge) against a throwaway server on :18081 each. Expects `make build`
## (it builds bin/ot itself); needs Playwright with Chromium.
e2e: cli
	scripts/e2e.sh

## Signed web app end to end (signed-web-app): Chromium installs the app and follows
## signed, tampered, older and refused updates, each signed with the test key; then
## opens it with the server stopped. Builds its own copy of the web app; needs Go and
## Playwright with Chromium (CHROMIUM_PATH optional).
e2e-signed:
	node scripts/e2e-signed.mjs

## Design-system check (ui-primitives): stories for every shared component, no
## emoji or glyph icons in web/src/app.
ui-lint:
	node --test scripts/ui-check.test.mjs scripts/ui-check/exempt.test.mjs scripts/ui-check/affected.test.mjs scripts/ux-audit/ux-audit.test.mjs
	node scripts/ui-check.mjs
	node scripts/ux-audit/stories.mjs

## React hooks lint (web-lint-and-test-hygiene): Rules of Hooks and effect
## dependencies as errors; every remaining suppression carries its reason.
web-lint:
	cd web && npm run lint

## Translation catalogs (app-localization): every shipped catalog complete, no stale
## or malformed entries, placeholders as in the source; script tests included.
## The iOS shell's String Catalog is checked the same way (ios-shell).
## A community language (more-languages D4) fails below 90 %; a maintained one is
## also complete in the Android shell's strings and mail.Languages.
i18n-check:
	node --test scripts/i18n/extract.test.mjs scripts/i18n/untranslated.test.mjs scripts/i18n-check.test.mjs scripts/i18n/shell.test.mjs scripts/i18n/obsidian.test.mjs scripts/i18n/status.test.mjs scripts/i18n/new-language.test.mjs
	node scripts/i18n-check.mjs

## How far every language is on every surface (more-languages D5): translated / total
## and the first missing keys. Read-only, not part of `make check`. A new language
## starts with `node scripts/i18n/new-language.mjs <code> "<Name>"`.
i18n-status:
	node scripts/i18n/status.mjs

docker:
	docker build --build-arg VERSION=$(VERSION) -t opentodo:$(VERSION) .

clean:
	rm -rf bin web/dist internal/web/dist/* && touch internal/web/dist/.gitkeep
