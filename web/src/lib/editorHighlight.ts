// Syntax colours in the editor's code blocks (OpenSpec change notes-writing, design
// D5). A decoration plugin: the text of a block is never changed. lowlight and each
// highlight.js grammar are separate chunks, loaded from the app's own server the
// first time a note shows a block in that language; until then the block is one
// colour and typing never waits. Results are cached per block node (nodes are
// immutable), so typing in one block re-highlights only that block.
import type { Node as PMNode } from 'prosemirror-model'
import { Plugin, PluginKey, type EditorState } from 'prosemirror-state'
import { Decoration, DecorationSet, type EditorView } from 'prosemirror-view'
import type { LanguageFn } from 'highlight.js'

type Lowlight = ReturnType<typeof import('lowlight').createLowlight>
type Loader = () => Promise<{ default: LanguageFn }>

// One explicit import per grammar, so the bundler makes one small chunk for each.
const GRAMMARS: Record<string, Loader> = {
  bash: () => import('highlight.js/lib/languages/bash'),
  c: () => import('highlight.js/lib/languages/c'),
  cpp: () => import('highlight.js/lib/languages/cpp'),
  csharp: () => import('highlight.js/lib/languages/csharp'),
  css: () => import('highlight.js/lib/languages/css'),
  diff: () => import('highlight.js/lib/languages/diff'),
  dockerfile: () => import('highlight.js/lib/languages/dockerfile'),
  go: () => import('highlight.js/lib/languages/go'),
  ini: () => import('highlight.js/lib/languages/ini'),
  java: () => import('highlight.js/lib/languages/java'),
  javascript: () => import('highlight.js/lib/languages/javascript'),
  json: () => import('highlight.js/lib/languages/json'),
  kotlin: () => import('highlight.js/lib/languages/kotlin'),
  lua: () => import('highlight.js/lib/languages/lua'),
  makefile: () => import('highlight.js/lib/languages/makefile'),
  markdown: () => import('highlight.js/lib/languages/markdown'),
  nginx: () => import('highlight.js/lib/languages/nginx'),
  php: () => import('highlight.js/lib/languages/php'),
  powershell: () => import('highlight.js/lib/languages/powershell'),
  python: () => import('highlight.js/lib/languages/python'),
  ruby: () => import('highlight.js/lib/languages/ruby'),
  rust: () => import('highlight.js/lib/languages/rust'),
  scss: () => import('highlight.js/lib/languages/scss'),
  sql: () => import('highlight.js/lib/languages/sql'),
  swift: () => import('highlight.js/lib/languages/swift'),
  typescript: () => import('highlight.js/lib/languages/typescript'),
  xml: () => import('highlight.js/lib/languages/xml'),
  yaml: () => import('highlight.js/lib/languages/yaml'),
}

const ALIASES: Record<string, string> = {
  sh: 'bash', shell: 'bash', zsh: 'bash', console: 'bash',
  h: 'c', 'c++': 'cpp', cc: 'cpp', hpp: 'cpp', cs: 'csharp', 'c#': 'csharp',
  patch: 'diff', docker: 'dockerfile', toml: 'ini', golang: 'go',
  js: 'javascript', jsx: 'javascript', mjs: 'javascript', cjs: 'javascript',
  ts: 'typescript', tsx: 'typescript', kt: 'kotlin', make: 'makefile', mk: 'makefile',
  md: 'markdown', ps1: 'powershell', pwsh: 'powershell', py: 'python', rb: 'ruby', rs: 'rust',
  yml: 'yaml', html: 'xml', svg: 'xml', xhtml: 'xml', plist: 'xml',
}

/** The grammar a block's language names, or null when the app has none for it. */
export function grammarOf(lang: string): string | null {
  const key = lang.trim().toLowerCase()
  const name = ALIASES[key] ?? key
  return Object.hasOwn(GRAMMARS, name) ? name : null
}

/** Blocks longer than this stay one colour: a regex grammar on a huge block is slow. */
export const MAX_HIGHLIGHT = 20_000

// Loaded code, not anyone's data: nothing to reset when the account changes.
const engine: { lowlight: Lowlight | null } = { lowlight: null }
const loading = new Map<string, Promise<void>>()

/** Loads lowlight and one grammar; resolves when the grammar can be used. */
export function loadGrammar(name: string): Promise<void> {
  let p = loading.get(name)
  if (!p) {
    p = (async () => {
      const [{ createLowlight }, grammar] = await Promise.all([import('lowlight'), GRAMMARS[name]()])
      engine.lowlight ??= createLowlight()
      if (!engine.lowlight.registered(name)) engine.lowlight.register(name, grammar.default)
    })()
    // A failed load (offline before the chunk was cached) may be tried again later.
    p.catch(() => loading.delete(name))
    loading.set(name, p)
  }
  return p
}

const ready = (name: string) => !!engine.lowlight?.registered(name)

/** A coloured run of a block's text: offsets in the text and its class names. */
export interface Run { from: number; to: number; className: string }

interface HastNode { type: string; value?: string; properties?: { className?: unknown }; children?: HastNode[] }

/** The coloured runs of `text` in a loaded grammar (nested runs are listed too). */
export function highlightRuns(name: string, text: string): Run[] {
  const lowlight = engine.lowlight
  if (!lowlight || !ready(name)) return []
  const out: Run[] = []
  let at = 0
  const walk = (node: HastNode) => {
    if (node.type === 'text') { at += node.value?.length ?? 0; return }
    const start = at
    for (const child of node.children ?? []) walk(child)
    const cls = node.properties?.className
    if (node.type === 'element' && Array.isArray(cls) && cls.length && at > start) out.push({ from: start, to: at, className: cls.join(' ') })
  }
  walk(lowlight.highlight(name, text) as unknown as HastNode)
  return out
}

const cache = new WeakMap<PMNode, Run[]>()

function blockRuns(node: PMNode, name: string): Run[] {
  let runs = cache.get(node)
  if (!runs) {
    runs = highlightRuns(name, node.textContent)
    cache.set(node, runs)
  }
  return runs
}

/** The decorations of every code block whose grammar is loaded; `missing` collects the others. */
export function highlightDecorations(doc: PMNode, missing?: Set<string>): Decoration[] {
  const out: Decoration[] = []
  doc.descendants((node, pos) => {
    if (node.type.name === 'code_block') {
      const name = grammarOf(String(node.attrs.lang ?? ''))
      if (name && node.textContent.length <= MAX_HIGHLIGHT) {
        if (ready(name)) {
          for (const r of blockRuns(node, name)) out.push(Decoration.inline(pos + 1 + r.from, pos + 1 + r.to, { class: r.className }))
        } else missing?.add(name)
      }
      return false
    }
    // Only containers can hold a code block; a paragraph's text is never walked.
    return !node.isTextblock
  })
  return out
}

export const highlightKey = new PluginKey<DecorationSet>('code-highlight')

function build(state: EditorState, view: EditorView | null): DecorationSet {
  const missing = new Set<string>()
  const set = DecorationSet.create(state.doc, highlightDecorations(state.doc, missing))
  for (const name of missing) {
    void loadGrammar(name).then(() => {
      if (view && !view.isDestroyed) view.dispatch(view.state.tr.setMeta(highlightKey, true))
    }, () => {})
  }
  return set
}

/** The plugin: rebuilt when the document changes or a grammar arrives. */
export function highlightPlugin(): Plugin<DecorationSet> {
  let current: EditorView | null = null
  return new Plugin<DecorationSet>({
    key: highlightKey,
    state: {
      init: (_, state) => build(state, null),
      apply: (tr, prev, _old, state) => (tr.docChanged || tr.getMeta(highlightKey) ? build(state, current) : prev),
    },
    view: (view) => {
      current = view
      // The first build had no view to tell when a grammar arrives: ask again now.
      const missing = new Set<string>()
      highlightDecorations(view.state.doc, missing)
      for (const name of missing) {
        void loadGrammar(name).then(() => {
          if (!view.isDestroyed) view.dispatch(view.state.tr.setMeta(highlightKey, true))
        }, () => {})
      }
      return { destroy: () => { if (current === view) current = null } }
    },
    props: { decorations: (state) => highlightKey.getState(state) },
  })
}
