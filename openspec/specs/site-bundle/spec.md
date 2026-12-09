# site-bundle Specification

## Purpose
Defines the versioned artefact each release publishes for the public website (docs site, screenshots, design tokens, icons, changelog and a feature manifest), so the website lives in its own repository and always describes a released version.

## Requirements

### Requirement: Site bundle on every release
Every release SHALL attach one archive named `opentodo-site-bundle-<version>.tar.gz` to its release page, built by CI from the tagged commit. The archive SHALL contain the generated documentation website, the product screenshots in light and dark, the colour tokens as a standalone stylesheet, the icon set, the changelog as structured data and a feature manifest, all describing that version.

#### Scenario: Release tag
- **WHEN** the tag `v0.4.0` is pushed
- **THEN** the release `v0.4.0` lists `opentodo-site-bundle-v0.4.0.tar.gz`, and its docs pages state version 0.4.0

#### Scenario: Build failure
- **WHEN** generating the docs site fails during the release job
- **THEN** the release is not published, and the job names the failing step

### Requirement: Feature manifest
The bundle SHALL include a manifest with the version, the release date, the import formats the version supports, and a list of named facts the website shows conditionally. Fields SHALL only be added, never renamed or removed, and the manifest SHALL carry a schema version. Among the facts, `method` SHALL list the Open Loops features the version ships, as stable ids: `vocabulary`, `modes`, `loop-home`, `next`, `waiting`, `project-walk`, `daily-check`, `monthly-look`.

#### Scenario: Website reads released importers
- **WHEN** the website builds against a bundle whose manifest lists `todoist-csv` but not `linear-csv`
- **THEN** it can show "Switch from Todoist" and withhold "Switch from Linear" from the manifest alone

#### Scenario: Older website, newer manifest
- **WHEN** a manifest gains a new field
- **THEN** a website built against the previous schema version still reads every field it knew

#### Scenario: Website gates the method page
- **WHEN** the website builds against a bundle whose `method` fact lacks `monthly-look`
- **THEN** it can describe the Daily check and the weekly review and withhold the Monthly look from the manifest alone

### Requirement: Preview bundle for unreleased changes
Every successful CI run on the main branch SHALL produce the same bundle, versioned with the commit, as a downloadable workflow artefact that is not attached to any release.

#### Scenario: Website preview of upcoming docs
- **WHEN** a docs page is changed on main
- **THEN** the run's artefacts include a bundle whose docs site contains the change, while the latest release's bundle does not

### Requirement: Stable bundle layout
The paths inside the bundle SHALL be documented and SHALL change only in a release that states it in the changelog. A path removed or renamed SHALL be kept for at least one more release.

#### Scenario: Renamed screenshot folder
- **WHEN** a release renames the screenshots folder inside the bundle
- **THEN** that release's bundle contains both the old and the new folder, and its changelog names the change

### Requirement: Server facts in the manifest
The manifest's facts SHALL include the image platforms (`architectures`), the HTTP `port`, the data folder (`dataDir`), the `database`, the `license`, and the export format name and version (`exportFormat`, `exportFormatVersion`). Each SHALL be read from the repository's own source when the bundle is built (the release workflow, the Dockerfile, the export route, LICENSE), never typed into the bundle script; a source that cannot be read SHALL fail the bundle build naming it.

#### Scenario: Facts of a release
- **WHEN** the bundle of a release is built
- **THEN** its manifest lists `architectures: ["linux/amd64", "linux/arm64"]`, `port: 8080`, `dataDir: "/data"`, `database: "SQLite"`, `license: "AGPL-3.0"`, `exportFormat: "opentodo-export"` and `exportFormatVersion: 1`

#### Scenario: A source changes
- **WHEN** the Dockerfile exposes another port
- **THEN** the next bundle's `port` fact is that port, with no other edit

#### Scenario: Source missing
- **WHEN** the export route no longer states its format version
- **THEN** the bundle build fails and names the export route

### Requirement: Website icons in the sprite
The bundle's icon sprite and `names.json` SHALL include, besides the app's icons, the website-only icons listed in the repository, each once, under the same `icon-<name>` ids and licence. The app's own code SHALL NOT include the website-only icons.

#### Scenario: Website icon available
- **WHEN** the website draws the `server` icon on its self-host page
- **THEN** the pinned bundle's sprite has `icon-server` and `names.json` lists it

#### Scenario: Listed twice
- **WHEN** an icon is both an app icon and in the website list
- **THEN** the bundle test fails asking to drop it from the website list

### Requirement: Method vocabulary in the bundle
The bundle SHALL include `method.json`, which holds the Open Loops vocabulary of that version: each move, principle, Place, Rhythm and Horizon with its id, its name and its one-sentence description in every shipped language, and the screen and keyboard shortcut that serve each move. It SHALL be generated from the app's own definitions at build time, so it can never differ from the app of that version. Its fields SHALL only be added, and it SHALL carry a schema version.

#### Scenario: Same words on the website
- **WHEN** the website renders its method page in Italian from a bundle
- **THEN** every move name equals the name the app of that version shows in Italian

#### Scenario: A renamed term
- **WHEN** a release changes the English description of the move `place`
- **THEN** the next bundle's `method.json` carries the new description under the same id

### Requirement: Template library in the bundle
The bundle SHALL include the release's template library under `templates/`: an `index.json` listing every template's slug, category, icon and title and summary in every language it is translated into, and one `<slug>.json` per template with its full metadata, its text in English and in each translation, and its structure (labels, projects, sections, tasks and subtasks) with due dates as relative offsets. Both SHALL be generated from the repository's `templates/` folder when the bundle is built, so they never differ from the library the app of that version ships, SHALL carry a schema version and SHALL only gain fields. The manifest's facts SHALL include `templates`, the list of slugs in the library.

#### Scenario: Website builds a template page
- **WHEN** the website builds against a bundle whose `templates/index.json` lists `trip-planning`
- **THEN** it can render the "Trip planning" page and produce its downloadable template file from `templates/trip-planning.json` alone

#### Scenario: Template removed from the library
- **WHEN** a release removes a template from `templates/`
- **THEN** that release's bundle no longer lists it in `index.json` or in the `templates` fact, and its changelog names the removal

#### Scenario: Invalid library
- **WHEN** a template in `templates/` fails validation while the bundle is built
- **THEN** the bundle build fails and names the template

### Requirement: Brand assets in the bundle
The bundle SHALL include a `brand/` folder with the mark's source SVG, the mono and colour variants, the wordmark as SVG and the 512 px raster icon of that version, copied from the app's one brand source at build time, so the website and the documentation draw the same mark as the app. The folder SHALL also hold `kit/`: every file of the repository's brand kit (its README, SVGs and PNGs) byte for byte, so the website can offer the logo files of that version for download. The folder is an addition to the bundle layout and SHALL be listed in the bundle's documented paths; its files SHALL carry the project's licence note.

#### Scenario: Website draws the mark
- **WHEN** the website builds against the pinned bundle
- **THEN** it reads `brand/mark-mono.svg` for its header and `brand/icon-512.png` for its social cards, and the files are byte-identical to the app's generated assets of that version

#### Scenario: Stale copy fails the build
- **WHEN** the brand source changes and the bundle script is run
- **THEN** the bundle test compares `brand/` against the app's generated files and fails naming the file when one differs

#### Scenario: Press kit downloads
- **WHEN** the website builds against a bundle of a version that has the brand kit
- **THEN** `brand/kit/` holds the same files as the repository's `brand/` folder of that version, byte for byte, and no other file

### Requirement: Theme kit in the bundle
The bundle SHALL include a `theme-kit/` folder holding the theme format's JSON Schema, the shared example theme documents and theme links with what the app accepts and refuses for each, the theme template of OpenTodo Light and Dark, and one ES module that runs in current browsers and in Node 22 without any other file or dependency. The module SHALL offer what the app itself uses for themes: reading a theme document with comments, validating and migrating it with the same error codes as the app, deriving every token from it, listing its contrast failures, and encoding and decoding theme links. Given the same input, it SHALL give the same results as the app of that version, because it is built from the same source. It SHALL make no request, read no clock and hold no message text, only codes. The kit SHALL be listed in the bundle's README with its exports and the stability rule that applies to every bundle path.

#### Scenario: The library's check
- **WHEN** the themes repository's CI imports the kit of the pinned release in Node 22 and checks a theme document with a canvas of `blue`
- **THEN** it reports the same error code and path that the app shows for the same file

#### Scenario: Same colours as the app
- **WHEN** the website derives a theme with the kit and the app derives the same theme
- **THEN** every token has the same value

#### Scenario: Shared examples
- **WHEN** a contributor makes the app accept a shared example that the kit refuses
- **THEN** the bundle test fails naming the example

### Requirement: Docs content in the bundle
The bundle SHALL include `docs-content/`, the documentation as content without any page chrome: `nav.json`, holding the release, the docs index's title and summary, and the entry points in navigation order, each with its key, title, line, address, featured pages and groups, every group with an audience (`contributors` for Internals and Contributing, `users` otherwise) and its pages with their deeper pages nested; and one `pages/<slug>.json` per page with its slug, address, title, summary, audience, entry point, group, rendered body, headings, edit link and the date of its last change. Both SHALL be written from the same build as `docs/` in the same run, SHALL carry a schema version and SHALL only gain fields. `docs/` SHALL stay in the bundle alongside it.

#### Scenario: Website draws a Docs page in its own layout
- **WHEN** the website builds against a bundle with `docs-content/`
- **THEN** it can render `/docs/self-hosting/docker/` from `pages/self-hosting/docker.json` and its sidebar from `nav.json` alone, and the page body holds no header, footer, stylesheet or script

#### Scenario: Every page listed once
- **WHEN** the bundle is built
- **THEN** every page in `nav.json` has a file under `pages/`, every file under `pages/` is listed in `nav.json` once, and their count equals the manifest's `docsPages`

#### Scenario: Contributor pages are marked
- **WHEN** a page's group is Internals or Contributing
- **THEN** its group in `nav.json` has the audience `contributors`

#### Scenario: Older website
- **WHEN** a website that only knows `docs/` builds against this bundle
- **THEN** it serves `docs/` as before
