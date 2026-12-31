# Proposal

## Why

pixari found the top of the computer pages heavy: a full-width band with a line under it, every action always on, the same weight as the list (Factory OT-1663, the "UI in the spirit of T3 Code" thread). Three new headers were tried on the real app (1 · Isola, 2 · Una riga, 3 · La giornata, pictures 107-109 in Factory) and pixari chose **1 · Isola** (OT-1679, 31 December).

## What Changes

- **The header is an island.** From 768 px a page's own header row sits in a glass capsule with rounded corners, the twin of the floating surfaces (menus, the reminder line), instead of a band with a rule under it.
- **It draws in when the list moves.** Once the content scrolls under it, the capsule narrows towards the middle and a day page's briefing line folds away; back at the top both return.
- **Actions on demand.** Where a pointer can hover, the page's actions (Filter, Display, Ask…) show while the header is pointed at or holds the focus; the menu (⋯) always shows. On a touch tablet every action stays visible.

Out of scope: the phone (below 768 px the shell's bar and the day head are unchanged), the native screens, the bottom bar for quick add (a separate prototype, not chosen), a page that shows its title itself (an open note), and a level-two header inside a page.

Not **BREAKING**: no data, op, route, setting, environment variable or dependency.

Roadmap: none (a look change of an existing screen part; ROADMAP.md stays unchanged).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-shell`: a new requirement "Island header".

## Impact

- `web/src/ui/patterns/PageHeader.tsx`: the capsule, the scroll state.
- `web/src/index.css`: the island's look and motion.
- Visual baselines of every desktop page change (the header).
