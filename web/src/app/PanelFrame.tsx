// The chrome of a non-task occupant of the shell's panel slot (OpenSpec change
// ux-overhaul, app-shell "The panel slot has an address"): project activity and
// history, the calendar's planning list, the Notes page's note. Same column as the
// task panel from 1024 px, a sheet over the content below that; Escape or Close
// empties the slot. `edge` sits on its left edge from 1024 px: the note's resize
// handle (note-pane-width D1).
import type { ReactNode } from 'react'
import { IconButton } from '../ui'
import { closePanel } from './panel'
import { useShortcutScope } from './shortcuts'
import { t } from '../lib/i18n'

export function PanelFrame({ title, head, children, actions, edge, testId, inline, onEscape, onClose = closePanel }: {
  title: string
  /** Drawn in place of the title (the note's tabs, notes-foglio D3); the title still names the panel. */
  head?: ReactNode
  children: ReactNode
  actions?: ReactNode
  /** On the frame's left edge, positioned against it (a resize handle). */
  edge?: ReactNode
  testId?: string
  /** Drawn in place inside the page (phone-split-planning D1): not as a sheet: flat, and without safe-area padding. */
  inline?: boolean
  /** Runs before Escape closes the slot; true when it handled the key (the planning list cancels a placement first). */
  onEscape?: () => boolean
  /** Close and Escape: empties the slot; the planning list also remembers it closed. */
  onClose?: () => void
}) {
  // Escape empties the slot (the `panel` scope); an overlay above it keeps its own Escape.
  useShortcutScope('panel', {
    'panel.escape': (e) => {
      if ((e.target as HTMLElement | null)?.closest('[data-overlay]')) return false
      if (onEscape?.()) return
      onClose()
    },
  })
  const frame = inline
    ? 'flex min-h-0 min-w-0 flex-1 flex-col bg-surface'
    : `fixed inset-y-0 inset-e-0 z-panel flex w-full max-w-md flex-col border-s border-default bg-surface pb-safe max-[56.25rem]:pe-safe shadow-3 ${edge ? 'min-[56.25rem]:relative' : 'min-[56.25rem]:static'} min-[56.25rem]:w-(--panel-w) min-[56.25rem]:max-w-none min-[56.25rem]:shadow-none`
  return (
    <aside data-panel-frame={testId ?? title} data-panel-inline={inline || undefined} aria-label={title} className={frame}>
      {edge}
      <div data-panel-header className={`flex items-center gap-2 border-b border-default px-3 py-2 ${inline ? '' : 'pt-[max(0.5rem,var(--safe-top))]'}`}>
        {head ?? <h2 className="min-w-0 flex-1 truncate text-h3 font-semibold text-strong">{title}</h2>}
        {actions}
        <IconButton icon="x" label={t('Close')} onClick={onClose} data-overlay-close className="touch-target" />
      </div>
      <div className="ui-scroller relative min-h-0 flex-1 overflow-y-auto px-4 py-3" data-panel-frame-body>{children}</div>
    </aside>
  )
}
