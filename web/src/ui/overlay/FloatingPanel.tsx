// A non-modal panel anchored to a control (OpenSpec change floating-surfaces, design D4):
// the floating surface placed next to its trigger by Floating UI, as a Popover is from
// 640 px up, but drawn where it is written, so the focus stays in the field that drives
// it and Tab reaches its controls after the trigger. A press or focus outside the panel,
// the trigger and its scope closes it, so the panel never covers the focused control
// (WCAG 2.4.11); a press inside an overlay opened above it (a nested picker) does not.
// Escape inside the panel closes it and gives the focus back to the trigger's scope.
import { type HTMLAttributes, type ReactNode, type RefObject, useLayoutEffect, useRef } from 'react'
import { type AnchorOptions, useAnchored } from './anchored'
import { isAbove } from './Popover'
import { safeInsets } from './safeArea'

export interface FloatingPanelProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  /** The trigger the panel sits next to; a press on it is not outside (it toggles on its own). */
  anchor: RefObject<HTMLElement | null>
  /** A press outside the panel and the trigger. */
  onClose: () => void
  /**
   * The nearest ancestor of the trigger matching this selector also counts as inside (the
   * quick add line): pressing in its field or tabbing between its buttons keeps the panel.
   */
  scope?: string
  /** Where the focus goes after Escape inside the panel; the trigger when absent. */
  returnFocus?: RefObject<HTMLElement | null>
  /** Start and end follow the trigger's direction. */
  placement?: AnchorOptions['placement']
  children: ReactNode
}

/** The distance from the viewport's edges, on top of the safe areas, as for a Popover. */
const MARGIN = 8

export function FloatingPanel({ anchor, onClose, scope, returnFocus, placement = 'bottom-end', className = '', style, onKeyDown, children, ...rest }: FloatingPanelProps) {
  const panel = useRef<HTMLDivElement>(null)
  const pos = useAnchored(true, anchor, panel, {
    placement, gap: 4, fit: true, follow: true, logical: true,
    padding: () => { const s = safeInsets(); return { top: MARGIN + s.top, right: MARGIN + s.right, bottom: MARGIN + s.bottom, left: MARGIN + s.left } },
  })
  const onCloseRef = useRef(onClose)
  useLayoutEffect(() => { onCloseRef.current = onClose })
  useLayoutEffect(() => {
    const outside = (target: EventTarget | null) => {
      if (!(target instanceof Node)) return false
      const a = anchor.current
      const within = scope ? a?.closest(scope) : null
      if (panel.current?.contains(target) || a?.contains(target) || within?.contains(target)) return false
      return !(panel.current && isAbove(target, panel.current))
    }
    const onDown = (e: PointerEvent) => { if (outside(e.target)) onCloseRef.current() }
    // Tab (or a script) moving the focus out: the panel would cover what now has it.
    const onFocus = (e: FocusEvent) => { if (outside(e.target)) onCloseRef.current() }
    document.addEventListener('pointerdown', onDown, true)
    document.addEventListener('focusin', onFocus, true)
    return () => {
      document.removeEventListener('pointerdown', onDown, true)
      document.removeEventListener('focusin', onFocus, true)
    }
  }, [anchor, scope])
  return (
    <div ref={panel} {...rest} data-floating-panel=""
      onKeyDown={(e) => {
        onKeyDown?.(e)
        if (e.defaultPrevented || e.key !== 'Escape' || e.nativeEvent.isComposing) return
        e.preventDefault()
        e.stopPropagation()
        ;(returnFocus ?? anchor).current?.focus()
        onCloseRef.current()
      }}
      className={`surface-overlay fixed z-overlay overflow-y-auto overscroll-contain text-body ${pos ? 'overlay-fade-in' : ''} ${className}`}
      style={{ ...style, /* physical: useAnchored returns viewport coordinates and caps the size itself */ top: pos?.top ?? 0, left: pos?.left ?? 0, opacity: pos ? 1 : 0 }}>
      {children}
    </div>
  )
}
