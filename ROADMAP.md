# Roadmap

Where OpenTodo is going, what you can count on, and what comes next. It is written for two kinds of readers: people deciding whether to trust OpenTodo with the next few years of their plans, and people who build on it. The change-by-change detail, with the status of each piece of work, is in [the roadmap in detail](openspec/roadmap.md) and on the [roadmap page](docs/roadmap.md).

## Where OpenTodo is going

A task manager you own: your data on your device and your server, working offline, free forever.

At its heart is a **small, calm core**: tasks, projects and your day. It works on its own, and someone who wants a simple list never has to meet anything else. Around it are spaces for when you need them: notes, habits, goals, calendars, sharing with a household or a team, a desk for requests, and AI that you invite in. The aim is that each one stays out of the way until you choose it; making that true from the first start is in the short range.

Next, OpenTodo is becoming **calmer and more native on the phone**, **easier to trust for the long run**, and **a better home for families and small groups**.

## Principles that do not change

These decide what OpenTodo will never do, whoever asks.

- **The device is the source of truth.** The server syncs. Nothing should require the network to work, and each feature works offline, on end-to-end encrypted accounts and through the API, `ot` and MCP, or says clearly where it degrades.
- **One container, one volume, no mandatory configuration.**
- **Calm by default.** Every new primitive is an opt-in. Someone who wants a simple list never meets it.
- **You approve every change.** Re-planning, the assistant and rules propose; you confirm, and one Undo takes it back. No autopilot.
- **No enterprise bloat.** No story points, velocity charts or permission matrices.
- **Free forever.** No telemetry, no paid tier, AGPL forever. The only default outbound destination is the map provider (OpenStreetMap-based), which the owner can change or turn off. Without telemetry, what people tell us is how we learn what works: in issues, on Discord, on Reddit and in surveys.

## What you can count on

- **It stays free and open.** AGPL-3.0, no paid tier, no "pro" features, no ads.
- **Your data stays yours.** Everything lives in one data folder on your server. You can download all of it at any time ([import and export](docs/import-export.md)), and back it up on a schedule to a folder, S3 or WebDAV ([backups](docs/backups.md)). A [Markdown archive](openspec/changes/markdown-archive/), readable without OpenTodo, is in the short range.
- **What you build on keeps working.** In 1.x the API, the sync format and the op schema only grow: nothing is renamed or removed ([stability](docs/stability.md)).
- **If the maintainer stopped tomorrow,** the code, the container images, the specifications and the documentation would still be there for anyone to carry on, and every server already running keeps working. Today OpenTodo has one maintainer, and that is a risk: finding a second administrator for the GitHub organization, the app stores and the domain is in the short range.
- **Who pays for it.** The maintainer covers the costs (the AI that helps build it, the server, the domain and the developer accounts), with help from sponsors. OpenTodo does not depend on donations to stay free: [support the project](https://open-todo.app/support/) if you want to, never because you have to.
- **Care that is not a feature.** Every screen is checked for accessibility at phone and computer widths, in light and dark, on every change ([accessibility](docs/accessibility.md)); a 10,000-task account is measured against published performance budgets ([performance](docs/performance.md)); and every language is reviewed by a native speaker ([translating](docs/translating.md)). Japanese, Russian and Arabic started as machine drafts and are waiting for theirs.

## Every week: bugs and small improvements

Reported bugs come first. Small and medium improvements from the issue tracker ship every week, next to the bigger work below; most of the habits, notes and quick add requests people send are this kind of work.

In the 30 days to 12 December 2026: **141 bugs fixed** and **238 improvements shipped**. Open at that date: 27 bugs, of which 3 were more than two weeks old.

[Open bugs](https://github.com/OpenTodoApp/OpenTodo/issues?q=is%3Aissue+is%3Aopen+label%3Abug) · [Improvements in the queue](https://github.com/OpenTodoApp/OpenTodo/issues?q=is%3Aissue+is%3Aopen+label%3Aenhancement) · [What shipped in each release](CHANGELOG.md)

## Short range

Being built now, or next. At most five.

1. **The phone, native and up to date in the stores.** The screens people use every day (the tab bar, Today, the lists and quick add) drawn natively on Android and iPhone, on one shared engine ([native surfaces](openspec/changes/native-surfaces/)). Google Play in production with the latest release, the iPhone app in the App Store, and the Android app on F-Droid.
2. **Calm and simple by default.** A [quiet mode](openspec/changes/quiet-mode/): one switch that takes counts, badges, glance cards and full colours off every screen. And a small core when you start, with the rest one switch away ([#2746](https://github.com/OpenTodoApp/OpenTodo/issues/2746)).
3. **Trust you can check.** The [Markdown archive](openspec/changes/markdown-archive/): your projects, notes, habits and what you completed, as plain files that update themselves next to your backups. And a second administrator for the project.
4. **One shared space for a household.** A workspace shared as a whole: every project, one Inbox and shared labels, instead of sharing project by project, next to the shared calendars that are already in ([#2101](https://github.com/OpenTodoApp/OpenTodo/issues/2101)).
5. **The desk, finished.** Request forms and desks for teams that take requests from people without an account, off until the server owner turns them on ([desk forms](openspec/changes/desk-forms/)).

## Medium range

Decided, and coming after the short range. At most seven.

1. **Native by default on the phone,** an Apple Watch companion, and Siri, Shortcuts and the Action Button that complete and find tasks ([native surfaces](openspec/changes/native-surfaces/), [shortcuts](openspec/changes/apple-shortcuts/)).
2. **Getting started is easy.** An install guide for people who have never run a server, and one-click paths on the platforms they already have ([#2748](https://github.com/OpenTodoApp/OpenTodo/issues/2748)).
3. **Families and small groups.** [Project conversations](openspec/changes/project-conversations/): one calm conversation per shared project, where a message can become a task. And accounts for children, without an email address, with a simple view.
4. **The desk, phase two.** A portal where clients follow their requests, and an email inbox per desk.
5. **Notes, habits and the day grow.** A fast note editor on the phone; a note or a mood for a habit's day; and Focus, slots and closing the day told as one clear rhythm ([#2750](https://github.com/OpenTodoApp/OpenTodo/issues/2750)).
6. **Stronger security.** The signed web app enforced, credentials and tokens that reach only as far as they should, and an independent review when funding allows ([signed web app](openspec/changes/signed-web-app/), [security review](openspec/changes/external-security-review/)).
7. **A clear place for the ecosystem.** One page that says what is guaranteed to people who build on OpenTodo and how a community app can join the organization; readable task IDs ([#2631](https://github.com/OpenTodoApp/OpenTodo/issues/2631)); `ot` in every package manager ([package managers](openspec/changes/ot-package-managers/)).

## Long range

Directions, not features. Each starts as an OpenSpec change when its time comes.

- **Sync without a server.** First your own computer as the server, with the desktop app; later, devices of one account syncing directly on the same network.
- **Notes in the Markdown vault,** next to the projects and tasks that [`ot vault`](docs/vault.md) already keeps in two-way sync with a folder ([#2717](https://github.com/OpenTodoApp/OpenTodo/issues/2717)).
- **A calm digest of notifications,** gathered once or twice a day, with reminders still on time.
- **The desk for organisations:** client companies, assignment rules and a satisfaction rating.
- **Habits that tell you something:** how your habits and your days go together, worked out on your device.
- **Plans in plain words** on a calendar that is a pleasure to look at.
- **More native screens,** each only when it earns it.
- **More than one maintainer.**

## Build on OpenTodo

Anyone can build on OpenTodo, and many already do: desktop companions, terminal clients, plugins and integrations. Everything they use is open: the [REST API](docs/api.md), the [sync protocol](docs/sync.md), webhooks, [MCP](docs/mcp.md) and the [`ot` command line](docs/cli.md).

- **The principles are the only boundary.** Anything that respects them is welcome, and it is yours to lead.
- **We talk before we overlap.** Before OpenTodo starts on something a community app already does, we talk to its maintainer first.
- **A home, if you want one.** A community app can move into the [OpenTodoApp organization](https://github.com/OpenTodoApp) and keep its maintainer, as [Buddy](https://github.com/OpenTodoApp/buddy-for-opentodo) did. Staying in your own account is just as welcome.

## Dropped or changed

Plans change, and saying so is part of the roadmap.

- **No Wear OS app** (decided on 2026-12-11). Apple Watch stays in the medium range.
- **No general chat.** Conversations stay tied to a project, where they can turn into tasks.
- **No points, streak rewards or leaderboards.** They fight "calm by default".
- **Telegram notifications** are postponed (2026-11-10).
- **The milestones from 0.17 to 1.1** moved to [the roadmap in detail](openspec/roadmap.md), where their history stays.

## Recently shipped

- **1.23** (17 December 2026): Calma, a calmer and simpler OpenTodo on phones and tablets.
- **1.22** (15 December 2026): an Apple Watch app, Siri on iPhone, native screens on iPad, and new accounts that start simple.
- **1.21** (14 December 2026): calendars shared with a workspace, repeating tasks that reopen their subtasks, and an app lock on Android.
- **1.20** (12 December 2026): a security release, and notes that grow into a place to think: the Stream, voice notes, writing together, import from other notes apps.

Every release, in full: [CHANGELOG.md](CHANGELOG.md).

## How this roadmap works

- **Horizons, not dates.** Short range: being built now or next, at most five. Medium range: decided, at most seven. Long range: directions.
- **Intents, not promises.** Things can move between horizons or be dropped. When something is dropped, it says so above.
- **Reviewed at every minor release.** The short range, the numbers in "Every week" and "Recently shipped" are updated with each 1.x release. The status of every change is worked out from the repository on the [roadmap page](docs/roadmap.md), so it cannot go stale.
- **New ideas** start as an [issue](https://github.com/OpenTodoApp/OpenTodo/issues), then become an OpenSpec change ([the workflow](docs/contributing/openspec.md)) and a row in [the roadmap in detail](openspec/roadmap.md). After editing either file, run `make docs`.
