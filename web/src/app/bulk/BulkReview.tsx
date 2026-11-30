// Moves and assignments are reviewed first (bulk-edit D6): a move can change who
// sees a task, an assignment tells someone. The assistant's review renders the
// changes; Enter applies the checked ones as one undoable batch, Escape discards.
// The review arrives after the dialog opened, so focus moves into it then (#1236).
import { Dialog, focusArrived } from '../../ui'
import { useEffect, useRef, useState } from 'react'
import { reviewChangeSet, type Review } from '../../lib/assistant'
import type { ReviewPlan } from '../../lib/bulk'
import { applyBatch } from '../../lib/undo'
import { ChangeSetReview } from '../assistant/ChangeSetReview'
import { showBulkToast } from './toastStore'
import { actionErrorMessage } from '../actionError'
import { t } from '../../lib/i18n'
import { useAction } from '../../lib/useAction'

export function BulkReview({ title, plan, onClose, onApplied }: { title: string; plan: ReviewPlan; onClose: () => void; onApplied?: () => void }) {
  const [review, setReview] = useState<Review | null>(null)
  // Busy until the dialog closes; a failed apply ends it and says why.
  const { busy, error, run } = useAction({ describe: actionErrorMessage, holdOnSuccess: true })
  const body = useRef<HTMLDivElement>(null)
  const ready = review !== null
  useEffect(() => { void reviewChangeSet(plan.items).then(setReview) }, [plan])
  useEffect(() => { if (ready) focusArrived(body.current) }, [ready])
  const apply = (shown: Review) => run(async () => {
    const checked = shown.items.filter((i) => i.checked).map((i) => i.change.entityId)
    const total = shown.items.length
    const applied = checked.length === total ? t('{n, plural, one {# change applied} other {# changes applied}}', { n: total }) : t('{n} of {total} changes applied', { n: checked.length, total })
    // A move to the Inbox leaves repeating tasks scheduled, and says so (inbox-drop-unplaces D2).
    const repeating = plan.repeating?.(checked).length ?? 0
    const label = repeating ? t('{changes}; {r, plural, one {# repeating task stays scheduled} other {# repeating tasks stay scheduled}}', { changes: applied, r: repeating }) : applied
    const entry = await applyBatch(await plan.resolve(checked), { source: 'bulk', label })
    showBulkToast(label, entry?.id ?? null)
    onApplied?.()
    onClose()
  })
  return (
    <Dialog title={title} onClose={onClose} size="md" testId="bulk-review">
      <div ref={body} data-bulk-review>
        {review ? (
          <ChangeSetReview review={review} result={null} busy={busy}
            onToggle={(i, checked) => setReview({ ...review, items: review.items.map((it, j) => (j === i ? { ...it, checked } : it)) })}
            onApply={() => { if (!busy) void apply(review) }} onDiscard={onClose} onUndo={() => {}} />
        ) : <p className="text-body text-muted" role="status">{t('Preparing the changes…')}</p>}
        {error && <p role="alert" className="mt-3 text-body text-danger" data-bulk-error>{error}</p>}
      </div>
    </Dialog>
  )
}
