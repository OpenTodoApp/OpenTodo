// Settings → Features (OpenSpec change settings-features-section; settings-navigation
// "Features page"): the personal feature switches, a section of their own. Each row
// has the feature's icon, its line ending in Learn more (the feature's guide, screen
// `features/<id>`) and its switch, which saves its synced user_prefs field at once and
// works offline. Two groups, Planning and Tasks and notes (design D3), after the
// current workspace's own switches (simple-core, #2746), so every feature is found here.
import { Suspense, useState, type ReactNode } from 'react'
import { billingOn, setBilling } from '../lib/billing'
import { energyLevelsOn, setEnergyLevels } from '../lib/energy'
import { useFeatures } from '../lib/features'
import { lazy } from '../lib/lazy'
import { useDemo } from '../lib/demo'
import { useOnline } from '../lib/online'
import { useUserPrefsRow, useWorkspaceState } from '../lib/localData'
import { goalsEnabled, setGoalsOn } from '../lib/goalPrefs'
import { setHabitsOn, useHabitsEnabled } from '../lib/habitPrefs'
import { t } from '../lib/i18n'
import { objectivesOn, setObjectivesOn } from '../lib/objectivePrefs'
import { timeSectorsOn } from '../lib/sectorNames'
import { setTimeSectors } from '../lib/sectorPrefs'
import { cardCopy, rowCopy } from '../lib/settingsCopy'
import { formattingButtonOn, setFormattingButton, setUnlinkedMentions, unlinkedMentionsOn } from '../lib/userPrefs'
import { LearnMore, SettingRow, SettingsSection, Switch, type IconName } from '../ui'
import { act } from './actionError'
import { BillingSnippetsRow } from './method/BillingSnippetsRow'
import { navigate } from './router'

type FeatureKey = 'habits' | 'goals' | 'objectives' | 'sectors' | 'energy' | 'billing' | 'unlinked' | 'formatting'

/** Each feature's row id (kept from the earlier page for links and search), icon and guide screen. */
const FEATURE: Record<FeatureKey, { id: string; icon: IconName; helpScreen: string }> = {
  habits: { id: 'habits', icon: 'leaf', helpScreen: 'features/habits' },
  goals: { id: 'goals', icon: 'flag', helpScreen: 'features/goals' },
  objectives: { id: 'objectives', icon: 'compass', helpScreen: 'features/objectives' },
  sectors: { id: 'time-sectors', icon: 'calendar-range', helpScreen: 'features/time-sectors' },
  energy: { id: 'energy-levels', icon: 'flame', helpScreen: 'features/energy-levels' },
  billing: { id: 'billing', icon: 'wallet', helpScreen: 'features/billing' },
  unlinked: { id: 'unlinked-mentions', icon: 'at-sign', helpScreen: 'features/unlinked-mentions' },
  formatting: { id: 'formatting-button', icon: 'bold', helpScreen: 'features/formatting-button' },
}

/** One feature: its icon, name, line with Learn more, and switch. */
function FeatureRow({ feature, checked, onChange, status }: { feature: FeatureKey; checked: boolean; onChange: (on: boolean) => void; status?: ReactNode }) {
  const f = FEATURE[feature]
  const copy = rowCopy('features', feature)
  return (
    <SettingRow icon={f.icon} label={copy.label} id={f.id} htmlFor={`${f.id}-switch`} status={status}
      description={<>{copy.description} <LearnMore screen={f.helpScreen} topic={copy.label} className="text-meta" quiet /></>}
      control={<span {...{ [`data-${f.id}-switch`]: '' }}><Switch id={`${f.id}-switch`} checked={checked} onChange={onChange} label={copy.label} hideLabel /></span>} />
  )
}

/** The Habits switch (habits-home D1): turning it on says once, in place, where Habits lives. */
function HabitsRow() {
  const on = useHabitsEnabled()
  const [said, setSaid] = useState(false)
  return (
    <FeatureRow feature="habits" checked={on} onChange={(v) => { setSaid(v); act(setHabitsOn(v)) }}
      status={said && on ? <span data-habits-on-note>{t('Habits has its own space in the sidebar.')} <button type="button" className="text-accent underline" onClick={() => navigate({ view: 'habits' })}>{t('Open Habits')}</button></span> : null} />
  )
}

const WorkspaceFeatures = lazy(() => import('./WorkspaceFeatures'))

/** The current workspace's switches (the default one in All workspaces), the same tiles as Settings → Workspaces. */
function WorkspaceSwitches() {
  const state = useWorkspaceState()
  const ws = (state.all ? undefined : state.list.find((w) => w.id === state.current)) ?? state.list.find((w) => w.default)
  const online = useOnline()
  const demo = !!useDemo()
  if (!ws) return null
  return (
    <SettingsSection {...cardCopy('features-workspace')}>
      {!online && <p className="pb-3 text-meta text-muted" data-features-offline>{t('Turning these on needs a connection to your server.')}</p>}
      <Suspense fallback={null}><WorkspaceFeatures ws={ws} online={online && !demo} described /></Suspense>
    </SettingsSection>
  )
}

export function FeaturesSettings() {
  const prefs = useUserPrefsRow()
  const on = useFeatures()
  return (
    <div className="space-y-8" data-testid="features-settings">
      <WorkspaceSwitches />
      <SettingsSection {...cardCopy('features-planning')}>
        {on('habits') && <HabitsRow />}
        {/* Off by default (OpenSpec change goals): off hides the Goals space and trackers, never deletes a goal. */}
        <FeatureRow feature="goals" checked={goalsEnabled(prefs)} onChange={(v) => act(setGoalsOn(v))} />
        {on('reviews') && <FeatureRow feature="objectives" checked={objectivesOn(prefs)} onChange={(v) => act(setObjectivesOn(v))} />}
        <FeatureRow feature="sectors" checked={timeSectorsOn(prefs)} onChange={(v) => act(setTimeSectors(v))} />
      </SettingsSection>
      <SettingsSection {...cardCopy('features-tasks')}>
        <FeatureRow feature="energy" checked={energyLevelsOn(prefs)} onChange={(v) => act(setEnergyLevels(v))} />
        <FeatureRow feature="billing" checked={billingOn(prefs)} onChange={(v) => act(setBilling(v))} />
        {billingOn(prefs) && <BillingSnippetsRow stored={prefs?.billing_snippets ?? ''} />}
        <FeatureRow feature="unlinked" checked={unlinkedMentionsOn(prefs)} onChange={(v) => act(setUnlinkedMentions(v))} />
        <FeatureRow feature="formatting" checked={formattingButtonOn(prefs)} onChange={(v) => act(setFormattingButton(v))} />
      </SettingsSection>
    </div>
  )
}
