<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/png/lockup-on-dark-852x192.png">
    <img src="brand/png/lockup-on-light-852x192.png" width="320" alt="OpenTodo">
  </picture>
</h1>

<p align="center"><strong>Plan your day without renting your to-do list.</strong></p>

<p align="center">A free, open-source to-do app you run on your own server or have hosted for you. It works on your phone and your computer, even offline, shares lists with your family or your team, and keeps your data with you.</p>

<p align="center">
  <a href="https://demo.open-todo.app"><strong>Try the demo</strong></a> ·
  <a href="#install"><strong>Install</strong></a> ·
  <a href="https://open-todo.app/docs/"><strong>Docs</strong></a> ·
  <a href="https://open-todo.app"><strong>Website</strong></a>
</p>

<p align="center"><strong>5 minutes to help shape OpenTodo:</strong> <a href="https://tally.so/r/1W41xQ">take the anonymous survey</a></p>

<p align="center">
  <a href="LICENSE"><img alt="License: AGPL-3.0" src="https://img.shields.io/badge/license-AGPL--3.0-blue.svg"></a>
  <a href="https://github.com/OpenTodoApp/OpenTodo/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/OpenTodoApp/OpenTodo/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/OpenTodoApp/OpenTodo/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/OpenTodoApp/OpenTodo?sort=semver"></a>
  <a href="https://github.com/OpenTodoApp/OpenTodo/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/OpenTodoApp/OpenTodo?logo=github"></a>
  <a href="https://discord.gg/mmSsuCRduD"><img alt="Discord" src="https://img.shields.io/badge/Discord-join-5865F2?logo=discord&logoColor=white"></a>
  <a href="https://www.bestpractices.dev/projects/18642"><img alt="OpenSSF Best Practices" src="https://www.bestpractices.dev/projects/18642/badge"></a>
  <a href="https://scorecard.dev/viewer/?uri=github.com/OpenTodoApp/OpenTodo"><img alt="OpenSSF Scorecard" src="https://api.scorecard.dev/projects/github.com/OpenTodoApp/OpenTodo/badge"></a>
</p>

<p align="center">
  <a href="https://github.com/sponsors/pixari"><img alt="Sponsor on GitHub" src="https://img.shields.io/badge/GitHub%20Sponsors-EA4AAA?style=for-the-badge&logo=githubsponsors&logoColor=white"></a>
  <a href="https://buymeacoffee.com/pixari"><img alt="Buy me a coffee" src="https://img.shields.io/badge/Buy%20me%20a%20coffee-FFDD00?style=for-the-badge&logo=buymeacoffee&logoColor=black"></a>
  <a href="https://discord.gg/mmSsuCRduD"><img alt="Join the Discord" src="https://img.shields.io/badge/Join%20Discord-5865F2?style=for-the-badge&logo=discord&logoColor=white"></a>
</p>

<p align="center">
  <img src="docs/screenshots/demo.gif" width="800" alt="Quick add in plain language with date, priority and project chips, a card moved across a project board, then a task added offline that syncs on reconnect">
</p>

<p align="center">
  <a href="https://apps.apple.com/us/app/opentodo/id6832200428"><img src="docs/images/badges/app-store.svg" height="40" alt="Download on the App Store"></a>
  <a href="https://play.google.com/store/apps/details?id=app.opentodo"><img src="docs/images/badges/google-play.svg" height="40" alt="Get it on Google Play"></a>
</p>

<p align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/mobile-today-dark.webp"><img src="docs/images/mobile-today-light.webp" width="280" alt="Today on a phone: the next timed task, the tasks done today as a ring, the late ones, and the floating tab bar with counts beside the add button"></picture>
</p>

The [iPhone and iPad](docs/ios-app.md) and [Android](docs/android-app.md) apps connect to your OpenTodo server and add reminders on the phone, the share sheet, widgets and Face ID or fingerprint unlock. On a computer, [install the web app](docs/install-app.md) from your server.

**Ways to run it:** [PikaPods](https://www.pikapods.com/apps/opentodo) (hosted, no server needed) · [InstaPods](https://app.instapods.com/signup?r=opentodo) (hosted, your own pod) · [Docker](docs/self-hosting/docker.md) · [Umbrel](docs/self-hosting/umbrel.md) (coming soon) · [Unraid](docs/self-hosting/unraid.md) · [Home Assistant](docs/self-hosting/home-assistant-addon.md) · [Cloudron](docs/self-hosting/cloudron.md) · [Kubernetes (Helm)](docs/self-hosting/kubernetes.md) · [Single binary](#single-binary) · [all 22 platforms](docs/self-hosting/README.md#1-install)

## Why OpenTodo

- **Local-first.** Every phone and computer keeps a full copy of your tasks. The app reads and writes that copy, so it is fast and works with no connection; changes sync when one is back. [Install the app](docs/install-app.md)
- **Self-hosted.** One Go binary or one container, one SQLite file, no other service to run. It needs no configuration and idles at about 20 MB of memory ([sizing](docs/self-hosting/README.md#8-sizing)).
- **Open source.** AGPL-3.0, every feature included. No paid tier, no account with us, no telemetry.

## Features

### 1. Capture

Type a task the way you say it: `Call Sarah next Wed 3pm #work p1` sets the date, time, project and priority. Dictate it, send a page from your phone's share menu or the browser extension ([Chrome](https://chromewebstore.google.com/detail/opentodo-capture/aohlkamgjanbbmkobfhhemdbliadlned), [Firefox](https://addons.mozilla.org/firefox/addon/opentodo-capture/)), or forward an email. Anything without a home lands in the Inbox. [Quick add](docs/quick-add.md) · [Voice](docs/quick-add.md#voice) · [Capture](docs/capture.md)

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/quick-add-dark.webp"><img src="docs/images/quick-add-light.webp" width="640" alt="Quick add with a task typed in plain language and chips for its date, project and priority"></picture>

### 2. Plan your day

Today shows what is due and what is still open from earlier. Give tasks an estimate and drag them onto the Day or Week calendar to see whether the day fits. [Today](docs/today-and-upcoming.md) · [Time blocking](docs/time-blocking.md)

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/day-dark.webp"><img src="docs/images/day-light.webp" width="640" alt="The Day calendar with timed tasks as blocks sized by their estimate and the planned total against the day length"></picture>

### 3. Focus

Open one task in Focus and start a Pomodoro, Flowtime or countdown timer. The time is logged to the task. [Focus](docs/focus.md)

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/focus-dark.webp"><img src="docs/images/focus-light.webp" width="640" alt="The Focus screen with one task, a large timer and buttons to pause, complete or take a break"></picture>

### 4. Share

Share a project with your family or your team as viewer, editor or admin. Assign tasks, comment, and see what changed. Everyone can edit offline. [Sharing](docs/sharing.md)

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/share-dialog-dark.webp"><img src="docs/images/share-dialog-light.webp" width="640" alt="The Share dialog for a project with an email field, a role menu and the member list"></picture>

### 5. Notes

Write notes beside your tasks: a quick Stream of thoughts, voice notes, pages you write together, links between notes and a graph of them. Any line becomes a task, and a note can become a whole project. [Notes](docs/notes.md)

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/notes-stream-dark.webp"><img src="docs/images/notes-stream-light.webp" width="640" alt="Notes in the Stream: a box for a new note at the top and today's notes below it, newest first"></picture>

### And more

- **Your data stays yours.** Everything lives in one folder on your server. Export it at any time, import it anywhere, and schedule backups, encrypted if you like, to disk, S3 or WebDAV. [Backups](docs/backups.md) · [Import and export](docs/import-export.md)
- **Bring your tasks.** Import from Todoist, TickTick, Things, Super Productivity, Microsoft To Do, Apple Reminders and more, with a preview and undo. [Import](docs/import.md)
- **Private by design.** No telemetry, no analytics, no third-party scripts. Turn on end-to-end encryption and the server holds only ciphertext. [Privacy](#privacy) · [Encryption](docs/e2ee.md)
- **Habits and goals.** Keep habits with a streak, a reminder and a tiny version for hard days, and see goals move with your habits and projects. [Habits](docs/habits.md) · [Goals](docs/goals.md)
- **Bring your own AI, if you want it.** Talk to an assistant in the app, or connect the one you already use over MCP. Off by default, and every change can be undone. [AI](docs/ai-and-agents.md) · [MCP](docs/mcp.md)
- **Beyond the app.** The [`ot` command line](docs/cli.md), the [Obsidian plugin](docs/obsidian.md), [CalDAV](docs/caldav.md) for calendar apps and a [REST API](docs/api.md).

**[Explore all features →](https://open-todo.app/features/)**

## The OpenTodo ecosystem

Four apps you host yourself. Family needs an OpenTodo server; Read and Wall run on their own.

<a href="https://github.com/OpenTodoApp/OpenTodoFamily"><img src="https://raw.githubusercontent.com/OpenTodoApp/OpenTodoFamily/main/brand/icon-light.svg" width="64" align="left" alt=""></a>

**[OpenTodo Family](https://github.com/OpenTodoApp/OpenTodoFamily)** is a simple app for the people you live with, on a workspace of your own OpenTodo server. Today shows what is yours and what anyone could take, the shopping list sorts itself by aisle, lists can be shared or kept private, and a tablet in the kitchen shows when a chore is done. Everything stays in OpenTodo, so a chore taken there is in that person's Today here.

It is early work: [try the demo](https://demo-family.open-todo.app), where nothing leaves your browser, or [install it](https://github.com/OpenTodoApp/OpenTodoFamily/blob/main/docs/install.md).

**[OpenTodo Read](https://github.com/OpenTodoApp/OpenTodoRead)** is a reader for what you follow: feeds, blogs, newsletters and podcasts, fetched by your own server and read as a list or a newspaper. Five a day can be chosen for you, by what you usually open or by an AI you bring. With OpenTodo, what you put off to read can become a task. Early work too: [try the demo](https://demo-read.open-todo.app) or [install it](https://github.com/OpenTodoApp/OpenTodoRead/blob/main/docs/install.md).

**[OpenTodo Wall](https://github.com/OpenTodoApp/OpenTodoWall)** is a wall for what belongs together: pictures, notes, links, colours and drawings side by side, and walls inside walls. With OpenTodo, a task can hang on a wall and be ticked in either place; with Read, so can the articles and highlights you kept. It is the newest of the four and has no release yet: [try the demo](https://demo-wall.open-todo.app).

## Companion apps

People who use OpenTodo every day build their own apps on its API. These are made and maintained by their authors; we read each one before listing it ([all community apps](https://open-todo.app/get/community/)).

| App | What it is | Runs on |
| --- | --- | --- |
| [Dayline](https://open-todo.app/get/community/dayline/) | A native task app, by Olli0103 | iPhone, Mac, Apple Watch |
| [DoFlow](https://open-todo.app/get/community/doflow/) | A calm to-do list in the style of Microsoft To Do, by Mercu7io | Android, Wear OS, Windows |
| [Odot](https://open-todo.app/get/community/odot/) | An offline-first Android app, by driftywinds | Android |
| [Otterdo](https://open-todo.app/get/community/otterdo/) | Home-screen widgets for tasks, habits and issues, by titandrive | Android |
| [Buddy for OpenTodo](https://open-todo.app/get/community/buddy/) | A keyboard-first desktop companion, by GibaJr | macOS, Windows, Linux |
| [otclip](https://open-todo.app/get/community/otclip/) | OpenTodo in your terminal, by Jesse Collins | Linux, macOS, Windows |
| [OpenTodo for Vicinae and Raycast](https://open-todo.app/get/community/vicinae-raycast/) | Your tasks in the keyboard launcher, by RayBB | macOS, Linux, Windows |
| [techo5-opentodo](https://open-todo.app/get/community/techo5/) | Today's tasks on an Echo Show running TECHO5, by tioan | Echo Show |

Built something for OpenTodo? [Propose it](https://github.com/OpenTodoApp/OpenTodoWebsite/issues/new?title=Community%20project%3A%20&labels=community) or show it on [Discord](https://discord.gg/mmSsuCRduD). From the project itself: the [browser extension](docs/capture.md), the [Obsidian plugin](docs/obsidian.md), [Home Assistant](https://github.com/OpenTodoApp/opentodo-homeassistant), [n8n](https://github.com/OpenTodoApp/n8n-nodes-opentodo) and the [`ot` command line](docs/cli.md).

## Themes

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/theme-catalogue-dark.webp"><img src="docs/images/theme-catalogue-light.webp" width="480" align="right" alt="The Theme row in Settings with a Light and a Dark list of theme cards, each with a strip of its colours and its author"></picture>

OpenTodo ships its own light and dark themes and fourteen from well-known editor palettes, such as Solarized, Gruvbox, Catppuccin, Nord and Dracula. Make your own in **Settings → Appearance** (pick a few colours and the app derives the rest, with a contrast check), or import a VS Code colour theme.

The **[theme gallery](https://open-todo.app/themes/)** has themes made by the community: open one in your OpenTodo in one click. To add yours, open a pull request in [OpenTodoApp/themes](https://github.com/OpenTodoApp/themes). [Themes guide](docs/themes.md)

<br clear="right">

## Install

### Try it in 30 seconds

- **No install:** open the [demo](https://demo.open-todo.app) and press **Try the demo**. You get a private copy with sample data, deleted after two hours without activity and every night.
- **On your machine or server:**

  ```bash
  docker run -d -p 8080:8080 -v opentodo-data:/data ghcr.io/opentodoapp/opentodo:stable
  ```

  Open <http://localhost:8080>. The first visit creates your account. No configuration needed.

### Docker Compose

```bash
git clone https://github.com/OpenTodoApp/OpenTodo.git
cd OpenTodo
docker compose up -d
```

Data is kept in the `opentodo-data` volume. To create the owner account from another machine, enter the one-time setup code the server prints in its log (`docker compose logs opentodo`, [the setup code](docs/self-hosting/docker.md#the-setup-code)). Behind a reverse proxy, set `OPENTODO_BASE_URL=https://todo.example.com`.

The image is published for `linux/amd64` and `linux/arm64`. `:stable` is the latest release, `:1` follows every 1.x release, a minor tag such as `:1.13` gets that line's fixes only, a full version such as `:1.13.3` pins one release, and `:latest` follows the main branch. Upgrades from any release since 0.1.0 work directly, and nothing you rely on breaks within 1.x ([stability](docs/stability.md)). More in [Running with Docker](docs/self-hosting/docker.md).

### Linux packages and Homebrew

Every release has a `.deb` and an `.rpm` that run OpenTodo as a systemd service, and `brew install opentodoapp/tap/opentodo` installs it on a Mac: [Linux packages and Homebrew](docs/self-hosting/linux-packages.md).

### Single binary

Download `opentodo-<os>-<arch>` for Linux, macOS or Windows (amd64 or arm64), or FreeBSD (amd64), from the [latest release](https://github.com/OpenTodoApp/OpenTodo/releases/latest) and run it. It serves on port 8080 and keeps its data in `./data`.

### From source

With Go 1.27+, Node 22+ and GNU make:

```bash
git clone https://github.com/OpenTodoApp/OpenTodo.git
cd OpenTodo
make run
```

`make run` builds the web app and the server into `bin/opentodo` and starts it on port 8080. To work on the code, `(cd web && npm ci) && make dev` runs the API on :8080 and the web app with hot reload on <http://localhost:5173>; [your first contribution](docs/contributing/first-contribution.md) takes it from there.

**Managed hosting:**

[![Run on PikaPods](https://www.pikapods.com/static/run-button.svg)](https://www.pikapods.com/apps/opentodo) [![Deploy on InstaPods](https://instapods.com/deploy-button.svg)](https://app.instapods.com/signup?r=opentodo) [![Make it yours on Werkstatt](https://werkstatt.site/assets/make-it-yours.svg)](https://opentodo.werkstatt.site/?ref=opentodo&utm_source=github&utm_medium=readme)

PikaPods and Werkstatt share part of their revenue with OpenTodo when you host through them, and the InstaPods button is the project's referral link. On Werkstatt you can customize your own instance with AI.

### Configuration

Nothing is required. Every setting is an optional environment variable with a safe default: see the [configuration reference](docs/self-hosting/configuration.md). To add people, keep sign-up closed and send invitation links ([managing users](docs/self-hosting/docker.md#managing-users)).

The [self-hosting handbook](docs/self-hosting/README.md) covers every platform, TLS, backups, upgrades and monitoring. The `ot` command-line client installs with your package manager (`brew install opentodoapp/tap/opentodo-cli`, `scoop install opentodo-cli`, `apt install opentodo-cli` and [more](docs/cli.md#install)); the rest is in [the CLI guide](docs/cli.md).

## Privacy

The app talks only to your own server: no analytics, crash reporters, update pings or third-party fonts. Two things are on by default and can be turned off: [maps](docs/self-hosting/maps.md) for task locations, fetched through your server with no account data, and web push to the service each phone's browser chose. Everything else the server contacts, such as webhooks, backup destinations, single sign-on, email or an AI provider, is something you set up. The audit log never records task content ([what is logged](SECURITY.md#what-is-logged)).

## Documentation

Read the docs with screenshots and search at **[open-todo.app/docs](https://open-todo.app/docs/)**, or in the app under **Help**. The same pages are in [`docs/`](docs/README.md).

- **Start here:** [getting started](docs/getting-started.md) · [all user guides](docs/README.md#using-opentodo)
- **Self-hosting:** [handbook](docs/self-hosting/README.md) · [configuration](docs/self-hosting/configuration.md) · [backups](docs/backups.md)
- **Build on it:** [REST API](docs/api.md) · [OpenAPI description](docs/openapi.json) · [CLI](docs/cli.md) · [AI and agents](docs/ai-and-agents.md) · [stability](docs/stability.md)
- **Project:** [changelog](CHANGELOG.md) · [plan for 2027](PLAN.md) · [security](SECURITY.md) · [contributing](CONTRIBUTING.md)

## Build your own client

Every server describes its API at `/api/v1/openapi.json` (OpenAPI 3.1, generated from the code, stable through 1.x). Point a generator at it and you have a typed client:

```sh
curl -s https://todo.example.com/api/v1/openapi.json -o openapi.json
npx openapi-typescript openapi.json -o opentodo.d.ts
```

The same file is [`docs/openapi.json`](docs/openapi.json) and an asset of every [release](https://github.com/OpenTodoApp/OpenTodo/releases). Sign in with an API token from Settings → Integrations → API tokens; the [API guide](docs/api.md) has the details, and [`ot`](docs/cli.md), the [Obsidian plugin](docs/obsidian.md) and the [n8n nodes](https://github.com/OpenTodoApp/n8n-nodes-opentodo) are clients built on it.

## Architecture

```text
┌───────────────────────── device ─────────────────────────┐      ┌──────────── server ────────────┐
│ React PWA  ──►  IndexedDB (source of truth)              │      │ Go binary + SQLite             │
│                 │ every edit = field ops {ts, device}    │ sync │  ops log (append-only)         │
│                 └► outbox ──────────────────────────────►├─────►│  fields (last-writer-wins)     │
│                 ◄─ ops from other devices ◄──────────────┤◄─────┤  REST, CalDAV, email, import   │
└──────────────────────────────────────────────────────────┘      │  all write through ops         │
                                                                  └────────────────────────────────┘
```

- Every change is a small operation that sets one field of one entity, stamped with a hybrid logical clock and the device id.
- Devices apply changes locally first, then sync. The same per-field rule runs everywhere, so all devices agree no matter the order. Notes merge character by character.
- The REST API, CalDAV, email and imports write through the same log, so a task created with `curl` shows up on your phone right away.
- One Go binary with the web app inside and a single SQLite file. A household runs on a Raspberry Pi 3 or a 512 MB VPS.

More in [architecture](docs/architecture.md), [the sync protocol](docs/sync.md) and the [architecture tour](docs/contributing/architecture-tour.md), which follows one edit from the click to the other device.

## What comes next

**One release a week, every Monday**, no new official apps until at least July 2027, and polls on the big decisions: [the plan for 2027](PLAN.md).

1.x only grows: nothing you rely on is removed or renamed ([stability](docs/stability.md)). OpenTodo grows from what people ask for, so there is no long-term feature roadmap: what is being worked on is on the [board of community requests](https://github.com/orgs/OpenTodoApp/projects/1), and what shipped is in the [changelog](CHANGELOG.md).

## Join the community

**Come and say hello on [Discord](https://discord.gg/mmSsuCRduD).** Ask for help, share how you plan your days, show what you built on OpenTodo and tell us what to make next.

<a href="https://discord.gg/mmSsuCRduD"><img alt="Join the OpenTodo Discord" src="https://img.shields.io/badge/Join%20Discord-5865F2?style=for-the-badge&logo=discord&logoColor=white"></a>

## Contributing

Code: start with [your first contribution](docs/contributing/first-contribution.md) (clone to pull request in about 30 minutes) and the rules in [CONTRIBUTING.md](CONTRIBUTING.md). A change of behaviour starts as an [OpenSpec](docs/contributing/openspec.md) change; `make check` runs what CI runs. Security issues go to the address in [SECURITY.md](SECURITY.md).

Without code:

- **Report bugs** in [issues](https://github.com/OpenTodoApp/OpenTodo/issues), share ideas and vote for them in [Discussions](https://github.com/OpenTodoApp/OpenTodo/discussions/categories/ideas), and leave feedback on [Discord](https://discord.gg/mmSsuCRduD).
- **Review a translation.** The app speaks ten languages, plus Russian, Japanese and Arabic as community translations; tell us where a word feels wrong ([translating](docs/translating.md)).
- **Test it on your devices** and report back in the [call for testers](https://github.com/OpenTodoApp/OpenTodo/issues/9).
- **Answer questions** from other people in Discussions and on Discord.
- **Star and share.** A star helps other people find OpenTodo.

## Support OpenTodo

OpenTodo is free and always will be. If it helps you and you feel like saying thanks:

<p>
  <a href="https://github.com/sponsors/pixari"><img alt="Sponsor on GitHub" src="https://img.shields.io/badge/GitHub%20Sponsors-EA4AAA?style=for-the-badge&logo=githubsponsors&logoColor=white"></a>
  <a href="https://buymeacoffee.com/pixari"><img alt="Buy me a coffee" src="https://img.shields.io/badge/Buy%20me%20a%20coffee-FFDD00?style=for-the-badge&logo=buymeacoffee&logoColor=black"></a>
</p>

- **[GitHub Sponsors](https://github.com/sponsors/pixari)** or **[Buy Me a Coffee](https://buymeacoffee.com/pixari)**: whichever you prefer. Buy Me a Coffee needs no GitHub account.
- **Managed hosting:** [PikaPods](https://www.pikapods.com/apps/opentodo) passes a share to the project when you host through it, and [InstaPods](https://app.instapods.com/signup?r=opentodo) through the project's referral link.

More ways to help are on the [support page](https://open-todo.app/support/).

Thank you to everyone who supports OpenTodo. Supporters who want to be listed appear here.

<!-- names added with consent -->

## Star History

<a href="https://www.star-history.com/?repos=opentodoapp%2Fopentodo&type=date&releases=&legend=bottom-right">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=opentodoapp/opentodo&type=date&theme=dark&legend=bottom-right" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=opentodoapp/opentodo&type=date&legend=bottom-right" />
   <img alt="Star History Chart" src="https://api.star-history.com/chart?repos=opentodoapp/opentodo&type=date&legend=bottom-right" />
 </picture>
</a>

## License

[AGPL-3.0-only](LICENSE). You can run, study, modify and share OpenTodo freely. If you offer a modified version as a network service, you must offer its source under the same license. That is what keeps a self-hosted project from being quietly turned back into a subscription.
