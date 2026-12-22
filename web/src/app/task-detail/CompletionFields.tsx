// The completed-task fields: Release (是否发布, boolean) and Completion method
// (完成方式) with its reason (完成说明). The method saves 修改完成 when left empty;
// any other method needs a non-empty note. Both write through updateTask.
import { useState } from 'react'
import { COMPLETION_METHODS, completionNeedsNote } from '../../lib/completion'
import { t } from '../../lib/i18n'
import { updateTask } from '../../lib/ops'
import type { Task } from '../../lib/types'
import { Button, ErrorText, Field, Input, Switch } from '../../ui'
import { act } from '../actionError'

export function ReleaseEditor({ task }: { task: Task }) {
  const [on, setOn] = useState(task.release === true)
  return (
    <div className="space-y-2" data-release-editor>
      <div className="flex items-center justify-between gap-3">
        <span className="text-default">{t('Release')}</span>
        <Switch checked={on} onChange={(next) => { setOn(next); act(updateTask(task.id, { release: next })) }} label={t('Release')} />
      </div>
      <p className="text-meta text-faint">{t('Whether this task shipped with a release.')}</p>
    </div>
  )
}

export function CompletionEditor({ task, onDone }: { task: Task; onDone?: () => void }) {
  const [method, setMethod] = useState(task.completion_method ?? '')
  const [note, setNote] = useState(task.completion_note ?? '')
  const [error, setError] = useState<string | null>(null)
  const save = () => {
    const chosen = method || '修改完成'
    const trimmed = note.trim()
    if (completionNeedsNote(chosen) && !trimmed) {
      setError(t('Please enter a completion note for this method.'))
      return
    }
    act(updateTask(task.id, { completion_method: chosen, completion_note: chosen === '修改完成' ? '' : trimmed }))
    setError(null)
    onDone?.()
  }
  return (
    <div className="space-y-2" data-completion-editor>
      <Field label={t('Completion method')}>
        <select className="ui-input w-full py-1 text-meta" aria-label={t('Completion method')} value={method} data-completion-method
          onChange={(e) => { setMethod(e.target.value); setError(null) }}>
          <option value="">{t('Not selected')}</option>
          {COMPLETION_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
      </Field>
      <Field label={t('Completion note')}>
        <Input value={note} aria-label={t('Completion note')} data-completion-note placeholder={t('Reason for the completion method')}
          onChange={(e) => { setNote(e.target.value); setError(null) }} />
      </Field>
      {error && <ErrorText data-completion-error>{error}</ErrorText>}
      <div className="flex justify-end pt-1">
        <Button type="button" variant="primary" size="sm" onClick={save} data-completion-save>{t('Save')}</Button>
      </div>
    </div>
  )
}
