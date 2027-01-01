// What the phone's round add button opens in People: New person (OpenSpec change people), one form
// with the header's button and the empty list, and on a person's page the menu of what can be added
// with them (person-page D2). Tiny, on the first load; both are lazy.
import { useSyncExternalStore } from 'react'
import { resettable } from '../../lib/moduleState'

type What = 'person' | 'with'
let open: What | null = null
const listeners = new Set<() => void>()
resettable('person form', () => { open = null })

const set = (next: What | null) => { open = next; for (const l of listeners) l() }
const useIs = (what: What) => useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn) } }, () => open === what, () => false)

export const setPersonForm = (next: boolean): void => set(next ? 'person' : null)
export const usePersonForm = (): boolean => useIs('person')
export const setPersonAdd = (next: boolean): void => set(next ? 'with' : null)
export const usePersonAdd = (): boolean => useIs('with')
