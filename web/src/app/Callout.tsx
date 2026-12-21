// A callout box (OpenSpec change note-callouts): rendered Markdown draws a quote that
// starts with `[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]` or `[!CAUTION]` as a
// coloured box led by its kind's name. The editor draws the same box (editorCallouts).
import type { ReactNode } from 'react'
import { calloutName, type CalloutKind } from '../lib/callout'
import { Icon, type IconName } from '../ui'

export const CALLOUT_ICON: Record<CalloutKind, IconName> = {
  note: 'info', tip: 'lightbulb', important: 'message-square-warning', warning: 'triangle-alert', caution: 'octagon-alert',
}

export function Callout({ kind, children }: { kind: CalloutKind; children: ReactNode }) {
  return (
    <aside className="md-callout" data-callout={kind}>
      <p className="md-callout__title"><Icon name={CALLOUT_ICON[kind]} size="xs" />{calloutName(kind)}</p>
      <div className="space-y-2">{children}</div>
    </aside>
  )
}
