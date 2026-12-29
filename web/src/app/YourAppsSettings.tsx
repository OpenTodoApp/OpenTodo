// Settings → Integrations → Your apps (OpenSpec change your-apps, screen id
// settings/your-apps): the person's other apps of the family with their addresses.
// An app that is connected adds itself; one can be added by hand and any removed.
import { type FormEvent, useState } from 'react'
import { addApp, type AppEntry, appProblem, appsValue, FAMILY_APP_IDS, FAMILY_APPS, type FamilyApp, MAX_APPS, parseApps, removeApp, type YourApp, yourApps } from '../lib/apps'
import { t } from '../lib/i18n'
import { useUserPrefsRow } from '../lib/localData'
import { mutate } from '../lib/ops'
import { cardCopy, noticeCopy } from '../lib/settingsCopy'
import { applyBatch } from '../lib/undo'
import { USER_PREFS_ID } from '../lib/userPrefs'
import { AppMark, Button, ErrorText, IconButton, Input, Select, SettingRow, SettingsSection } from '../ui'
import { act } from './actionError'
import { showUndoToast } from './bulk/toastStore'

export function YourAppsSection() {
  const list = parseApps(useUserPrefsRow()?.apps)
  const save = (next: AppEntry[]) => act(mutate('user_prefs', USER_PREFS_ID, { apps: appsValue(next) }))
  const [app, setApp] = useState<FamilyApp>(FAMILY_APP_IDS[0])
  const [text, setText] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const remove = (a: YourApp) => {
    const label = t('Removed “{name}”', { name: a.name })
    act(applyBatch([{ entity: 'user_prefs', entityId: USER_PREFS_ID, patch: { apps: appsValue(removeApp(list, a.app, a.url)) }, base: { apps: appsValue(list) } }], { source: 'action', label })
      .then((entry) => { if (entry) showUndoToast(label, entry.id) }))
  }
  const add = (e: FormEvent) => {
    e.preventDefault()
    const why = appProblem(list, app, text.trim())
    if (why) {
      setProblem(noticeCopy('your-apps', why, { values: { n: MAX_APPS } }))
      return
    }
    save(addApp(list, app, text.trim()))
    setText('')
  }
  return (
    <SettingsSection {...cardCopy('your-apps')} testId="your-apps-settings">
      {yourApps(list).map((a) => (
        <SettingRow key={a.app + a.url} inline
          label={<span className="flex items-center gap-3"><AppMark app={a.app} />{FAMILY_APPS[a.app]}</span>}
          description={<span className="block ps-8 [overflow-wrap:anywhere]">{a.url}</span>}
          control={<IconButton icon="x" size="sm" label={t('Remove {name}', { name: a.name })} onClick={() => remove(a)} data-your-app-remove={a.app} />} />
      ))}
      <form onSubmit={add} noValidate>
        <SettingRow htmlFor="your-app-url" label={t('Add an app')} status={problem ? <ErrorText inline data-your-app-problem>{problem}</ErrorText> : undefined}
          control={
            <span className="flex w-full flex-wrap gap-2 sm:w-auto">
              <Select aria-label={t('App')} className="max-sm:w-full sm:w-44" value={app} onChange={(e) => { setApp(e.target.value as FamilyApp); setProblem(null) }} data-your-app-kind>
                {FAMILY_APP_IDS.map((id) => <option key={id} value={id}>{FAMILY_APPS[id]}</option>)}
              </Select>
              <Input id="your-app-url" type="url" inputMode="url" className="min-w-0 max-sm:min-h-11 max-sm:flex-1 sm:w-56" value={text} placeholder="https://" autoComplete="off" spellCheck={false} data-your-app-input
                onChange={(e) => { setText(e.target.value); setProblem(null) }} />
              <Button type="submit" size="sm" variant="secondary" className="max-sm:min-h-11" data-your-app-add>{t('Add')}</Button>
            </span>
          } />
      </form>
    </SettingsSection>
  )
}
