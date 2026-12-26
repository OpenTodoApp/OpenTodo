// What two partners say to each other about a habit (habit-partners): cheers, waves,
// sealed notes and thank yous, newest first, under the bar to send one.
import { useState, type FormEvent } from 'react'
import { composing } from '../../../lib/composeKey'
import { QUICK_CHEERS, sendHabitCheer, thankHabitCheer, WAVE, type HabitCheer, type HabitMessage, type HabitPartner } from '../../../lib/habitPartners'
import { t } from '../../../lib/i18n'
import { useOnline } from '../../../lib/online'
import { useAction } from '../../../lib/useAction'
import { Avatar, Button, Dialog, DialogFooter, ErrorText, Field, Icon, IconButton, Input, NumberInput } from '../../../ui'
import { act } from '../../actionError'
import { personName, personPicture } from './usePartners'

const MAX_TEXT = 140
const EMOJI = 'flex size-11 items-center justify-center rounded-full border border-soft bg-surface text-title transition-transform hover:bg-hue-soft active:scale-90 disabled:opacity-50 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'

function Sealed({ c, name }: { c: HabitCheer; name: string }) {
  return (
    <li data-sealed={c.id} className={`flex items-center gap-3 rounded-card border border-soft px-3.5 py-2.5 ${c.mine ? 'bg-hue-soft' : 'bg-surface'}`}>
      <Icon name="mail" size="md" className="shrink-0 text-muted" />
      <span className="min-w-0 flex-1">
        <span className="user-text block text-body text-default">{c.mine ? c.text : t('A note from {name}', { name })}</span>
        {c.opens_in > 0 && <span className="block text-meta text-muted">{t('{n, plural, one {Opens after # more day} other {Opens after # more days}}', { n: c.opens_in })}</span>}
      </span>
    </li>
  )
}

function Bubble({ mine, p, children }: { mine: boolean; p: HabitPartner; children: React.ReactNode }) {
  return (
    <div className={`flex items-end gap-2 ${mine ? 'justify-end' : ''}`}>
      {!mine && <Avatar id={p.person.id ?? p.id} name={personName(p)} src={personPicture(p)} />}
      <div className={`user-text max-w-[80%] rounded-card px-3.5 py-2 text-body text-default ${mine ? 'bg-hue-soft' : 'border border-soft bg-surface'}`}>{children}</div>
    </div>
  )
}

function Message({ c, p }: { c: HabitCheer; p: HabitPartner }) {
  const online = useOnline()
  const name = personName(p)
  return (
    <li className="space-y-2" data-cheer={c.id} data-mine={c.mine || undefined}>
      <span className="sr-only">{c.mine ? t('You') : name}</span>
      <Bubble mine={c.mine} p={p}>
        {c.kind === 'sealed' && <Icon name="mail" size="sm" className="me-2 inline text-hue" />}
        {c.kind === 'wave' ? (c.mine ? t('Waved') : t('{name} waved', { name })) : c.text}
      </Bubble>
      {c.thanked ? <Bubble mine={!c.mine} p={p}>{t('Thank you')}</Bubble>
        : !c.mine && (
          <Button size="sm" variant="ghost" icon="heart" className="ms-8" disabled={!online} data-thank={c.id}
            onClick={() => { const sent = thankHabitCheer(p.id, c.id); act(sent); return sent.catch(() => undefined) }}>{t('Say thank you')}</Button>
        )}
    </li>
  )
}

export function PartnerMessages({ p }: { p: HabitPartner }) {
  // Theirs first: the ones waiting for me.
  const closed = p.cheers.filter((c) => !c.open).sort((a, b) => Number(a.mine) - Number(b.mine))
  const open = p.cheers.filter((c) => c.open)
  const name = personName(p)
  return (
    <>
      {closed.length > 0 && <ul className="space-y-2" aria-label={t('Sealed note')}>{closed.map((c) => <Sealed key={c.id} c={c} name={name} />)}</ul>}
      {open.length > 0 && <ul className="space-y-3" aria-label={t('Messages')} data-partner-messages>{open.map((c) => <Message key={c.id} c={c} p={p} />)}</ul>}
    </>
  )
}

/** A wave while their day is open, quick emoji, one line of my own words, and a sealed note. */
export function CheerBar({ p }: { p: HabitPartner }) {
  const online = useOnline()
  const [text, setText] = useState('')
  const [sealing, setSealing] = useState(false)
  const { busy, error, run } = useAction()
  const off = busy || !online
  const canWave = !p.waved_today && (p.habit?.today_state === 'pending' || p.habit?.today_state === 'partial')
  const send = (message: HabitMessage, done?: () => void) => run(async () => { await sendHabitCheer(p.id, message); done?.() })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (text.trim() && !off) void send({ kind: 'cheer', text }, () => setText(''))
  }
  return (
    <div className="space-y-3" data-cheer-bar>
      <div className="flex justify-between gap-2 sm:justify-center sm:gap-3" role="group" aria-label={t('Say something kind')}>
        {canWave && <button type="button" disabled={off} aria-label={t('Wave to {name}', { name: personName(p) })} onClick={() => void send({ kind: 'wave' })} data-wave={p.id} className={EMOJI}>{WAVE}</button>}
        {QUICK_CHEERS.map((e) => (
          <button key={e} type="button" disabled={off} aria-label={t('Send {emoji}', { emoji: e })} onClick={() => void send({ kind: 'cheer', text: e })} data-quick-cheer
            className={EMOJI}>{e}</button>
        ))}
      </div>
      <form onSubmit={submit} className="flex items-center gap-1">
        <IconButton type="button" icon="mail" label={t('Leave a sealed note')} disabled={!online} onClick={() => setSealing(true)} data-seal />
        <Input value={text} maxLength={MAX_TEXT} disabled={!online} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (composing(e) && e.key === 'Enter') e.preventDefault() }}
          aria-label={t('Say something kind')} placeholder={t('Say something kind')} enterKeyHint="send" className="flex-1" data-cheer-text />
        <IconButton type="submit" icon="send" label={t('Send')} disabled={off || !text.trim()} data-cheer-send />
      </form>
      {!online && <p className="text-meta text-muted">{t('Needs a connection.')}</p>}
      {error && <ErrorText>{error}</ErrorText>}
      {sealing && <SealDialog p={p} onClose={() => setSealing(false)} />}
    </div>
  )
}

function SealDialog({ p, onClose }: { p: HabitPartner; onClose: () => void }) {
  const [text, setText] = useState('')
  const [days, setDays] = useState(3)
  const [valid, setValid] = useState(true)
  const { busy, error, run } = useAction()
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (text.trim() && valid) void run(async () => { await sendHabitCheer(p.id, { kind: 'sealed', text, after_days: days }); onClose() })
  }
  return (
    <Dialog title={t('Sealed note')} onClose={onClose} testId="sealed-note">
      <form className="space-y-4" onSubmit={submit}>
        <Field label={t('Note')}>
          <Input autoFocus value={text} maxLength={MAX_TEXT} placeholder={t('Dinner is on me')} onChange={(e) => setText(e.target.value)} data-seal-text />
        </Field>
        <NumberInput label={t('Opens when {name} keeps the habit', { name: personName(p) })} value={days} min={1} max={100} unit={t('days')} onChange={(n) => setDays(n ?? 1)} onValidityChange={setValid} />
        {error && <ErrorText>{error}</ErrorText>}
        <DialogFooter>
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" variant="primary" size="sm" disabled={busy || !text.trim() || !valid} data-seal-send>{t('Seal')}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}
