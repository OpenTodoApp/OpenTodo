import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

// OpenSpec design-system "Design workbench": the workbench is a development tool
// only, so the production build (embedded in the Go binary) must contain no
// Storybook code. Skipped when the web app has not been built yet, except with
// REQUIRE_BUILT=1 (CI, after its build step). Read from disk at run time: an
// import.meta.glob is cached with the transformed file, so a run before the build
// would hide it.
const dist = path.resolve(process.cwd(), '../internal/web/dist')
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const file = path.join(dir, name)
    return statSync(file).isDirectory() ? files(file) : /\.(js|css|html|webmanifest)(\.gz)?$/.test(name) ? [file] : []
  })
}
// A file the build keeps only compressed (compressed-static-assets) is read as what it decodes to.
const text = (f: string) => (f.endsWith('.gz') ? gunzipSync(readFileSync(f)) : readFileSync(f)).toString('utf8')
const built: Record<string, string> = Object.fromEntries((existsSync(dist) ? files(dist) : []).map((f) => [f, text(f)]))

describe('production build', () => {
  it.runIf(process.env.REQUIRE_BUILT === '1')('exists (REQUIRE_BUILT=1)', () => {
    expect(Object.keys(built).length, 'internal/web/dist: run npm run build first').toBeGreaterThan(0)
  })
  it.skipIf(Object.keys(built).length === 0)('contains no workbench code', () => {
    const offenders = Object.entries(built)
      .filter(([, text]) => /storybook/i.test(text))
      .map(([path]) => path)
    expect(offenders).toEqual([])
  })
})

// The sections, as the preview's inline storySort lists them (Storybook reads that from
// the file's text, so it cannot import a shared list): the top-level strings of `order`.
export function storySections(preview: string): string[] {
  const order = /storySort:\s*\{\s*order:\s*(\[[^\n]*\])/.exec(preview)?.[1] ?? '[]'
  return [...order.replace(/\[[^[\]]*\]/g, (m, i) => (i === 0 ? m : '')).matchAll(/'([^']+)'/g)].map((m) => m[1])
}
const STORY_SECTIONS = storySections(readFileSync(path.resolve(process.cwd(), '.storybook/preview.tsx'), 'utf8'))

// Every story's title, from its meta (design-system-consolidation D3).
const stories = import.meta.glob<string>(['../**/*.stories.tsx', '../**/*.mdx'], { query: '?raw', import: 'default', eager: true })
export function metaTitle(source: string): string | null {
  return /(?:const meta\b[^=]*=\s*\{|export default \{|<Meta\s)[\s\S]{0,200}?title[:=]\s*['"]([^'"]+)['"]/.exec(source)?.[1] ?? null
}
const titles = Object.entries(stories).flatMap(([file, src]) => {
  const title = metaTitle(src)
  return title ? [[file.replace(/^\.\.\//, 'src/'), title] as const] : []
})

describe('workbench titles', () => {
  it('reads the sections from the preview', () => {
    expect(STORY_SECTIONS).toEqual(['Introduction', 'Guide', 'Proposals', 'Foundations', 'UI', 'Screens', 'Settings', 'Phone'])
  })

  it('finds the story titles', () => {
    expect(titles.length).toBeGreaterThan(100)
    expect(metaTitle("const meta: Meta = { title: 'UI/Badge', component: Badge }")).toBe('UI/Badge')
  })

  it('every story sits in a listed section', () => {
    expect(titles.filter(([, t]) => !STORY_SECTIONS.includes(t.split('/')[0])).map(([f, t]) => `${f}: ${t}`)).toEqual([])
  })

  it('titles are in sentence case, not a component name', () => {
    // "ActionMenu" is code; "Action menu" is a title. Acronyms (AI, PDF) stay.
    expect(titles.filter(([, t]) => /[a-z][A-Z]/.test(t)).map(([f, t]) => `${f}: ${t}`)).toEqual([])
  })
})
