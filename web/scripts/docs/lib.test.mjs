import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { ENTRIES, brandUrls, createSlugger, entryOf, entryTree, headingsOf, indexTree, metaDescription, navOrder, parseFrontMatter, renderPage, resolveLink, sanitizeHtml, validateFrontMatter } from './lib.mjs'
import { keysHtml, loadShortcuts, shortcutsMarkdown, splitContext, START, END } from './shortcuts.mjs'
import { QUICK_ADD_SYNTAX, SHORTCUTS, SHORTCUT_SECTIONS } from '../../src/lib/shortcuts.ts'
import { normalize, prepare, search, snippet, stem } from './search-core.mjs'
import { landingHtml, pageHtml, sectionHtml } from './site.mjs'
import { brandFiles } from '../../../scripts/site-bundle.mjs'

const ctx = { rel: 'guide.md', repoRoot: '/nonexistent', audienceOf: (rel) => (rel.startsWith('self-hosting/') || rel === 'api.md' ? 'admin' : 'user') }

describe('front matter', () => {
  it('parses strings, numbers and inline lists', () => {
    const { data, body, errors } = parseFrontMatter('---\ntitle: Sharing projects\nsummary: "Invite people: roles"\naudience: user\nspecs: [project-sharing, comments]\nscreens: [share-dialog#share-a-project]\norder: 40\n---\n# Sharing\n')
    expect(errors).toEqual([])
    expect(data).toEqual({ title: 'Sharing projects', summary: 'Invite people: roles', audience: 'user', specs: ['project-sharing', 'comments'], screens: ['share-dialog#share-a-project'], order: 40 })
    expect(body).toBe('# Sharing\n')
    expect(validateFrontMatter(data)).toEqual([])
  })
  it('reports a missing block, unknown keys and invalid values', () => {
    expect(parseFrontMatter('# Title\n').errors[0]).toMatch(/missing front matter/)
    expect(parseFrontMatter('---\ncolour: red\n---\n').errors[0]).toMatch(/unknown key "colour"/)
    expect(parseFrontMatter('---\ntitle: T\nsummary: Unquoted: colon\n---\n').errors[0]).toMatch(/quote "summary" value containing ":"/)
    expect(parseFrontMatter('---\ntitle: T\nsummary: Trailing colon:\n---\n').errors[0]).toMatch(/quote "summary" value containing ":"/)
    expect(validateFrontMatter({ title: 'T', summary: 'S', audience: 'everyone', specs: [], order: 1 })).toEqual([expect.stringMatching(/audience must be one of/)])
    expect(validateFrontMatter({ title: 'T', summary: 'S', audience: 'user', order: 1 })).toEqual([expect.stringMatching(/specs is required/)])
  })
})

describe('heading ids', () => {
  it('match GitHub, deduplicated', () => {
    const slug = createSlugger()
    expect(slug('Plain `docker run`')).toBe('plain-docker-run')
    expect(slug('Calendar apps (CalDAV) through the proxy')).toBe('calendar-apps-caldav-through-the-proxy')
    expect(slug('Grammar')).toBe('grammar')
    expect(slug('Grammar')).toBe('grammar-1')
    expect(slug('Où ça?')).toBe('où-ça')
  })
})

describe('link rewriting', () => {
  it('resolves pages, anchors, repository files and images', () => {
    expect(resolveLink('filters.md#saved-views', 'guide.md')).toMatchObject({ kind: 'page', slug: 'filters', anchor: 'saved-views' })
    expect(resolveLink('../sync.md#purge', 'self-hosting/demo.md')).toMatchObject({ kind: 'page', slug: 'sync', anchor: 'purge' })
    expect(resolveLink('../README.md#configuration', 'guide.md')).toMatchObject({ kind: 'repo', path: 'README.md', anchor: 'configuration' })
    expect(resolveLink('README.md', 'guide.md')).toMatchObject({ kind: 'page', slug: '' })
    expect(resolveLink('#top', 'guide.md')).toEqual({ kind: 'anchor', anchor: 'top' })
    expect(resolveLink('images/today-light.webp', 'guide.md')).toEqual({ kind: 'image', path: 'docs/images/today-light.webp' })
    expect(resolveLink('https://example.com', 'guide.md')).toEqual({ kind: 'external', href: 'https://example.com' })
  })
  it('writes site URLs, GitHub URLs and keeps user links inside the app', () => {
    const md = '[Filters](filters.md#saved-views), [Docker](self-hosting/docker.md), [Readme](../README.md#configuration), [ext](../extension/), [web](https://example.com)'
    const site = renderPage(md, ctx, 'site').html
    expect(site).toContain('<a href="/docs/filters/#saved-views">Filters</a>')
    expect(site).toContain('<a href="/docs/self-hosting/docker/">Docker</a>')
    expect(site).toContain('<a href="https://github.com/OpenTodoApp/OpenTodo/blob/main/README.md#configuration" rel="noopener">Readme</a>')
    expect(site).toContain('href="https://github.com/OpenTodoApp/OpenTodo/tree/main/extension"')
    expect(site).toContain('<a href="https://example.com" rel="noopener">web</a>')
    const app = renderPage(md, ctx, 'app').html
    expect(app).toContain('<a href="/docs/filters/#saved-views" data-doc="filters">Filters</a>')
    expect(app).toContain('<a href="https://open-todo.app/docs/self-hosting/docker/" target="_blank" rel="noopener">Docker</a>')
  })
  it('labels the boxes of a task list by their state (#2491)', () => {
    const { html } = renderPage('# Title\n\n- [x] Backups on\n- [ ] Mail set up\n', ctx)
    expect(html).toContain('<input checked="" disabled="" type="checkbox" aria-label="Done"> Backups on')
    expect(html).toContain('<input disabled="" type="checkbox" aria-label="Not done"> Mail set up')
  })
  it('adds heading ids, lazy images and table wrappers', () => {
    const { html, headings, images } = renderPage('# Title\n\n## Add a task\n\n![The Today view](images/today-light.webp)\n\n| a | b |\n| - | - |\n| 1 | 2 |\n', ctx)
    expect(headings.map((h) => h.id)).toEqual(['title', 'add-a-task'])
    expect(html).toContain('<h2 id="add-a-task">Add a task<a class="anchor" href="#add-a-task"')
    expect(html).toContain('<img src="/docs/images/today-light.webp" alt="The Today view" loading="lazy" decoding="async">')
    expect(images).toEqual([{ src: '/docs/images/today-light.webp', alt: 'The Today view' }])
    expect(html).toContain('<div class="table-wrap" tabindex="0"><table>')
  })
})

describe('inline HTML allow-list', () => {
  it('keeps picture, source, img, kbd and details with allowed attributes only', () => {
    const { html, images } = sanitizeHtml('<picture><source srcset="images/a-dark.webp" media="(prefers-color-scheme: dark)" onerror="x()"><img src="images/a-light.webp" alt="Today" class="big" style="x"></picture> <kbd>q</kbd> <details open><summary>More</summary></details>', (u) => '/docs/' + u)
    expect(html).toBe('<picture><source srcset="/docs/images/a-dark.webp" media="(prefers-color-scheme: dark)"><img src="/docs/images/a-light.webp" alt="Today"></picture> <kbd>q</kbd> <details open><summary>More</summary></details>')
    expect(images).toEqual([{ src: '/docs/images/a-light.webp', alt: 'Today' }])
  })
  it('shows other tags as text and drops comments', () => {
    expect(sanitizeHtml('<script>alert(1)</script><!-- note --><b onclick="x">bold</b>').html).toBe('&lt;script&gt;alert(1)&lt;/script&gt;&lt;b onclick=&quot;x&quot;&gt;bold&lt;/b&gt;')
    expect(sanitizeHtml('<data>/backups').html).toBe('&lt;data&gt;/backups')
  })
  it('refuses script URLs in src', () => {
    expect(sanitizeHtml('<img src="javascript:alert(1)" alt="x">').html).toBe('<img alt="x">')
  })
  it('applies to raw HTML inside Markdown', () => {
    const { html } = renderPage('Press <kbd>q</kbd> or <span onclick="x">this</span>.\n\n<iframe src="https://evil"></iframe>\n', ctx)
    expect(html).toContain('<kbd>q</kbd>')
    expect(html).toContain('&lt;span onclick=&quot;x&quot;&gt;this&lt;/span&gt;')
    expect(html).not.toContain('<iframe')
  })
})

describe('keyboard guide', () => {
  it('lists every listed shortcut of the registry once, under its section (hidden rows left out)', async () => {
    const { rows, quickAdd, sections } = await loadShortcuts(new URL('../../..', import.meta.url).pathname)
    const md = shortcutsMarkdown({ rows, quickAdd, sections })
    expect(md.startsWith(START) && md.endsWith(END)).toBe(true)
    const tableRows = md.split('\n').filter((l) => l.startsWith('| ') && !l.startsWith('| Keys') && !l.startsWith('| Type') && !l.startsWith('| ---'))
    const listed = SHORTCUTS.filter((s) => !s.hidden)
    expect(tableRows).toHaveLength(listed.length + QUICK_ADD_SYNTAX.length)
    for (const s of SHORTCUTS) expect(SHORTCUT_SECTIONS.map((x) => x.id)).toContain(s.section)
    // A sequence is "g then i"; alternatives are joined by " / "; the state leads the description.
    expect(md).toContain('| <kbd>g</kbd> then <kbd>Shift+I</kbd> | Go to Settings → Data → Import data |')
    expect(md).toContain('| <kbd>Ctrl+K</kbd> / <kbd>⌘+K</kbd> |')
    expect(md).toContain('| <kbd>Shift+K</kbd> | Recurring task: skip the current occurrence of the selected recurring task |')
  })
  it('renders keys as <kbd> and splits off contexts', () => {
    expect(keysHtml('g then d / w')).toBe('<kbd>g</kbd> then <kbd>d</kbd> / <kbd>w</kbd>')
    expect(keysHtml('Drag (touch: press and hold)')).toBe('<kbd>Drag</kbd> (touch: press and hold)')
    expect(splitContext('Shift+← (board)')).toEqual({ keys: 'Shift+←', context: '' })
    expect(splitContext('Delete (in the Trash)')).toEqual({ keys: 'Delete', context: 'in the Trash' })
  })
})

describe('search', () => {
  const index = {
    pages: [{ t: 'Recurring tasks and reminders', u: '/docs/recurring-and-reminders/' }, { t: 'Quick add syntax', u: '/docs/quick-add/' }, { t: 'Sections and boards', u: '/docs/sections-and-boards/' }],
    s: [
      [0, '', '', 'Make a task repeat every week.'],
      [0, 'Make a task repeat', 'make-a-task-repeat', 'Open the task and type a rule such as every weekday in Repeat.'],
      [1, 'Recurrence', 'recurrence', 'Type every monday in quick add to create a recurring task.'],
      [2, 'Switch to a board', 'switch-to-a-board', 'Press v to show the project as a board with one column per section.'],
    ],
  }
  const entries = prepare(index)
  it('normalises and stems', () => {
    expect(normalize('Récurrence, ÉTÉ!')).toBe('recurrence ete')
    expect(stem('recurring')).toBe(stem('recurrence'))
    expect(stem('boards')).toBe('board')
  })
  it('finds the recurring guide and quick add for "recurring"', () => {
    const r = search(entries, 'recurring')
    expect(r.map((x) => x.url)).toEqual(expect.arrayContaining(['/docs/recurring-and-reminders/', '/docs/quick-add/#recurrence']))
    expect(r[0].page).toBe('Recurring tasks and reminders')
  })
  it('requires every word and ranks headings above text', () => {
    expect(search(entries, 'board column')[0].url).toBe('/docs/sections-and-boards/#switch-to-a-board')
    expect(search(entries, 'board zebra')).toEqual([])
    expect(search(entries, '   ')).toEqual([])
  })
  it('builds an escaped snippet with marks', () => {
    expect(snippet('Use <b>every</b> monday', ['monday'])).toBe('Use &lt;b&gt;every&lt;/b&gt; <mark>monday</mark>')
  })
})

// docs-landing-restyle D1, D2: six entry points over the sidebar groups, depth from the index's ↳ rows.
describe('entry points', () => {
  const page = (slug, fm) => ({ slug, rel: `${slug}.md`, fm: { order: 1, title: slug, ...fm } })
  it('maps every group to one entry point, with the two overrides', () => {
    expect(entryOf(page('getting-started', { audience: 'user', section: 'Get started' }))).toBe('start')
    expect(entryOf(page('switch/todoist', { audience: 'user', section: 'Switch from another app' }))).toBe('start')
    expect(entryOf(page('method/catch', { audience: 'user', section: 'Open Loops' }))).toBe('use')
    expect(entryOf(page('sharing', { audience: 'user' }))).toBe('use')
    expect(entryOf(page('self-hosting/docker', { audience: 'admin' }))).toBe('self-host')
    expect(entryOf(page('api', { audience: 'developer' }))).toBe('integrate')
    expect(entryOf(page('keyboard', { audience: 'user' }))).toBe('reference')
    expect(entryOf(page('stability', { audience: 'developer', section: 'Integrations' }))).toBe('internals')
    expect(entryOf(page('roadmap', { audience: 'user', section: 'About' }))).toBe('internals')
    expect(ENTRIES.map((e) => e.key)).toEqual(['start', 'use', 'self-host', 'integrate', 'reference', 'internals'])
  })
  it('reads the nesting of the docs index', () => {
    const tree = indexTree('## Using\n\n| Guide | What |\n| --- | --- |\n| [Sharing](sharing.md) | x |\n| &nbsp;&nbsp;↳ [Invite](invite-people.md), [Roles](roles.md) | y |\n| [Views](views.md) | z |\n\n## Other\n\n| [Docker](self-hosting/docker.md) | d |\n')
    expect([...tree]).toEqual([['sharing', ['invite-people', 'roles']]])
  })
  it('nests deeper pages under their topic and lists every page once, in sidebar order', () => {
    const pages = [page('sharing', { audience: 'user' }), page('invite-people', { audience: 'user', order: 2 }), page('views', { audience: 'user', order: 3 }), page('api', { audience: 'developer' })]
    const entries = entryTree(pages, new Map([['sharing', ['invite-people']]]))
    const use = entries.find((e) => e.entry.key === 'use')
    expect(use.items.map((i) => [i.page.slug, i.children.map((c) => c.slug)])).toEqual([['sharing', ['invite-people']], ['views', []]])
    expect(navOrder(entries).map((p) => p.slug)).toEqual(['sharing', 'invite-people', 'views', 'api'])
  })
})

// docs-landing-restyle D5: search snippets and structured data.
describe('SEO', () => {
  it('keeps a short description and cuts a long one at a sentence or a word', () => {
    expect(metaDescription('Short and sweet.')).toBe('Short and sweet.')
    const sentences = 'The first sentence is long enough to pass the eighty character mark on its own, really. The second sentence would push it well past the limit of one hundred and sixty characters.'
    expect(metaDescription(sentences)).toBe('The first sentence is long enough to pass the eighty character mark on its own, really.')
    const words = 'One very long sentence without any full stop that keeps going and going, with clauses and lists of things like dates, times, projects, labels and reminders, well beyond the limit'
    const cut = metaDescription(words)
    expect(cut.length).toBeLessThanOrEqual(160)
    expect(cut.endsWith('…')).toBe(true)
    expect(words.startsWith(cut.slice(0, -1))).toBe(true)
  })
  it('gives every page a breadcrumb and a TechArticle, and a capped description', () => {
    const summary = 'x '.repeat(120).trim()
    const page = { slug: 'api', rel: 'api.md', fm: { title: 'HTTP API', summary, audience: 'developer', order: 1 } }
    const entries = entryTree([page], new Map())
    const html = pageHtml({ page, html: '<h1>HTTP API</h1>', headings: [], entries, version: { release: '1.0.0' } })
    const ld = JSON.parse(/<script type="application\/ld\+json">([^<]*)<\/script>/.exec(html)[1])
    const [crumbs, article] = ld['@graph']
    expect(crumbs.itemListElement.map((i) => [i.name, i.item])).toEqual([['OpenTodo', 'https://open-todo.app/'], ['Docs', 'https://open-todo.app/docs/'], ['Integrate', 'https://open-todo.app/docs/integrate/'], ['HTTP API', 'https://open-todo.app/docs/api/']])
    expect(article).toMatchObject({ '@type': 'TechArticle', headline: 'HTTP API', url: 'https://open-todo.app/docs/api/', inLanguage: 'en' })
    for (const m of html.matchAll(/<meta (?:name|property)="(?:description|og:description)" content="([^"]*)"/g)) expect(m[1].length).toBeLessThanOrEqual(160)
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1)
  })
})

describe('brand URLs', () => {
  const repoRoot = fileURLToPath(new URL('../../..', import.meta.url))
  it('carry the hash of the mark the website serves at /assets/', () => {
    // The website hashes the bundle's brand/mark-colour.svg (its src/lib/brand.ts); so do the docs pages.
    const v = createHash('sha256').update(brandFiles(repoRoot).get('mark-colour.svg')).digest('hex').slice(0, 10)
    expect(brandUrls(repoRoot)).toEqual({ favicon: `/assets/favicon.svg?v=${v}`, touchIcon: `/assets/apple-touch-icon.png?v=${v}` })
    expect(brandUrls('/nonexistent')).toEqual({ favicon: '/assets/favicon.svg', touchIcon: '/assets/apple-touch-icon.png' })
  })
  it('are the only mark URLs of every kind of docs page', () => {
    const brand = brandUrls(repoRoot)
    const version = { release: '1.0.0', brand }
    const page = { slug: 'api', rel: 'api.md', fm: { title: 'HTTP API', summary: 'S', audience: 'developer', order: 1 } }
    const entries = entryTree([page], new Map())
    const index = { fm: { summary: 'Docs' }, body: '' }
    const pages = [pageHtml({ page, html: '<h1>HTTP API</h1>', headings: [], entries, version }), sectionHtml({ key: 'integrate', entries, version }), landingHtml({ index, entries, version })]
    for (const html of pages) {
      expect(html).toContain(`<link rel="icon" href="${brand.favicon}" type="image/svg+xml">`)
      expect(html).toContain(`<link rel="apple-touch-icon" href="${brand.touchIcon}">`)
      // The header's and the footer's mark too: no plain /assets/ URL is left.
      expect(html.split(brand.favicon)).toHaveLength(4)
      expect(html.match(/\/assets\/[a-z-]+\.(?:svg|png)[^"]*/g).every((u) => u === brand.favicon || u === brand.touchIcon)).toBe(true)
    }
  })
})

describe('heading text', () => {
  it('decodes an escaped entity once', () => {
    expect(headingsOf('# Write &amp;lt; for a bracket\n')[0].text).toBe('Write &lt; for a bracket')
  })
})
