# Proposal

## Why

An audit of the design system after `design-guide` found it sound underneath (one colour source, the type scale followed, near-complete story coverage), but drifting at the edges. The workbench documents values that are no longer true (the Type, Layout and Surfaces foundations list old sizes, two foundation demos render classes that were removed), most component pages have no props table, a dozen story sections sit outside the navigation order, and the written rules contradict each other on helper text. Screens rebuild things the kit already has: four segmented controls with three selected looks, 113 raw `ui-input` fields, hand-made warning boxes, error lines and empty states, 25 hand-styled text links, 63 hand-assembled action menus and a second dialog. Prop names say the same thing several ways (`ok`/`success`, `warn`/`warning`, `tone: 'danger'`/`danger`/`variant="danger"`, `{id}`/`{value}`, `onClose`/`onCancel`/`onDone`). The lint misses `web/src/phone` and `web/src/page`, arbitrary widths and radii, and animation lengths written in script (one runs 1200 ms against a 400 ms ceiling). Fixing this now, while the Guide is new, keeps "one way to do a thing" true before more screens copy the drift.

This change advances no ROADMAP.md item; it is maintenance of the `design-system` capability.

## What Changes

- **Workbench tells the truth.** Type, radius, spacing, elevation and motion foundations read their values from the stylesheet instead of hand-written lists; the legacy-classes story goes; new foundation pages show the stacking layers, breakpoints, the focus ring, safe areas and page spacing. Every component story names its component so its page has a props table, and each main primitive gets one story driven by the Controls panel.
- **Workbench navigation.** Every story title starts with a section in the defined order (Introduction, Guide, Proposals, Foundations, UI, Screens, Settings, Phone), in sentence case; the stray `Calendar`, `Notes`, `Overlay`, `Shell`, `Shortcuts`, `Sharing`, `Task` and `Task panel` sections move under Screens; a test rejects a title outside the order. "Layout and motion" becomes "Layout"; the component sampler called `UI/Surfaces` becomes Card and Tabs stories.
- **One set of rules.** The helper-text rule is settled (decision recorded): a settings page's lead line and a setting row's description are allowed content from the settings copy table; a tagline, hint or footnote that explains a layout stays banned. The principles live once, in the design system page, and the interface guide and AGENTS.md link to them. The pattern examples use the real dialog and no helper line. `design-system.md` keeps principles, tokens and building blocks; its process sections (workbench, proposals, checks, audit) move to `docs/contributing/`.
- **One component per control.** Screens use `SegmentedControl` (gaining an icon-over-word layout), `Input`/`Select`/`Textarea`, `Notice`, `ErrorText`, `EmptyState`, a new `link` variant of `Button`, `ActionMenu` for object menus, and `Dialog` for the task page dialog. The overlay `Menu` requires its kind instead of defaulting to a dialog; `ui/Menu.tsx` becomes `MenuItem.tsx`. Lint rules stop the raw versions from coming back.
- **One prop vocabulary.** Tones are `success`, `warning`, `danger`, `info` everywhere (`StatusIndicator` `ok`→`success`, `warn`→`warning`, keeping `busy` and `off`); `Badge`'s look prop is `look`, not `tone`; danger is the boolean `danger` on menu items, action items and confirm dialogs; option lists are `{ value, label }`; dismissal is `onClose`; refs are the plain `ref` prop. `Badge` stops using the native `title` attribute.
- **Design-system boundary.** Theme and routine editors (`ThemeList`, `themeKit`, `ColourField`, `TokenRow`, `ContrastBadge`, `AccentPicker`, `RoutineWords`) and `scrollTop` move out of `web/src/ui` into the app and `lib/`; `ReadAs` stops being exported.
- **Tokens.** `shadow-1`, which draws nothing, is removed with its 36 uses; reading widths become three measure tokens; the notes editor's headings use the type tokens; constants copied from the stylesheet are imported or tested against it; the empty `notYetMigrated` lists and their tests are deleted.
- **Lint reach.** The token and style lint covers `web/src/phone` and `web/src/page`; arbitrary `max-w-[…]`, `rounded-[…]`, `leading-[…]`, `text-[…]` and `z-[…]` fail it, as do animation durations in script above the moment or written as literals, and `ui-input` outside `web/src/ui`.

No data, sync, op-log, API or offline behaviour changes. No dependency is added. Not **BREAKING** for users; the prop renames are internal.

## Out of Scope

- New screens or a change to any screen's layout. Look changes are limited to controls converging on the kit's look (the selected segment, warning boxes, error lines, text links).
- Generating the duplicated dark token blocks from one source (kept: the duplication is deliberate and tested).
- Renaming `testId` props, placement props (`side`/`align`/`placement`) and the size scale.
- Mobile native code.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `design-system`: the workbench's foundations come from the stylesheet and its navigation has a fixed order; the token lint reaches the phone and page folders and more raw values; script animations obey the motion ceiling; reading widths are tokens; screens use the shared control for each job; primitives share one prop vocabulary; settings lead lines and row descriptions are allowed content.

## Impact

- `web/src/ui/**` (primitives, foundations, stories, tokens, lint), `web/src/app/**` (≈150 files touched mechanically), `web/src/phone/**`, `web/src/page/**`, `web/src/index.css`, `web/src/guide/**`, `web/.storybook/preview.tsx`.
- Docs: `docs/design-system.md`, `docs/interface-guide.md`, `docs/design-patterns.md`, `docs/design-decisions.md`, `docs/contributing/`, `AGENTS.md`.
- Visual baselines change for stories whose controls converge on the kit look and for renamed story ids.
- Bundle: neutral or smaller (duplicate components removed); checked with `make bundle-budget`.
