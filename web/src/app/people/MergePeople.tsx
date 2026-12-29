// Two saved people who may be one (OpenSpec change people-merge, design D4, layout A): the two
// side by side, the name chosen stays, and the rest of the other goes with them.
import { Fragment, useMemo, useState } from 'react'
import { t } from '../../lib/i18n'
import { maybeSame, readable, wayKey } from '../../lib/peopleMerge'
import { differentPeople, mergePeople } from '../../lib/peopleMergeActions'
import { detailsOf, openCount, waysOf, type OpenWith } from '../../lib/persons'
import { datesOf } from '../../lib/touch'
import type { Person } from '../../lib/types'
import type { UndoableResult } from '../../lib/undoActions'
import { Button, ComboboxPanel, Dialog, DialogFooter, ErrorText, RadioGroup } from '../../ui'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { PersonFace } from './PersonFace'
import { dateLabel, dayWords, openTasksWords, WAY_LABEL } from './words'

type Open = ReadonlyMap<string, OpenWith>

interface Fact { label: string; value: string; key: string }

/** What tells one person from another, a line each. */
const factsOf = (p: Person): Fact[] => [
  ...waysOf(p).map((w) => ({ label: w.label || (WAY_LABEL[w.kind] ?? WAY_LABEL.link)(), value: w.value, key: wayKey(w) })),
  ...datesOf(p).map((d) => ({ label: dateLabel(d), value: dayWords(d.date), key: `${dateLabel(d)}:${d.date.slice(-5)}` })),
  ...[[t('Nickname'), p.nickname], [t('Lives in'), p.lives_in], ...detailsOf(p).map((d) => [d.label, d.value]), [t('About'), p.about]]
    .flatMap(([label, value]) => (label && value ? [{ label, value, key: `${label}:${value}`.toLowerCase() }] : [])),
]

/** What is on both comes first, in one order, so that it stands side by side. */
function sideBySide(a: Fact[], b: Fact[]): [Fact[], Fact[]] {
  const both = a.filter((x) => b.some((y) => y.key === x.key)).map((x) => x.key)
  const order = (list: Fact[]) => [...both.map((key) => list.find((x) => x.key === key)!), ...list.filter((x) => !both.includes(x.key))]
  return [order(a), order(b)]
}

function Compare({ pair, open, onBack, onDone }: { pair: readonly [Person, Person]; open: Open; /** Back to choosing who; a pair the app found has the other answer instead. */ onBack?: () => void; onDone: (keep: Person) => void }) {
  const [kept, setKept] = useState(pair[0].id)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const facts = sideBySide(factsOf(pair[0]), factsOf(pair[1]))
  const keep = pair.find((p) => p.id === kept) ?? pair[0]
  const other = pair.find((p) => p !== keep)!
  const save = (work: () => Promise<UndoableResult | null>) => {
    setBusy(true)
    act((async () => {
      try {
        const r = await work()
        if (!r) return setError(t('Together they hold more than one person can. Remove something from one of them first.'))
        if (r.entry) showUndoToast(r.label, r.entry.id)
        onDone(keep)
      } finally { setBusy(false) }
    })())
  }
  return (
    <>
      <div className="grid grid-cols-2 gap-3 pb-4">
        {pair.map((p, side) => {
          const n = openCount(open.get(p.id))
          return (
            <div key={p.id} className="flex min-w-0 flex-col gap-3 rounded-card border border-default p-3 sm:p-4">
              <PersonFace person={p} size="lg" />
              <span className="user-text wrap-anywhere text-body font-semibold text-strong">{p.name}</span>
              {facts[side].map((f, i) => (
                <div key={i} className="min-w-0">
                  <span className="user-text block text-meta text-muted first-letter:uppercase">{f.label}</span>
                  <span className="user-text line-clamp-4 wrap-anywhere whitespace-pre-line text-body text-default">{f.value.split(/(?<=[@.])/).map((part, k) => <Fragment key={k}>{k > 0 && <wbr />}{part}</Fragment>)}</span>
                </div>
              ))}
              {n > 0 && <span className="block text-meta text-muted">{openTasksWords(n)}</span>}
            </div>
          )
        })}
      </div>
      {pair[0].name !== pair[1].name && (
        <RadioGroup variant="list" label={t('Name to keep')} dataKey="merge-keep" value={keep.id} onChange={setKept} className="pb-4" options={pair.map((p) => ({ value: p.id, label: <span className="user-text wrap-anywhere">{p.name}</span> }))} />
      )}
      {error && <ErrorText>{error}</ErrorText>}
      <DialogFooter className="sticky bottom-0 z-raised -mx-4 -mb-[max(1rem,var(--safe-bottom))] border-t border-default bg-surface px-4 pt-2 pb-[max(0.5rem,var(--safe-bottom))] sm:-bottom-4 sm:rounded-b-card">
        {onBack ? <Button variant="ghost" size="sm" disabled={busy} onClick={onBack}>{t('Back')}</Button> : <Button variant="ghost" size="sm" disabled={busy} onClick={() => save(() => differentPeople(pair[0], pair[1]))} data-merge-different>{t('Two different people')}</Button>}
        <Button variant="primary" size="sm" disabled={busy} onClick={() => save(() => mergePeople(keep, other))} data-merge>{t('Merge')}</Button>
      </DialogFooter>
    </>
  )
}

/** The pairs that may be one person, one after the other until none is left. */
export function MergeSuggestions({ people, open, onClose }: { people: readonly Person[]; open: Open; onClose: () => void }) {
  const pairs = useMemo(() => maybeSame(people), [people])
  const pair = pairs[0]
  if (!pair) return null
  return (
    <Dialog title={t('The same person?')} onClose={onClose} size="md" placement="sheet" testId="merge-people">
      <Compare key={pair.map((p) => p.id).join()} pair={pair} open={open} onDone={() => { if (pairs.length === 1) onClose() }} />
    </Dialog>
  )
}

/** Merging one person with another the user picks. */
export function MergeWith({ person, people, open, onDone, onClose }: { person: Person; people: readonly Person[]; open: Open; onDone: (keep: Person) => void; onClose: () => void }) {
  const [other, setOther] = useState<Person>()
  const choices = useMemo(() => people.filter((p) => p.id !== person.id && readable(p)), [people, person.id])
  return (
    <Dialog title={other ? t('Merge') : t('Merge with…')} onClose={onClose} size={other ? 'md' : 'sm'} placement="sheet" testId="merge-people">
      {other ? <Compare pair={[person, other]} open={open} onBack={() => setOther(undefined)} onDone={onDone} /> : (
        <ComboboxPanel<Person> label={t('Person')} placeholder={t('Find people')} emptyText={t('Nobody matches.')} source={choices} getKey={(p) => p.id} getLabel={(p) => p.name}
          getKeywords={(p) => p.nickname} renderLeading={(p) => <PersonFace person={p} size="sm" />} onPick={setOther} onClose={() => {}} />
      )}
    </Dialog>
  )
}

/** Says that some people may be one; nothing while nobody is. */
export function MaybeSame({ people, open }: { people: readonly Person[]; open: Open }) {
  const [comparing, setComparing] = useState(false)
  const pairs = useMemo(() => maybeSame(people), [people])
  if (!pairs.length) return null
  const [a, b] = pairs[0]
  return (
    <>
      <div role="note" className="mb-4 flex items-center gap-3" data-maybe-same>
        <span className="min-w-0 text-body text-muted">{pairs.length === 1 ? t('{a} and {b} may be the same person.', { a: a.name, b: b.name }) : t('{n, plural, one {# pair of people may be the same.} other {# pairs of people may be the same.}}', { n: pairs.length })}</span>
        <Button size="sm" onClick={() => setComparing(true)} data-compare>{t('Compare')}</Button>
      </div>
      {comparing && <MergeSuggestions people={people} open={open} onClose={() => setComparing(false)} />}
    </>
  )
}
