# Design: docs-content-bundle

## Context

`buildAll` in `web/scripts/docs/build.mjs` loads every page, renders its body (`renderPage(..., 'site')`: `html`, `headings`, `sections`, `links`) and arranges pages into the six entry points (`entryTree`). `site.mjs` then wraps each body in the website's chrome. The website now wants the body without the chrome.

## Decisions

### D1. Layout

```
docs-content/
  nav.json           { schema: 1, release, index: { title, summary }, entries: [
                         { key, title, line, href, featured: [slug],
                           groups: [{ title, audience: "users" | "contributors",
                                      items: [{ slug, title, summary, children: [{ slug, title, summary }] }] }] }] }
  pages/<slug>.json  { schema: 1, slug, href, title, summary, audience: "user" | "admin" | "developer",
                       entry, group, html, headings: [{ id, text, depth }], edit, updated }
```

- `slug` is the page's path under `/docs/` without slashes at the ends (`self-hosting/docker`), so `pages/self-hosting/docker.json`.
- `html` is the `site` rendering `site.mjs` already wraps: it starts with the page's `<h1>`, and its links are absolute (`/docs/...`). Images keep pointing at `/docs/images/...`, which `docs/` still holds.
- A group's `audience` is `contributors` for Internals and Contributing and `users` for every other group (website `docs-in-site-layout` D1). A page's own `audience` front matter is passed through unchanged.
- `updated` is the date (`YYYY-MM-DD`) of the last commit that touched the page's Markdown, from one `git log` over `docs/`; `null` when git has no history (a tarball build). The bundle job checks out the full history already.

### D2. One source

`buildAll` returns the `entries` and `rendered` maps it computes; the bundle writes `docs-content/` from them in the same run, so `docs/` and `docs-content/` cannot disagree. No page is rendered twice.

### D3. Schema

Both files carry `schema: 1`. Fields are only added (bundle rule). The website fails its build on a page listed in `nav.json` without a file, or on a file `nav.json` does not list; the bundle test checks the same here.

## Risks / Trade-offs

- [Bundle size] → JSON bodies roughly double the docs' share of the archive (compressed, about +1 MB). Acceptable for one release of overlap; `docs/` leaves later.
- [Image and data size] → none: the bundle is a release asset, not part of the image.
