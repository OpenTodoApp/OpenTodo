// A non-modal panel anchored to a control (OpenSpec change floating-surfaces, design D4):
// the floating surface placed next to its trigger by Floating UI, as a Popover is from
// 640 px up, but drawn where it is written, so the focus stays in the field that drives
// it and Tab reaches its controls after the trigger. A press outside the panel and the
// trigger closes it; a press inside an overlay opened above it (a nested picker) does not.
import { type HTMLAttributes, type ReactNode, type RefObject, useLayoutEffect, useRef } from 'react'
import { type AnchorOptions, useAnchored } from './anchored'
import { isAbove } from './Popover'
import { safeInsets } from './safeArea'

export interface FloatingPanelProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  /** The trigger the panel sits next to; a press on it is not outside (it toggles on its own). */
  anchor: RefObject<HTMLElement | null>
  /** A press outside the panel and the trigger. */
  onClose: () => void
  /** Start and end follow the trigger's direction. */
  placement?: AnchorOptions['placement']
  children: ReactNode
}

/** The distance from the viewport's edges, on top of the safe areas, as for a Popover. */
const MARGIN = 8

export function FloatingPanel({ anchor, onClose, placement = 'bottom-end', className = '', style, children, ...rest }: FloatingPanelProps) {
  const panel = useRef<HTMLDivElement>(null)
  const pos = useAnchored(true, anchor, panel, {
    placement, gap: 4, fit: true, follow: true, logical: true,
    padding: () => { const s = safeInsets(); return { top: MARGIN + s.top, right: MARGIN + s.right, bottom: MARGIN + s.bottom, left: MARGIN + s.left } },
  })
  const onCloseRef = useRef(onClose)
  useLayoutEffect(() => { onCloseRef.current = onClose })
  useLayoutEffect(() => {
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (panel.current?.contains(target) || anchor.current?.contains(target)) return
      if (panel.current && isAbove(target, panel.current)) return
      onCloseRef.current()
    }
    document.addEventListener('pointerdown', onDown, true)
    return () => document.removeEventListener('pointerdown', onDown, true)
  }, [anchor])
  return (
    <div ref={panel} {...rest} data-floating-panel=""
      className={`surface-overlay fixed z-overlay overflow-y-auto overscroll-contain text-body ${pos ? 'overlay-fade-in' : ''} ${className}`}
      style={{ ...style, /* physical: useAnchored returns viewport coordinates and caps the size itself */ top: pos?.top ?? 0, left: pos?.left ?? 0, opacity: pos ? 1 : 0 }}>
      {children}
    </div>
  )
}
