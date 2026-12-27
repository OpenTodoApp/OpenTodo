import { Button } from '../Button'
import { Icon } from '../Icon'
import { useRovingMenu } from '../Menu'
import { type ReactNode, type RefObject, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useAnchored } from './anchored'
import { playExit } from './exit'
import { safeInsets } from './safeArea'
import { trapTab, useWide } from './stack'
import { useSheetDrag } from './sheetDrag'
import { isolate, useOverlay } from './useOverlay'
import { useOverlayRoot } from './overlayRoot'
import { t } from '../../lib/i18n'

export interface PopoverProps {
  open: boolean
  onClose: () => void
  /** The trigger: the panel is placed next to it from 640 px up, and focus returns to it. */
  anchor: RefObject<HTMLElement | null>
  /** Accessible name; also the title of the bottom sheet on phones. */
  label: string
  side?: 'bottom' | 'top'
  align?: 'start' | 'end'
  /** ARIA role of the panel; omit when the content carries its own (a listbox). */
  role?: 'dialog' | 'menu'
  /**
   * Modal (default): focus moves into the panel and the page behind does not scroll.
   * Non-modal is for combobox lists: focus stays in the field that drives them.
   */
  modal?: boolean
  /** Width of the anchored panel from 640 px up (Tailwind class). */
  width?: string
  /**
   * Stay a panel next to the trigger below 640 px too, instead of becoming a
   * sheet. For a menu that must not cover the page (a breadcrumb's folded parents).
   */
  anchored?: boolean
  /**
   * Stay a bottom sheet from 640 px up too: a panel above a trigger at the screen's
   * bottom edge would sit under the on-screen keyboard (GitHub issue 3537).
   */
  sheet?: boolean
  /** A step inside the panel (a menu's picker or step): the sheet's title row starts with Back, so the step needs no header of its own. */
  onBack?: () => void
  /** Extra classes for the content (padding). */
  className?: string
  children: ReactNode
}

/** Whether `node` sits in an overlay root mounted after `own` (a nested picker), so above it. */
export function isAbove(node: Node, own: HTMLElement): boolean {
  const root = (node instanceof Element ? node : node.parentElement)?.closest('[data-overlay-root]')
  if (!root || root === own || root.contains(own) || own.contains(root)) return false
  return !!(own.compareDocumentPosition(root) & Node.DOCUMENT_POSITION_FOLLOWING)
}

/**
 * Menus, pickers and small panels (OpenSpec change `mobile-layout`): below 640 px a
 * bottom sheet across the screen with a title and a close button; from 640 px up a
 * panel next to its trigger, flipped and shifted to stay inside the viewport.
 */
export function Popover(p: PopoverProps) {
  if (!p.open) return null
  return <PopoverPanel {...p} />
}

function PopoverPanel({ onClose, anchor, label, side = 'bottom', align = 'end', role = 'dialog', modal = true, width = 'sm:w-56', className = '', anchored = false, sheet = false, onBack, children }: PopoverProps) {
  const wide = useWide()
  const docked = !sheet && (wide || anchored)
  const panel = useRef<HTMLDivElement>(null)
  const roving = useRovingMenu()
  // Below 640 px a popover is a bottom sheet over the page: the page behind it is inert.
  useOverlay({ panel, onClose, modal, trigger: anchor, blocking: !docked })
  // The sheet follows a drag down and closes past 80 px or on a flick (sheet-drag-dismiss);
  // dragged away, it leaves from where the finger left it instead of vanishing there.
  useSheetDrag(panel, () => { playExit(panel.current, { className: 'dialog-sheet z-overlay' }); onClose() }, !docked)
  // Start and end are the trigger's line edges.
  const pos = useAnchored(docked, anchor, panel, {
    placement: `${side}-${align}`, gap: 4, fit: true, follow: true, logical: true,
    padding: () => { const s = safeInsets(); return { top: MARGIN + s.top, right: MARGIN + s.right, bottom: MARGIN + s.bottom, left: MARGIN + s.left } },
  })

  useLayoutEffect(() => {
    if (!docked) return
    // Tap outside closes; the trigger toggles on its own. A tap inside an overlay opened
    // after this one (a calendar or zone picker nested in it) is not outside either.
    const onDown = (e: PointerEvent) => {
      const item = e.target as Node
      if (panel.current?.contains(item) || anchor.current?.contains(item)) return
      if (panel.current && isAbove(item, panel.current)) return
      onCloseRef.current()
    }
    document.addEventListener('pointerdown', onDown, true)
    return () => document.removeEventListener('pointerdown', onDown, true)
  }, [docked, anchor])
  const onCloseRef = useRef(onClose)
  useLayoutEffect(() => { onCloseRef.current = onClose })

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (role === 'menu') roving.onKeyDown(e)
    if (modal && panel.current) trapTab(e, panel.current)
    isolate.onKeyDown(e)
  }
  const onBlur = (e: React.FocusEvent) => {
    roving.onBlur()
    isolate.onBlur(e)
  }
  const ariaRole = role && modal ? role : undefined

  const overlayRoot = useOverlayRoot()
  if (!overlayRoot) return null
  if (!docked) {
    return createPortal(
      <div className="fixed inset-0 z-overlay" data-overlay-root {...isolate} onKeyDown={onKeyDown} onBlur={onBlur} style={modal ? undefined : { pointerEvents: 'none' }}>
        {modal && <div className="absolute inset-0 bg-scrim" aria-hidden="true" onClick={onClose} data-overlay-backdrop />}
        {/* A menu sheet is a dialog whose list carries the menu role: the title and the
            close button may not sit inside a menu. */}
        <div ref={panel} role={ariaRole === 'menu' ? 'dialog' : ariaRole} aria-label={label} aria-modal={ariaRole ? true : undefined} tabIndex={-1} data-overlay="sheet"
          className="overlay-fade-in pointer-events-auto absolute inset-x-0 flex flex-col rounded-t-popover border-t border-strong bg-pop px-safe text-body shadow-3 outline-none"
          style={{ bottom: 'var(--vv-bottom, 0px)', maxHeight: SHEET_MAX_HEIGHT }}>
          {/* The handle strip and the title row: the grip a drag always starts from (sheetDrag.ts). */}
          <div className="relative flex shrink-0 touch-none items-center gap-2 border-b border-default ps-4 pe-1 pt-2" data-sheet-grip>
            <span aria-hidden="true" data-sheet-handle className="absolute left-1/2 top-1 h-1 w-10 -translate-x-1/2 rounded-full bg-faint" />
            {onBack && <Button variant="ghost" size="sm" className="touch-target -ms-3 px-2" aria-label={t('Back')} data-sheet-back onClick={onBack}><Icon name="arrow-left" size="md" /></Button>}
            <h2 className="min-w-0 flex-1 truncate text-body font-semibold">{label}</h2>
            <Button variant="ghost" size="sm" className="touch-target px-2 text-h3 leading-none" aria-label={t('Close')} data-overlay-close
              onMouseDown={modal ? undefined : (e) => e.preventDefault()} onClick={onClose}><Icon name="x" size="md" /></Button>
          </div>
          <div role={ariaRole === 'menu' ? 'menu' : undefined} aria-label={ariaRole === 'menu' ? label : undefined}
            className={`min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[max(0.5rem,var(--safe-bottom))] ${className}`}>{children}</div>
        </div>
      </div>,
      overlayRoot,
    )
  }
  return createPortal(
    <div ref={panel} role={ariaRole} aria-label={label} tabIndex={-1} data-overlay="popover" data-overlay-root {...isolate} onKeyDown={onKeyDown} onBlur={onBlur}
      className={`surface-overlay fixed z-overlay overflow-y-auto overscroll-contain text-body outline-none ${pos ? 'overlay-fade-in' : ''} ${width} ${className}`}
      style={{ /* physical: useAnchored returns viewport coordinates and caps the size itself */ top: pos?.top ?? 0, left: pos?.left ?? 0, opacity: pos ? 1 : 0 }}>
      {children}
    </div>,
    overlayRoot,
  )
}

/** The distance an anchored panel keeps from the viewport's edges, on top of the safe areas (GitHub issue 973). */
const MARGIN = 8

/**
 * The phone sheet's height cap: 90 % of the screen, and never above the safe area at
 * the top, also with the keyboard open (it lifts the sheet by --vv-bottom), so its title
 * and Close button are never under the Dynamic Island (GitHub issue 973).
 */
const SHEET_MAX_HEIGHT = 'min(90dvh, calc(100dvh - var(--vv-bottom, 0px) - var(--safe-top) - 0.5rem))'
