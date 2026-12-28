// What other people are to this one (OpenSpec change people-orbit, design D1): the tie shows
// on both their pages, each from its own side.
import { useMemo, useRef, useState, type FormEvent } from 'react'
import { t } from '../../lib/i18n'
import { usePersonTieRows } from '../../lib/localData'
import { tiePeople } from '../../lib/personActions'
import { MAX_TIE_KIND, TIE_KINDS, tiesOf, type Tie } from '../../lib/ties'
import type { Person } from '../../lib/types'
import type { UndoableResult } from '../../lib/undoActions'
import { Button, ComboboxPanel, Dialog, DialogFooter, Field, Icon, IconButton, Input, Menu, MenuItem, Popover, Select } from '../../ui'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { PersonFace } from './PersonFace'
import { PersonRow } from './PersonRow'
import { tieWords } from './words'

const run = (p: Promise<UndoableResult>) => act(p.then((r) => { if (r.entry) showUndoToast(r.label, r.entry.id) }))
const OWN = 'own word'

/** One of the people, found by typing their name. */
function PersonPick({ choices, value, fixed, onChange, ...field }: { choices: readonly Person[]; value?: Person; fixed: boolean; onChange: (p: Person) => void; id?: string }) {
  const anchor = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  return (
    <>
      <button {...field} ref={anchor} type="button" disabled={fixed} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} className="ui-input flex items-center gap-2 text-start" data-tie-person>
        {value && <PersonFace person={value} size="sm" />}
        <span className={`user-text min-w-0 flex-1 truncate ${value ? '' : 'text-muted'}`}>{value?.name ?? t('Choose…')}</span>
        {!fixed && <Icon name="chevron-down" className="shrink-0 text-faint" />}
      </button>
      <Popover open={open} onClose={() => setOpen(false)} anchor={anchor} label={t('Person')} align="start" width="sm:w-80" className="p-2">
        <ComboboxPanel<Person> label={t('Person')} placeholder={t('Find people')} emptyText={t('Nobody matches.')} source={choices} getKey={(p) => p.id} getLabel={(p) => p.name}
          getKeywords={(p) => p.nickname} renderLeading={(p) => <PersonFace person={p} size="sm" />} onPick={onChange} onClose={() => setOpen(false)} />
      </Popover>
    </>
  )
}

function TieForm({ person, tie, choices, words, onClose }: {
  person: Person
  /** The one to change; a new one otherwise. */
  tie?: Tie
  choices: readonly Person[]
  /** The user's own words on other ties. */
  words: readonly string[]
  onClose: () => void
}) {
  const [other, setOther] = useState(tie?.person.id ?? '')
  const [kind, setKind] = useState(tie?.kind ?? '')
  const [own, setOwn] = useState('')
  const who = choices.find((p) => p.id === other)
  const said = kind === OWN ? own.trim() : kind
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!who || !said) return
    onClose()
    run(tiePeople(person, who, said))
  }
  return (
    <Dialog title={tie ? t('Change tie') : t('New tie')} onClose={onClose} size="sm" testId="tie-form">
      <form className="space-y-4" onSubmit={submit} noValidate>
        <Field label={t('Person')}>
          <PersonPick choices={choices} value={who} fixed={!!tie} onChange={(p) => setOther(p.id)} />
        </Field>
        <Field label={t('What they are to {name}', { name: person.name })}>
          <Select value={kind} onChange={(e) => setKind(e.target.value)} data-tie-kind>
            <option value="" disabled>{t('Choose…')}</option>
            {[...TIE_KINDS, ...words].map((k) => <option key={k} value={k}>{tieWords(k, person.name)}</option>)}
            <option value={OWN}>{t('Another word…')}</option>
          </Select>
        </Field>
        {kind === OWN && <Input autoFocus aria-label={t('Another word…')} value={own} maxLength={MAX_TIE_KIND} onChange={(e) => setOwn(e.target.value)} data-tie-own />}
        <DialogFooter>
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" variant="primary" size="sm" disabled={!who || !said} data-tie-save>{tie ? t('Save') : t('Add tie')}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}

export function PersonTies({ person, people }: { person: Person; people: readonly Person[] }) {
  const rows = usePersonTieRows()
  const [form, setForm] = useState<{ tie?: Tie } | null>(null)
  const ties = useMemo(() => tiesOf(person.id, rows ?? [], new Map(people.map((p) => [p.id, p]))), [person.id, rows, people])
  const words = useMemo(() => {
    const known = new Set<string>(TIE_KINDS)
    return [...new Set((rows ?? []).flatMap((r) => (r.deleted_at || !r.kind || r._e2ee?.raw?.kind || known.has(r.kind) ? [] : [r.kind])))].sort()
  }, [rows])
  const free = people.filter((p) => p.id !== person.id && !ties.some((x) => x.person.id === p.id))
  if (people.length < 2) return null
  return (
    <section data-person-ties>
      <div className="flex items-center justify-between">
        <h2 className="text-meta font-semibold text-muted">{t('Ties')}</h2>
        {free.length > 0 && <IconButton icon="plus" size="sm" label={t('New tie')} onClick={() => setForm({})} />}
      </div>
      {ties.length > 0 && (
        <ul className="-mx-2 pt-1 @max-3xl:mx-0 @max-3xl:overflow-hidden @max-3xl:rounded-phone-card @max-3xl:bg-surface @max-3xl:px-2 @max-3xl:shadow-1 @max-3xl:dark:bg-raised">
          {ties.map((tie) => (
            <li key={tie.id} className="flex items-center" data-person-tie={tie.person.id}>
              <div className="min-w-0 flex-1"><PersonRow person={tie.person} under={tieWords(tie.kind, person.name)} /></div>
              <Menu kind="menu" align="end" label={t('Actions for {name}', { name: tie.person.name })} trigger={<Icon name="ellipsis" />} triggerClassName="ui-btn ui-btn--ghost ui-btn--sm ui-btn--icon">
                <MenuItem icon="pencil" label={t('Edit')} onSelect={() => setForm({ tie })} />
                <MenuItem icon="x" label={t('Remove')} onSelect={() => run(tiePeople(person, tie.person, ''))} />
              </Menu>
            </li>
          ))}
        </ul>
      )}
      {form && <TieForm person={person} tie={form.tie} choices={form.tie ? [form.tie.person] : free} words={words} onClose={() => setForm(null)} />}
    </section>
  )
}
