// The repeat tip (OpenSpec change start-guide-discovery, design D3): a task added
// from a list's quick add whose title the person completed twice in the last five
// weeks offers, once per account, to repeat it every day or every week.
import { t } from '../../lib/i18n'
import { getTask } from '../../lib/liveData'
import { markTipOffered, repeatTipFor } from '../../lib/tips'
import { recurrenceUndoable } from '../../lib/undoActions'
import { act } from '../actionError'
import { hideBulkToast, showActionToast, showBulkToast, TIP_TOAST_MS } from '../bulk/toastStore'

export async function offerRepeat(id: string): Promise<void> {
  const task = await getTask(id).catch(() => undefined)
  const rule = task ? await repeatTipFor(task).catch(() => null) : null
  if (!rule) return
  const daily = rule === 'every day'
  showBulkToast(t('You have done this before'), null, {
    ttl: TIP_TOAST_MS,
    action: {
      label: daily ? t('Repeat every day') : t('Repeat every week'),
      run: () => act(recurrenceUndoable(id, rule).then((r) => {
        hideBulkToast()
        if (r.ok) showActionToast(daily ? t('Repeats every day') : t('Repeats every week'))
      })),
    },
  })
  void markTipOffered('repeat').catch(() => undefined)
}
