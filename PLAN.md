# The plan for 2027

OpenTodo has grown a lot since its first release in October 2026, and a project this size needs more structure than a small one. This is how we keep it solid, sustainable and secure in the months ahead.

- **One release a week, every Monday**, from 4 January 2027, for OpenTodo, Family, Read and Wall, the Android and iOS apps included. An app with nothing ready skips the week. Security hotfixes are the one exception: they ship as soon as they are ready. Phone updates can arrive a little later, because Apple and Google review them first.
- **Four apps, and making them great.** No new official apps until at least July 2027. Community apps are the happy exception: [keep building them](README.md#companion-apps).
- **Even stricter about quality and security.** Automated tests and security scans run before changes ship, and the maintainer approves every OpenTodo release. Making those checks more thorough is a main technical focus ([how we verify security](docs/security/how-we-verify.md)).
- **What stays as it is.** Within 1.x, the API, sync, exports and command line you rely on only grow ([stability](docs/stability.md)). Your data lives on your server, and you can export it at any time.
- **Free and open source, always.** The apps are free and AGPL-3.0, with every feature available to everyone. That is the core of the project, and it will not change.
- **Your voice, in the right place.** Feedback, questions and help on [Discord](https://discord.gg/mmSsuCRduD), brainstorming on Reddit, bugs in the issues of each app, and polls on the big decisions in [Discussions](https://github.com/OpenTodoApp/OpenTodo/discussions). Ideas for any of the four apps go in [Discussions, under Ideas](https://github.com/OpenTodoApp/OpenTodo/discussions/categories/ideas), where everyone can vote; one that is picked becomes an issue and goes on the [board](https://github.com/orgs/OpenTodoApp/projects/1). Polls carry real weight; if a decision goes another way, we explain why.
- **Growing the team.** Two new moderators have joined, and we would love to reach at least six. If you enjoy helping people and have a little time each week, say so on Discord. No coding needed.

## Principles that do not change

- **The device is the source of truth.** The server syncs. Nothing should require the network to work, and each feature works offline, on end-to-end encrypted accounts and through the API, `ot` and MCP, or says clearly where it degrades.
- **One container, one volume, no mandatory configuration.**
- **Calm by default.** Every new primitive is an opt-in. Someone who wants a simple list never meets it.
- **You approve every change.** Re-planning, the assistant and rules propose; you confirm, and one Undo takes it back. No autopilot.
- **No enterprise bloat.** No story points, velocity charts or permission matrices.
- **Free forever.** No telemetry, no paid tier, AGPL forever. The only default outbound destination is the map provider (OpenStreetMap-based), which the owner can change or turn off.
