// A request's status as one choice (OpenSpec change desk-forms, design D2): the
// five statuses in workflow order, on the task page and the docked panel. A click
// chooses; the arrows move between them and Enter or Space chooses.
import { useRef, type KeyboardEvent } from 'react'
import { setRequestStatus } from '../../lib/desk'
import { inlineKey } from '../../lib/direction'
import { t } from '../../lib/i18n'
import { REQUEST_STATUSES, requestStatusName, requestStatusOf, type RequestStatus } from '../../lib/requests'
import type { Task } from '../../lib/types'
import { act } from '../actionError'

export function RequestStatusChoice({ task, onChosen }: { task: Pick<Task, 'id' | 'requester' | 'request_status'>; onChosen?: () => void }) {
  const current = requestStatusOf(task)
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const stop = current ? REQUEST_STATUSES.indexOf(current) : 0
  const choose = (s: RequestStatus) => {
    if (s !== current) act(setRequestStatus(task.id, s))
    onChosen?.()
  }
  const onKeyDown = (ev: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const step = inlineKey(ev) === 'ArrowRight' || ev.key === 'ArrowDown' ? 1 : inlineKey(ev) === 'ArrowLeft' || ev.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    ev.preventDefault()
    refs.current[(i + step + REQUEST_STATUSES.length) % REQUEST_STATUSES.length]?.focus()
  }
  return (
    <div role="radiogroup" aria-label={t('Request status')} className="flex flex-wrap gap-1.5" data-request-status-choice>
      {REQUEST_STATUSES.map((s, i) => (
        <button key={s} ref={(el) => { refs.current[i] = el }} type="button" role="radio" aria-checked={current === s} tabIndex={i === stop ? 0 : -1}
          data-request-status={s} onKeyDown={(ev) => onKeyDown(ev, i)} onClick={() => choose(s)}
          className={`min-h-8 min-w-16 rounded-control border px-2.5 py-1 text-meta pointer-coarse:min-h-11 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus ${current === s ? 'border-strong bg-sunken font-semibold text-strong dark:bg-raised' : 'border-dashed border-input text-default hover:bg-sunken dark:hover:bg-raised'}`}>
          {requestStatusName(s)}
        </button>
      ))}
    </div>
  )
}
