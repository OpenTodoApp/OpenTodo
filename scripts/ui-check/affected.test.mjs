// Which stories a pull request compares (OpenSpec ci-shorter-pr D1).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { affectedStories, shardsFor } from './affected.mjs'

const story = (id, importPath, tags = []) => [id, { id, type: 'story', importPath, tags }]
const entries = Object.fromEntries([
  story('ui-button--default', './src/ui/Button.stories.tsx'),
  story('screens-inbox--default', './src/app/inbox.stories.tsx'),
  story('screens-rtl--arabic', './src/app/rtl.stories.tsx'),
  story('proposals-x--a', './src/proposals/x.stories.tsx', ['no-visual']),
])
const imports = {
  './.storybook/preview.tsx': ['./src/index.css', './src/lib/i18n/catalog.ts'],
  './src/lib/i18n/catalog.ts': ['./src/locales/ar.json'],
  './src/ui/Button.stories.tsx': ['./src/ui/Button.tsx'],
  './src/app/inbox.stories.tsx': ['./src/app/Inbox.tsx'],
  './src/app/Inbox.tsx': ['./src/ui/Button.tsx', './src/ui/icon.svg?raw', './src/app/Inbox.tsx'],
  './src/app/rtl.stories.tsx': [],
  './src/ui/Button.tsx': ['./src/generated/help.json'],
  './src/proposals/x.stories.tsx': ['./src/proposals/X.tsx'],
}
const modules = new Map(Object.keys(imports).map((id) => [id, []]))
for (const [from, to] of Object.entries(imports)) for (const id of to) modules.set(id, [...(modules.get(id) ?? []), { moduleName: from }])
const stats = { modules: [...modules].map(([id, reasons]) => ({ id, reasons })) }
const source = (path) => (path.includes('rtl') ? "globals: { locale: 'ar' }" : '')
const run = (...files) => affectedStories(files, { stats, entries, source })

const cases = [
  ['a component: every story that shows it', ['web/src/ui/Button.tsx'], ['ui-button--default', 'screens-inbox--default']],
  ['a screen: only its own story', ['web/src/app/Inbox.tsx'], ['screens-inbox--default']],
  ['a file imported with a query', ['web/src/ui/icon.svg'], ['screens-inbox--default']],
  ['the styles: all', ['web/src/index.css'], null],
  ['the docs: the stories that show the in-app help', ['docs/switch/vikunja.md'], ['ui-button--default', 'screens-inbox--default']],
  ['a web worker: all', ['web/src/lib/theme/compute.worker.ts'], null],
  ['the workbench: all', ['web/.storybook/main.ts'], null],
  ['a dependency: all', ['web/src/app/Inbox.tsx', 'web/package-lock.json'], null],
  ['a picture the graph no longer has: all', ['web/src/app/gone.png'], null],
  ['a catalog: the stories in that language', ['web/src/locales/ar.json'], ['screens-rtl--arabic']],
  ['a catalog no story shows', ['web/src/locales/pl.json', 'web/src/locales/messages.json'], []],
  ['tests, their data and code no story imports', ['web/src/ui/Button.test.tsx', 'web/src/lib/a.vectors.json', 'web/src/app/App.tsx', 'internal/sync/ops.go'], []],
  ['a new baseline: its story', ['web/src/ui/__screenshots__/ui-button--default--dark-375.png'], ['ui-button--default']],
  ['a story without a baseline', ['web/src/proposals/X.tsx'], []],
]
for (const [name, files, want] of cases) test(name, () => assert.deepEqual(run(...files), want))

test('few stories take one runner, all of them three', () => {
  assert.deepEqual([0, 1, 300, 301, 900, 2000].map((n) => shardsFor(n).length), [1, 1, 1, 2, 3, 3])
})
