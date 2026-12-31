// Keyboard hints only where a key can be pressed (OpenSpec change touch-keyboard-hints).
// The stylesheet hides shortcut chips and keyboard-only hint lines on a device whose
// pointers are all coarse and cannot hover (a phone, a tablet). CSS has no question for
// "is a keyboard attached", so a tablet with a keyboard but no trackpad is told apart
// here: the first key press only a hardware keyboard can make marks the page, and the
// hints show from then on. Nothing is stored; the next start asks again.

import { KEYBOARD_ATTR } from './keyboardLikely'

/** The mark on the root element the stylesheet reads, and `touchOnly()` in keyboardLikely.ts. */
export { KEYBOARD_ATTR }

const ALWAYS = new Set(['Tab', 'Escape'])
const PHONE_KEYS = /^(Audio|Media|Browser|Go|Volume|Camera|Power|Wake|Sleep|Launch|App|Soft|Call|EndCall|Headset|Mic|TV|Zoom)/

type Press = Pick<KeyboardEvent, 'isTrusted' | 'key' | 'keyCode' | 'isComposing' | 'ctrlKey' | 'metaKey' | 'altKey' | 'target'>

function typing(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  return !!el && typeof el.tagName === 'string' && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || !!el.isContentEditable)
}

/**
 * A key press that an on-screen keyboard cannot make: one outside a text field (the
 * on-screen keyboard is only up while a field has focus), a chord with Ctrl, Alt or
 * Meta, or Tab or Escape. Composition events and presses made by scripts never count.
 */
export function fromHardwareKeyboard(e: Press): boolean {
  if (!e.isTrusted || e.isComposing || e.keyCode === 229 || e.key === 'Unidentified') return false
  // A phone's own buttons (volume, Back, media) reach the page as keys too: never a keyboard (#4078).
  if (PHONE_KEYS.test(e.key)) return false
  return ALWAYS.has(e.key) || e.ctrlKey || e.metaKey || e.altKey || !typing(e.target)
}

/** Marks the page at the first hardware key press, then stops listening. */
export function watchHardwareKeyboard(doc: Document = document): () => void {
  const onKey = (e: KeyboardEvent) => {
    if (!fromHardwareKeyboard(e)) return
    doc.documentElement.setAttribute(KEYBOARD_ATTR, '')
    stop()
  }
  const stop = () => doc.removeEventListener('keydown', onKey, true)
  doc.addEventListener('keydown', onKey, true)
  return stop
}
