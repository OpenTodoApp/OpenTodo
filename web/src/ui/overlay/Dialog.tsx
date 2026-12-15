import { Button } from '../Button'
import { Icon } from '../Icon'
import { type HTMLAttributes, type ReactNode, useId, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { clearExits, playExit } from './exit'
import { useSheetDrag } from './sheetDrag'
import { trapTab, useWide } from './stack'
import { isolate, useOverlay } from './useOverlay'
import { useOverlayRoot } from './overlayRoot'
import { t } from '../../lib/i18n'

export interface DialogProps {
  title: ReactNode
  onClose: () => void
  children: ReactNode
  /** A bar pinned below the scrolling body of a side sheet (the assistant's composer). */
  footer?: ReactNode
  /** Where focus goes back to on close, when it is not the focused element at open (a lazily loaded panel). */
  trigger?: HTMLElement | null
  /** Width of the card from 640 px up. */
  size?: 'sm' | 'md' | 'lg' | 'graph' | 'xl'
  /** Controls in the header between the title and Close (the Connections dialog's Graph / List switch). */
  actions?: ReactNode
  /**
   * A tap outside closes, and so does a drag down on a bottom sheet (default). Off for
   * destructive confirmations and for content that must not be lost by accident.
   */
  dismissable?: boolean
  role?: 'dialog' | 'alertdialog'
  /** Accessible name when the title is not plain text. */
  label?: string
  /** Extra classes for the body. */
  className?: string
  testId?: string
  /**
   * Below 640 px: `center` (default) is a full-screen sheet; `sheet` is anchored to the
   * bottom, at most two thirds of the screen high, with curved top corners, the page
   * visible above it and its body scrolling inside (lean-chrome D3, used by the start
   * guide). It slides up within the emphasis duration and only fades under reduced
   * motion. From 640 px up both are the same centred card, which fades and scales up.
   * `palette` (the command bar, palette-quick-add D4): the full-screen sheet below 640 px, a
   * column that ends above the on-screen keyboard and lets its content fill the height;
   * from 640 px a 40 rem card 12 vh from the top, without a visible title bar or body
   * padding, so the content brings its own field and footer; the close button sits at
   * the end of the first row, which leaves 2.5 rem for it.
   * `bottom`: a bottom sheet at every width, sized to its content (at most 80 % of the
   * screen high, 42 rem wide from 640 px), for an editor that belongs to a place on
   * the page, such as a routine card's condition rows (routines-dynamic-data D13).
   * `side`: a full-height sheet at the end edge from 640 px up (`size` sets its width), full
   * screen below, above the on-screen keyboard; its body scrolls between the header and
   * `footer`. It opens and closes without motion and leaves the app behind it reachable
   * (the undo toasts), like the contextual Help and the assistant.
   * `page`: a large fixed card for a whole page shown over the app (the task in a dialog,
   * design-system-consolidation D8): no title bar and no body padding, the content brings
   * its own header and Close; `title` names it for assistive technology.
   */
  placement?: 'center' | 'sheet' | 'palette' | 'bottom' | 'side' | 'page'
  /**
   * What Escape does, when it is not closing: a dialog with a second view (the template
   * library's detail) steps back first. The close button and a tap outside still close.
   */
  onEscape?: () => void
  /**
   * `dialog` (default): enters with the dialog motion and leaves faster; `fade`: fades in
   * over the interface duration and closes at once, as menus do (the command palette).
   */
  motion?: 'dialog' | 'fade'
  /** Marks the card for tests and styles (`data-help-panel`). */
  [data: `data-${string}`]: string | boolean | undefined
}

const WIDTH = { sm: 'sm:max-w-sm', md: 'sm:max-w-md', lg: 'sm:max-w-lg', graph: 'sm:max-w-reading', xl: 'sm:max-w-5xl' }
const HEADER = 'sticky top-0 z-raised flex items-center gap-2 border-b border-default bg-inherit ps-4 pe-1 pt-[var(--safe-top)] sm:-top-4 sm:rounded-t-card'
// The sheet sits at the bottom, below the notch: no top inset, its own curved corners.
const HEADER_SHEET = 'sticky top-0 z-raised flex items-center gap-2 rounded-t-card border-b border-default bg-inherit ps-4 pe-1 sm:-top-4'
// The palette from 640 px: no title bar, only the close button at the first row's end (the content leaves room for it).
const HEADER_PALETTE = 'sticky top-0 z-raised flex items-center gap-2 border-b border-default bg-inherit ps-4 pe-1 pt-[var(--safe-top)] sm:absolute sm:inset-e-1 sm:top-1.5 sm:border-0 sm:bg-transparent sm:p-0'
// The side sheet's body scrolls under it, so the header is not sticky.
const HEADER_SIDE = 'flex items-center gap-1 border-b border-default ps-4 pe-1 pt-[var(--safe-top)]'
const CARD = {
  center: 'h-fit min-h-full w-full bg-surface outline-none sm:surface-overlay sm:my-auto sm:min-h-0',
  palette: 'h-fit min-h-full w-full bg-surface outline-none max-sm:flex max-sm:h-full max-sm:flex-col sm:h-fit sm:surface-overlay sm:relative sm:mt-[12vh] sm:mb-auto sm:min-h-0 sm:overflow-hidden sm:max-w-narrow',
  sheet: 'dialog-sheet mt-auto h-fit max-h-[66dvh] w-full overflow-y-auto overscroll-contain rounded-t-card border-t border-default bg-surface shadow-3 outline-none sm:surface-overlay sm:my-auto sm:max-h-none sm:overflow-visible sm:border-t-0',
  bottom: 'dialog-sheet mt-auto h-fit max-h-[80dvh] w-full overflow-y-auto overscroll-contain rounded-t-card border-t border-default bg-surface shadow-3 outline-none sm:max-w-2xl',
  side: 'flex h-full w-full flex-col bg-surface pe-safe max-sm:ps-safe shadow-3 outline-none sm:border-s sm:border-default',
  page: 'flex h-full max-h-[56rem] w-full max-w-4xl flex-col overflow-hidden surface-overlay outline-none',
}

/**
 * Prompts, confirmations and help (OpenSpec change `mobile-layout`): a centred card
 * from 640 px up; below 640 px, and whenever the content is taller than the screen,
 * a full-screen sheet. The overlay scrolls, not the card (a percentage max-height on
 * a centred flex child is unreliable on iOS Safari), and the header with the title
 * and the close button stays pinned. Mount it while open. `placement="sheet"` keeps
 * the page visible above a bottom sheet on phones instead (see the prop).
 */
export function Dialog({ title, onClose, children, footer, trigger, size = 'sm', actions, dismissable = true, role = 'dialog', label, className = '', testId, placement = 'center', onEscape, motion = 'dialog', ...data }: DialogProps) {
  const panel = useRef<HTMLDivElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const opener = useRef(trigger ?? null)
  const titleId = useId()
  const side = placement === 'side'
  const page = placement === 'page'
  useOverlay({ panel, onClose: onEscape ?? onClose, trigger: opener, blocking: !side })
  // A bottom sheet is dragged away by the rule of the tap outside (sheet-drag-dismiss).
  const wide = useWide()
  const draggable = dismissable && (placement === 'bottom' || (placement === 'sheet' && !wide))
  useSheetDrag(panel, onClose, draggable)
  // The exit (web-app "Overlay motion", motion-v2 D5) plays on a copy once this unmounts.
  useLayoutEffect(() => {
    if (side) return
    clearExits()
    const el = root.current
    return () => { if (motion === 'dialog') playExit(el, { closing: '.dialog-card', className: 'overlay-scrim-exit' }) }
  }, [motion, side])
  const tree = (
    <div ref={root} className={`fixed z-overlay flex bg-scrim ${page ? 'inset-0 items-center justify-center p-8' : side ? 'inset-x-0 top-0 justify-end' : `inset-0 justify-center overflow-y-auto overscroll-contain px-safe sm:ps-[max(1rem,var(--safe-start))] sm:pe-[max(1rem,var(--safe-end))] sm:pt-4 ${placement === 'bottom' ? '' : 'sm:pb-[max(1rem,var(--safe-bottom))]'}`}`} style={side || placement === 'palette' ? { bottom: 'var(--vv-bottom, 0px)' } : undefined} data-overlay-root {...isolate}
      onClick={(e) => { if (dismissable && e.target === e.currentTarget) onClose() }}
      onKeyDown={(e) => { if (panel.current) trapTab(e, panel.current); e.stopPropagation() }}>
      <div ref={panel} role={role} aria-modal="true" aria-labelledby={label || page ? undefined : titleId} aria-label={label ?? (page && typeof title === 'string' ? title : undefined)} tabIndex={-1} data-overlay="dialog" data-testid={testId} {...data}
        data-placement={placement === 'center' ? undefined : placement} className={`${CARD[placement]} ${side ? '' : motion === 'fade' ? 'overlay-fade-in' : 'dialog-card'} ${placement === 'palette' || placement === 'bottom' || page ? '' : WIDTH[size]}`}>
        {page ? children : <>
        <div className={`${side ? HEADER_SIDE : placement === 'sheet' || placement === 'bottom' ? HEADER_SHEET : placement === 'palette' ? HEADER_PALETTE : HEADER} ${draggable ? 'touch-none' : ''}`} data-sheet-grip={draggable ? '' : undefined}>
          {draggable && <span aria-hidden="true" data-sheet-handle className="absolute left-1/2 top-1 h-1 w-10 -translate-x-1/2 rounded-full bg-faint sm:hidden" />}
          <h2 id={titleId} className={`min-w-0 flex-1 py-2 text-body font-semibold ${placement === 'palette' ? 'sm:sr-only' : side ? 'truncate' : ''}`}>{title}</h2>
          {actions}
          <Button variant="ghost" size="sm" className="touch-target my-1 px-2 text-h3 leading-none" onClick={onClose} aria-label={t('Close')} data-overlay-close><Icon name="x" size="md" /></Button>
        </div>
        <div className={`${side ? 'min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-3' : placement === 'palette' ? 'pb-[var(--safe-bottom)] max-sm:flex max-sm:min-h-0 max-sm:flex-1 max-sm:flex-col' : 'p-4 pb-[max(1rem,var(--safe-bottom))]'} ${className}`} data-overlay-body>{children}</div>
        {footer && <div className="border-t border-default px-3 pb-[max(0.75rem,var(--safe-bottom))] pt-2">{footer}</div>}
        </>}
      </div>
    </div>
  )
  // Rendered inline on the server (tests render to static markup), in a portal in the
  // browser so no ancestor's overflow or transform clips it.
  const overlayRoot = useOverlayRoot()
  return overlayRoot ? createPortal(tree, overlayRoot) : tree
}

/**
 * A dialog's row of actions, last in its body: the way back (Cancel) first and the
 * primary action last, at the end of the line, so right to left mirrors it, and on
 * the next line when they do not fit. Inside a form it holds the submit button, so
 * Enter submits; Escape and Close are the dialog's. Spacing above it is the body's.
 */
export function DialogFooter({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`flex flex-wrap justify-end gap-2${className ? ` ${className}` : ''}`} {...rest}>{children}</div>
}
