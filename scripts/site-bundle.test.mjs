// site-bundle 2.1–2.3: the pieces of the bundle match their sources.
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { test } from 'node:test'
import {
  brandFiles, buildManifest, iconSprite, METHOD_FEATURES, methodVocabulary, serverFacts, missingScreenshots, parseChangelog, repoRoot, SCREENSHOTS, SHOTS_DIR, routineTemplateFile, templateLibraryFiles, TEMPLATES_SCHEMA, tokensCss, validateManifest,
  openAPIFor,
} from './site-bundle.mjs'

const read = (p) => readFileSync(join(repoRoot, p), 'utf8')

// Every --ot-* declaration inside the block that starts at `selector`.
function decls(css, selector) {
  const at = css.indexOf(selector)
  assert.ok(at >= 0, `block ${selector}`)
  let depth = 0, i = css.indexOf('{', at), start = i
  for (; i < css.length; i++) {
    if (css[i] === '{') depth++
    else if (css[i] === '}' && --depth === 0) break
  }
  return Object.fromEntries([...css.slice(start, i).matchAll(/--ot-([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim().replace(/\s+/g, ' ')]))
}

test('tokens.css carries the same --ot-* values as index.css, light and both dark selectors', () => {
  const index = read('web/src/index.css')
  const out = tokensCss(index, 'v9.9.9')
  for (const sel of [':root, [data-theme="light"] {', '@media (prefers-color-scheme: dark) {\n  :root:not([data-theme="light"])', ':root[data-theme="dark"], [data-theme="dark"] {']) {
    const want = decls(index, sel)
    const got = decls(out, sel)
    assert.ok(Object.keys(want).length > 20, `${sel}: tokens found`)
    assert.deepEqual(got, want, sel)
  }
  assert.ok(!/@apply|@theme|tailwind/i.test(out), 'no Tailwind in tokens.css')
})

test('the icon sprite has one symbol per bundled icon', () => {
  const names = JSON.parse(read('web/src/ui/icons/names.json'))
  const sprite = iconSprite(read('web/src/ui/icons/lucide.ts'))
  for (const n of names) assert.ok(sprite.includes(`id="icon-${n}"`), n)
  assert.equal((sprite.match(/<symbol /g) ?? []).length, names.length)
})

// bundle-brand-kit: brand/kit/ is the repository's brand kit, byte for byte, and nothing else.
test('brand/kit/ carries every file of the brand kit', async () => {
  const { OUTPUTS } = await import('./brand-icons.mjs')
  const files = brandFiles()
  const kit = OUTPUTS.map((o) => o.path).filter((p) => p.startsWith('brand/'))
  assert.ok(kit.length > 30, 'the brand kit is in the brand outputs')
  assert.deepEqual([...files.keys()].filter((k) => k.startsWith('kit/')).sort(), kit.map((p) => `kit/${p.slice('brand/'.length)}`).sort())
  for (const p of kit) assert.ok(files.get(`kit/${p.slice('brand/'.length)}`).equals(readFileSync(join(repoRoot, p))), p)
})

// brand-assets-everywhere: the website serves the bundle's brand/ at /brand/, so the docs
// pages' social card is the brand kit's default card, a file this bundle ships.
test("the docs pages' social image is the brand kit's default card, shipped in brand/", () => {
  const src = readFileSync(join(repoRoot, 'web/scripts/docs/site.mjs'), 'utf8')
  const m = /property="og:image" content="\$\{SITE_URL\}\/brand\/([^"]+)"/.exec(src)
  assert.ok(m, 'og:image points under /brand/')
  assert.equal(m[1], 'kit/png/og-default-1200x630.png')
  assert.ok(brandFiles().has(m[1]), `the bundle ships brand/${m[1]}`)
})

// sidebar-v2 D3: brand/ is byte-identical to the app's assets, and fails when the rasters are stale.
test('brand/ carries the source, both marks, the wordmark and the current 512 px icon, each with the licence note', () => {
  const files = brandFiles()
  assert.deepEqual([...files.keys()].filter((k) => !k.startsWith('kit/')), ['mark.svg', 'mark-mono.svg', 'mark-colour.svg', 'wordmark.svg', 'icon-512.png'])
  assert.ok(files.get('mark.svg').equals(readFileSync(join(repoRoot, 'web/src/ui/icons/brand.svg'))))
  assert.ok(files.get('mark-colour.svg').equals(readFileSync(join(repoRoot, 'web/public/favicon.svg'))))
  assert.ok(files.get('icon-512.png').equals(readFileSync(join(repoRoot, 'web/public/pwa-512.png'))))
  assert.match(files.get('mark-mono.svg').toString(), /stroke="currentColor"/)
  assert.match(files.get('wordmark.svg').toString(), />OpenTodo<\/text>/)
  for (const [name, bytes] of files) if (name.endsWith('.svg')) assert.match(bytes.toString(), /AGPL-3\.0/, name)
  // The icon is the render of today's source (scripts/brand-icons.mjs), not a stale file.
  const stamp = JSON.parse(read('web/src/ui/icons/brand-icons.json'))
  const sha = (b) => createHash('sha256').update(b).digest('hex')
  assert.equal(stamp.source, sha(files.get('mark.svg')), 'brand.svg changed: run node scripts/brand-icons.mjs')
  assert.equal(stamp.outputs['web/public/pwa-512.png'], sha(files.get('icon-512.png')), 'icon-512.png is stale: run node scripts/brand-icons.mjs')
})

test('the sprite adds the website-only icons once each (site-bundle-server-facts)', () => {
  const app = JSON.parse(read('web/src/ui/icons/names.json'))
  const site = JSON.parse(read('web/src/ui/icons/site-icons.json'))
  for (const n of Object.keys(site)) assert.ok(!app.includes(n), `${n} is already an app icon; drop it from site-icons.json`)
  const sprite = iconSprite(read('web/src/ui/icons/lucide.ts'), site)
  for (const n of [...app, ...Object.keys(site)]) assert.ok(sprite.includes(`id="icon-${n}"`), n)
  assert.equal((sprite.match(/<symbol /g) ?? []).length, app.length + Object.keys(site).length)
})

test('changelog.json: versions, dates and sections in order', () => {
  const c = parseChangelog(`# Changelog\n\nintro\n\n## [Unreleased]\n\n### Added\n\n- **One.** first\n  continued\n- Two\n\n## [0.3.0] - 2026-10-12\n\nAbout 0.3.\n\n### Fixed\n\n- Three\n`)
  assert.deepEqual(c, [
    { version: 'Unreleased', date: null, intro: '', sections: { Added: ['**One.** first\ncontinued', 'Two'] } },
    { version: '0.3.0', date: '2026-10-12', intro: 'About 0.3.', sections: { Fixed: ['Three'] } },
  ])
  const real = parseChangelog(read('CHANGELOG.md'))
  assert.ok(real.some((e) => /^\d+\.\d+\.\d+$/.test(e.version) && e.date && e.sections.Added?.length))
})

test('the manifest validates against schema 1', () => {
  const m = buildManifest({ version: 'v0.4.0', date: '2026-10-20', commit: 'abc', formats: ['opentodo', 'csv'], binBytes: 23 << 20, dockerMB: '31.5', docsPages: 40 })
  assert.deepEqual(validateManifest(m), [])
  assert.equal(m.facts.binaryMB, 23)
  assert.equal(m.facts.dockerImageMB, 31.5)
  assert.deepEqual(m.screenshots, SCREENSHOTS.map((n) => `shots/${n}.webp`))
  assert.ok(m.facts.quickAddLanguages.includes('en'))
  // A field of an unsupported type, a wrong schema and a missing list are reported.
  assert.ok(validateManifest({ ...m, schema: 2, importFormats: 'csv', facts: { x: { y: 1 } } }).length >= 3)
})

test('a missing screenshot is reported (the docs check uses this)', () => {
  const root = mkdtempSync(join(tmpdir(), 'ot-shots-'))
  mkdirSync(join(root, SHOTS_DIR), { recursive: true })
  for (const n of SCREENSHOTS.slice(1)) writeFileSync(join(root, SHOTS_DIR, `${n}.webp`), 'x')
  assert.deepEqual(missingScreenshots(root), [`${SHOTS_DIR}/${SCREENSHOTS[0]}.webp`])
  assert.deepEqual(missingScreenshots(), [])
})

test('CI path filters: docs-only changes skip the code jobs (site-bundle D7)', async () => {
  const { execFileSync } = await import('node:child_process')
  const run = (files) => Object.fromEntries(execFileSync(join(repoRoot, 'scripts/ci-changes.sh'), { input: files.join('\n') + '\n', encoding: 'utf8' })
    .trim().split('\n').map((l) => l.split('=')).filter(([k]) => ['code', 'docs', 'mobile'].includes(k)))
  assert.deepEqual(run(['docs/backups.md', 'changelog.d/Fixed/backups.md', 'website/docs/backups/index.html']), { code: 'false', docs: 'true', mobile: 'false' })
  assert.deepEqual(run(['internal/backup/restore.go']), { code: 'true', docs: 'false', mobile: 'false' })
  assert.deepEqual(run(['web/src/app/App.tsx', 'docs/backups.md']), { code: 'true', docs: 'true', mobile: 'false' })
  assert.deepEqual(run(['go.sum']), { code: 'true', docs: 'false', mobile: 'false' })
  assert.deepEqual(run(['.github/workflows/ci.yml']), { code: 'true', docs: 'false', mobile: 'true' })
})

test('server facts come from their sources (site-bundle-server-facts)', () => {
  assert.deepEqual(serverFacts(), {
    architectures: ['linux/amd64', 'linux/arm64'], port: 8080, dataDir: '/data', database: 'SQLite',
    license: 'AGPL-3.0', exportFormat: 'opentodo-export', exportFormatVersion: 1,
  })
  // A source that no longer states its fact fails the build, naming the file.
  const root = mkdtempSync(join(tmpdir(), 'facts-'))
  for (const f of ['.github/workflows/ci.yml', 'Dockerfile', 'go.mod', 'LICENSE']) {
    mkdirSync(join(root, f, '..'), { recursive: true })
    writeFileSync(join(root, f), read(f))
  }
  mkdirSync(join(root, 'internal/httpapi'), { recursive: true })
  writeFileSync(join(root, 'internal/httpapi/export.go'), 'package httpapi\n')
  assert.throws(() => serverFacts(root), /internal\/httpapi\/export\.go/)
})

test('method.json: the app\'s own words in every shipped language (open-loops-method D1)', () => {
  const m = methodVocabulary()
  assert.equal(m.schema, 1)
  assert.equal(m.name, 'Open Loops')
  assert.deepEqual(m.languages, ['en', 'de', 'fr', 'es', 'it', 'pt', 'zh', 'nl', 'tr', 'pl', 'ca', 'ru', 'ja', 'ar', 'cs', 'sv', 'zh-TW', 'da', 'uk', 'ko'])
  assert.deepEqual(m.moves.map((x) => x.id), ['catch', 'clarify', 'place', 'do', 'review'])
  const it = JSON.parse(read('web/src/locales/it.json'))
  const vocabulary = JSON.parse(read('web/src/lib/method/vocabulary.json'))
  for (const [i, move] of vocabulary.moves.entries()) {
    // Same words on the website: the Italian name is the catalog's entry in the method context.
    assert.equal(m.moves[i].name.it, it[`${move.name}|method`], move.id)
    assert.equal(m.moves[i].name.en, move.name)
    assert.equal(m.moves[i].description.it, it[move.description], move.id)
    assert.equal(m.moves[i].route, move.route)
  }
  for (const group of ['principles', 'places', 'rhythms', 'horizons']) {
    for (const term of m[group]) for (const lang of m.languages) assert.ok(term.name[lang] && term.description[lang], `${group}.${term.id}.${lang}`)
  }
})

test('the manifest names the Open Loops features as a fact the website can gate on', () => {
  const m = buildManifest({ version: 'v1.0.0', date: '2026-10-18', commit: 'abc', formats: ['opentodo-json'], docsPages: 10 })
  assert.deepEqual(m.facts.method, METHOD_FEATURES)
  assert.ok(m.facts.method.includes('monthly-look'))
  assert.deepEqual(validateManifest(m), [])
})


test('the template library is in the bundle: index.json, one file per template, the templates fact (template-library 5.1)', () => {
  const { index, files, slugs } = templateLibraryFiles()
  const compiled = JSON.parse(read('web/src/generated/templates.json'))
  assert.equal(index.schema, TEMPLATES_SCHEMA)
  assert.deepEqual(slugs, compiled.templates.map((t) => t.slug), 'the bundle ships exactly the library the app ships')
  const trip = index.templates.find((t) => t.slug === 'trip-planning')
  assert.equal(trip.title.en, 'Trip planning')
  assert.equal(trip.title.it, 'Organizzare un viaggio')
  assert.equal(trip.category, 'personal')
  const file = Object.fromEntries(files)['trip-planning.json']
  assert.equal(file.schema, TEMPLATES_SCHEMA)
  assert.equal(file.projects[0].sections[1].tasks[0].due, '+0d', 'offsets stay relative')
  assert.ok(file.text.description.en.length > 0)
  const m = buildManifest({ version: 'v0.10.0', date: '2026-10-21', commit: 'abc', formats: ['opentodo'], docsPages: 40 })
  assert.deepEqual(m.facts.templates, slugs)
  assert.deepEqual(validateManifest(m), [])
})

test('the routine starters are in the bundle without their tests, with the routineTemplates fact (routines-starters 1.2)', () => {
  const { file, slugs } = routineTemplateFile()
  const compiled = JSON.parse(read('web/src/generated/routineStarters.json'))
  assert.equal(file.schema, TEMPLATES_SCHEMA)
  assert.deepEqual(slugs, compiled.starters.map((s) => s.slug), 'the bundle ships exactly the starters the app ships')
  const groceries = file.starters.find((s) => s.slug === 'groceries-from-note')
  assert.equal(groceries.text.title.it, 'Spesa da una nota')
  assert.equal(groceries.ask.list.type, 'project')
  assert.ok(file.starters.every((s) => !('test' in s)), 'no test data on the website')
  const m = buildManifest({ version: 'v0.10.0', date: '2026-10-21', commit: 'abc', formats: ['opentodo'], docsPages: 40 })
  assert.deepEqual(m.facts.routineTemplates, slugs)
  assert.deepEqual(validateManifest(m), [])
})

test('an invalid template fails the bundle and names the template', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bundle-tpl-'))
  mkdirSync(join(dir, 'broken'))
  writeFileSync(join(dir, 'broken/template.yaml'), 'title: Broken\n')
  assert.throws(() => templateLibraryFiles(repoRoot, { dir, icons: new Set(['leaf']), sectionStyle: false, languages: [] }), /template library: broken\/template\.yaml: summary: is required/)
})

test('api/openapi.json: the description of this version (openapi-description)', () => {
  const doc = JSON.parse(openAPIFor('v1.6.0'))
  assert.equal(doc.openapi, '3.1.1')
  assert.equal(doc.info.version, '1.6.0')
  assert.ok(doc.paths['/api/v1/tasks/{id}'], 'the task routes are described')
})

// theme-library D8, task 4.2: the theme kit, built as the bundle builds it, runs in
// plain Node with nothing beside it and passes the shared theme examples and link
// vectors it ships with.
test('theme-kit/: one module that reads, links and colours themes as the app does', async () => {
  const { buildThemeKit, THEME_KIT_EXPORTS } = await import('./theme-kit.mjs')
  const dir = mkdtempSync(join(tmpdir(), 'bundle-kit-'))
  const file = await buildThemeKit(dir)
  const src = readFileSync(file, 'utf8')
  assert.ok(!/^\s*import\s/m.test(src), 'the module imports nothing')
  assert.ok(!/\bfetch\(|XMLHttpRequest|Date\.now|new Date\(/.test(src), 'no request and no clock')
  const kit = await import(pathToFileURL(file).href)
  for (const name of THEME_KIT_EXPORTS) assert.ok(name in kit, `exports ${name}`)

  const examples = join(dir, 'examples/themes')
  const expected = JSON.parse(readFileSync(join(examples, 'expected.json'), 'utf8'))
  for (const [name, code] of Object.entries(expected)) {
    const r = kit.parseTheme(readFileSync(join(examples, name), 'utf8'))
    assert.equal(r.ok ? 'ok' : r.error, code, name)
  }
  for (const f of ['opentodo-light.jsonc', 'opentodo-dark.jsonc']) assert.ok(kit.readTheme(readFileSync(join(examples, 'template', f), 'utf8')).ok, f)

  const links = JSON.parse(readFileSync(join(dir, 'examples/links.json'), 'utf8'))
  for (const v of links.accepted) {
    assert.deepEqual(await kit.decodeThemePayload(v.payload), { ok: true, docs: v.docs }, v.name)
    assert.equal(await kit.encodeThemePayload(v.docs), v.payload, v.name)
  }
  for (const v of links.refused) {
    const r = await kit.decodeThemePayload(v.payload)
    assert.equal(r.ok ? 'ok' : r.code, v.code, v.name)
  }
  const doc = kit.readTheme(readFileSync(join(examples, 'valid/seeds-only-dark.json'), 'utf8')).doc
  assert.ok(Object.keys(kit.deriveTheme(doc).tokens).length > 40)
  assert.ok(Array.isArray(kit.checkTheme(kit.deriveTheme(doc))))
  assert.ok(readFileSync(join(dir, 'opentodo-theme.schema.json'), 'utf8').includes('"$schema"'))
})

// docs-content-bundle D1: the docs as content, from the same build as docs/, every page listed once.
test('docs-content/: nav.json lists every page once, each page a body without chrome', async () => {
  const { buildAll } = await import('../web/scripts/docs/build.mjs')
  const lib = await import('../web/scripts/docs/lib.mjs')
  const { docsContent, DOCS_CONTENT_SCHEMA } = await import('./site-bundle.mjs')
  const docs = await buildAll(repoRoot, { site: 'dist/test-docs-content' })
  assert.deepEqual(docs.problems, [])
  const files = docsContent({ ...docs, dates: new Map([['docs/backups.md', '2026-12-01']]) }, lib)
  const nav = files.get('nav.json')
  assert.equal(nav.schema, DOCS_CONTENT_SCHEMA)
  assert.deepEqual(nav.entries.map((e) => e.key), lib.ENTRIES.map((e) => e.key))
  const listed = nav.entries.flatMap((e) => e.groups.flatMap((g) => g.items.flatMap((it) => [it.slug, ...it.children.map((c) => c.slug)])))
  assert.equal(new Set(listed).size, listed.length, 'each page listed once')
  const pages = [...files.keys()].filter((k) => k.startsWith('pages/')).map((k) => k.slice('pages/'.length, -'.json'.length))
  assert.deepEqual([...pages].sort(), [...listed].sort(), 'a file for every listed page and no other')
  assert.equal(pages.length, docs.sorted.length, "the manifest's docsPages")

  const groups = nav.entries.flatMap((e) => e.groups)
  for (const g of groups) assert.equal(g.audience, ['Internals', 'Contributing'].includes(g.title) ? 'contributors' : 'users', g.title)
  assert.ok(groups.some((g) => g.audience === 'contributors'))

  const page = files.get('pages/backups.json')
  assert.equal(page.href, '/docs/backups/')
  assert.equal(page.updated, '2026-12-01')
  assert.match(page.html, /^<h1 id="/)
  assert.ok(!/<header|<footer|<script|<link /.test(page.html), 'no chrome in the body')
  assert.ok(page.headings.length > 1 && page.headings.every((h) => h.id && h.text && h.depth))
  assert.equal(files.get(`pages/${listed[1]}.json`).updated, null, 'no date without history')
})
