// @vitest-environment happy-dom
// The shortcut dispatcher (OpenSpec change ux-overhaul, keyboard-shortcuts "One
// shortcut registry with scopes"): table-driven per scope from the registry, plus
// the resolution rules: innermost scope wins and runs once, an inactive scope does
// nothing, overrides order siblings, sequences share the `g` prefix with the Vim
// layer, text fields keep single keys, a handler can fall through.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { chordsOf, SHORTCUTS, type Shortcut, type ShortcutScope } from '../../lib/shortcuts'
import { isCharacterKey, setSingleKeys } from '../../lib/singleKeys'
import { armGPrefix, clearPrefix, dispatch, holdPrefix, installShortcutDispatcher, isActivationTarget, isPrefixPending, pendingContinuations, pendingPrefix, registerShortcutScope, resetShortcutScopes, runShortcut, type ScopeFrame, subscribePrefix } from './dispatch'

type Mods = Pick<KeyboardEventInit, 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'code' | 'isComposing'>

function press(key: string, mods: Mods = {}, target: EventTarget = document.body): KeyboardEvent {
  const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...mods })
  target.dispatchEvent(e)
  return e
}

/** Presses that type a registry chord sequence; returns the events (the last one ran the action). */
function pressChord(seq: ReturnType<typeof chordsOf>[number]): KeyboardEvent[] {
  return seq.map((c) => {
    const key = c.key === 'escape' ? 'Escape' : c.key === 'enter' ? 'Enter' : c.key === 'tab' ? 'Tab' : c.key === 'delete' ? 'Delete' : c.key === 'backspace' ? 'Backspace'
      : c.key === 'arrowup' ? 'ArrowUp' : c.key === 'arrowdown' ? 'ArrowDown' : c.key === 'arrowleft' ? 'ArrowLeft' : c.key === 'arrowright' ? 'ArrowRight'
      : c.key === 'contextmenu' ? 'ContextMenu' : c.key === 'f2' ? 'F2' : c.key === 'f10' ? 'F10' : c.shift && /^[a-z]$/.test(c.key) ? c.key.toUpperCase() : c.key
    return press(key, { ctrlKey: c.ctrl === 'ctrl' || c.ctrl === 'either', metaKey: c.ctrl === 'meta', altKey: c.alt, shiftKey: c.shift })
  })
}

let release = () => {}
beforeEach(() => { release = installShortcutDispatcher() })
afterEach(() => { release(); resetShortcutScopes(); vi.restoreAllMocks() })

const dispatched = SHORTCUTS.filter((s) => !s.note && !s.local)
const scopes = [...new Set(dispatched.map((s) => s.scope))] as ShortcutScope[]

describe.each(scopes)('scope %s', (scope) => {
  const entries = dispatched.filter((s) => s.scope === scope)
  it.each(entries.map((s) => [s.id, s] as [string, Shortcut]))('%s runs once per chord and claims the key', (_id, entry) => {
    const ran: string[] = []
    const frame: ScopeFrame = { scope, view: entry.views?.[0], handlers: { [entry.id]: () => { ran.push(entry.id) } } }
    const off = registerShortcutScope(frame)
    for (const seq of chordsOf(entry)) {
      ran.length = 0
      const events = pressChord(seq)
      expect(ran, `${entry.id} on ${seq.map((c) => c.key).join(' ')}`).toEqual([entry.id])
      expect(events[events.length - 1].defaultPrevented).toBe(!entry.passive)
      expect(isPrefixPending()).toBe(false)
    }
    off()
  })
})

describe('resolution', () => {
  it('the innermost scope wins and the action runs once (panel priority over the list)', () => {
    const ran: string[] = []
    const panel = document.createElement('aside')
    const button = document.createElement('button')
    panel.append(button)
    document.body.append(panel)
    registerShortcutScope({ scope: 'list', handlers: { 'list.priority': () => { ran.push('list') } } })
    registerShortcutScope({ scope: 'panel', within: () => panel, handlers: { 'panel.priority': () => { ran.push('panel') } } })
    button.focus()
    press('1', {}, button)
    expect(ran).toEqual(['panel'])
    // Focus outside the panel: the panel scope is not active, the list's action runs.
    button.blur()
    press('1')
    expect(ran).toEqual(['panel', 'list'])
  })

  it('a scope that is not on screen does nothing and logs no error', () => {
    const error = vi.spyOn(console, 'error')
    const e = press('c')
    expect(e.defaultPrevented).toBe(false)
    expect(error).not.toHaveBeenCalled()
  })

  it('an overriding sibling runs first: `a` adds a card on a board, a subtask in a list', () => {
    const ran: string[] = []
    registerShortcutScope({ scope: 'list', handlers: { 'list.add-subtask': () => { ran.push('subtask') } } })
    press('a')
    expect(ran).toEqual(['subtask'])
    const off = registerShortcutScope({ scope: 'board', handlers: { 'board.add': () => { ran.push('card') } } })
    press('a')
    expect(ran).toEqual(['subtask', 'card'])
    off()
    press('a')
    expect(ran).toEqual(['subtask', 'card', 'subtask'])
  })

  it('a handler returning false lets the key fall through to the outer scope', () => {
    const ran: string[] = []
    registerShortcutScope({ scope: 'global', handlers: { 'global.sidebar': () => { ran.push('sidebar') } } })
    registerShortcutScope({ scope: 'calendar', handlers: { 'calendar.range-prev': () => { ran.push('calendar'); return false } } })
    press('[')
    expect(ran).toEqual(['calendar', 'sidebar'])
  })

  it('Shift+K skips an occurrence while Shift+S in a project still opens Share', () => {
    const ran: string[] = []
    registerShortcutScope({ scope: 'view', view: 'project', handlers: { 'project.share': () => { ran.push('share') } } })
    registerShortcutScope({ scope: 'list', handlers: { 'list.skip': () => { ran.push('skip') } } })
    press('K', { shiftKey: true })
    press('S', { shiftKey: true })
    expect(ran).toEqual(['skip', 'share'])
  })

  it('a `view` entry applies only in its view', () => {
    const ran: string[] = []
    registerShortcutScope({ scope: 'view', view: 'inbox', handlers: { 'project.share': () => { ran.push('share') } } })
    press('S', { shiftKey: true })
    expect(ran).toEqual([])
  })

  it('single keys stay out of text fields; entries marked `typing` still fire', () => {
    const ran: string[] = []
    const input = document.createElement('input')
    document.body.append(input)
    registerShortcutScope({ scope: 'list', handlers: { 'list.complete': () => { ran.push('c') }, 'list.escape': () => { ran.push('esc') } } })
    registerShortcutScope({ scope: 'global', handlers: { 'global.palette': () => { ran.push('palette') } } })
    press('c', {}, input)
    press('k', { ctrlKey: true }, input)
    press('Escape', {}, input)
    expect(ran).toEqual(['palette', 'esc'])
  })

  it('non-global scopes wait behind a dialog', () => {
    const ran: string[] = []
    const dialog = document.createElement('div')
    dialog.setAttribute('role', 'dialog')
    document.body.append(dialog)
    registerShortcutScope({ scope: 'list', handlers: { 'list.complete': () => { ran.push('c') } } })
    registerShortcutScope({ scope: 'global', handlers: { 'global.help': () => { ran.push('?') } } })
    press('c')
    press('?', { shiftKey: true })
    expect(ran).toEqual(['?'])
  })
})

describe('sequences', () => {
  it('`g` arms the prefix, the second key completes it, a stray key ends it', () => {
    const ran: string[] = []
    registerShortcutScope({ scope: 'global', handlers: { 'go.today': () => { ran.push('today') } } })
    registerShortcutScope({ scope: 'list', handlers: { 'list.complete': () => { ran.push('c') } } })
    const g = press('g')
    expect(g.defaultPrevented).toBe(true)
    expect(isPrefixPending()).toBe(true)
    press('t')
    expect(ran).toEqual(['today'])
    expect(isPrefixPending()).toBe(false)
    press('g')
    press('c')
    // `g c` is Completed; the list's `c` did not run.
    expect(ran).toEqual(['today'])
    press('g')
    press('z')
    expect(isPrefixPending()).toBe(false)
    press('c')
    expect(ran).toEqual(['today', 'c'])
  })

  it('the prefix expires on its own', () => {
    vi.useFakeTimers()
    registerShortcutScope({ scope: 'global', handlers: { 'go.today': () => {} } })
    press('g')
    expect(isPrefixPending()).toBe(true)
    vi.advanceTimersByTime(900)
    expect(isPrefixPending()).toBe(false)
    vi.useRealTimers()
  })

  it('the Vim layer shares the prefix: its capturing frame sees `g g`, navigation keeps `g t`', () => {
    const ran: string[] = []
    registerShortcutScope({ scope: 'global', handlers: { 'go.today': () => { ran.push('today') } } })
    registerShortcutScope({
      scope: 'vim', capture: true, handlers: {},
      any: (e) => {
        if (e.key === 'g' && isPrefixPending()) { ran.push('gg'); clearPrefix(); return true }
        return false
      },
    })
    press('g')
    press('g')
    expect(ran).toEqual(['gg'])
    expect(isPrefixPending()).toBe(false)
    press('g')
    press('t')
    expect(ran).toEqual(['gg', 'today'])
    armGPrefix()
    expect(isPrefixPending()).toBe(true)
    clearPrefix()
  })
})

describe('activation targets', () => {
  it('names the controls whose own Enter wins over an "open" shortcut', () => {
    const button = document.createElement('button')
    const link = document.createElement('a'); link.href = '/x'
    const div = document.createElement('div')
    const tab = document.createElement('div'); tab.setAttribute('role', 'tab')
    expect([button, link, div, tab, document.body, null].map(isActivationTarget)).toEqual([true, true, false, true, false, false])
  })
})

describe('frames', () => {
  it('a capturing frame runs before deeper scopes; `any` can consume a key or just watch it', () => {
    const ran: string[] = []
    registerShortcutScope({ scope: 'panel', handlers: { 'panel.escape': () => { ran.push('panel') } } })
    registerShortcutScope({ scope: 'list', capture: true, handlers: { 'list.dictate-stop': () => { ran.push('dictation') } }, any: (e) => { ran.push(`saw ${e.key}`) } })
    press('Escape')
    expect(ran).toEqual(['saw Escape', 'dictation'])
  })

  it('a paused frame is skipped, and modifier keys alone do nothing', () => {
    const ran: string[] = []
    let paused = true
    registerShortcutScope({ scope: 'list', paused: () => paused, handlers: { 'list.complete': () => { ran.push('c') } } })
    press('c')
    expect(ran).toEqual([])
    paused = false
    press('Shift', { shiftKey: true })
    press('c')
    expect(ran).toEqual(['c'])
  })

  it('dispatch() reports whether anything ran', () => {
    registerShortcutScope({ scope: 'list', handlers: { 'list.complete': () => {} } })
    expect(dispatch(new KeyboardEvent('keydown', { key: 'c', cancelable: true }))).toBe(true)
    expect(dispatch(new KeyboardEvent('keydown', { key: 'y', cancelable: true }))).toBe(false)
  })
})

describe('the pending prefix (shortcut-spotlight D1)', () => {
  it('tells subscribers when a sequence starts and ends', () => {
    const seen: number[] = []
    const off = subscribePrefix(() => seen.push(pendingPrefix().length))
    registerShortcutScope({ scope: 'global', handlers: { 'go.today': () => {} } })
    press('g')
    press('t')
    off()
    expect(seen).toEqual([1, 0])
  })

  it('expires after 800 ms unless held', () => {
    vi.useFakeTimers()
    try {
      registerShortcutScope({ scope: 'global', handlers: { 'go.today': () => {} } })
      press('g')
      vi.advanceTimersByTime(900)
      expect(isPrefixPending()).toBe(false)
      press('g')
      holdPrefix(true)
      vi.advanceTimersByTime(5000)
      expect(isPrefixPending()).toBe(true)
      clearPrefix()
    } finally { vi.useRealTimers() }
  })

  it('a held prefix still runs its second key late', () => {
    vi.useFakeTimers()
    try {
      const ran: string[] = []
      registerShortcutScope({ scope: 'global', handlers: { 'go.upcoming': () => { ran.push('upcoming') } } })
      press('g')
      holdPrefix(true)
      vi.advanceTimersByTime(3000)
      press('u')
      expect(ran).toEqual(['upcoming'])
      expect(isPrefixPending()).toBe(false)
    } finally { vi.useRealTimers() }
  })

  it('Esc while pending ends the sequence and never reaches the panel', () => {
    const ran: string[] = []
    registerShortcutScope({ scope: 'global', handlers: { 'go.today': () => {} } })
    registerShortcutScope({ scope: 'panel', handlers: { 'panel.escape': () => { ran.push('panel') } } })
    press('g')
    holdPrefix(true)
    press('Escape')
    expect(ran).toEqual([])
    expect(isPrefixPending()).toBe(false)
  })

  it('lists what can complete it: only entries with a handler, one per key', () => {
    registerShortcutScope({ scope: 'global', handlers: { 'go.today': () => {}, 'go.inbox': () => {}, 'go.projects': () => {} } })
    expect(pendingContinuations()).toEqual([])
    press('g')
    const ids = pendingContinuations().map((c) => c.entry.id)
    expect(ids.sort()).toEqual(['go.inbox', 'go.projects', 'go.today'])
    expect(pendingContinuations().find((c) => c.entry.id === 'go.projects')!.next).toMatchObject({ key: 'p', shift: true })
    clearPrefix()
  })

  it('a three-key sequence lists its named middle steps, then the choices (display-keys)', () => {
    const ran: string[] = []
    registerShortcutScope({ scope: 'list', handlers: { 'arrange.group-priority': () => { ran.push('group-priority') }, 'arrange.group-none': () => {}, 'arrange.order-title': () => {}, 'arrange.reverse': () => {} } })
    press('r')
    const first = pendingContinuations().map((c) => [c.next.key, c.entry.id])
    expect(first.sort()).toEqual([['g', 'arrange.group'], ['o', 'arrange.order'], ['r', 'arrange.reverse']])
    press('g')
    expect(pendingContinuations().map((c) => c.entry.id).sort()).toEqual(['arrange.group-none', 'arrange.group-priority'])
    // A choice the list does not offer is not listed and does nothing.
    expect(pendingContinuations().some((c) => c.entry.id === 'arrange.group-section')).toBe(false)
    press('p')
    expect(ran).toEqual(['group-priority'])
    expect(isPrefixPending()).toBe(false)
    press('r'); press('g'); press('s')
    expect(ran).toEqual(['group-priority'])
    expect(isPrefixPending()).toBe(false)
  })

  it('r does nothing on a list without Display options, and keys typed in a field stay text', () => {
    const ran: string[] = []
    registerShortcutScope({ scope: 'list', handlers: { 'list.deadline': () => { ran.push('deadline') } } })
    expect(press('r').defaultPrevented).toBe(false)
    expect(isPrefixPending()).toBe(false)
    registerShortcutScope({ scope: 'list', handlers: { 'arrange.reverse': () => { ran.push('reverse') } } })
    const input = document.createElement('input')
    document.body.append(input)
    expect(press('r', {}, input).defaultPrevented).toBe(false)
    press('r', {}, input)
    expect(ran).toEqual([])
    expect(isPrefixPending()).toBe(false)
    input.remove()
  })

  it('a dialog of its own does not mute the list behind the spotlight', () => {
    const ran: string[] = []
    const card = document.createElement('div')
    card.setAttribute('role', 'dialog')
    card.setAttribute('data-spotlight', '')
    document.body.append(card)
    registerShortcutScope({ scope: 'list', handlers: { 'list.down': () => { ran.push('down') } } })
    press('j')
    expect(ran).toEqual(['down'])
  })
})

describe('single-key shortcuts turned off (accessibility-aa, WCAG 2.2 2.1.4)', () => {
  afterEach(() => setSingleKeys(true))
  const run = (ids: string[]) => {
    const ran: string[] = []
    registerShortcutScope({ scope: 'global', handlers: Object.fromEntries(ids.map((id) => [id, () => { ran.push(id) }])) })
    return ran
  }

  it('a letter, a symbol or a g sequence does nothing; Ctrl+K still runs', () => {
    setSingleKeys(false)
    const ran = run(['list.quick-add', 'global.help', 'go.today', 'global.palette'])
    expect(press('q').defaultPrevented).toBe(false)
    press('?', { shiftKey: true })
    press('g'); press('t')
    expect(isPrefixPending()).toBe(false)
    press('k', { ctrlKey: true })
    expect(ran).toEqual(['global.palette'])
  })

  it('on again, the same keys run', () => {
    setSingleKeys(false)
    setSingleKeys(true)
    const ran = run(['list.quick-add', 'go.today'])
    press('q')
    press('g'); press('t')
    expect(ran).toEqual(['list.quick-add', 'go.today'])
  })

  it('a character key is one character without Ctrl, Alt or ⌘; named keys and Space are not', () => {
    const c = (key: string, mods: Partial<{ ctrl: 'ctrl' | 'meta' | 'either' | false; alt: boolean }> = {}) => ({ key, ctrl: false as const, alt: false, shift: false, symbol: false, ...mods })
    expect(isCharacterKey(c('q'))).toBe(true)
    expect(isCharacterKey(c('1'))).toBe(true)
    expect(isCharacterKey(c('?'))).toBe(true)
    expect(isCharacterKey(c('k', { ctrl: 'either' }))).toBe(false)
    expect(isCharacterKey(c('arrowup', { alt: true }))).toBe(false)
    expect(isCharacterKey(c('escape'))).toBe(false)
    expect(isCharacterKey(c(' '))).toBe(false)
  })
})

describe('keyboard layouts', () => {
  it.each([
    ['a', 'KeyA'],
    ['a', 'KeyQ'], // French AZERTY
    ['α', 'KeyA'], // Greek
    ['ф', 'KeyA'], // Russian
    ['ش', 'KeyA'], // Arabic
    ['ש', 'KeyA'], // Hebrew
  ])('runs Add subtask for %s from %s', (key, code) => {
    const add = vi.fn()
    registerShortcutScope({ scope: 'list', handlers: { 'list.add-subtask': add } })
    press(key, { code })
    expect(add).toHaveBeenCalledTimes(1)
  })

  it('matches a modified Greek letter and retains both steps of a Russian sequence', () => {
    const search = vi.fn()
    const today = vi.fn()
    registerShortcutScope({ scope: 'global', handlers: { 'global.palette': search, 'go.today': today } })
    press('κ', { code: 'KeyK', ctrlKey: true })
    expect(search).toHaveBeenCalledTimes(1)
    press('п', { code: 'KeyG' })
    expect(pendingPrefix().map((chord) => chord.key)).toEqual(['g'])
    press('е', { code: 'KeyT' })
    expect(today).toHaveBeenCalledTimes(1)
  })

  it.each([['&', '1'], ['é', '2'], ['"', '3'], ["'", '4']])('passes the matched priority for AZERTY %s', (key, digit) => {
    const digits: string[] = []
    registerShortcutScope({
      scope: 'list',
      handlers: { 'list.priority': (_event, _entry, chord) => { digits.push(chord.key) } },
    })
    press(key, { code: 'Digit' + digit })
    expect(digits).toEqual([digit])
  })

  it('prefers a typed symbol across scopes and leaves punctuation on a letter key alone', () => {
    const sidebar = vi.fn()
    const priority = vi.fn()
    const quickAdd = vi.fn()
    const editQuery = vi.fn()
    registerShortcutScope({ scope: 'global', handlers: { 'global.sidebar': sidebar, 'list.quick-add': quickAdd } })
    registerShortcutScope({ scope: 'list', handlers: { 'list.priority': priority } })
    press('[', { code: 'Digit1' })
    expect(sidebar).toHaveBeenCalledTimes(1)
    expect(priority).not.toHaveBeenCalled()
    expect(press('/', { code: 'KeyQ' }).defaultPrevented).toBe(false)
    registerShortcutScope({ scope: 'list', handlers: { 'view.edit-query': editQuery } })
    press('/', { code: 'KeyQ' })
    expect(editQuery).toHaveBeenCalledTimes(1)
    expect(quickAdd).not.toHaveBeenCalled()
  })

  it('preserves AltGraph input and keeps the modifiers of a fallback press', () => {
    const add = vi.fn()
    const skip = vi.fn()
    registerShortcutScope({ scope: 'list', handlers: { 'list.add-subtask': add, 'list.skip': skip } })
    const altGraph = new KeyboardEvent('keydown', { key: 'α', code: 'KeyA' })
    Object.defineProperty(altGraph, 'getModifierState', { value: (modifier: string) => modifier === 'AltGraph' })
    expect(dispatch(altGraph)).toBe(false)
    press('Κ', { code: 'KeyK', shiftKey: true })
    expect(skip).toHaveBeenCalledTimes(1)
    expect(add).not.toHaveBeenCalled()
  })

  it('keeps localized bare keys out of typing, composition and disabled shortcuts', () => {
    const add = vi.fn()
    registerShortcutScope({ scope: 'list', handlers: { 'list.add-subtask': add } })
    const input = document.createElement('input')
    document.body.append(input)
    expect(press('α', { code: 'KeyA' }, input).defaultPrevented).toBe(false)
    input.remove()
    expect(press('α', { code: 'KeyA', isComposing: true }).defaultPrevented).toBe(false)
    setSingleKeys(false)
    try {
      expect(press('α', { code: 'KeyA' }).defaultPrevented).toBe(false)
    } finally {
      setSingleKeys(true)
    }
    expect(add).not.toHaveBeenCalled()
  })

  // composition-keys: Safari reports a composing Escape as key code 229 with isComposing false.
  it('leaves a composing Escape in a field to the input method, by isComposing or key code 229', () => {
    const escape = vi.fn()
    registerShortcutScope({ scope: 'list', handlers: { 'list.escape': escape } })
    const input = document.createElement('input')
    document.body.append(input)
    expect(press('Escape', { isComposing: true }, input).defaultPrevented).toBe(false)
    const safari = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    Object.defineProperty(safari, 'keyCode', { get: () => 229 })
    input.dispatchEvent(safari)
    expect(safari.defaultPrevented).toBe(false)
    expect(escape).not.toHaveBeenCalled()
    press('Escape', {}, input)
    expect(escape).toHaveBeenCalledOnce()
    input.remove()
  })
})

describe('undo and redo guards (#1488)', () => {
  const scope = (): (() => void) => registerShortcutScope({ scope: 'global', handlers: { 'global.undo': () => { ran.push('undo') }, 'global.redo': () => { ran.push('redo') } } })
  let ran: string[] = []
  beforeEach(() => { ran = [] })

  it('Ctrl+Y redoes', () => {
    const off = scope()
    press('y', { ctrlKey: true })
    expect(ran).toEqual(['redo'])
    off()
  })

  it('a control that handled the key first (preventDefault) stops the dispatcher', () => {
    const off = scope()
    const el = document.createElement('div')
    document.body.append(el)
    el.addEventListener('keydown', (e) => e.preventDefault())
    press('z', { ctrlKey: true }, el)
    expect(ran).toEqual([])
    el.remove()
    off()
  })

  it('does not undo while typing in a text field', () => {
    const off = scope()
    const input = document.createElement('input')
    document.body.append(input)
    input.focus()
    press('z', { ctrlKey: true }, input)
    expect(ran).toEqual([])
    input.remove()
    off()
  })

  it('does not undo or redo behind an open dialog', () => {
    const off = scope()
    const dialog = document.createElement('div')
    dialog.setAttribute('role', 'dialog')
    document.body.append(dialog)
    press('z', { ctrlKey: true })
    press('y', { ctrlKey: true })
    expect(ran).toEqual([])
    dialog.remove()
    // With the dialog gone, undo fires again.
    press('z', { ctrlKey: true })
    expect(ran).toEqual(['undo'])
    off()
  })
})

describe('runShortcut (tablet-shells D1)', () => {
  it('runs the innermost frame with a handler for the id, as its key would', () => {
    const ran: string[] = []
    registerShortcutScope({ scope: 'global', handlers: { 'go.today': () => { ran.push('global') } } })
    expect(runShortcut('go.today')).toBe(true)
    expect(ran).toEqual(['global'])
    expect(isPrefixPending()).toBe(false)
  })

  it('falls through a handler that declines and reports an id nothing runs', () => {
    const ran: string[] = []
    registerShortcutScope({ scope: 'global', handlers: { 'go.inbox': () => { ran.push('first') } } })
    registerShortcutScope({ scope: 'global', handlers: { 'go.inbox': () => false } })
    expect(runShortcut('go.inbox')).toBe(true)
    expect(ran).toEqual(['first'])
    expect(runShortcut('go.upcoming')).toBe(false)
    expect(runShortcut('no.such-id')).toBe(false)
  })

  it('keeps the dialog rules: undo does not run behind a modal', () => {
    const ran: string[] = []
    registerShortcutScope({ scope: 'global', handlers: { 'global.undo': () => { ran.push('undo') }, 'global.palette': () => { ran.push('palette') } } })
    const dialog = document.createElement('div')
    dialog.setAttribute('role', 'dialog')
    document.body.appendChild(dialog)
    try {
      expect(runShortcut('global.undo')).toBe(false)
      expect(runShortcut('global.palette')).toBe(true)
      expect(ran).toEqual(['palette'])
    } finally {
      dialog.remove()
    }
  })
})
