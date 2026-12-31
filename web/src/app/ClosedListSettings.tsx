// Settings → General → Start view and briefing → Today limit (OpenSpec change
// today-closed-list, design D5): the synced Today limit (Off, 3, 5, 7, 10 or a custom
// whole number from 1 to 20) and the Done today switch, for every mode.
import { useState } from 'react'
import { readTodayLimit, TODAY_LIMIT_CHOICES, TODAY_LIMIT_MAX } from '../lib/closedList'
import { doneTodayShown, setDoneTodayShown, setTodayLimit } from '../lib/closedListPrefs'
import { t } from '../lib/i18n'
import { useUserPrefsRow } from '../lib/localData'
import { cardCopy, rowCopy } from '../lib/settingsCopy'
import { NumberInput, Select, SettingRow, SettingsSection, Switch } from '../ui'
import { act } from './actionError'
import { composing } from '../lib/composeKey'

export function ClosedListSection({ bare }: { bare?: boolean } = {}) {
  const row = useUserPrefsRow()
  return <ClosedListView bare={bare} limit={readTodayLimit(row?.today_limit)} done={doneTodayShown(row)}
    onLimit={(n) => act(setTodayLimit(n))} onDone={(on) => act(setDoneTodayShown(on))} />
}

/** `bare` on the Today page (settings-see-and-try D4): the two rows, labels only, in the page's own group. */
export function ClosedListView({ limit, done, onLimit, onDone, bare }: { limit: number; done: boolean; onLimit: (n: number) => void; onDone: (on: boolean) => void; bare?: boolean }) {
  const preset = limit === 0 || (TODAY_LIMIT_CHOICES as readonly number[]).includes(limit)
  const [custom, setCustom] = useState(!preset)
  // The custom field keeps its last valid number; it is saved on Enter or when the field loses focus.
  const [draft, setDraft] = useState<number | null>(preset ? null : limit)
  const [valid, setValid] = useState(true)
  const choice = custom ? 'custom' : String(limit)
  const save = () => {
    if (valid && draft !== null && draft !== limit) onLimit(draft)
  }
  const copy = (key: 'limit' | 'done') => (bare ? { label: rowCopy('today-limit', key).label } : rowCopy('today-limit', key))
  const rows = (
    <>
      <SettingRow {...copy('limit')} id="today-limit" htmlFor="today-limit-select" control={(
        <div className="flex flex-wrap items-center gap-2">
          <Select id="today-limit-select" className="sm:w-40" value={choice} data-today-limit
            onChange={(e) => {
              const v = e.target.value
              if (v === 'custom') { setCustom(true); setDraft(limit || null); return }
              setCustom(false)
              onLimit(Number(v))
            }}>
            <option value="0">{t('Off')}</option>
            {TODAY_LIMIT_CHOICES.map((n) => <option key={n} value={String(n)}>{t('{n, plural, one {# task} other {# tasks}}', { n })}</option>)}
            <option value="custom">{t('Custom')}</option>
          </Select>
          {custom && (
            <div data-today-limit-custom onBlur={save} onKeyDown={(e) => { if (composing(e)) return; if (e.key === 'Enter') { e.preventDefault(); save() } }}>
              <NumberInput label={t('Custom limit')} hideLabel min={1} max={TODAY_LIMIT_MAX} value={draft} onChange={setDraft} onValidityChange={setValid} />
            </div>
          )}
        </div>
      )} />
      <SettingRow {...copy('done')} id="today-done" htmlFor="today-done-switch"
        control={<span data-today-done-switch><Switch id="today-done-switch" checked={done} onChange={onDone} label={t('Show done today')} hideLabel /></span>} />
    </>
  )
  return bare ? rows : <SettingsSection {...cardCopy('today-limit')}>{rows}</SettingsSection>
}
