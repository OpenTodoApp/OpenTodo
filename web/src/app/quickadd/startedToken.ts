// The token a field control started at the end of the line (OpenSpec change
// unpicked-field-token): while the line still ends with exactly that bare token, nothing
// was picked for it, and Escape, leaving the field, another field control or adding the
// task takes it back. Anything typed or picked after it makes it the user's.
import { type KeyboardEvent, useRef } from 'react'
import { type FieldKind, startToken } from './fields'

export function useStartedToken(valueRef: { current: string }, change: (next: string) => void, caretTo: (at: number) => void) {
  const started = useRef<{ line: string; before: string } | null>(null)
  /** The line without the token while it still ends the line bare, else null. */
  const unpicked = () => (started.current && valueRef.current === started.current.line ? started.current.before : null)
  /** Takes the token back; true when there was one to take. */
  const drop = () => {
    const before = unpicked()
    started.current = null
    if (before === null) return false
    change(before)
    return true
  }
  return {
    unpicked,
    drop,
    /** Starts a field's token at the end of the line; a bare token the user typed is reused and stays theirs. */
    start(kind: FieldKind) {
      const before = valueRef.current
      const next = startToken(before, kind)
      change(next.value)
      started.current = next.value !== before ? { line: next.value, before } : null
      return next
    },
    /** Escape takes the token back first, keeping the field and the surface around it open. */
    escape(e: KeyboardEvent): boolean {
      if (e.key !== 'Escape' || !drop()) return false
      e.preventDefault()
      e.stopPropagation()
      caretTo(valueRef.current.length)
      return true
    },
    /** The field's props, with leaving the field taking the token back. */
    fieldProps<P extends { onBlur: () => void }>(props: P): P {
      return { ...props, onBlur: () => { props.onBlur(); drop() } }
    },
  }
}
