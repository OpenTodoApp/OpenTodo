// Builds the site bundle (OpenSpec change site-bundle): everything the public
// website needs from this repository, as one versioned archive. Layout v1 (D1):
//
//   opentodo-site-bundle-<version>/
//     manifest.json      schema 1: version, date, commit, importFormats, facts, screenshots
//     docs/              the generated docs website
//     shots/             product screenshots (WebP), from docs/screenshots/site
//     tokens/tokens.css  the --ot-* colour tokens, light and dark, no Tailwind
//     icons/icons.svg    SVG sprite of the bundled Lucide icons and the website-only ones
//                        (web/src/ui/icons/site-icons.json), plus names.json and the licence
//     brand/             the brand mark: source, mono, colour, wordmark, icon-512.png (sidebar-v2), kit/ (bundle-brand-kit)
//     changelog.json     CHANGELOG.md as data
//     method.json        the Open Loops vocabulary in every shipped language (open-loops-method D1)
//     api/openapi.json   the OpenAPI description of the REST API (openapi-description)
//     templates/         the template library: index.json and <slug>.json (template-library)
//     docs-content/      the docs as content without chrome: nav.json and pages/<slug>.json (docs-content-bundle D1)
//     theme-kit/         the theme kit: theme-kit.mjs, the schema and the shared examples (theme-library D8)
//     README.md          this layout and the stability rule
//
//   node scripts/site-bundle.mjs [--version V] [--out DIR] [--bin PATH] [--no-archive]
//
// --version  defaults to the git description (a tag on a release commit)
// --out      the bundle directory's parent (default dist); the archive is written next to it
// --bin      an opentodo binary to ask for its import formats; without it `go run` is used
//
// Optional facts from the environment: SITE_FACT_DOCKER_IMAGE_MB (the docker job's
// image size). No new dependency: Node's standard library and the system `tar`.
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compileLibrary } from './templates-build.mjs'
import { compileRoutines } from './routine-templates.mjs'
import { buildThemeKit, THEME_KIT_EXPORTS } from './theme-kit.mjs'
import { NOTICE, OUTPUTS as BRAND_OUTPUTS, SOURCE as BRAND_SOURCE, symbolSvg } from './brand-icons.mjs'

const here = fileURLToPath(import.meta.url)
export const repoRoot = resolve(dirname(here), '..')

/** Bundle layout version: defined beside the tokens, which name it (scripts/tokens.mjs). */
export { LAYOUT } from './tokens.mjs'
import { LAYOUT } from './tokens.mjs'
/** Manifest schema; fields are only ever added (spec "Feature manifest"). */
export const MANIFEST_SCHEMA = 1

/**
 * The screenshots the website may use. The docs check fails when one is missing
 * from docs/screenshots/site (site-bundle 2.3), so a release never ships without them.
 */
export const SCREENSHOTS = [
  'assistant', 'board', 'comments', 'dashboard', 'feed', 'filter', 'help', 'history', 'mobile-dark',
  'mobile-detail', 'notifications', 'project', 'quick-add', 'reminders', 'settings-ai', 'settings-backups',
  'settings-caldav', 'settings-email', 'settings-encryption', 'settings-keyboard', 'settings-security',
  'settings-sso', 'settings-users', 'settings-voice', 'settings-webhooks', 'share', 'shortcuts', 'today',
  'today-dark', 'trash', 'upcoming', 'week',
]
export const SHOTS_DIR = 'docs/screenshots/site'

/** The Open Loops features this version ships, as the manifest's `method` fact (stable ids, only added). */
export const METHOD_FEATURES = ['vocabulary', 'modes', 'loop-home', 'next', 'waiting', 'project-walk', 'daily-check', 'monthly-look']
/** method.json schema; fields are only ever added. */
export const METHOD_SCHEMA = 1
/** templates/index.json and templates/<slug>.json schema (template-library); fields are only ever added. */
export const TEMPLATES_SCHEMA = 1

/**
 * The template library of this version (template-library "Library templates reach the
 * website"): checked and compiled from templates/ exactly as the app's copy is, so the two
 * never differ. An invalid template fails the bundle and names itself.
 */
export function templateLibraryFiles(root = repoRoot, opts = {}) {
  const { library, problems } = compileLibrary(root, opts)
  if (!library) throw new Error(`template library: ${problems.join('; ')}`)
  const index = {
    schema: TEMPLATES_SCHEMA,
    templates: library.templates.map((tpl) => ({ slug: tpl.slug, category: tpl.category, icon: tpl.icon, languages: tpl.languages, title: tpl.text.title, summary: tpl.text.summary })),
  }
  const files = library.templates.map((tpl) => [`${tpl.slug}.json`, { schema: TEMPLATES_SCHEMA, ...tpl }])
  return { index, files, slugs: library.templates.map((tpl) => tpl.slug) }
}

/**
 * The routine starters of this version (routines-starters D6): templates/routines.json, every
 * starter with its metadata, text, translations, choices, trigger, condition and steps, as the
 * app ships them (no tests). An invalid starter fails the bundle and names itself.
 */
export function routineTemplateFile(root = repoRoot, opts = {}) {
  const { app, problems } = compileRoutines(root, opts)
  if (!app) throw new Error(`routine templates: ${problems.join('; ')}`)
  return { file: { schema: TEMPLATES_SCHEMA, starters: app.starters }, slugs: app.starters.map((s) => s.slug) }
}

/** The shipped interface languages, read from web/src/locales/index.ts (English first). */
function shippedLanguages(root) {
  const text = readFileSync(join(root, 'web/src/locales/index.ts'), 'utf8')
  return ['en', ...[...text.matchAll(/\{ code: '([a-z]{2,3}(?:-[A-Za-z]+)?)'/g)].map((m) => m[1]).filter((c) => c !== 'en')]
}

/**
 * method.json (site-bundle "Method vocabulary in the bundle"): the vocabulary of
 * web/src/lib/method/vocabulary.json with every name and description in each shipped
 * language, read from the same catalogs the app uses (names carry the `method`
 * context there), so the website shows exactly the app's words.
 */
export function methodVocabulary(root = repoRoot) {
  const v = JSON.parse(readFileSync(join(root, 'web/src/lib/method/vocabulary.json'), 'utf8'))
  const langs = shippedLanguages(root)
  const catalogs = Object.fromEntries(langs.filter((l) => l !== 'en').map((l) => [l, JSON.parse(readFileSync(join(root, `web/src/locales/${l}.json`), 'utf8'))]))
  const translate = (id, context) => Object.fromEntries(langs.map((l) => [l, l === 'en' ? id : (context && catalogs[l][`${id}|${context}`]) || catalogs[l][id] || id]))
  const term = (x) => ({ id: x.id, name: translate(x.name, 'method'), description: translate(x.description), ...(x.route ? { route: x.route } : {}), ...(x.keys ? { keys: x.keys } : {}) })
  return {
    schema: METHOD_SCHEMA,
    name: v.name,
    languages: langs,
    tagline: translate(v.tagline),
    ...Object.fromEntries(['moves', 'principles', 'places', 'rhythms', 'horizons'].map((g) => [g, v[g].map(term)])),
  }
}

// ---- docs content (docs-content-bundle) ----

/** docs-content/ schema; fields are only ever added. */
export const DOCS_CONTENT_SCHEMA = 1
/** Docs groups written for people who work on OpenTodo itself (website docs-in-site-layout D1). */
export const CONTRIBUTOR_GROUPS = ['Internals', 'Contributing']

/** The date of the last commit that touched each docs/ file, by repository path; empty without history. */
export function docsDates(root = repoRoot) {
  const dates = new Map()
  let out = ''
  try { out = execFileSync('git', ['log', '--format=@%cs', '--name-only', '--', 'docs'], { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20 }) } catch { return dates }
  let date = null
  for (const line of out.split('\n')) {
    if (line.startsWith('@')) date = line.slice(1)
    else if (line && date && !dates.has(line)) dates.set(line, date)
  }
  return dates
}

/**
 * docs-content/ (docs-content-bundle D1): nav.json and one file per page, from the same
 * build as docs/ (buildAll's entries and rendered bodies), so the two never disagree.
 * `lib` is web/scripts/docs/lib.mjs (imported by the caller, as buildAll is, so this module
 * loads without the web app's dependencies). Returns Map of path inside docs-content/ -> JSON value.
 */
export function docsContent({ entries, rendered, index, version, dates = new Map() }, lib) {
  const { REPO_URL, pageUrl, entryUrl, entryOf, groupOf } = lib
  const files = new Map()
  const row = (p) => ({ slug: p.slug, title: p.fm.title, summary: p.fm.summary })
  const nav = {
    schema: DOCS_CONTENT_SCHEMA,
    release: version.release,
    index: { title: index?.fm.title ?? 'Documentation', summary: index?.fm.summary ?? '' },
    entries: entries.map(({ entry, items }) => ({
      key: entry.key,
      title: entry.title,
      line: entry.line,
      href: entryUrl(entry.key),
      featured: entry.featured.filter((s) => items.some((it) => it.page.slug === s || it.children.some((c) => c.slug === s))),
      groups: [...new Set(items.map((it) => it.group))].map((g) => ({
        title: g,
        audience: CONTRIBUTOR_GROUPS.includes(g) ? 'contributors' : 'users',
        items: items.filter((it) => it.group === g).map((it) => ({ ...row(it.page), children: it.children.map(row) })),
      })),
    })),
  }
  files.set('nav.json', nav)
  for (const { items } of entries) for (const it of items) for (const p of [it.page, ...it.children]) {
    const r = rendered.get(p.rel).site
    files.set(`pages/${p.slug}.json`, {
      schema: DOCS_CONTENT_SCHEMA,
      slug: p.slug,
      href: pageUrl(p.slug),
      title: p.fm.title,
      summary: p.fm.summary,
      audience: p.fm.audience,
      entry: entryOf(p),
      group: it.group && it.page === p ? it.group : groupOf(p.fm),
      html: r.html,
      headings: r.headings.map((h) => ({ id: h.id, text: h.text, depth: h.depth })),
      edit: `${REPO_URL}/edit/main/docs/${p.rel}`,
      updated: dates.get(`docs/${p.rel}`) ?? null,
    })
  }
  return files
}

// ---- tokens (D4) ----

// tokensCss lives in scripts/tokens.mjs, shared with the docs build without an import cycle.
export { tokensCss } from './tokens.mjs'
import { tokensCss } from './tokens.mjs'

// ---- brand (sidebar-v2 D3) ----

/**
 * The brand/ folder: the source, the mono and colour marks, the wordmark and the
 * 512 px icon, from the app's one brand source and its generated raster, so the
 * website draws the same mark as this version of the app.
 */
export function brandFiles(root = repoRoot) {
  const source = readFileSync(join(root, BRAND_SOURCE), 'utf8')
  const wordmark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 24">${NOTICE}<text x="0" y="18" font-family="Inter, ui-sans-serif, system-ui, sans-serif" font-size="18" font-weight="600" fill="currentColor">OpenTodo</text></svg>\n`
  return new Map([
    ['mark.svg', Buffer.from(source)],
    ['mark-mono.svg', Buffer.from(symbolSvg(source, 'mono'))],
    ['mark-colour.svg', Buffer.from(symbolSvg(source, 'colour'))],
    ['wordmark.svg', Buffer.from(wordmark)],
    ['icon-512.png', readFileSync(join(root, 'web/public/pwa-512.png'))],
    // The brand kit (bundle-brand-kit): the repository's brand/ folder as kit/, byte for byte,
    // listed from the brand script's outputs so nothing but generated files travels.
    ...BRAND_OUTPUTS.filter((o) => o.path.startsWith('brand/')).map((o) => [`kit/${o.path.slice('brand/'.length)}`, readFileSync(join(root, o.path))]),
  ])
}

// ---- icons (D4) ----

/** An SVG sprite: one <symbol id="icon-NAME"> per bundled Lucide icon. */
export function iconSprite(lucideTs, siteIcons = {}) {
  const json = /export const ICONS = (\{[\s\S]*?\n\})/.exec(lucideTs)?.[1]
  if (!json) throw new Error('ICONS not found in lucide.ts')
  // The app's icons plus the website-only ones (site-bundle-server-facts D2); an
  // app icon wins if both name the same icon.
  const icons = { ...siteIcons, ...JSON.parse(json.replace(/,\s*\}$/, '}')) }
  const symbols = Object.keys(icons).sort().map((name) =>
    `  <symbol id="icon-${name}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</symbol>`)
  return `<svg xmlns="http://www.w3.org/2000/svg">\n<!-- Lucide icons (ISC licence, see LICENSE-lucide.txt). Use: <svg><use href="icons.svg#icon-inbox"/></svg> -->\n${symbols.join('\n')}\n</svg>\n`
}

// ---- changelog ----

/**
 * The OpenAPI description of this version (openapi-description): docs/openapi.json,
 * generated from the server's code, with the version in info.version.
 */
export function openAPIFor(version, root = repoRoot) {
  const raw = readFileSync(join(root, 'docs/openapi.json'), 'utf8')
  return raw.replace('"version": "0.0.0-dev"', `"version": ${JSON.stringify(version.replace(/^v/, ''))}`)
}

/** CHANGELOG.md as [{version, date, intro, sections: {Added: [markdown, ...]}}], newest first. */
export function parseChangelog(md) {
  const out = []
  const releases = md.split(/^## /m).slice(1)
  for (const chunk of releases) {
    const [head, ...rest] = chunk.split('\n')
    const m = /^\[([^\]]+)\](?:\s*-\s*(\d{4}-\d{2}-\d{2}))?/.exec(head)
    if (!m) continue
    const body = rest.join('\n')
    const parts = body.split(/^### /m)
    const entry = { version: m[1], date: m[2] ?? null, intro: parts[0].trim(), sections: {} }
    for (const part of parts.slice(1)) {
      const [title, ...lines] = part.split('\n')
      const items = []
      for (const line of lines) {
        if (/^[-*] /.test(line)) items.push(line.slice(2).trim())
        else if (/^\s+\S/.test(line) && items.length) items[items.length - 1] += '\n' + line.trim()
      }
      entry.sections[title.trim()] = items
    }
    out.push(entry)
  }
  return out
}

// ---- manifest (D5) ----

function git(...args) {
  try { return execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8' }).trim() } catch { return '' }
}

export function importFormats(bin) {
  const out = bin
    ? execFileSync(bin, ['--print-formats'], { encoding: 'utf8' })
    : execFileSync('go', ['run', './cmd/opentodo', '--print-formats'], { cwd: repoRoot, encoding: 'utf8' })
  const formats = JSON.parse(out)
  if (!Array.isArray(formats) || !formats.every((f) => typeof f === 'string')) throw new Error('--print-formats did not print a list of names')
  return formats
}

const mb = (bytes) => Math.round((bytes / (1 << 20)) * 10) / 10

/** Reads one fact from a file of the repository; a pattern that no longer matches fails the build naming the file. */
function factFrom(root, rel, re, pick = (m) => m[1]) {
  const m = readFileSync(join(root, rel), 'utf8').match(re)
  if (!m) throw new Error(`site bundle fact: ${rel} no longer matches ${re}`)
  return pick(m)
}

/** Server facts the website shows, each from its one source (site-bundle-server-facts D1). */
export function serverFacts(root = repoRoot) {
  return {
    architectures: factFrom(root, '.github/workflows/ci.yml', /^\s*platforms:\s*(\S+)\s*$/m, (m) => m[1].split(',')),
    port: Number(factFrom(root, 'Dockerfile', /^EXPOSE\s+(\d+)/m)),
    dataDir: factFrom(root, 'Dockerfile', /^VOLUME\s+\["([^"]+)"\]/m),
    database: factFrom(root, 'go.mod', /^\s*(?:require\s+)?(modernc\.org\/sqlite|github\.com\/mattn\/go-sqlite3)\s/m, () => 'SQLite'),
    license: factFrom(root, 'LICENSE', /GNU AFFERO GENERAL PUBLIC LICENSE\s+Version 3/, () => 'AGPL-3.0'),
    exportFormat: factFrom(root, 'internal/httpapi/export.go', /"format": "(opentodo-export)", "version": \d+/),
    exportFormatVersion: Number(factFrom(root, 'internal/httpapi/export.go', /"format": "opentodo-export", "version": (\d+)/)),
  }
}

export function buildManifest({ version, date, commit, formats, binBytes, dockerMB, docsPages, templates = templateLibraryFiles().slugs, routineTemplates = routineTemplateFile().slugs }) {
  const vocab = readdirSync(join(repoRoot, 'web/src/lib/nlp/vocab')).filter((n) => /^[a-z]{2}\.ts$/.test(n)).map((n) => n.slice(0, 2)).sort()
  const specs = readdirSync(join(repoRoot, 'openspec/specs')).filter((n) => statSync(join(repoRoot, 'openspec/specs', n)).isDirectory())
  const facts = {
    quickAddLanguages: vocab,
    specCount: specs.length,
    docsPages,
    importFormatCount: formats.length,
    method: METHOD_FEATURES,
    templates,
    routineTemplates,
    ...serverFacts(),
  }
  if (binBytes) facts.binaryMB = mb(binBytes)
  if (dockerMB) facts.dockerImageMB = Number(dockerMB)
  return {
    schema: MANIFEST_SCHEMA,
    layout: LAYOUT,
    version,
    date,
    commit,
    importFormats: formats,
    screenshots: SCREENSHOTS.map((n) => `shots/${n}.webp`),
    facts,
  }
}

/** A minimal structural check of a manifest; the node test uses it. */
export function validateManifest(m) {
  const problems = []
  const want = { schema: 'number', layout: 'number', version: 'string', date: 'string', commit: 'string', importFormats: 'object', screenshots: 'object', facts: 'object' }
  for (const [k, t] of Object.entries(want)) if (typeof m[k] !== t || m[k] === null) problems.push(`${k}: expected ${t}`)
  if (m.schema !== MANIFEST_SCHEMA) problems.push(`schema: expected ${MANIFEST_SCHEMA}`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(m.date ?? '')) problems.push('date: expected YYYY-MM-DD')
  if (!Array.isArray(m.importFormats) || !m.importFormats.every((f) => typeof f === 'string')) problems.push('importFormats: expected a list of names')
  for (const [k, v] of Object.entries(m.facts ?? {})) if (!['number', 'string', 'boolean'].includes(typeof v) && !Array.isArray(v)) problems.push(`facts.${k}: unsupported type`)
  return problems
}

/** Screenshots named by the bundle that are missing from docs/screenshots/site. */
export function missingScreenshots(root = repoRoot) {
  return SCREENSHOTS.filter((n) => !existsSync(join(root, SHOTS_DIR, `${n}.webp`))).map((n) => `${SHOTS_DIR}/${n}.webp`)
}

const README = (version) => `# OpenTodo site bundle ${version}

Everything the OpenTodo website needs from a release, built by CI from the
tagged commit. Layout version ${LAYOUT}.

| Path | What it is |
|---|---|
| \`manifest.json\` | schema ${MANIFEST_SCHEMA}: \`version\`, \`date\`, \`commit\`, \`importFormats\` (formats this version imports), \`screenshots\`, \`facts\` (named values the website may show: \`quickAddLanguages\`, \`specCount\`, \`docsPages\`, \`importFormatCount\`, \`method\` (the Open Loops features this version ships: ${METHOD_FEATURES.join(', ')}), \`templates\` (the slugs of the template library), \`routineTemplates\` (the slugs of the routine starters), the server facts \`architectures\`, \`port\`, \`dataDir\`, \`database\`, \`license\`, \`exportFormat\` and \`exportFormatVersion\`, and \`binaryMB\` / \`dockerImageMB\` when measured) |
| \`docs/\` | the documentation website, served under \`/docs/\` |
| \`docs-content/\` | schema ${DOCS_CONTENT_SCHEMA}: the documentation as content, for a website that draws its own layout: \`nav.json\` (\`{schema, release, index: {title, summary}, entries: [{key, title, line, href, featured, groups: [{title, audience: "users" \\| "contributors", items: [{slug, title, summary, children}]}]}]}\`) and \`pages/<slug>.json\` (\`{schema, slug, href, title, summary, audience, entry, group, html, headings: [{id, text, depth}], edit, updated}\`); \`html\` is the page body without header, footer, stylesheet or script, its links absolute under \`/docs/\`, its images in \`docs/images/\` |
| \`shots/\` | product screenshots, WebP; \`-dark\` names are the dark theme |
| \`tokens/tokens.css\` | the \`--ot-*\` colour tokens for light and dark, standalone CSS |
| \`icons/icons.svg\` | SVG sprite of the icon set (\`<use href="icons.svg#icon-inbox"/>\`), with \`names.json\` and \`LICENSE-lucide.txt\` (ISC) |
| \`brand/\` | the brand mark: \`mark.svg\` (the source, two symbols), \`mark-mono.svg\` (the tray in \`currentColor\`, the tick in the accent), \`mark-colour.svg\` (the app icon), \`wordmark.svg\`, \`icon-512.png\`, and \`kit/\` (the repository's brand kit: \`README.md\`, \`svg/\`, \`png/\`, the logo files for download), byte-identical to the app's assets of this version; AGPL-3.0 like the rest of OpenTodo |
| \`changelog.json\` | \`[{version, date, intro, sections: {Added: [markdown, ...]}}]\`, newest first |
| \`templates/\` | schema ${TEMPLATES_SCHEMA}: \`index.json\` (\`{schema, templates: [{slug, category, icon, languages, title, summary}]}\`) and one \`<slug>.json\` per template (metadata, \`text\`, \`labels\`, \`projects\` with relative \`due\` offsets such as \`+2d\`, \`counts\`), and \`routines.json\` (\`{schema, starters: [...]}\`: the routine starters with \`slug\`, \`category\`, \`icon\`, \`text\`, \`ask\` (the choices), \`trigger\`, \`condition\`, \`steps\` and \`texts\` (the steps' translated texts by path)); every text is \`{en, <lang>: ...}\`, English where a language is missing; compiled from the repository's \`templates/\` folder |
| \`api/openapi.json\` | the OpenAPI 3.1 description of the REST API of this version, generated from the server's code (\`info.version\` is the version) |
| \`theme-kit/\` | the app's theme code for tools that work with themes: \`theme-kit.mjs\` (one ES module, no dependency, browsers and Node 22; exports ${THEME_KIT_EXPORTS.map((e) => `\`${e}\``).join(', ')}), \`opentodo-theme.schema.json\`, \`examples/themes/\` (the shared theme examples with \`expected.json\`, the codes the app and the server give) and \`examples/links.json\` (the shared theme link vectors); built from the app's own source, so it reads, colours and links themes as this version does |
| \`method.json\` | schema ${METHOD_SCHEMA}: the Open Loops vocabulary, \`{name, languages, tagline, moves, principles, places, rhythms, horizons}\`, each term \`{id, name: {<lang>: text}, description: {<lang>: text}}\` (moves add \`route\` and \`keys\`), in the words the app of this version shows |

## Stability

Paths change only in a release whose changelog says so, and a path that is
renamed or removed stays in the bundle for at least one more release. Manifest
fields are only ever added: a website built against schema ${MANIFEST_SCHEMA} keeps
reading every field it knew.
`

function copyDir(src, dst) {
  mkdirSync(dst, { recursive: true })
  for (const name of readdirSync(src)) {
    const s = join(src, name), d = join(dst, name)
    if (statSync(s).isDirectory()) copyDir(s, d)
    else copyFileSync(s, d)
  }
}

export async function buildBundle({ version, out = 'dist', bin, archive = true }) {
  const name = `opentodo-site-bundle-${version}`
  const outAbs = resolve(repoRoot, out)
  const dir = join(outAbs, name)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })

  // docs/: the docs site, built straight into the bundle (build.mjs --site).
  const { buildAll } = await import('../web/scripts/docs/build.mjs')
  // Repository-relative, also when --out is an absolute path outside the repository.
  const siteRel = relative(repoRoot, join(outAbs, name, 'docs')).split('\\').join('/')
  const docs = await buildAll(repoRoot, { site: siteRel })
  const { files, problems, sorted } = docs
  if (problems.length) throw new Error(`docs build failed:\n  ${problems.join('\n  ')}`)
  for (const [path, content] of files) {
    if (!path.startsWith(siteRel + '/')) continue
    mkdirSync(dirname(join(repoRoot, path)), { recursive: true })
    writeFileSync(join(repoRoot, path), content)
  }
  // docs-content/: the same pages as data, for the website's own layout (docs-content-bundle).
  for (const [path, value] of docsContent({ ...docs, dates: docsDates() }, await import('../web/scripts/docs/lib.mjs'))) {
    mkdirSync(dirname(join(dir, 'docs-content', path)), { recursive: true })
    writeFileSync(join(dir, 'docs-content', path), JSON.stringify(value) + '\n')
  }

  // shots/
  const missing = missingScreenshots()
  if (missing.length) throw new Error(`screenshots missing (run scripts/screenshots.mjs): ${missing.join(', ')}`)
  copyDir(join(repoRoot, SHOTS_DIR), join(dir, 'shots'))

  // tokens/, icons/
  mkdirSync(join(dir, 'tokens'))
  writeFileSync(join(dir, 'tokens/tokens.css'), tokensCss(readFileSync(join(repoRoot, 'web/src/index.css'), 'utf8'), version))
  mkdirSync(join(dir, 'icons'))
  const iconsDir = join(repoRoot, 'web/src/ui/icons')
  const siteIcons = JSON.parse(readFileSync(join(iconsDir, 'site-icons.json'), 'utf8'))
  writeFileSync(join(dir, 'icons/icons.svg'), iconSprite(readFileSync(join(iconsDir, 'lucide.ts'), 'utf8'), siteIcons))
  const appNames = JSON.parse(readFileSync(join(iconsDir, 'names.json'), 'utf8'))
  writeFileSync(join(dir, 'icons/names.json'), JSON.stringify([...appNames, ...Object.keys(siteIcons).filter((n) => !appNames.includes(n))], null, 2) + '\n')
  copyFileSync(join(iconsDir, 'LICENSE-lucide.txt'), join(dir, 'icons/LICENSE-lucide.txt'))
  mkdirSync(join(dir, 'brand'))
  for (const [name, bytes] of brandFiles()) {
    mkdirSync(dirname(join(dir, 'brand', name)), { recursive: true })
    writeFileSync(join(dir, 'brand', name), bytes)
  }

  // changelog.json, manifest.json, README.md
  const changelog = parseChangelog(readFileSync(join(repoRoot, 'CHANGELOG.md'), 'utf8'))
  writeFileSync(join(dir, 'changelog.json'), JSON.stringify(changelog, null, 2) + '\n')
  writeFileSync(join(dir, 'method.json'), JSON.stringify(methodVocabulary(), null, 2) + '\n')
  mkdirSync(join(dir, 'api'))
  writeFileSync(join(dir, 'api/openapi.json'), openAPIFor(version))
  const library = templateLibraryFiles()
  mkdirSync(join(dir, 'templates'))
  writeFileSync(join(dir, 'templates/index.json'), JSON.stringify(library.index, null, 2) + '\n')
  for (const [name, data] of library.files) writeFileSync(join(dir, 'templates', name), JSON.stringify(data, null, 2) + '\n')
  const routines = routineTemplateFile()
  writeFileSync(join(dir, 'templates/routines.json'), JSON.stringify(routines.file, null, 2) + '\n')
  // theme-kit/ (theme-library D8): the app's theme code, built from the same source.
  await buildThemeKit(join(dir, 'theme-kit'))
  const released = changelog.find((c) => c.version === version.replace(/^v/, ''))
  const date = released?.date ?? (git('log', '-1', '--format=%cs') || new Date().toISOString().slice(0, 10))
  const binPath = bin ? resolve(repoRoot, bin) : undefined
  const manifest = buildManifest({
    version, date, commit: git('rev-parse', 'HEAD') || 'unknown', formats: importFormats(binPath),
    binBytes: binPath && existsSync(binPath) ? statSync(binPath).size : 0,
    dockerMB: process.env.SITE_FACT_DOCKER_IMAGE_MB, docsPages: sorted.length, templates: library.slugs, routineTemplates: routines.slugs,
  })
  const problemsM = validateManifest(manifest)
  if (problemsM.length) throw new Error(`manifest: ${problemsM.join('; ')}`)
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
  writeFileSync(join(dir, 'README.md'), README(version))

  let archivePath = null
  if (archive) {
    archivePath = join(outAbs, `${name}.tar.gz`)
    // Stable order and owner so the archive does not depend on who built it.
    execFileSync('tar', ['--sort=name', '--owner=0', '--group=0', '--numeric-owner', '-czf', archivePath, '-C', outAbs, name])
  }
  return { dir, archive: archivePath, manifest }
}

function arg(argv, flag) {
  const i = argv.indexOf(flag)
  return i >= 0 ? argv[i + 1] : undefined
}

if (process.argv[1] === here) {
  const argv = process.argv.slice(2)
  const version = arg(argv, '--version') ?? (git('describe', '--tags', '--always', '--dirty') || 'dev')
  try {
    const res = await buildBundle({ version, out: arg(argv, '--out') ?? 'dist', bin: arg(argv, '--bin'), archive: !argv.includes('--no-archive') })
    console.log(`site bundle ${version}: ${res.dir}${res.archive ? `\n  archive ${res.archive}` : ''}`)
  } catch (err) {
    console.error(`site bundle: ${err.message}`)
    process.exit(1)
  }
}
