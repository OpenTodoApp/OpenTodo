// Settings → About → Support OpenTodo (OpenSpec change supporting-member): one button for
// whoever wants to support and whoever already did; for a member, their stamp and its
// extras. A native shell shows a member's card and never a way to pay.
import { Suspense, useEffect, useState, type FormEvent } from 'react'
import { api } from '../../lib/api'
import { useDemo } from '../../lib/demoState'
import { t } from '../../lib/i18n'
import { lazy } from '../../lib/lazy'
import { useUserPrefsRow } from '../../lib/localData'
import { cardCopy } from '../../lib/settingsCopy'
import { shell } from '../../lib/shell'
import { firstStamp, readBadge, readLook, setLook, supporterPageUrl, type Badge } from '../../lib/supporter'
import { setSupporterKey } from '../../lib/supporterKey'
import type { User, UserPrefs } from '../../lib/types'
import { Button, ErrorText, Icon, Input, LinkButton, SettingRow, SettingsSection, Switch } from '../../ui'
import { act } from '../actionError'
import { SPONSORS_URL } from '../WelcomeDialog'
import { CoffeeButton } from '../WelcomeNote'
import { firstName } from './letter'
import { SupporterLetter } from './SupporterArrival'
import { PostedStamp } from './stamps'

const SupporterAlbum = lazy(() => import('./SupporterAlbum'))
const SupporterPostcard = lazy(() => import('./SupporterPostcard'))

export default function SupportCard({ user }: { user: User }) {
  const prefs = useUserPrefsRow()
  const badge = readBadge(prefs?.supporter)
  if (prefs && badge) return <Member user={user} prefs={prefs} badge={badge} />
  return shell() ? null : <Invitation />
}

function Member({ user, prefs, badge }: { user: User; prefs: Partial<UserPrefs>; badge: Badge }) {
  const [open, setOpen] = useState<'letter' | 'album' | 'postcard' | null>(null)
  const look = readLook(prefs)
  const first = firstName(user.name)
  const close = () => setOpen(null)
  return (
    <SettingsSection {...cardCopy('about-support')} description={undefined} testId="supporter-card">
      <div className="flex flex-col items-start gap-5 py-5 sm:flex-row sm:items-center sm:gap-8">
        <PostedStamp id={firstStamp(badge)} day={badge.day} width={176} />
        <div className="min-w-0">
          <p className="text-h2 text-strong [overflow-wrap:anywhere]">{first ? t('Thank you, {name}', { name: first }) : t('Thank you')}</p>
          <p className="mt-1 text-body text-muted">{t('Supporting member since {year}', { year: String(badge.year) })}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setOpen('letter')} data-supporter-letter>{t('Read letter')}</Button>
            <Button size="sm" onClick={() => setOpen('album')} data-supporter-album>{t('Open album')}</Button>
            <Button size="sm" onClick={() => setOpen('postcard')} data-supporter-postcard>{t('See postcard')}</Button>
          </div>
        </div>
      </div>
      <SettingRow label={t('Stamp beside my name')} control={<Switch checked={look.name} onChange={(name) => act(setLook(prefs, { name }))} label={t('Stamp beside my name')} hideLabel />} />
      <SettingRow label={t('Postmark finished days')} control={<Switch checked={look.days} onChange={(days) => act(setLook(prefs, { days }))} label={t('Postmark finished days')} hideLabel />} />
      {open === 'letter' && <SupporterLetter name={user.name} badge={badge} onClose={close} />}
      <Suspense fallback={null}>
        {open === 'album' && <SupporterAlbum badge={badge} prefs={prefs} onClose={close} />}
        {open === 'postcard' && <SupporterPostcard name={user.name} badge={badge} onClose={close} />}
      </Suspense>
    </SettingsSection>
  )
}

/** The account's code: undefined while asking, empty when no badge can be added here (offline, a demo, a version without the project's key). */
function useAccountCode(): string | undefined {
  const demo = useDemo()
  const [code, setCode] = useState<string>()
  useEffect(() => {
    if (demo) return
    let live = true
    api.supporterAccount().then((r) => r.account ?? '', () => '').then((c) => { if (live) setCode(c) })
    return () => { live = false }
  }, [demo])
  return demo ? '' : code
}

function Invitation() {
  const account = useAccountCode()
  const [text, setText] = useState('')
  const [wrong, setWrong] = useState(false)
  const add = (e: FormEvent) => {
    e.preventDefault()
    const key = text.trim()
    if (!readBadge(key)) return setWrong(true)
    setText('')
    setSupporterKey(key)
  }
  return (
    <SettingsSection {...cardCopy('about-support')} testId="supporter-card">
      <div className="min-h-11 py-2" data-about-support>
        {account && <LinkButton href={supporterPageUrl(account)} external variant="primary" icon="heart" data-supporter-start>{t('Support OpenTodo')}</LinkButton>}
        {account === '' && (
          <div className="grid gap-2 sm:grid-cols-2">
            <CoffeeButton />
            <a href={SPONSORS_URL} target="_blank" rel="noopener noreferrer" data-welcome-sponsors
              className="flex items-center justify-center gap-2 rounded-control border border-default bg-surface px-4 py-2.5 text-body font-semibold text-default shadow-1 hover:bg-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
              <Icon name="heart" />
              {t('Sponsor on GitHub')}
            </a>
          </div>
        )}
      </div>
      {account && (
        <form onSubmit={add} noValidate>
          <SettingRow htmlFor="supporter-key" label={t('Paste your key')} status={wrong ? <ErrorText inline>{t('This key is not valid. Copy it again, from the first letter to the last.')}</ErrorText> : undefined}
            control={
              <span className="flex w-full gap-2 sm:w-auto">
                <Input id="supporter-key" className="min-w-0 max-sm:min-h-11 max-sm:flex-1 sm:w-56" value={text} placeholder="OT1." autoComplete="off" autoCapitalize="off" spellCheck={false}
                  onChange={(e) => { setText(e.target.value); setWrong(false) }} />
                <Button type="submit" className="max-sm:min-h-11" data-supporter-add>{t('Add badge')}</Button>
              </span>
            } />
        </form>
      )}
    </SettingsSection>
  )
}
