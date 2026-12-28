// The envelope and the letter (OpenSpec change supporting-member, "The arrival and the
// letter"). A key that arrives waits here: the badge is added when the person opens the
// envelope, and closing it adds nothing.
import { useState } from 'react'
import { api } from '../../lib/api'
import { t } from '../../lib/i18n'
import { firstStamp, readBadge, type Badge } from '../../lib/supporter'
import { setSupporterKey, useSupporterKey } from '../../lib/supporterKey'
import { useAction } from '../../lib/useAction'
import { Button, Dialog, ErrorText, LinkButton } from '../../ui'
import { DISCORD_URL } from '../WelcomeDialog'
import { INK, PAPER, PAPER_EDGE } from './inks'
import { firstName, letterWords, REDDIT_URL } from './letter'
import { PostedStamp } from './stamps'

/** The letter on its own, opened again from Settings → About. */
export function SupporterLetter({ name, badge, onClose }: { name: string; badge: Badge; onClose: () => void }) {
  return <Dialog title={t('Letter')} onClose={onClose} size="lg" testId="supporter-letter"><Letter name={name} badge={badge} /></Dialog>
}

function Letter({ name, badge }: { name: string; badge: Badge }) {
  const words = letterWords()
  return (
    <div className="flex justify-center p-4 pb-6">
      <article lang={words.lang} data-theme="light" className="sm-open w-full max-w-[34rem] rounded-card px-6 py-8 text-start text-prose sm:px-12 sm:py-10" style={{ background: PAPER, color: INK, ...PAPER_EDGE }}>
        <div className="mb-5 flex items-start justify-between gap-4">
          <p tabIndex={-1} data-autofocus className="min-w-0 pt-2 font-semibold outline-none [overflow-wrap:anywhere]">{words.dear(firstName(name))}</p>
          <PostedStamp id={firstStamp(badge)} day={badge.day} width={132} letter />
        </div>
        <div className="space-y-4">{words.body.map((p) => <p key={p}>{p}</p>)}</div>
        <div className="mt-5 flex flex-wrap gap-2">
          <LinkButton href="mailto:info@open-todo.app" icon="mail">{t('Email')}</LinkButton>
          <LinkButton href={DISCORD_URL} external icon="messages-square">Discord</LinkButton>
          {REDDIT_URL && <LinkButton href={REDDIT_URL} external icon="message-circle">Reddit</LinkButton>}
        </div>
        <p className="mt-7 text-h2 italic">Raffaele</p>
      </article>
    </div>
  )
}

/** Shown over the app while a key waits; nothing without one. */
export default function SupporterArrival({ name }: { name: string }) {
  const key = useSupporterKey()
  const [opened, setOpened] = useState(false)
  const { busy, error, run } = useAction()
  if (!key) return null
  const close = () => { setOpened(false); setSupporterKey(null) }
  const badge = readBadge(key)
  if (!badge) {
    return (
      <Dialog title={t('Support OpenTodo')} onClose={close} size="sm" testId="supporter-arrival">
        <div className="space-y-4 p-4">
          <ErrorText>{t('This key is not valid. Copy it again, from the first letter to the last.')}</ErrorText>
          <div className="flex justify-end"><Button onClick={close}>{t('Close')}</Button></div>
        </div>
      </Dialog>
    )
  }
  if (opened) return <SupporterLetter name={name} badge={badge} onClose={close} />
  const first = firstName(name)
  return (
    <Dialog title={first ? t('You have mail, {name}', { name: first }) : t('You have mail')} onClose={close} size="md" dismissable={false} testId="supporter-arrival">
      <div className="flex flex-col items-center gap-6 p-4 pb-6">
        <div className="relative aspect-[1.6] w-full max-w-[27rem] rounded-card" style={{ background: PAPER, color: INK, ...PAPER_EDGE }}>
          <div className="absolute end-[4%] top-[6%] w-[48%]"><PostedStamp id={firstStamp(badge)} day={badge.day} width={206} letter animate /></div>
          <div className="absolute bottom-[12%] start-[8%] max-w-[84%] text-start text-body sm:text-prose">
            <p className="truncate font-semibold">{name}</p>
            <p>{t('Supporting member since {year}', { year: String(badge.year) })}</p>
          </div>
        </div>
        {error && <ErrorText>{error}</ErrorText>}
        <Button variant="primary" busy={busy} data-autofocus data-supporter-open
          onClick={() => void run(async () => { await api.addSupporterBadge(key); setOpened(true) })}>{t('Open the letter')}</Button>
      </div>
    </Dialog>
  )
}
