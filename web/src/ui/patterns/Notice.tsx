// Notice (OpenSpec change settings-redesign): one line of status inside a card,
// such as offline, a success message or an error. Errors are alerts; the rest are status.
// An action sits beside the text while the text keeps a readable measure (16rem) and
// moves under it when the card is narrower, its buttons wrapping in turn, so a long
// sentence is never squeezed to a word a line by its buttons (issue 731).
import type { ReactNode } from 'react'
import { Icon, type IconName } from '../Icon'

const TONE: Record<NoticeTone, { icon: IconName; className: string }> = {
  info: { icon: 'circle-help', className: 'bg-sunken text-default dark:bg-raised' },
  success: { icon: 'check', className: 'bg-success-soft text-on-success-soft' },
  warning: { icon: 'alarm-clock', className: 'bg-warning-soft text-on-warning-soft' },
  danger: { icon: 'x', className: 'bg-danger-soft text-on-danger-soft' },
}
export type NoticeTone = 'info' | 'success' | 'warning' | 'danger'
const EDGE: Record<NoticeTone, string> = { info: 'border-default', success: 'border-success', warning: 'border-warning', danger: 'border-danger' }

export interface NoticeProps {
  tone?: NoticeTone
  children: ReactNode
  action?: ReactNode
  /**
   * A banner across the top of the app (design-system-consolidation D6): no radius, a
   * hairline under it in the tone, the body size.
   */
  flush?: boolean
  /** `alert` for a warning that must interrupt (a passphrase that cannot be recovered). */
  role?: 'alert' | 'status' | 'note'
  className?: string
  /** Test and script hooks. */
  [hook: `data-${string}`]: string | boolean | undefined
}

export function Notice({ tone = 'info', children, action, flush = false, role, className, ...hooks }: NoticeProps) {
  const t = TONE[tone]
  return (
    <div {...hooks} role={role ?? (tone === 'danger' ? 'alert' : 'status')}
      className={`flex items-start gap-2 px-3 py-2 ${flush ? `border-b text-body ${EDGE[tone]}` : 'rounded-control text-meta'} ${t.className}${className ? ` ${className}` : ''}`}>
      <span className="mt-0.5 shrink-0"><Icon name={t.icon} /></span>
      <div className="flex min-w-0 flex-1 flex-wrap items-start gap-x-3 gap-y-2" data-notice-body>
        <div className="min-w-0 grow basis-64">{children}</div>
        {action && <div className="max-w-full min-w-0" data-notice-action>{action}</div>}
      </div>
    </div>
  )
}
