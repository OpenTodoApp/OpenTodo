// The person's yes to the badge service (OpenSpec change supporting-member, "Nothing by
// itself"): off by default, asked on the setup's last step and changed in Settings. It only
// decides whether Settings offers the service's page; nothing contacts the service by itself.
import { useEffect, useState } from 'react'
import { api } from '../../lib/api'
import { useDemo } from '../../lib/demoState'
import { t } from '../../lib/i18n'
import { useUserPrefsRow } from '../../lib/localData'
import { shell } from '../../lib/shell'
import { allowPage, pageAllowed } from '../../lib/supporter'
import { SettingRow, Switch } from '../../ui'
import { act } from '../actionError'

/** The account's code, from the person's own server: undefined while asking, empty when no badge can be added here (offline, a demo, a version without the project's key). */
export function useAccountCode(): string | undefined {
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

export function BadgeConsentRow() {
  const on = pageAllowed(useUserPrefsRow())
  const label = t('Supporter badge')
  return (
    <SettingRow label={label} description={t('Lets Settings open badges.open-todo.app, where supporters get a thank-you stamp. OpenTodo never contacts it by itself.')}
      control={<span data-supporter-consent><Switch checked={on} onChange={(v) => act(allowPage(v))} label={label} hideLabel /></span>} />
  )
}

/** The same row on the setup's last step, where a badge can be added. */
export default function SetupBadgeConsent() {
  const code = useAccountCode()
  return code && !shell() ? <div className="border-t border-soft pt-1"><BadgeConsentRow /></div> : null
}
