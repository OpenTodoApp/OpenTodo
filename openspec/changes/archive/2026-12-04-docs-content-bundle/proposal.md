# Proposal: docs-content-bundle

## Why

The Docs reach the website as finished HTML pages (`docs/` in the site bundle), each carrying its own header, footer, stylesheet, script and analytics tag, written in `web/scripts/docs/site.mjs`. The website redesigned its navigation (website change `site-hubs`: Features, Learn, Get OpenTodo, Blog, Docs) and now shows the Docs with an older header and footer, links that redirect, and an analytics tag without the website's settings. The website cannot fix this without stripping markup it does not own. The website's change `docs-in-site-layout` asks the app for the Docs as content, so the website draws them inside its own layout.

## What Changes

- The site bundle gains `docs-content/`: `nav.json` (the six entry points, their groups with an audience, their pages and the nesting of the docs index) and `pages/<slug>.json` per page (title, summary, audience, entry point, group, the rendered body without chrome, headings, edit link and the date of its last change).
- The bundle README lists the folder. `docs/` stays as it is, so a website pinned to an older layout keeps working (bundle rule "Stable bundle layout").

Nothing here is **BREAKING**: no environment variable, no API route, no op log change, no change in the app.

## Out of scope

- Removing `docs/` from the bundle: it stays at least one release after the website reads `docs-content/`, under the stability rule.
- Changing the Docs' Markdown, their URLs, the in-app help or the docs check.
- How the website draws the pages: that is the website's change `docs-in-site-layout`.

Advances ROADMAP "Website" (one navigation for open-todo.app).

## Capabilities

### Modified Capabilities

- `site-bundle`: a new requirement, "Docs content in the bundle".

## Impact

`scripts/site-bundle.mjs` and its test, `web/scripts/docs/build.mjs` (returns what it already computes: entries and rendered pages). Bundle size grows by the page bodies as JSON, about the size of `docs/` without chrome (a few MB uncompressed). No dependency, no effect on the image or the app.
