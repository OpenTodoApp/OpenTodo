import { Dialog, DialogFooter } from '../ui'
import { type FormEvent, useState } from 'react'
import { t } from '../lib/i18n'
import { messageOf } from '../lib/errorText'

/** A small dialog asking for a name: Enter confirms, Esc cancels. Errors from onSubmit are shown inline. */
export function NamePrompt({ title, label, initial = '', confirm = t('Save'), hint, onSubmit, onCancel }: {
  title: string
  label: string
  initial?: string
  confirm?: string
  hint?: string
  onSubmit: (name: string) => Promise<void> | void
  onCancel: () => void
}) {
  const [name, setName] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return setError(t('Please enter a name'))
    try {
      await onSubmit(name.trim())
    } catch (err) {
      setError(messageOf(err))
    }
  }
  return (
    <Dialog title={title} label={title} onClose={onCancel}>
      <form onSubmit={(e) => void submit(e)}>
        <input className="ui-input" autoFocus aria-label={label} placeholder={label} value={name}
          onChange={(e) => { setName(e.target.value); setError(null) }} />
        {error && <p role="alert" className="mt-1 text-meta text-danger">{error}</p>}
        {hint && <p className="mt-1 text-meta text-faint">{hint}</p>}
        <DialogFooter className="mt-3">
          <button type="button" className="ui-btn ui-btn--ghost ui-btn--md text-body" onClick={onCancel}>{t('Cancel')}</button>
          <button type="submit" className="ui-btn ui-btn--primary ui-btn--md text-body">{confirm}</button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}
