// Import from a file (OpenSpec change people, design D5): the file is read on this
// device, nobody is chosen at the start, and only the chosen people are stored.
import { useMemo, useState, type ChangeEvent } from 'react'
import { t } from '../../lib/i18n'
import { importPeople, type PersonInput } from '../../lib/personActions'
import { alreadySaved, personKey } from '../../lib/persons'
import type { Person } from '../../lib/types'
import { decode, readVcards, VCARD_MAX_BYTES, VCARD_MAX_CARDS } from '../../lib/vcard'
import { Button, Checkbox, Dialog, DialogFooter, ErrorText, Input } from '../../ui'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'

export function ImportPeople({ people, onClose }: { people: readonly Person[]; onClose: () => void }) {
  const [found, setFound] = useState<PersonInput[]>([])
  const [chosen, setChosen] = useState<ReadonlySet<number>>(new Set())
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const read = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setError('')
    if (file.size > VCARD_MAX_BYTES) return setError(t('This file is larger than {n} MB.', { n: VCARD_MAX_BYTES / 1024 / 1024 }))
    const cards = readVcards(decode(new Uint8Array(await file.arrayBuffer())))
    if (cards.length === 0) return setError(t('There are no contacts in this file.'))
    if (cards.length > VCARD_MAX_CARDS) return setError(t('This file has more than {n} contacts.', { n: VCARD_MAX_CARDS }))
    setFound(cards)
  }

  const saved = useMemo(() => {
    const is = alreadySaved(people)
    return new Set(found.flatMap((who, i) => (is(who) ? [i] : [])))
  }, [found, people])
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

  const add = () => {
    setBusy(true)
    act((async () => {
      try {
        const r = await importPeople(found.filter((_, i) => chosen.has(i)))
        onClose()
        if (r.entry) showUndoToast(r.label, r.entry.id)
      } finally { setBusy(false) }
    })())
  }

  return (
    <Dialog title={t('Import contacts')} onClose={onClose} size="md" testId="import-people">
      {found.length === 0 ? (
        <div className="space-y-3">
          <p className="text-body text-default">{t('Export your contacts as a vCard file (.vcf) from iCloud, Google or your phone, then choose who to add.')}</p>
          <input type="file" accept=".vcf,.vcard,text/vcard,text/x-vcard" aria-label={t('vCard file')} className="block w-full text-body" onChange={(e) => act(read(e))} data-people-file />
          {error && <ErrorText>{error}</ErrorText>}
        </div>
      ) : (
        <>
          <Input type="search" aria-label={t('Find people')} placeholder={t('Find people')} value={query} onChange={(e) => setQuery(e.target.value)} />
          {fresh.length > 1 && <div className="border-b border-soft py-3"><Checkbox checked={all} onChange={(e) => mark(fresh.map(({ i }) => i), e.target.checked)} label={t('Choose all {n}', { n: fresh.length })} /></div>}
          <ul className="py-1" data-people-found>
            {shown.map(({ who, i }) => (
              <li key={i} className="row-offscreen py-1.5">
                <Checkbox checked={chosen.has(i)} onChange={(e) => mark([i], e.target.checked)} label={who.name}
                  description={saved.has(i) ? t('Already in People') : who.ways.find((w) => w.kind === 'email' || w.kind === 'phone')?.value} />
              </li>
            ))}
          </ul>
          {shown.length === 0 && <p className="py-2 text-body text-muted">{t('Nobody matches.')}</p>}
          <DialogFooter>
            <Button variant="ghost" size="sm" onClick={onClose}>{t('Cancel')}</Button>
            <Button variant="primary" size="sm" disabled={chosen.size === 0 || busy} onClick={add} data-people-import>{t('{n, plural, =0 {Add people} one {Add # person} other {Add # people}}', { n: chosen.size })}</Button>
          </DialogFooter>
        </>
      )}
    </Dialog>
  )
}
