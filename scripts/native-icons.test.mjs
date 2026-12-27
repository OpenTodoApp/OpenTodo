import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { NAMES, kotlin, toPath } from './native-icons.mjs'

test('turns SVG shapes into path data', () => {
  assert.equal(toPath('<path d="M3 9h18" />'), 'M3 9h18')
  assert.equal(toPath('<line x1="4" x2="20" y1="9" y2="9" />'), 'M4 9L20 9')
  assert.equal(toPath('<circle cx="12" cy="12" r="10" />'), 'M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0')
  assert.equal(toPath('<rect width="20" height="5" x="2" y="3" />'), 'M2 3h20v5h-20z')
  assert.match(toPath('<rect width="20" height="5" x="2" y="3" rx="1" />'), /^M3 3h18a1 1 0 0 1 1 1/)
  assert.throws(() => toPath('<text x="1" />'))
})

test('draws every icon the sidebar view can give', () => {
  const src = ['web/src/app/sidebarDestinations.tsx', 'web/src/app/surfaces/sidebarView.ts', 'web/src/app/builtinViews.ts']
    .map((f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')).join('\n')
  const named = new Set([...src.matchAll(/icon: '([a-z0-9-]+)'/g), ...src.matchAll(/(?:waiting|someday|assigned): '([a-z0-9-]+)'/g)].map((m) => m[1]))
  assert.ok(named.size > 15, 'the sidebar view names its icons as before')
  const frames = ['inbox', 'calendar-check', 'calendar-days']
  for (const n of named) assert.ok(NAMES.includes(n) || frames.includes(n), `${n} has no Android drawing: add it to NAMES`)
})

test('writes a Kotlin table and refuses a name Lucide lacks', () => {
  const icons = Object.fromEntries(NAMES.map((n) => [n, '<path d="M1 1h2" />']))
  assert.match(kotlin(icons), /"hash" to listOf\("M1 1h2"\)/)
  assert.throws(() => kotlin({}), /not in web/)
})
