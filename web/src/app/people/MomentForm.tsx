// Keep a moment and Edit moment (OpenSpec change people-diary, design D1): who, when and a
// few words. The words come first: from a person's page nothing else is needed.
import { useRef, useState, type FormEvent } from 'react'
import { logicalToday } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { createMoment, deleteMoment, MAX_MOMENT_PEOPLE, MAX_MOMENT_PLACE, MAX_MOMENT_TEXT, updateMoment } from '../../lib/momentActions'
import { MOMENT_KINDS, type KeptMoment, type MomentKind } from '../../lib/moments'
import type { Person } from '../../lib/types'
import type { UndoableResult } from '../../lib/undoActions'
import { Button, Combobox, Dialog, DialogFooter, Field, Input, SegmentedControl, Textarea } from '../../ui'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { DateField } from '../datetime/DateField'
import { PersonFace } from './PersonFace'
import { KIND_LABEL } from './words'

export function MomentForm({ moment, people, with: first = [], onClose }: { moment?: KeptMoment; people: readonly Person[]; with?: readonly string[]; onClose: () => void }) {
  const today = logicalToday()
  const [text, setText] = useState(moment?.text ?? '')
  const [kind, setKind] = useState<MomentKind>(MOMENT_KINDS.find((k) => k === moment?.kind) ?? 'together')
  const [date, setDate] = useState(moment?.date ?? today)
  const [place, setPlace] = useState(moment?.place ?? '')
  const [who, setWho] = useState<string[]>(() => [...(moment?.person_ids ?? first)])
  const ready = who.length > 0 && date <= today

  // One write at a time: a second tap while the first is on its way keeps nothing twice.
  const saving = useRef(false)
  const save = (write: () => Promise<UndoableResult>) => {
    if (saving.current) return
    saving.current = true
    act(write().then((r) => {
      onClose()
      if (r.entry) showUndoToast(r.label, r.entry.id)
    }).finally(() => { saving.current = false }))
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!ready) return
    // A kind this version does not know stays until another is chosen.
    const input = { date, kind: moment && kind === 'together' && !MOMENT_KINDS.some((k) => k === moment.kind) ? moment.kind as MomentKind : kind, text, place, person_ids: who }
    save(() => (moment ? updateMoment(moment, input) : createMoment(input)))
  }

  return (
    <Dialog title={moment ? t('Edit moment') : t('Keep a moment')} onClose={onClose} size="md" dismissable={false} testId="moment-form">
      <form className="space-y-4" onSubmit={submit} noValidate>
        <Field label={t('What happened')}><Textarea value={text} rows={4} maxLength={MAX_MOMENT_TEXT} autoFocus onChange={(e) => setText(e.target.value)} data-moment-text /></Field>
        <Field label={t('Who was there')}>
          <Combobox label={t('Who was there')} placeholder={t('Find people')} source={people} getKey={(p) => p.id} getLabel={(p) => p.name} getSecondary={(p) => p.nickname || undefined}
            multiple selected={who} renderLeading={(p) => <PersonFace person={p} size="sm" />} emptyText={t('Nobody matches.')}
            onPick={(p) => setWho((now) => (now.includes(p.id) ? now.filter((id) => id !== p.id) : now.length < MAX_MOMENT_PEOPLE ? [...now, p.id] : now))} />
        </Field>
        {who.length > 0 && (
          <ul className="flex flex-wrap gap-2" aria-label={t('Who was there')}>
            {who.flatMap((id) => people.find((p) => p.id === id) ?? []).map((p) => (
              <li key={p.id} data-moment-person={p.id}>
                <Button type="button" variant="secondary" size="sm" iconEnd="x" aria-label={t('Remove {name}', { name: p.name })} onClick={() => setWho(who.filter((id) => id !== p.id))}>
                  <PersonFace person={p} size="xs" />{p.name}
                </Button>
              </li>
            ))}
          </ul>
        )}
        <SegmentedControl className="w-full sm:w-fit" label={t('Kind')} value={kind} onChange={setKind} options={MOMENT_KINDS.map((id) => ({ id, label: KIND_LABEL[id]() }))} />
        <div className="grid gap-4 sm:grid-cols-2">
          <DateField label={t('Day')} value={date} onChange={(iso) => iso && setDate(iso)} validate={(iso) => (iso > today ? t('Choose a day that has been.') : null)} />
          <Field label={t('Place')}><Input value={place} maxLength={MAX_MOMENT_PLACE} onChange={(e) => setPlace(e.target.value)} /></Field>
        </div>
        <DialogFooter>
          {moment && <Button type="button" variant="ghost" size="sm" className="me-auto text-danger" onClick={() => save(() => deleteMoment(moment))} data-moment-delete>{t('Delete')}</Button>}
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" variant="primary" size="sm" disabled={!ready} data-moment-save>{moment ? t('Save') : t('Keep')}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}
