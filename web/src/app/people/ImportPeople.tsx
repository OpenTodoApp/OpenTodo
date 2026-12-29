// Import from a file, read on this device (OpenSpec change people, design D5), or from an
// address book (people-address-book): nobody is chosen at the start, and only the chosen
// people are stored. The file of OpenTodo People or Monica is the user's own book moving, so there
// everybody new is chosen (people-import D3).
import { useMemo, useRef, useState, type ChangeEvent } from 'react'
import { formatList, t } from '../../lib/i18n'
import { importPeople, type PersonInput } from '../../lib/personActions'
import { alreadySaved, personKey } from '../../lib/persons'
import { importPeopleFile, readPeopleFile, type FilePerson, type PeopleFile } from '../../lib/peopleFile'
import { currentUserId } from '../../lib/sharing'
import type { Person } from '../../lib/types'
import { decode, readVcards, VCARD_MAX_BYTES, VCARD_MAX_CARDS } from '../../lib/vcard'
import { Button, Checkbox, Dialog, DialogFooter, ErrorText, Input } from '../../ui'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { AddressBookForm, useAddressBooks, useReadContacts } from './AddressBooks'

/** Monica puts every photo in its file. */
const JSON_MAX_BYTES = 250 * 1024 * 1024

export function ImportPeople({ people, onClose }: { people: readonly Person[]; onClose: () => void }) {
  const [found, setFound] = useState<PersonInput[]>([])
  const [chosen, setChosen] = useState<ReadonlySet<number>>(new Set())
  const [query, setQuery] = useState('')
  /** What the rest of OpenTodo People's file says; null for contacts. */
  const [moving, setMoving] = useState<PeopleFile | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [typing, setTyping] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const accounts = useAddressBooks()
  const own = useRef<HTMLInputElement>(null)
  const book = useReadContacts(setFound)

  const read = async (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0]
    e.target.value = ''
    if (!picked) return
    setError('')
    if (picked.size > VCARD_MAX_BYTES) return setError(t('This file is larger than {n} MB.', { n: VCARD_MAX_BYTES / 1024 / 1024 }))
    const cards = readVcards(decode(new Uint8Array(await picked.arrayBuffer())))
    if (cards.length === 0) return setError(t('There are no contacts in this file.'))
    if (cards.length > VCARD_MAX_CARDS) return setError(t('This file has more than {n} contacts.', { n: VCARD_MAX_CARDS }))
    setFound(cards)
  }

  const readOwn = async (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0]
    e.target.value = ''
    if (!picked) return
    setError('')
    if (picked.size > JSON_MAX_BYTES) return setError(t('This file is larger than {n} MB.', { n: JSON_MAX_BYTES / 1024 / 1024 }))
    const file = readPeopleFile(await picked.text(), (await currentUserId()) ?? '')
    if (!file?.people.length) return setError(t('Choose the JSON export of Monica or of OpenTodo People.'))
    if (file.people.length > VCARD_MAX_CARDS) return setError(t('This file has more than {n} contacts.', { n: VCARD_MAX_CARDS }))
    setMoving(file)
    setFound(file.people)
    setChosen(new Set(file.people.flatMap((p, i) => (people.some((x) => x.id === p.id) ? [] : [i]))))
  }

  const saved = useMemo(() => {
    if (moving) {
      const here = new Set(people.map((p) => p.id))
      return new Set(moving.people.flatMap((p, i) => (here.has(p.id) ? [i] : [])))
    }
    const is = alreadySaved(people)
    return new Set(found.flatMap((who, i) => (is(who) ? [i] : [])))
  }, [found, people, moving])
  const shown = useMemo(() => {
    const q = personKey(query)
    return found.map((who, i) => ({ who, i })).filter(({ who }) => !q || [who.name, who.nickname, who.about, ...who.ways.map((w) => w.value)].some((s) => personKey(s).includes(q)))
  }, [found, query])
  const fresh = shown.filter(({ i }) => !saved.has(i))
  const all = fresh.length > 0 && fresh.every(({ i }) => chosen.has(i))
  const mark = (list: number[], on: boolean) => {
    const next = new Set(chosen)
    for (const i of list) { if (on) next.add(i); else next.delete(i) }
    setChosen(next)
  }

  const about = (who: PersonInput, i: number) => [saved.has(i) && t('Already in People'), who.ways.find((w) => w.kind === 'email' || w.kind === 'phone')?.value].filter(Boolean).join(' · ')

  const tooLong = moving && formatList(moving.people.filter((p) => p.cut).map((p) => p.name))

  const back = () => { setFound([]); setMoving(null); setChosen(new Set()); setQuery('') }

  const add = () => {
    setBusy(true)
    act((async () => {
      try {
        const picked = found.filter((_, i) => chosen.has(i))
        const r = moving ? await importPeopleFile(moving, picked as FilePerson[]) : await importPeople(picked)
        onClose()
        if (r.entry) showUndoToast(r.label, r.entry.id)
      } finally { setBusy(false) }
    })())
  }

  return (
    <Dialog title={t('Import contacts')} onClose={onClose} size="md" testId="import-people">
      {found.length === 0 && typing ? <AddressBookForm onFound={setFound} onBack={() => setTyping(false)} /> : found.length === 0 ? (
        <div className="space-y-3">
          <input ref={file} type="file" accept=".vcf,.vcard,text/vcard,text/x-vcard" hidden aria-hidden="true" tabIndex={-1} onChange={(e) => act(read(e))} data-people-file />
          <input ref={own} type="file" accept=".json,application/json" hidden aria-hidden="true" tabIndex={-1} onChange={(e) => act(readOwn(e))} data-people-own-file />
          <div className="flex flex-col gap-2" data-import-from>
            {accounts?.map((c) => <Button key={c.id} className="justify-start" disabled={book.busy} onClick={() => void book.read({ connection_id: c.id })}>{c.name}</Button>)}
            {accounts && <Button className="justify-start" disabled={book.busy} onClick={() => setTyping(true)}>{t('Other address book…')}</Button>}
            <Button className="justify-start" disabled={book.busy} onClick={() => file.current?.click()}>{t('vCard file (.vcf)…')}</Button>
            <Button className="justify-start" disabled={book.busy} onClick={() => own.current?.click()}>{t('Monica or OpenTodo People (.json)…')}</Button>
          </div>
          {(error || book.error) && <ErrorText>{error || book.error}</ErrorText>}
        </div>
      ) : moving && saved.size === found.length ? (
        <>
          <p className="py-2 text-body text-muted">{t('Everyone in this file is already in People.')}</p>
          <DialogFooter><Button variant="ghost" size="sm" onClick={back}>{t('Back')}</Button></DialogFooter>
        </>
      ) : (
        <>
          {moving?.more && <p className="pb-3 text-meta text-muted">{moving.from === 'monica' ? t('The journal, activities, calls, life events, photos and documents are not brought over.') : t('The diary and photos are not brought over.')}</p>}
          {tooLong && <p className="pb-3 text-meta text-muted">{t('More is written about these people than fits, so the end is left out: {names}', { names: tooLong })}</p>}
          <Input type="search" aria-label={t('Find people')} placeholder={t('Find people')} value={query} onChange={(e) => setQuery(e.target.value)} />
          {fresh.length > 1 && <div className="border-b border-soft py-3"><Checkbox checked={all} onChange={(e) => mark(fresh.map(({ i }) => i), e.target.checked)} className="items-center!" label={t('Choose all {n}', { n: fresh.length })} /></div>}
          <ul className="py-1" data-people-found>
            {shown.map(({ who, i }) => (
              <li key={i} className="row-offscreen py-1.5 pointer-coarse:py-0">
                <Checkbox checked={chosen.has(i)} disabled={!!moving && saved.has(i)} onChange={(e) => mark([i], e.target.checked)} label={who.name} className={about(who, i) ? '' : 'items-center!'} description={about(who, i)} />
              </li>
            ))}
          </ul>
          {shown.length === 0 && <p className="py-2 text-body text-muted">{t('Nobody matches.')}</p>}
          <DialogFooter className="sticky bottom-0 z-raised -mx-4 -mb-[max(1rem,var(--safe-bottom))] border-t border-default bg-surface px-4 pt-2 pb-[max(0.5rem,var(--safe-bottom))] sm:-bottom-4 sm:rounded-b-card">
            <Button variant="ghost" size="sm" onClick={back}>{t('Back')}</Button>
            <Button variant="primary" size="sm" disabled={chosen.size === 0 || busy} onClick={add} data-people-import>{t('{n, plural, =0 {Add people} one {Add # person} other {Add # people}}', { n: chosen.size })}</Button>
          </DialogFooter>
        </>
      )}
    </Dialog>
  )
}
