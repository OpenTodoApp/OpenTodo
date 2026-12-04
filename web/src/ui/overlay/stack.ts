// Shared overlay plumbing (OpenSpec change `mobile-layout`, design D1): a stack so
// only the topmost overlay answers Escape, a reference-counted scroll lock for the
// page behind, and focus capture / restore. Kept free of React so it is unit-tested
// with plain objects.
import { useSyncExternalStore } from 'react'
import { raisesKeyboard, touchOnly } from '../../lib/keyboardLikely'
import { lastInputWasTap } from '../../lib/inputMode'
import { createSignal } from '../../lib/store'
import { composing } from '../../lib/composeKey'

interface Entry { id: number; onEscape: () => void }
const stack: Entry[] = []
let nextId = 1
let listening = false
// Who wants to know when a sheet opens or closes (the phone tab bar hides meanwhile).
const depth = createSignal()
const notifyDepth = depth.notify

function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || composing(e)) return
  const top = stack[stack.length - 1]
  if (!top) return
  // A field whose own suggestion list is open closes that list first (data-claims-escape).
  if (e.target instanceof Element && e.target.closest('[data-claims-escape]')) return
  // Capture phase on window: the topmost overlay wins over every other Escape
  // handler (detail panel, list selection) and nothing behind it reacts.
  e.preventDefault()
  e.stopPropagation()
  top.onEscape()
}

/** Registers an open overlay; returns its id and the function that removes it. */
export function pushOverlay(onEscape: () => void, target: Pick<Window, 'addEventListener'> | null = typeof window === 'undefined' ? null : window): { id: number; pop: () => void } {
  const entry = { id: nextId++, onEscape }
  stack.push(entry)
  notifyDepth()
  if (!listening && target) {
    target.addEventListener('keydown', onKey as EventListener, true)
    listening = true
  }
  return {
    id: entry.id,
    pop: () => {
      const i = stack.indexOf(entry)
      if (i >= 0) stack.splice(i, 1)
      notifyDepth()
    },
  }
}

/** Topmost overlay's Escape handler, for tests and for a manual dispatch. @internal */
export function escapeTop(): boolean {
  const top = stack[stack.length - 1]
  if (!top) return false
  top.onEscape()
  return true
}

export function overlayDepth(): number {
  return stack.length
}

/** How many overlays are open, live (app-shell "Phone navigation": the tab bar and the add button hide while a sheet is open). */
export function useOverlayDepth(): number {
  return useSyncExternalStore(depth.subscribe, overlayDepth, () => 0)
}

// ------------------------------------------------------------------ scroll lock

interface Lockable { style: { overflow: string } }
const locks = new Map<Lockable, { count: number; previous: string }>()

/** Keeps `el` (default: body) from scrolling until every lock is released. */
export function lockScroll(el: Lockable | null = typeof document === 'undefined' ? null : document.body): () => void {
  if (!el) return () => {}
  const cur = locks.get(el)
  if (cur) cur.count++
  else {
    locks.set(el, { count: 1, previous: el.style.overflow })
    el.style.overflow = 'hidden'
  }
  let released = false
  return () => {
    if (released) return
    released = true
    const l = locks.get(el)
    if (!l) return
    if (--l.count === 0) {
      el.style.overflow = l.previous
      locks.delete(el)
    }
  }
}

// ------------------------------------------------------------------ inert page

let inertCount = 0

/**
 * While a modal dialog or sheet is open, the app behind it is inert (accessibility-aa):
 * Tab, a screen reader's reading cursor and a pointer reach only the dialog, which is
 * portaled to the body outside `#root`. Reference-counted for stacked dialogs; a no-op
 * when the panel sits inside the app root or there is no root (tests).
 */
export function inertBehind(panel: Element | null): () => void {
  const app = typeof document === 'undefined' ? null : document.getElementById('root')
  if (!app || !panel || app.contains(panel)) return () => {}
  inertCount++
  app.inert = true
  let released = false
  return () => {
    if (released) return
    released = true
    if (--inertCount === 0) app.inert = false
  }
}

// ------------------------------------------------------------------ focus

interface Focusable { focus(opts?: FocusOptions): void; isConnected?: boolean; getAttribute?: (name: string) => string | null }

/**
 * A trigger that is unmounted while its overlay is open (the phone's tab bar and add
 * button, which leave the screen under every sheet) carries `data-focus-key`: when it
 * is gone at close, focus goes to the element with the same key once it is back.
 */
const FOCUS_KEY = 'data-focus-key'

/**
 * Remembers where focus should go back to when an overlay closes: the trigger when
 * one is given (Safari does not focus a clicked button), else the element focused
 * at open time. Focus is only moved back when nothing else took it meanwhile (the
 * overlay's own content was removed, so focus fell back to the body): a menu action
 * that opens an inline editor keeps the editor focused.
 */
export function captureFocus(
  trigger?: Focusable | null,
  doc: { activeElement: unknown; body?: unknown } | null = typeof document === 'undefined' ? null : document,
  inside?: (el: unknown) => boolean,
): () => void {
  const active = doc?.activeElement as Focusable | null
  // The overlay's own autofocused field is not where focus goes back to.
  const usable = active && active !== doc?.body && !(inside && inside(active))
  const back = trigger ?? (usable ? active : lastPressed) ?? null
  const key = back?.getAttribute?.(FOCUS_KEY) ?? null
  return () => {
    const now = doc?.activeElement
    const free = !now || now === doc?.body || (inside ? inside(now) : false)
    if (!free) return
    if (back && back.isConnected !== false && typeof back.focus === 'function') {
      back.focus({ preventScroll: true })
      return
    }
    if (key && typeof document !== 'undefined') refocusByKey(key)
  }
}

// The keyed trigger comes back with the next render after the last overlay closed:
// looked for over a few frames, and focused only while nothing else took focus.
function refocusByKey(key: string, tries = 3): void {
  requestAnimationFrame(() => {
    const now = document.activeElement
    if (now && now !== document.body) return
    const el = document.querySelector<HTMLElement>(`[${FOCUS_KEY}="${CSS.escape(key)}"]`)
    // Not a control that is out of reach (the add button moved away while scrolling).
    if (el && el.tabIndex >= 0 && !el.closest('[aria-hidden="true"], [inert]')) el.focus({ preventScroll: true })
    else if (tries > 1) refocusByKey(key, tries - 1)
  })
}

// Safari (and touch taps) do not focus a pressed button, so the element that opened
// a dialog is remembered from the last press.
let lastPressed: Focusable | null = null
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', (e) => {
    const el = (e.target as Element | null)?.closest?.('button, a[href], [role="button"], [tabindex]:not([tabindex="-1"])')
    lastPressed = el && !el.closest('[data-overlay-root]') ? (el as unknown as Focusable) : lastPressed
  }, true)
  // A dialog opened from the keyboard returns to the focused element, never to an old press.
  document.addEventListener('keydown', () => { lastPressed = null }, true)
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]'

/** `data-autofocus` value of a picker's search field: focused on open only where a key can be pressed. */
const KEYBOARD_ONLY = 'keyboard'

/** A destructive control (a danger button): never where focus lands on open (state-fixes). */
const DESTRUCTIVE = '.ui-btn--danger'

/** The element an overlay hands focus to: an [autofocus] element, else the first focusable that is neither Close nor destructive. */
function entryOf(panel: HTMLElement): HTMLElement | undefined {
  return panel.querySelector<HTMLElement>('[autofocus], [data-autofocus]')
    ?? [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].find((el) => !el.hasAttribute('data-overlay-close') && !el.matches(DESTRUCTIVE))
}

/**
 * Moves focus into `panel`: an [autofocus] element, else the first focusable, else the panel.
 * On a device without a keyboard (touch-sheet-focus) a text field takes focus only when
 * it asks for it (`autoFocus`, `data-autofocus`): the sheet is for typing. A field that
 * is merely first, or a picker's search field (`pickerField()`), leaves focus on the
 * panel, so the on-screen keyboard stays down over the choices.
 */
export function focusInto(panel: HTMLElement) {
  if (panel.contains(document.activeElement)) return
  const first = entryOf(panel)
  // An overlay a tap opened rests on itself, so no choice is marked before a finger picks one
  // (state-fixes); one a key opened starts on its first choice. A field that asks for focus gets it.
  const tapped = lastInputWasTap() && !(first && asks(first))
  ;(tapped || waits(first) ? panel : first ?? panel).focus({ preventScroll: true })
}

/** Whether a control asked for focus on open (`autoFocus`, `data-autofocus` other than a picker field's). */
const asks = (el: HTMLElement): boolean => el.hasAttribute('autofocus') || (el.hasAttribute('data-autofocus') && el.getAttribute('data-autofocus') !== KEYBOARD_ONLY)

/** Whether `first` is a text field that did not ask for focus, on a device without a keyboard. */
function waits(first: HTMLElement | null | undefined): boolean {
  if (!first || !raisesKeyboard(first)) return false
  return !asks(first) && touchOnly()
}

/**
 * Props of a picker's search field (touch-sheet-focus): it takes focus on open where
 * there is a keyboard; on a touch-only device the list or calendar under it is what
 * the person came for, and the field waits for a tap.
 */
export function pickerField(): { autoFocus: boolean; 'data-autofocus': string } {
  return { autoFocus: !touchOnly(), 'data-autofocus': KEYBOARD_ONLY }
}

/**
 * A picker that arrives in an overlay already open (a menu's second step) on a
 * touch-only device: its field stays unfocused, so focus rests on the overlay itself
 * instead of falling to the page behind when the first step's controls are removed.
 */
export function restInOverlay(content: HTMLElement | null) {
  const panel = content?.closest<HTMLElement>('[data-overlay]')
  if (!panel || !touchOnly() || panel.contains(document.activeElement)) return
  panel.focus({ preventScroll: true })
}

/**
 * Content that arrives after its overlay opened (a review still being prepared on open):
 * while focus rests on the overlay itself, it moves to the content's first control, as
 * it would have on open, so the content's own keys (Enter applies) reach it.
 */
export function focusArrived(content: HTMLElement | null) {
  const panel = content?.closest<HTMLElement>('[data-overlay]')
  if (!content || !panel || document.activeElement !== panel) return
  const first = content.querySelector<HTMLElement>('[autofocus], [data-autofocus]') ?? content.querySelector<HTMLElement>(FOCUSABLE)
  if (!waits(first)) first?.focus({ preventScroll: true })
}

/** Keeps Tab and Shift+Tab inside `panel`. */
export function trapTab(e: KeyboardEvent | React.KeyboardEvent, panel: HTMLElement) {
  if (e.key !== 'Tab') return
  // From the panel itself (focus rested there on open), Tab goes where focus would have gone.
  if (!e.shiftKey && document.activeElement === panel) {
    const first = entryOf(panel)
    if (first) { e.preventDefault(); first.focus(); return }
  }
  const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null || el === document.activeElement)
  if (items.length === 0) { e.preventDefault(); return }
  const first = items[0], last = items[items.length - 1]
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
}

// ------------------------------------------------------------------ viewport

const WIDE = '(min-width: 40rem)'
const FINE = '(pointer: fine)'
const subscribers = new Map<string, (cb: () => void) => () => void>()
function mediaSubscriber(query: string) {
  let fn = subscribers.get(query)
  if (!fn) {
    fn = (cb: () => void) => {
      const mq = window.matchMedia(query)
      mq.addEventListener('change', cb)
      return () => mq.removeEventListener('change', cb)
    }
    subscribers.set(query, fn)
  }
  return fn
}

/** False below 640 px, where popovers open as bottom sheets and dialogs full screen. */
export function useWide(): boolean {
  return useSyncExternalStore(mediaSubscriber(WIDE), () => window.matchMedia(WIDE).matches, () => true)
}

/** True with a mouse or trackpad (first-run "Empty states name the action first"): key hints are printed only then. */
export function useFinePointer(): boolean {
  return useSyncExternalStore(mediaSubscriber(FINE), () => window.matchMedia(FINE).matches, () => false)
}

/** Room kept between the focused field and the keyboard (ios-keyboard-bar D2). */
export const KEYBOARD_GAP = 12

/** The nearest ancestor that scrolls vertically, else null (the document). */
function scrollerOf(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const y = getComputedStyle(p).overflowY
    if ((y === 'auto' || y === 'scroll') && p.scrollHeight > p.clientHeight) return p
  }
  return null
}

/**
 * Keeps the focused field visible above the keyboard (ios-keyboard-bar D2): its own
 * scroller (a sheet, a panel, the page) moves by the shortfall plus KEYBOARD_GAP, so the
 * document behind a sheet stays still. A field taller than the room shows its top.
 */
export function keepAboveKeyboard(el: HTMLElement, vv: { offsetTop: number; height: number }): void {
  const r = el.getBoundingClientRect()
  const top = vv.offsetTop + KEYBOARD_GAP
  const bottom = vv.offsetTop + vv.height - KEYBOARD_GAP
  const by = r.height > bottom - top ? r.top - top : r.bottom > bottom ? r.bottom - bottom : r.top < top ? r.top - top : 0
  if (!by) return
  const scroller = scrollerOf(el)
  if (scroller) scroller.scrollTop += by
  else el.scrollIntoView({ block: 'nearest' })
}

/**
 * The on-screen keyboard (design D2): publishes how much of the layout viewport it
 * covers as `--vv-bottom`, so bottom sheets sit above it, and keeps the focused field
 * above it (keepAboveKeyboard) when it opens or changes height. Installed once at startup.
 */
export function watchVisualViewport(): () => void {
  const vv = typeof window === 'undefined' ? undefined : window.visualViewport
  if (!vv) return () => {}
  let keyboard = false
  const update = () => {
    // The height sheets are laid out in. Chrome on iPhone shrinks the page itself for
    // the keyboard while window.innerHeight can still hold the full height: counting the
    // keyboard there too lifts a sheet a second time, up to the top of the screen.
    const page = document.documentElement.clientHeight
    const layout = page > 0 ? Math.min(window.innerHeight, page) : window.innerHeight
    const covered = Math.max(0, layout - (vv.height + vv.offsetTop))
    document.documentElement.style.setProperty('--vv-bottom', `${Math.round(covered)}px`)
    // The keyboard closed (issue #724): Safari on iOS can leave the document scrolled
    // where it moved the focused field to, with a strip of nothing under the app. The
    // app scrolls inside its own regions, so a document no taller than the window goes
    // back to the top; a pinch zoom (scale above 1) is the person's own and is left alone.
    const open = window.innerHeight - vv.height > 80
    const fits = (document.scrollingElement?.scrollHeight ?? 0) <= window.innerHeight + 1
    if (keyboard && !open && fits && vv.scale <= 1.01 && (window.scrollX || window.scrollY)) window.scrollTo(0, 0)
    keyboard = open
    const el = document.activeElement as HTMLElement | null
    // The touch title editor keeps its Save and Cancel in view with its field (touch-title-editing D4),
    // and a composer its send button: the row under the field was cut by the keyboard on a phone's task page.
    if (el && el.matches?.('input, textarea, select, [contenteditable="true"]')) keepAboveKeyboard(el.closest<HTMLElement>('[data-inline-compact], [data-composer-frame]') ?? el, vv)
  }
  vv.addEventListener('resize', update)
  vv.addEventListener('scroll', update)
  // The page can change height after the last viewport event; measure again then.
  window.addEventListener('resize', update)
  return () => {
    vv.removeEventListener('resize', update)
    vv.removeEventListener('scroll', update)
    window.removeEventListener('resize', update)
  }
}
