// Settings → You → How you work (OpenSpec changes open-loops-method, lean-chrome
// D6, settings-refresh D3 and settings-rethink D7): the synced preference, written
// at once, a link to General → Features, and the "Setup" row,
// which opens the first-run setup again (full-page-setup D6).
import { useDemo } from '../../lib/demo'
import { t } from '../../lib/i18n'
import { useUserPrefsRow } from '../../lib/localData'
import { cardCopy, rowCopy } from '../../lib/settingsCopy'
import { useMethodMode } from '../../lib/method/mode'
import { openStartGuide } from '../../lib/startGuide'
import { firstRunDone } from '../../lib/userPrefs'
import { readBentoOrder, readFocusStyle, setBentoOrder, setFocusStyle, type BentoOrder, type FocusStyle } from '../../lib/bento'
import { Button, Select, SettingRow, SettingsSection } from '../../ui'
import { act } from '../actionError'
import { navigate } from '../router'
import { MethodModeChooser } from './MethodModeChooser'

/** The daily focus rows on the Today page (settings-see-and-try): the synced preferences, written at once. */
export function DailyFocusSection() {
  const prefs = useUserPrefsRow()
  return <DailyFocusRows bare style={readFocusStyle(prefs)} order={readBentoOrder(prefs)} onStyle={(s) => act(setFocusStyle(s))} onOrder={(o) => act(setBentoOrder(o))} />
}

/**
 * Daily focus and, only with Bento, its Order (bento-daily-check D4): the synced
 * user_prefs.focus_style and bento_order: how `f` fills today's focus on Today.
 */
export function DailyFocusRows({ style, order, onStyle, onOrder, bare }: { style: FocusStyle; order: BentoOrder; onStyle: (s: FocusStyle) => void; onOrder: (o: BentoOrder) => void; bare?: boolean }) {
  const copy = (key: 'focus' | 'order') => (bare ? { label: rowCopy('daily-focus', key).label } : rowCopy('daily-focus', key))
  return (
    <>
      <SettingRow {...copy('focus')} id="daily-focus" htmlFor="daily-focus-select" control={(
        <Select id="daily-focus-select" className="sm:w-40" value={style} data-focus-style-select onChange={(e) => onStyle(e.target.value === 'bento' ? 'bento' : 'three')}>
          <option value="three">{t('Three tasks')}</option>
          <option value="bento">{t('Bento')}</option>
        </Select>
      )} />
      {style === 'bento' && (
        <SettingRow {...copy('order')} id="bento-order" htmlFor="bento-order-select" control={(
          <Select id="bento-order-select" className="sm:w-40" value={order} data-bento-order-select onChange={(e) => onOrder(e.target.value === 'summit' ? 'summit' : 'frog')}>
            <option value="frog">{t('Frog: Large first')}</option>
            <option value="summit">{t('Summit: Medium first')}</option>
          </Select>
        )} />
      )}
    </>
  )
}

export function HowYouWorkSection() {
  const mode = useMethodMode()
  const prefs = useUserPrefsRow()
  // The setup never opens on a demo instance, so it is not offered there.
  const demo = useDemo()
  return (
    // Copy: SETTINGS_COPY['how-you-work']; no Learn more, "Learn the method" is the line's link (settings-copy D7).
    <>
      <SettingsSection {...cardCopy('how-you-work')} testId="how-you-work">
        <div className="py-3 first:pt-0"><MethodModeChooser value={mode} /></div>
      </SettingsSection>
      {/* The day-to-day settings get their own card, so the method choice above reads alone. */}
      <SettingsSection {...cardCopy('your-day')} testId="your-day">
        <SettingRow {...rowCopy('how-you-work', 'features')} id="how-you-work-features"
          control={<Button variant="secondary" size="sm" onClick={() => navigate({ view: 'settings', section: 'features', page: 'all' })} data-open-features>{t('Manage features')}</Button>} />
        {!demo && (
          <SettingRow {...rowCopy('how-you-work', 'guide')} id="start-guide"
            status={prefs === undefined ? null : <span data-start-guide-state>{firstRunDone(prefs) ? t('Finished') : t('Not finished')}</span>}
            control={<Button variant="secondary" size="sm" onClick={openStartGuide} data-start-guide-again>{t('Open setup')}</Button>} />
        )}
      </SettingsSection>
    </>
  )
}
