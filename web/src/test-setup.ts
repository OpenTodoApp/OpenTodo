import 'fake-indexeddb/auto'
import { afterAll, afterEach, beforeEach, vi } from 'vitest'
import { resetModuleState } from './lib/moduleState'
import { teardown } from './test/teardown'

// Module-level state (clocks, caches, stores) starts fresh in every test: each
// stateful module registers its reset with src/lib/moduleState.ts. The clock is
// one of them: received ops move it forward (the clock's receive rule), so a test
// that applies ops stamped in the future would otherwise push the next test's
// local edits past the timestamps it chose.
beforeEach(resetModuleState)

// happy-dom drops the first element DOMPurify returns and the children of an SVG (a
// real browser keeps both: OpenSpec change drawing-sanitizer, D3), so tests run the
// real sanitizer behind a throwaway first element.
vi.mock('dompurify', async (real) => {
  const purify = ((await real()) as { default: { sanitize: (html: string, cfg: object) => string; addHook: (...a: unknown[]) => void } }).default
  return { default: { addHook: purify.addHook.bind(purify), sanitize: (html: string, cfg: object) => purify.sanitize(`<i></i>${html}`, cfg) } }
})

// A browser fires `selectionchange` only when the selection changed, and queues it
// (https://w3c.github.io/selection-api/#selectionchange-event). happy-dom fires it
// synchronously on every Selection.collapse() or extend(), changed or not. ProseMirror
// writes a range as collapse() then extend(), so it read its own half-written selection
// back, wrote the range again, and recursed until the stack overflowed (prosemirror-view
// 1.43.1 on). Fire it as a browser does.
if (typeof document !== 'undefined') {
  const dispatch = document.dispatchEvent.bind(document)
  const selection = document.getSelection()
  const at = () => [selection?.anchorNode, selection?.anchorOffset, selection?.focusNode, selection?.focusOffset]
  let last = at()
  let queued = false
  document.dispatchEvent = (event: Event) => {
    if (event.type !== 'selectionchange') return dispatch(event)
    const now = at()
    if (now.every((v, i) => v === last[i])) return true
    last = now
    if (!queued) {
      queued = true
      queueMicrotask(() => {
        queued = false
        dispatch(new Event('selectionchange'))
      })
    }
    return true
  }
}

// No test reaches the network (OpenSpec web-lint-and-test-hygiene). Unless a test
// mocks fetch itself (vi.stubGlobal('fetch', ...), vi.spyOn(globalThis, 'fetch')),
// a request rejects, is recorded, and fails the test that made it, naming the URL.
// Without this, happy-dom sends relative URLs to http://localhost:3000.
const unexpected: string[] = []

function describeRequest(input: RequestInfo | URL, init?: RequestInit): string {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  const method = init?.method ?? (typeof input === 'object' && 'method' in input ? input.method : 'GET')
  return `${method} ${url}`
}

export const unexpectedFetch = ((input: RequestInfo | URL, init?: RequestInit) => {
  const request = describeRequest(input, init)
  unexpected.push(request)
  return Promise.reject(new TypeError(`Unexpected network request in a test: ${request}. Mock fetch in this test.`))
}) as typeof fetch

globalThis.fetch = unexpectedFetch
if (typeof window !== 'undefined') window.fetch = unexpectedFetch

function report(): void {
  if (unexpected.length === 0) return
  const list = unexpected.splice(0)
  throw new Error(`Unexpected network request(s) in a test; mock fetch explicitly:\n  ${list.join('\n  ')}`)
}

// First after every test, while the file's mocks still answer (vite.config.ts runs
// after-hooks in the order they are declared, `sequence.hooks: 'list'`, so these two
// come before the file's own): unmount every render, real timers, stop background
// work, close and delete the local databases (test/teardown.ts); then the network check.
afterEach(teardown)
afterEach(report)
afterAll(report)

// Quick-add vocabularies other than English load with their language (lazy-quick-add-vocabularies):
// tests read every language synchronously, so they start loaded, in the bundled order.
{
  const { loadVocabularies, VOCABULARY_LANGUAGES } = await import('./lib/nlp/vocab')
  for (const code of VOCABULARY_LANGUAGES) await loadVocabularies([code])
}
