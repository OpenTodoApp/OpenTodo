// Import from a file, read on this device (OpenSpec change people, design D5), or from an
// address book (people-address-book): nobody is chosen at the start, and only the chosen
// people are stored. What changed for somebody already here is chosen the same way (people-update
// D3). The file of OpenTodo People or Monica is the user's own book moving, so there
// everybody new is chosen (people-import D3).
import { useMemo, useRef, useState, type ChangeEvent } from 'react'
import { contactsHere, withChanges, type ContactChange } from '../../lib/contactChanges'
import { formatList, t } from '../../lib/i18n'
import { importPeople, type Imported, type PersonInput } from '../../lib/personActions'
import { personKey } from '../../lib/persons'
import { importPeopleFile, readPeopleFile, type FilePerson, type PeopleFile } from '../../lib/peopleFile'
import { currentUserId } from '../../lib/sharing'
import type { Person } from '../../lib/types'
import { decode, readVcards, VCARD_MAX_BYTES, VCARD_MAX_CARDS } from '../../lib/vcard'
import { Button, Checkbox, Dialog, DialogFooter, ErrorText, Input } from '../../ui'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { AddressBookForm, useAddressBooks, useReadContacts } from './AddressBooks'
import { dayWords, WAY_LABEL } from './words'

/** Monica puts every photo in its file. */
const JSON_MAX_BYTES = 250 * 1024 * 1024

const HEADING = 'flex min-h-8 items-center justify-between gap-3 pt-4 [&_h3]:text-meta [&_h3]:font-semibold [&_h3]:text-muted'
const FIELD_LABEL = { ...WAY_LABEL, name: () => t('Name'), nickname: () => t('Nickname'), birthday: () => t('Birthday'), about: () => t('About'), remember: () => t('To remember') }

/** "Mobile, instead of +39 333 555 0142", or only what it is when it is new. */
function changeAbout({ field, label, from }: ContactChange): string {
  const what = label || FIELD_LABEL[field]()
  return from ? t('{label}, instead of {value}', { label: what, value: field === 'birthday' ? dayWords(from) : from }) : what
}

const without = <T,>(set: ReadonlySet<T>, gone: (x: T) => boolean) => new Set([...set].filter((x) => !gone(x)))

export function ImportPeople({ people, onClose, onAdded }: { people: readonly Person[]; onClose: () => void; /** Somebody new is in no circle yet. */ onAdded?: (r: Imported) => void }) {
  const [found, setFound] = useState<PersonInput[]>([])
  const [chosen, setChosen] = useState<ReadonlySet<number>>(new Set())
  /** What to take over for who is already here: "contact:change", by their places. */
  const [updates, setUpdates] = useState<ReadonlySet<string>>(new Set())
  /** Contacts that are another person than the one of their name here. */
  const [apart, setApartOnes] = useState<ReadonlySet<number>>(new Set())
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

  /** Who each contact is among the people here, with what changed; the user's own book moves without changes. */
  const here = useMemo(() => {
    if (!moving) return contactsHere(people, found).map((h, i) => (apart.has(i) ? null : h))
    const byId = new Map(people.map((person) => [person.id, person]))
    return moving.people.map((p) => { const person = byId.get(p.id); return person ? { person, byName: false, changes: [] } : null })
  }, [found, people, moving, apart])
  const shown = useMemo(() => {
    const q = personKey(query)
    return found.map((who, i) => ({ who, i })).filter(({ who, i }) => !q || [who.name, here[i]?.person.name, who.nickname, who.about, ...who.ways.map((w) => w.value)].some((s) => personKey(s).includes(q)))
  }, [found, here, query])
  const changed = shown.filter(({ i }) => here[i]?.changes.length)
  const fresh = shown.filter(({ i }) => !here[i])
  const others = [...fresh, ...shown.filter(({ i }) => here[i] && !here[i].changes.length)]
  const all = fresh.length > 0 && fresh.every(({ i }) => chosen.has(i))
  const mark = (list: number[], on: boolean) => {
    const next = new Set(chosen)
    for (const i of list) { if (on) next.add(i); else next.delete(i) }
    setChosen(next)
  }
  const changeKeys = changed.flatMap(({ i }) => here[i]!.changes.map((_, k) => `${i}:${k}`))
  const take = (keys: string[], on: boolean) => setUpdates(on ? new Set([...updates, ...keys]) : without(updates, (k) => keys.includes(k)))
  /** Somebody else of the same name: a new person after all, and chosen. */
  const setApart = (i: number) => {
    setApartOnes(new Set([...apart, i]))
    setUpdates(without(updates, (k) => k.startsWith(`${i}:`)))
    mark([i], true)
  }

  const about = (who: PersonInput, i: number) => [here[i] && t('Already in People'), who.ways.find((w) => w.kind === 'email' || w.kind === 'phone')?.value].filter(Boolean).join(' · ')

  const tooLong = moving && formatList(moving.people.filter((p) => p.cut).map((p) => p.name))

  const back = () => { setFound([]); setMoving(null); setChosen(new Set()); setUpdates(new Set()); setApartOnes(new Set()); setQuery('') }

  /** Two contacts can be of one person: what is taken from both is one change to them. */
  const edits = () => {
    const by = new Map<Person, ContactChange[]>()
    here.forEach((h, i) => {
      const taken = h?.changes.filter((_, k) => updates.has(`${i}:${k}`))
      if (h && taken?.length) by.set(h.person, [...(by.get(h.person) ?? []), ...taken])
    })
    return [...by].map(([person, changes]) => ({ person, input: withChanges(person, changes) }))
  }
  const updated = new Set([...updates].map((k) => here[parseInt(k, 10)]?.person)).size

  const action = !updated ? t('{n, plural, =0 {Add people} one {Add # person} other {Add # people}}', { n: chosen.size })
    : !chosen.size ? t('{n, plural, one {Update # person} other {Update # people}}', { n: updated }) : t('Add {n} and update {m}', { n: chosen.size, m: updated })

  const add = () => {
    setBusy(true)
    act((async () => {
      try {
        const picked = found.filter((_, i) => chosen.has(i))
        const r = moving ? await importPeopleFile(moving, picked as FilePerson[]) : await importPeople(picked, edits())
        onClose()
        if (r.added.length && onAdded) onAdded(r)
        else if (r.entry) showUndoToast(r.label, r.entry.id)
      } finally { setBusy(false) }
    })())
  }

  const chooseFresh = fresh.length > 1 && <Checkbox checked={all} onChange={(e) => mark(fresh.map(({ i }) => i), e.target.checked)} className="items-center!" label={t('Choose all {n}', { n: fresh.length })} />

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
      ) : here.every((h) => h && !h.changes.length) ? (
        <>
          <p className="py-2 text-body text-muted">{moving ? t('Everyone in this file is already in People.') : t('Everyone is already in People, and nothing changed.')}</p>
          <DialogFooter><Button variant="ghost" size="sm" onClick={back}>{t('Back')}</Button></DialogFooter>
        </>
      ) : (
        <>
          {moving?.more && <p className="pb-3 text-meta text-muted">{moving.from === 'monica' ? t('The journal, activities, calls, life events, photos and documents are not brought over.') : t('The diary and photos are not brought over.')}</p>}
          {tooLong && <p className="pb-3 text-meta text-muted">{t('More is written about these people than fits, so the end is left out: {names}', { names: tooLong })}</p>}
          <Input type="search" aria-label={t('Find people')} placeholder={t('Find people')} value={query} onChange={(e) => setQuery(e.target.value)} />
          {changed.length > 0 && (
            <section aria-label={t('What changed')} data-people-changed>
              <div className={HEADING}>
                <h3>{t('What changed')}</h3>
                {changeKeys.length > 1 && <Checkbox checked={changeKeys.every((k) => updates.has(k))} onChange={(e) => take(changeKeys, e.target.checked)} className="items-center!" label={t('Choose all {n}', { n: changeKeys.length })} />}
              </div>
              {changed.map(({ i }) => {
                const { person, byName, changes } = here[i]!
                return (
                  <fieldset key={i} className="row-offscreen pb-2">
                    <legend className="user-text wrap-anywhere pt-2 pb-1 text-body font-medium text-strong">{person.name}</legend>
                    {changes.map((c, k) => (
                      <div key={k} className="py-1.5 pointer-coarse:py-0">
                        <Checkbox checked={updates.has(`${i}:${k}`)} onChange={(e) => take([`${i}:${k}`], e.target.checked)} label={<span className="user-text line-clamp-3 wrap-anywhere">{c.field === 'birthday' ? dayWords(c.to) : c.to}</span>} description={<span className="user-text line-clamp-3 wrap-anywhere first-letter:uppercase">{changeAbout(c)}</span>} />
                      </div>
                    ))}
                    {byName && <Button variant="ghost" size="sm" className="-ms-2.5" onClick={() => setApart(i)} data-people-apart>{t('Add as another person')}</Button>}
                  </fieldset>
                )
              })}
            </section>
          )}
          {others.length > 0 && (changed.length > 0
            ? <div className={HEADING}><h3>{t('Everyone else')}</h3>{chooseFresh}</div>
            : chooseFresh && <div className="border-b border-soft py-3">{chooseFresh}</div>)}
          <ul className="py-1" data-people-found>
            {others.map(({ who, i }) => (
              <li key={i} className="row-offscreen py-1.5 pointer-coarse:py-0">
                <Checkbox checked={chosen.has(i)} disabled={!!here[i]} onChange={(e) => mark([i], e.target.checked)} label={who.name} className={about(who, i) ? '' : 'items-center!'} description={about(who, i)} />
              </li>
            ))}
          </ul>
          {shown.length === 0 && <p className="py-2 text-body text-muted">{t('Nobody matches.')}</p>}
          <DialogFooter className="sticky bottom-0 z-raised -mx-4 -mb-[max(1rem,var(--safe-bottom))] border-t border-default bg-surface px-4 pt-2 pb-[max(0.5rem,var(--safe-bottom))] sm:-bottom-4 sm:rounded-b-card">
            <Button variant="ghost" size="sm" onClick={back}>{t('Back')}</Button>
            <Button variant="primary" size="sm" disabled={chosen.size + updated === 0 || busy} onClick={add} data-people-import>{action}</Button>
          </DialogFooter>
        </>
      )}
    </Dialog>
  )
}
