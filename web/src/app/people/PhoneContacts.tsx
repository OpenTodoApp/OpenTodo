// People in the phone's own contacts (OpenSpec change people-on-phone, design D5): one
// app password for each phone or computer, which reaches the people and nothing else.
import { useCallback, useEffect, useState } from 'react'
import { api } from '../../lib/api'
import { errorText } from '../../lib/errorText'
import { t } from '../../lib/i18n'
import type { AppPassword, CaldavSetting, User } from '../../lib/types'
import { useAction } from '../../lib/useAction'
import { Button, ConfirmDialog, Dialog, DialogFooter, ErrorText, ListRow, Notice } from '../../ui'
import { CopyValue } from '../CopyValue'
import { useDateTimeFormat } from '../DateTimePrefsProvider'
import { coarseDay } from '../TokensSection'

const describe = (err: unknown) => errorText(err, { offline: t('You’re offline. Connect a phone when you’re back online.') })

type Kind = 'iphone' | 'android' | 'other'
const kinds = (): { kind: Kind; name: string; where: string }[] => [
  { kind: 'iphone', name: 'iPhone', where: t('Settings → Apps → Contacts → Contacts Accounts → Add Account → Other → Add CardDAV Account') },
  { kind: 'android', name: 'Android', where: t('In the DAVx⁵ app: Login with URL and user name') },
  { kind: 'other', name: t('Another app'), where: t('Add a CardDAV account') },
]

/** Where to go on the phone, and what to type there. */
function Values({ where, values }: { where: string; values: [string, string][] }) {
  return (
    <div className="space-y-4" data-phone-values>
      <Notice tone="success">{t('Copy this {what} now. It will not be shown again.', { what: t('app password') })}</Notice>
      <p className="text-body text-default">{where}</p>
      <dl className="rounded-card border border-default px-3">
        {values.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-4 border-b border-soft py-2 last:border-b-0">
            <dt className="shrink-0 text-body text-muted">{label}</dt>
            <dd className="min-w-0"><CopyValue value={value} label={label} /></dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

export function PhoneContacts({ onClose }: { onClose: () => void }) {
  useDateTimeFormat()
  const [user, setUser] = useState<User | null>(null)
  const [setting, setSetting] = useState<CaldavSetting | null>(null)
  const [phones, setPhones] = useState<AppPassword[]>([])
  const [made, setMade] = useState<{ where: string; secret: string } | null>(null)
  const [revoking, setRevoking] = useState<AppPassword | null>(null)
  const { busy, error, setError, run } = useAction({ describe })

  const load = useCallback(async () => {
    try {
      const [me, on, list] = await Promise.all([api.me(), api.caldavSwitch.get(), api.listAppPasswords()])
      setUser(me.user)
      setSetting(on)
      setPhones(list.appPasswords.filter((p) => p.contacts && !p.revokedAt))
    } catch (err) { setError(describe(err)) }
  }, [setError])
  useEffect(() => { void load() }, [load])

  const connect = (name: string, where: string) => void run(async () => {
    // The owner's switch is the server's: whoever connects a phone wants it on.
    if (setting && !setting.enabled) setSetting({ ...setting, ...await api.caldavSwitch.put(true) })
    setMade({ where, secret: (await api.createContactsPassword(name)).secret })
  })
  const off = setting && !setting.enabled && user?.role !== 'owner'

  return (
    <Dialog title={t('Sync with phone')} onClose={onClose} size="md" placement="sheet" testId="phone-contacts">
      {made && setting && user ? (
        <div className="space-y-4">
          <Values where={made.where} values={[[t('Server'), setting.url], [t('User name'), user.email], [t('Password'), made.secret]]} />
          <DialogFooter><Button variant="primary" size="sm" onClick={onClose}>{t('Close')}</Button></DialogFooter>
        </div>
      ) : (
        <div className="space-y-4">
          {setting?.encryption ? <Notice>{t('Not available with end-to-end encryption: a contacts app can’t read your people.')}</Notice>
            : off ? <Notice>{t('Ask your server’s owner to let calendar and contacts apps sync.')}</Notice>
            : setting && (
              <>
                <p className="text-body text-muted">{t('Your people in the phone’s own contacts. What you change on one side changes on the other.')}{!setting.enabled && ' ' + t('Connecting one lets calendar and contacts apps sync with this server.')}</p>
                {!setting.secure && <Notice tone="danger">{t('Plain http: app passwords would travel unencrypted. Use HTTPS outside your home network.')}</Notice>}
                <div className="flex flex-col gap-2">
                  {kinds().map((k) => <Button key={k.kind} className="justify-start" disabled={busy} onClick={() => connect(k.name, k.where)} data-connect={k.kind}>{k.name}</Button>)}
                </div>
              </>
            )}
          {phones.length > 0 && (
            <section data-phones>
              <h3 className="text-meta font-medium text-muted">{t('Your apps')}</h3>
              <div className="-mx-3">
                {phones.map((p) => (
                  <ListRow key={p.id} label={p.name} meta={p.lastUsedAt ? t('Last used {day}', { day: coarseDay(p.lastUsedAt) }) : t('Not connected yet')}
                    menu={<Button variant="ghost" size="sm" aria-label={t('Disconnect {name}', { name: p.name })} onClick={() => setRevoking(p)}>{t('Disconnect')}</Button>} />
                ))}
              </div>
            </section>
          )}
          {error && <ErrorText>{error}</ErrorText>}
        </div>
      )}
      {revoking && (
        <ConfirmDialog title={t('Disconnect {name}?', { name: revoking.name })} confirmLabel={t('Disconnect')}
          consequence={t('It stops syncing at once. Your people stay here.')}
          onConfirm={async () => { await api.revokeAppPassword(revoking.id); await load() }} onCancel={() => setRevoking(null)} />
      )}
    </Dialog>
  )
}
