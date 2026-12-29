// Settings → General panels (OpenSpec settings-navigation, settings-redesign D3).
import { useProjects, useUserPrefsRow } from '../lib/localData'
import { buildProjectTree } from '../lib/projects'
import { flattenTree } from '../lib/tree'
import { dayPartsOn, setDayParts } from '../lib/dayParts'
import { briefingHidden, readLanguage, setBriefingShown, setUserPref } from '../lib/userPrefs'
import type { LanguagePref } from '../lib/types'
import { SHIPPED, isCommunity, nativeName, panelOrder, type ShippedLanguage } from '../locales'
import { Notice, Kbd } from '../ui'
import { useLanguageStatus, type LanguageStatus } from './LanguageProvider'
import { Select } from '../ui'
import { SettingRow, SettingsSection } from '../ui'
import { Switch } from '../ui'
import { CALENDAR_START_VIEWS, DISPLAY_START_VIEWS, isKnownStartView, setStartView, type CalendarStartView, type StartView } from '../lib/views'
import { useFeature } from '../lib/features'
import type { Project, View } from '../lib/types'
import { useStartView, useViews } from './useViews'
import { setVimEnabled, useVimEnabled } from './vim/prefs'
import { setShortcutHints, useShortcutHints } from '../lib/shortcutHints'
import { setSingleKeys, useSingleKeys } from '../lib/singleKeys'
import { msg, resolveLanguage, t, translatedMap } from '../lib/i18n'
import { act } from './actionError'
import { cardCopy, noticeCopy, rowCopy, SETTINGS_COPY } from '../lib/settingsCopy'

// Settings → General → Focus (focus-mode) lives beside its screen; listed here with the other General cards.
export { FocusSection } from './focus/FocusSettings'

/** Settings → General → Language (OpenSpec app-localization, design D9): synced, applied without a reload. */
export function LanguageSection() {
  const row = useUserPrefsRow()
  const status = useLanguageStatus()
  return <LanguageView value={readLanguage(row)} system={nativeName(resolveLanguage('system'))} status={status}
    onChange={(v) => act(setUserPref('language', v))} />
}

/** Presentational part of the Language panel, rendered without effects for tests and stories. */
export function LanguageView({ value, system, status = 'ready', onChange, languages = SHIPPED }: {
  value: LanguagePref
  /** The language `System` resolves to, in its own name. */
  system: string
  status?: LanguageStatus
  onChange: (v: LanguagePref) => void
  /** The languages offered (SHIPPED; a fixture in tests and stories). */
  languages?: readonly ShippedLanguage[]
}) {
  // more-languages D4: community languages follow the maintained ones; the chosen one says so.
  const community = value !== 'system' && isCommunity(value, languages)
  return (
    <SettingsSection {...cardCopy('language')}>
      <SettingRow {...rowCopy('language', 'interface')} htmlFor="language-select" control={
        <Select id="language-select" className="sm:w-56" value={value} onChange={(e) => onChange(e.target.value as LanguagePref)}>
          <option value="system">{t('System ({language})', { language: system })}</option>
          {panelOrder(languages).map((l) => <option key={l.code} value={l.code} lang={l.code}>{l.name}</option>)}
        </Select>
      } />
      {community && <p className="pt-2 text-meta text-muted" data-language-community>{noticeCopy('language', 'community')}</p>}
      {status === 'loading' && <p className="pt-2 text-meta text-muted" role="status" data-language-status="loading">{t('Loading the language…')}</p>}
      {status === 'failed' && (
        <div className="pt-2" data-language-status="failed">
          <Notice tone="danger">{noticeCopy('language', 'failed')}</Notice>
        </div>
      )}
    </SettingsSection>
  )
}

export function StartViewSection({ bare }: { bare?: boolean } = {}) {
  const views = useViews()
  const projects = useProjects()
  const startView = useStartView()
  const calendar = useFeature('calendar')
  const onChange = (v: StartView) => act(setStartView(v))
  return bare ? <StartViewRow bare views={views} projects={projects} calendar={calendar} startView={startView} onChange={onChange} /> : <StartViewView views={views} projects={projects} calendar={calendar} startView={startView} onChange={onChange} />
}

const CALENDAR_LABEL = translatedMap<CalendarStartView>({ day: msg('Day'), week: msg('Week'), month: msg('Month'), quarter: msg('Quarter'), plan: msg('Plan') })

/** Presentational part of the start view setting, rendered without effects for tests and stories. */
export function StartViewView(props: StartViewProps) {
  return <SettingsSection {...cardCopy('start-view')}><StartViewRow {...props} /></SettingsSection>
}

type StartViewProps = { views: View[]; projects?: Project[]; calendar?: boolean; startView: StartView; onChange: (v: StartView) => void }

/** The start view row; `bare` on the Today page (settings-see-and-try D4): its label only, tagged This device. */
export function StartViewRow({ views, projects = [], calendar = false, startView, onChange, bare }: StartViewProps & { bare?: boolean }) {
  // The workspace's open projects as the sidebar nests them (start-view-project, GitHub issue #3226).
  const projectNodes = flattenTree(buildProjectTree(projects).roots)
  // A deleted saved view or project, or a value a later version wrote, shows as the Inbox it opens (start-view-all-projects D2).
  const startIsKnown = isKnownStartView(startView, views.map((v) => v.id), projectNodes.map((n) => n.id))
  // A display pinned from the display itself (a project, a saved view, other options) is listed while it is the start view.
  const pinnedDisplay = startView.startsWith('display:') && !DISPLAY_START_VIEWS.some((d) => d.value === startView) ? startView : null
  return (
    <SettingRow {...(bare ? { label: rowCopy('start-view', 'open').label, scope: 'device' as const } : rowCopy('start-view', 'open'))} id="start-view" htmlFor="start-view-select" control={
        <Select id="start-view-select" className="sm:w-56" aria-label={t('Start view on this device')} value={startIsKnown ? startView : 'inbox'}
          onChange={(e) => onChange(e.target.value as StartView)}>
          {/* First, outside the groups: the list this device showed last (start-view-last-used). */}
          <option value="last">{t('Last used', { context: 'start view' })}</option>
          <optgroup label={t('Built-in')}>
            <option value="inbox">{t('Inbox')}</option>
            <option value="today">{t('Today')}</option>
            <option value="upcoming">{t('Upcoming')}</option>
            <option value="projects">{t('All projects')}</option>
            <option value="completed">{t('Completed')}</option>
            <option value="filter">{t('New view')}</option>
            <option value="anytime">{t('Anytime')}</option>
            <option value="waiting">{t('Waiting', { context: 'method' })}</option>
          </optgroup>
          {/* The calendar's pages, while the workspace has the calendar (GitHub issue #3690). */}
          {(calendar || startView.startsWith('calendar:')) && (
            <optgroup label={t('Calendar')}>
              {CALENDAR_START_VIEWS.map((v) => <option key={v} value={`calendar:${v}`}>{CALENDAR_LABEL[v]}</option>)}
            </optgroup>
          )}
          {views.length > 0 && (
            <optgroup label={t('Saved views')}>
              {views.map((v) => <option key={v.id} value={`view:${v.id}`}>{v.name}</option>)}
            </optgroup>
          )}
          {projectNodes.length > 0 && (
            <optgroup label={t('Projects')}>
              {/* A sub-project is indented under its parent, as in the sidebar. */}
              {projectNodes.map((n) => <option key={n.id} value={`project:${n.id}`}>{'\u00a0\u00a0'.repeat(n.depth) + n.item.name}</option>)}
            </optgroup>
          )}
          {/* Display mode (display-mode D6): opens full screen in large type. */}
          <optgroup label={t('Display mode')}>
            {DISPLAY_START_VIEWS.map((d) => <option key={d.value} value={d.value}>{t(d.label)}</option>)}
            {pinnedDisplay && <option value={pinnedDisplay}>{t('Display pinned on this device')}</option>}
          </optgroup>
        </Select>
      } />
  )
}

/** Settings → General → Briefing (precision-polish-2): the synced user_prefs.briefing, as in the day pages' menu. */
export function BriefingSection({ bare }: { bare?: boolean } = {}) {
  const row = useUserPrefsRow()
  return <BriefingView bare={bare} shown={!briefingHidden(row)} onChange={(on) => act(setBriefingShown(on))} />
}

export function BriefingView({ shown, onChange, bare }: { shown: boolean; onChange: (on: boolean) => void; bare?: boolean }) {
  const row = (
      <SettingRow {...rowCopy('briefing', 'show')} id="briefing-show" htmlFor="briefing-show-switch"
        control={<span data-briefing-switch><Switch id="briefing-show-switch" checked={shown} onChange={onChange} label={t('Show the briefing')} hideLabel /></span>} />
  )
  return bare ? row : <SettingsSection {...cardCopy('briefing')}>{row}</SettingsSection>
}

/** Settings → General → Today (day-parts D4): the synced user_prefs.day_parts, as in Today's menu. */
export function DayPartsSection({ bare }: { bare?: boolean } = {}) {
  const row = useUserPrefsRow()
  return <DayPartsView bare={bare} on={dayPartsOn(row)} onChange={(on) => act(setDayParts(on))} />
}

export function DayPartsView({ on, onChange, bare }: { on: boolean; onChange: (on: boolean) => void; bare?: boolean }) {
  const row = (
      <SettingRow {...(bare ? { label: rowCopy('day-parts', 'group').label } : rowCopy('day-parts', 'group'))} id="day-parts" htmlFor="day-parts-switch"
        control={<span data-day-parts-switch><Switch id="day-parts-switch" checked={on} onChange={onChange} label={t('Group Today by part of the day')} hideLabel /></span>} />
  )
  return bare ? row : <SettingsSection {...cardCopy('day-parts')}>{row}</SettingsSection>
}

/**
 * Keyboard switches: Vim keybindings (vim-keybindings), "Show shortcut hints" (keyboard-shortcuts)
 * and "Single-key shortcuts" (accessibility-aa, WCAG 2.1.4), all per device, applied at once.
 */
export function KeyboardSection() {
  const vim = useVimEnabled()
  const hints = useShortcutHints()
  const singleKeys = useSingleKeys()
  return <KeyboardView vim={vim} onVim={setVimEnabled} hints={hints} onHints={setShortcutHints} singleKeys={singleKeys} onSingleKeys={setSingleKeys} />
}

export function KeyboardView({ vim, onVim, hints = false, onHints = () => {}, singleKeys = true, onSingleKeys = () => {} }: {
  vim: boolean; onVim: (on: boolean) => void; hints?: boolean; onHints?: (on: boolean) => void
  singleKeys?: boolean; onSingleKeys?: (on: boolean) => void
}) {
  return (
    <SettingsSection {...cardCopy('keyboard')}>
      <SettingRow {...rowCopy('keyboard', 'hints')} scope="device" id="shortcut-hints"
        control={<span data-hints-switch><Switch checked={hints} onChange={onHints} label={t('Show shortcut hints (this device)')} hideLabel /></span>} />
      <SettingRow {...rowCopy('keyboard', 'singleKeys')} scope="device" id="single-keys"
        control={<span data-single-keys-switch><Switch checked={singleKeys} onChange={onSingleKeys} label={t('Single-key shortcuts (this device)')} hideLabel /></span>} />
      <SettingRow label={rowCopy('keyboard', 'vim').label} scope="device" description={
        <>{t.rich(SETTINGS_COPY.keyboard.rows.vim.description, { kbd: <Kbd hint k="gg" />, kbd2: <Kbd hint k="dd" />, kbd3: <Kbd hint k=":" /> })}</>
      } control={<span data-vim-switch><Switch checked={vim} onChange={onVim} label={t('Vim keybindings (this device)')} hideLabel /></span>} />
    </SettingsSection>
  )
}
