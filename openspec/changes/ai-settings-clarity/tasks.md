# Tasks

## 1. Pages and addresses

- [x] 1.1 In `settingsSections.ts`:
  - set the AI section's pages to `assistant`, `routines`, `apps` and `agents`;
  - add `overview: 'always'` to the section and a `line()` to each AI page;
  - move `tokens` to Integrations.

  In `SettingsView.tsx`, show the overview at 1024 px and above for `overview: 'always'`. Verify with a vitest that `/settings/ai` at 1280 px renders the overview with four rows and their lines, and that `/settings/integrations/tokens` renders API tokens.
- [x] 1.2 Add the four redirects of design D2 to `LEGACY_SUBPAGES` in `router.ts`, with the `assistant-device` anchor. Verify with router tests: `ai/mcp` → `ai/apps`, `ai/device` → `ai/assistant#assistant-device`, `ai/tokens` → `integrations/tokens`, `integrations/mcp` → `ai/apps`.
- [x] 1.3 In `settingsStatus.ts`, add the state words for `ai/assistant` (Off / Needs your consent / On), `ai/apps` (Off / Read only / Read and change) and `ai/agents` (None / count). Move the tokens count to `integrations/tokens`. Verify with a vitest of each state from stubbed responses, and no state offline.
- [x] 1.4 Render the device rows at the end of the Assistant page under a "This device" heading with id `assistant-device`, and drop `ai/device` from `settingsPages.tsx`. Verify with a vitest that the Assistant page with the assistant on shows "Apply small changes without review".
- [x] 1.5 Move the search index entries (`settingsIndex.ts`) and the in-app help mapping to the new paths. Verify that a vitest search for "token" opens `integrations/tokens` and one for "connected apps" opens `ai/apps`.

## 2. What AI may do

- [x] 2.1 Add `AiAccessLine` and its store (design D3): three answers, the first missing switch named with whose it is, inline switches for the owner and the user, and disabled when offline. Verify with a vitest of each answer, the owner versus member controls, a change propagating to a second mounted line, and offline.
- [x] 2.2 On AI apps (`AssistantsPanel.tsx`):
  - put the owner's two switches in a "For everyone on this server" group;
  - show `AiAccessLine` with the user's switch only;
  - drop the "How connected apps work" guide;
  - rename the page and its copy.

  Verify by updating `assistantsSettings.test.tsx` and the settings stories.
- [x] 2.3 In the token dialog (`TokensSection.tsx`), show `AiAccessLine` while the AI app scope is chosen, and change the scope badge and choice to "AI app". Verify with a vitest of the dialog and the badge.

## 3. Agent accounts

- [x] 3.1 Add `NewAgentDialog` with the three steps of design D4, and replace the inline create form with a **New agent** button. Verify with a vitest of the three steps (create, project switch, token shown once with endpoint and snippet) and of closing after step 1.
- [x] 3.2 Put the agent panel in the order Projects, Tokens, `AiAccessLine`, a collapsed "Hand tasks to another service", then Disable and Delete. Move the owner's A2A switch to a bottom "For everyone on this server" group, list the agents first, and drop the "How agent accounts work" guide. Verify by updating `AgentAccountsSection.test.tsx`.

## 4. Names and messages

- [x] 4.1 Apply the names of design D5 in the settings copy table and components. Extract the strings and translate them in every shipped locale. Verify with `node scripts/i18n-check.mjs` and `npx vitest run src/lib/i18n`.
- [x] 4.2 Point the server's write-gate messages (`internal/agenttools/registry.go`) and the CLI (`internal/cli`) at `Settings → AI → AI apps`. Verify with `go test ./internal/agenttools ./internal/cli`.

## 5. Specs, docs and checks

- [x] 5.1 Edit the open `settings-ai` delta to the four pages and addresses of this change (design D6). Verify with `openspec validate --all --strict`.
- [x] 5.2 Update the docs that name these pages:
  - `docs/settings.md` and `docs/settings-data.md`;
  - `docs/ai-and-agents.md`, `docs/mcp.md`, `docs/a2a.md` and `docs/api.md`.

  Add a ROADMAP.md row for `ai-settings-clarity`, then run `make docs` and `make docs-check`.
- [x] 5.3 Regenerate the visual baselines of the changed settings stories (`ui-baselines.yml`) and the docs screenshots of the AI and token pages. Look at the pages with `make shots` at 1280 and 390 px in light and dark. Verify that `scripts/ux-audit/settings-heights.mjs` reports no AI page over 1.5 screens except the owner's Assistant page.
- [x] 5.4 Add the changelog fragment `changelog.d/Changed/ai-settings-clarity.md`, then run `go test ./...`, `npm test` and `npm run build` in `web/`, and `make check`.
