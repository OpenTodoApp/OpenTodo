// Opening the command bar (OpenSpec changes search-and-command-palette D1 and
// moments-and-onboarding D7, D11), owned by the Shell: Ctrl/⌘+K opens it in Search
// from everywhere, also while typing, except in the notes editor where the keys insert
// a link; `q` focuses the list's quick add where there is one and otherwise opens the
// bar in Add mode. "Log a win" (today-closed-list D6) opens it in Add with "Log as
// done" on. The bar is a lazy chunk, loaded on the first open; its search index is
// prepared before that, in idle moments once the page has been left alone
// (PaletteWarmer, list-rendering-at-scale D6).
import { useEffect, useState } from 'react'
import { overlayDepth } from '../../ui'
import { listState } from '../listActions'
import { openQuickAddPanel } from '../QuickAddPanel'
import { useShortcutScope } from '../shortcuts'
import { logWinRequest } from '../signals'

/** How long the page is left alone before the bar's search index is prepared, in ms. */
const WARM_AFTER_MS = 2000
const INPUTS = ['keydown', 'pointerdown', 'wheel', 'touchstart'] as const

export function useCommandBar() {
  const [open, setOpen] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [mode, setMode] = useState<'search' | 'add'>('search')
  const [win, setWin] = useState(false)
  // The text the bar opens with: native search's, for its Search and commands (native-search D3).
  const [text, setText] = useState<string | undefined>()
  const show = (m: 'search' | 'add', asWin = false, with_?: string) => { setMode(m); setWin(asWin); setText(with_); setLoaded(true); setOpen(true) }
  // `q` and the sidebar's Add task (add-task-button D1): the list's own quick add, with its view's defaults, else the bar in Add mode.
  const quickAdd = () => { if (!listState()?.focusQuickAdd(null) && !openQuickAddPanel()) show('add') }
  useEffect(() => logWinRequest.subscribe(() => { logWinRequest.take(); show('add', true) }), [])
  const [warm, setWarm] = useState(false)
  // Once the page has been left alone for a moment (no key or press), so the work
  // never runs in front of an interaction that follows another.
  useEffect(() => {
    let cancelIdle = () => {}
    let timer: ReturnType<typeof setTimeout>
    const start = () => {
      stopListening()
      if (typeof requestIdleCallback !== 'function') return setWarm(true)
      const h = requestIdleCallback(() => setWarm(true))
      cancelIdle = () => cancelIdleCallback(h)
    }
    const quiet = () => { clearTimeout(timer); timer = setTimeout(start, WARM_AFTER_MS) }
    const stopListening = () => { for (const type of INPUTS) window.removeEventListener(type, quiet, true) }
    for (const type of INPUTS) window.addEventListener(type, quiet, { capture: true, passive: true })
    quiet()
    return () => { clearTimeout(timer); stopListening(); cancelIdle() }
  }, [])
  useShortcutScope('global', {
    'global.palette': (e) => {
      if ((e.target as HTMLElement | null)?.closest?.('[data-notes-editor], .ProseMirror')) return false
      show('search')
    },
    // Global entries reach open dialogs: those keep the key.
    'list.quick-add': () => {
      if (overlayDepth() > 0) return false
      quickAdd()
    },
    // The same popup from every screen (GitHub issue 2133); the screen still gives its defaults.
    'list.quick-add-bar': () => {
      if (overlayDepth() > 0) return false
      show('add')
    },
  })
  return {
    open, loaded, mode, win, text, openSearch: () => show('search'), searchFor: (t: string) => show('search', false, t), quickAdd, close: () => setOpen(false),
    /** Prepare the search index now (PaletteWarmer); false again once it is done. */
    warm: warm && !open, warmed: () => setWarm(false),
  }
}
