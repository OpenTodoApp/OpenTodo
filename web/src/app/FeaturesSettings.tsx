// Settings → General → Features (OpenSpec change settings-rethink, design D7;
// settings-navigation "Features page"): the personal feature switches, each saving
// its existing synced user_prefs field at once and working offline.
import { useState } from 'react'
import { billingOn, setBilling } from '../lib/billing'
import { energyLevelsOn, setEnergyLevels } from '../lib/energy'
import { useFeatures } from '../lib/features'
import { goalsEnabled, setGoalsOn } from '../lib/goalPrefs'
import { setHabitsOn, useHabitsEnabled } from '../lib/habitPrefs'
import { t } from '../lib/i18n'
import { useUserPrefsRow } from '../lib/localData'
import { objectivesOn, setObjectivesOn } from '../lib/objectivePrefs'
import { timeSectorsOn } from '../lib/sectorNames'
import { setTimeSectors } from '../lib/sectorPrefs'
import { cardCopy, rowCopy } from '../lib/settingsCopy'
import { formattingButtonOn, setFormattingButton, setUnlinkedMentions, unlinkedMentionsOn } from '../lib/userPrefs'
import { SettingRow, SettingsSection, Switch } from '../ui'
import { act } from './actionError'
import { BillingSnippetsRow } from './method/BillingSnippetsRow'
import { navigate } from './router'

/** The Habits switch (habits-home D1): turning it on says once, in place, where Habits lives. */
function HabitsRow() {
  const on = useHabitsEnabled()
  const [said, setSaid] = useState(false)
  return (
    <SettingRow {...rowCopy('features', 'habits')} id="habits" htmlFor="habits-switch"
      status={said && on ? <span data-habits-on-note>{t('Habits has its own space in the sidebar.')} <button type="button" className="text-accent underline" onClick={() => navigate({ view: 'habits' })}>{t('Open Habits')}</button></span> : null}
      control={<span data-habits-switch><Switch id="habits-switch" checked={on} onChange={(v) => { setSaid(v); act(setHabitsOn(v)) }} label={t('Habits')} hideLabel /></span>} />
  )
}

export function FeaturesSettings() {
  const prefs = useUserPrefsRow()
  const on = useFeatures()
  return (
    <SettingsSection {...cardCopy('features')} testId="features-settings">
      {on('habits') && <HabitsRow />}
      <SettingRow {...rowCopy('features', 'sectors')} id="time-sectors" htmlFor="time-sectors-switch"
        control={<span data-time-sectors-switch><Switch id="time-sectors-switch" checked={timeSectorsOn(prefs)} onChange={(v) => act(setTimeSectors(v))} label={t('Time sectors')} hideLabel /></span>} />
      {on('reviews') && <SettingRow {...rowCopy('features', 'objectives')} id="objectives" htmlFor="objectives-switch"
        control={<span data-objectives-switch><Switch id="objectives-switch" checked={objectivesOn(prefs)} onChange={(v) => act(setObjectivesOn(v))} label={t('Objectives')} hideLabel /></span>} />}
      {/* Off by default (OpenSpec change goals): off hides the Goals space and trackers, never deletes a goal. */}
      <SettingRow {...rowCopy('features', 'goals')} id="goals" htmlFor="goals-switch"
        control={<span data-goals-switch><Switch id="goals-switch" checked={goalsEnabled(prefs)} onChange={(v) => act(setGoalsOn(v))} label={t('Goals')} hideLabel /></span>} />
      <SettingRow {...rowCopy('features', 'energy')} id="energy-levels" htmlFor="energy-levels-switch"
        control={<span data-energy-levels-switch><Switch id="energy-levels-switch" checked={energyLevelsOn(prefs)} onChange={(v) => act(setEnergyLevels(v))} label={t('Energy levels')} hideLabel /></span>} />
      <SettingRow {...rowCopy('features', 'billing')} id="billing" htmlFor="billing-switch"
        control={<span data-billing-switch><Switch id="billing-switch" checked={billingOn(prefs)} onChange={(v) => act(setBilling(v))} label={t('Billing')} hideLabel /></span>} />
      {billingOn(prefs) && <BillingSnippetsRow stored={prefs?.billing_snippets ?? ''} />}
      <SettingRow {...rowCopy('features', 'unlinked')} id="unlinked-mentions" htmlFor="unlinked-mentions-switch"
        control={<span data-unlinked-mentions-switch><Switch id="unlinked-mentions-switch" checked={unlinkedMentionsOn(prefs)} onChange={(v) => act(setUnlinkedMentions(v))} label={t('Unlinked mentions')} hideLabel /></span>} />
      <SettingRow {...rowCopy('features', 'formatting')} id="formatting-button" htmlFor="formatting-button-switch"
        control={<span data-formatting-button-switch><Switch id="formatting-button-switch" checked={formattingButtonOn(prefs)} onChange={(v) => act(setFormattingButton(v))} label={t('Formatting button')} hideLabel /></span>} />
    </SettingsSection>
  )
}
