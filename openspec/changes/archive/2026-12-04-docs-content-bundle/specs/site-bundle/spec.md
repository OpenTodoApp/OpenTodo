## ADDED Requirements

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
