import { useRef, type KeyboardEvent } from 'react'
import { inlineKey } from '../lib/direction'
import { matchesChord, parseKeys, physicalShortcutKey, SHORTCUT_SEQUENCE_MS, type Chord } from '../lib/shortcuts'
import { isCharacterKey, singleKeysOn } from '../lib/singleKeys'

interface Binding {
  item: HTMLButtonElement
  shortcut: string
  keys: Chord[]
}

interface Prefix {
  bindings: Binding[]
  step: number
  expires: number
}

function bindingsOf(items: HTMLButtonElement[]): Binding[] {
  return items.flatMap((item) => {
    const shortcut = item.getAttribute('aria-keyshortcuts')
    if (!shortcut) return []
    return shortcut.split(' / ').flatMap((alternative) => {
      const keys = parseKeys(alternative)
      return keys ? [{ item, shortcut, keys }] : []
    })
  })
}

/** Match the typed chord first, then the registry's physical key fallback. */
function matching(bindings: Binding[], step: number, e: KeyboardEvent): Binding[] {
  const key = inlineKey(e)
  const typed = bindings.filter((b) => matchesChord(b.keys[step], e, key))
  if (typed.length) return typed
  const physical = physicalShortcutKey(e.nativeEvent)
  return physical ? bindings.filter((b) => matchesChord(b.keys[step], e, physical)) : []
}

/** The current menu's advertised bindings. A prefix never outlives its items or focus. */
export function useMenuShortcuts() {
  const prefix = useRef<Prefix | null>(null)
  const clear = () => { prefix.current = null }
  const handle = (e: KeyboardEvent, items: HTMLButtonElement[]): boolean => {
    // Modifier keydowns between the steps belong to the next chord.
    if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return false

    const pending = prefix.current
    const live = pending && pending.expires > Date.now()
      ? pending.bindings.filter((b) => items.includes(b.item) && b.item.getAttribute('aria-keyshortcuts') === b.shortcut)
      : []
    const step = live.length && pending ? pending.step : 0
    const singleKeys = singleKeysOn()
    const eligible = (step ? live : bindingsOf(items)).filter((b) => singleKeys || !isCharacterKey(b.keys[0]))
    const matches = matching(eligible, step, e)

    if (!matches.length && !step) { clear(); return false }
    e.preventDefault()
    if (e.repeat) return true

    const complete = matches.find((b) => b.keys.length === step + 1)
    prefix.current = !complete && matches.length ? { bindings: matches, step: step + 1, expires: Date.now() + SHORTCUT_SEQUENCE_MS } : null
    complete?.item.click()
    return true
  }
  return { handle, clear }
}
