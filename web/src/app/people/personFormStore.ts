// Whether New person is open, on the diary Keep a moment (OpenSpec changes people, people-diary):
// one form for the header's button, the empty list and the phone's round add button. Tiny, on the first load; the form itself is lazy.
import { useSyncExternalStore } from 'react'
import { resettable } from '../../lib/moduleState'

let open = false
const listeners = new Set<() => void>()
resettable('person form', () => { open = false })

export function setPersonForm(next: boolean): void {
  open = next
  for (const l of listeners) l()
}

export function usePersonForm(): boolean {
  return useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn) } }, () => open, () => false)
}
