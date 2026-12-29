// Settings → Data (OpenSpec trash-and-history, unarchive-projects; settings-redesign D3).
// The archived projects themselves are listed on the All projects page (sidebar-favourites
// D6); this section links there with the list open. The Fields row opens the
// fields of every project (global-fields D4).
import { useState } from 'react'
import { setAutoArchive, useAutoArchive } from '../lib/archive'
import { lazy } from '../lib/lazy'
import { Button, SettingRow, SettingsSection } from '../ui'
import { LinkButton, Switch } from '../ui'
import { navigate } from './router'
import { followLink } from './settingsLinks'
import { t } from '../lib/i18n'
import { act } from './actionError'
import { cardCopy, rowCopy, SETTINGS_COPY } from '../lib/settingsCopy'

const FieldsDialog = lazy(() => import('./FieldsDialog').then((m) => ({ default: m.FieldsDialog })))

/** Per-device opt-out of automatic archiving (trash-and-history), stored in local meta, and the way to the archived projects (unarchive-projects). */
export function AutoArchiveSection() {
  const on = useAutoArchive()
  return <AutoArchiveView on={on} onChange={(v) => act(setAutoArchive(v))} />
}

export function AutoArchiveView({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <SettingsSection {...cardCopy('projects')} description={
      <>{t.rich(SETTINGS_COPY.projects.description, { a: (chunks) => <a className="text-accent underline" href="/trash" onClick={(e) => { e.preventDefault(); navigate({ view: 'trash' }) }}>{chunks}</a> })}</>
    }>
      <SettingRow {...rowCopy('projects', 'auto')} scope="device"
        control={<Switch checked={on} onChange={onChange} label={t('Archive projects automatically after 30 days without open tasks (this device)')} hideLabel />} />
      <SettingRow {...rowCopy('projects', 'archived')}
        control={<LinkButton size="sm" href="/projects#archived" data-archived-link
          onClick={(e) => followLink(e, { view: 'projects', archived: true })}>{t('Show archived projects')}</LinkButton>} />
      <FieldsRow />
    </SettingsSection>
  )
}

/** The fields of every project (global-fields): ops, so they work offline too. */
function FieldsRow() {
  const [open, setOpen] = useState(false)
  return (
    <SettingRow {...rowCopy('projects', 'fields')} control={<>
      <Button size="sm" onClick={() => setOpen(true)} data-global-fields>{t('Fields…')}</Button>
      {open && <FieldsDialog everyProject onClose={() => setOpen(false)} />}
    </>} />
  )
}
