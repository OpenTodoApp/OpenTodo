// Settings → Features (OpenSpec changes settings-features-section, features-one-list;
// settings-navigation "Features page"): every switchable feature once, as setting rows,
// in three groups by purpose (features-one-list D1). Each row has the feature's icon,
// its line ending in Learn more (the feature's guide, screen `features/<id>`) and its
// switch. A workspace feature's switch writes the current workspace's map (owner and
// admins, online, not the demo); the others save their synced user_prefs field at once
// and work offline. Habits is one row over both (D3). Desk is the server owner's
// switch desks.enabled, shown to the owner only (desk-switch-settings D1-D3).
import { useState, type ReactNode } from 'react'
import { api } from '../lib/api'
import { billingOn, setBilling } from '../lib/billing'
import { useDemo } from '../lib/demo'
import { energyLevelsOn, setEnergyLevels } from '../lib/energy'
import { featureOn, type FeatureId } from '../lib/features'
import { goalsEnabled, setGoalsOn } from '../lib/goalPrefs'
import { peopleEnabled, setPeopleOn } from '../lib/peoplePrefs'
import { setHabitsOn, useHabitsEnabled } from '../lib/habitPrefs'
import { t } from '../lib/i18n'
import { useUserPrefsRow, useWorkspaceState } from '../lib/localData'
import { objectivesOn, setObjectivesOn } from '../lib/objectivePrefs'
import { useOnline } from '../lib/online'
import { useLoaded } from '../lib/useLoaded'
import { timeSectorsOn } from '../lib/sectorNames'
import { setTimeSectors } from '../lib/sectorPrefs'
import { cardCopy, rowCopy } from '../lib/settingsCopy'
import type { Workspace } from '../lib/types'
import { formattingButtonOn, setFormattingButton, setUnlinkedMentions, unlinkedMentionsOn } from '../lib/userPrefs'
import { workspaceApi } from '../lib/workspaceApi'
import { LearnMore, SettingRow, SettingsSection, Switch, type IconName } from '../ui'
import { act } from './actionError'
import { BillingSnippetsRow } from './method/BillingSnippetsRow'
import { OwnEnergyRow } from './method/OwnEnergyRow'
import { navigate } from './router'
import { manages } from './workspaceRoles'

type PersonalKey = 'habits' | 'goals' | 'people' | 'objectives' | 'sectors' | 'energy' | 'billing' | 'unlinked' | 'formatting'
type WorkspaceKey = 'notes' | 'calendar' | 'routines' | 'reviews' | 'focus' | 'tracking' | 'locations' | 'sharing'
type FeatureKey = PersonalKey | WorkspaceKey | 'desk'

/** Each feature's row id (the personal ones kept from the earlier page for links and search), icon and guide screen. */
const FEATURE: Record<FeatureKey, { id: string; icon: IconName; helpScreen: string }> = {
  habits: { id: 'habits', icon: 'leaf', helpScreen: 'features/habits' },
  goals: { id: 'goals', icon: 'flag', helpScreen: 'features/goals' },
  people: { id: 'people', icon: 'users', helpScreen: 'features/people' },
  objectives: { id: 'objectives', icon: 'compass', helpScreen: 'features/objectives' },
  sectors: { id: 'time-sectors', icon: 'calendar-range', helpScreen: 'features/time-sectors' },
  energy: { id: 'energy-levels', icon: 'flame', helpScreen: 'features/energy-levels' },
  billing: { id: 'billing', icon: 'wallet', helpScreen: 'features/billing' },
  unlinked: { id: 'unlinked-mentions', icon: 'at-sign', helpScreen: 'features/unlinked-mentions' },
  formatting: { id: 'formatting-button', icon: 'bold', helpScreen: 'features/formatting-button' },
  // Workspace features (D6): `feature-<id>`, clear of the focus and calendar anchors elsewhere in Settings.
  notes: { id: 'feature-notes', icon: 'notebook-pen', helpScreen: 'features/notes' },
  calendar: { id: 'feature-calendar', icon: 'calendar-sync', helpScreen: 'features/calendar' },
  routines: { id: 'feature-routines', icon: 'rotate-ccw', helpScreen: 'features/routines' },
  reviews: { id: 'feature-reviews', icon: 'list-checks', helpScreen: 'features/reviews' },
  focus: { id: 'feature-focus', icon: 'timer', helpScreen: 'features/focus' },
  tracking: { id: 'feature-time-tracking', icon: 'clock', helpScreen: 'features/time-tracking' },
  locations: { id: 'feature-locations', icon: 'map', helpScreen: 'features/locations' },
  sharing: { id: 'feature-sharing', icon: 'users', helpScreen: 'features/sharing' },
  desk: { id: 'feature-desk', icon: 'inbox', helpScreen: 'features/desk' },
}

/** The workspace feature id behind each workspace row. */
const WORKSPACE_ID: Record<WorkspaceKey, FeatureId> = {
  notes: 'notes', calendar: 'calendar', routines: 'routines', reviews: 'reviews', focus: 'focus', tracking: 'time-tracking', locations: 'locations', sharing: 'sharing',
}

/** One feature: its icon, name, line with Learn more, and switch. */
function FeatureRow({ feature, checked, onChange, disabled, status, scope }: { feature: FeatureKey; checked: boolean; onChange: (on: boolean) => void; disabled?: boolean; status?: ReactNode; scope?: 'server' }) {
  const f = FEATURE[feature]
  const copy = rowCopy('features', feature)
  return (
    <SettingRow icon={f.icon} label={copy.label} id={f.id} htmlFor={`${f.id}-switch`} status={status} scope={scope}
      description={<>{copy.description} <LearnMore screen={f.helpScreen} topic={copy.label} className="text-meta" quiet /></>}
      control={<span {...{ [`data-${f.id}-switch`]: '' }}><Switch id={`${f.id}-switch`} checked={checked} onChange={onChange} disabled={disabled} label={copy.label} hideLabel /></span>} />
  )
}

/**
 * The current workspace (the default one in All workspaces), and whether this user can
 * change its switches now; no workspace before the first sync with a server that knows them.
 */
interface Scope { ws?: Workspace; canChange: boolean; manager: boolean }

/** Writes one workspace switch; the row follows the press at once and the server's answer replaces it. */
function useWorkspaceSwitch(ws: Workspace | undefined, id: FeatureId) {
  const [pending, setPending] = useState<boolean | undefined>()
  const set = async (on: boolean) => {
    if (!ws) return
    setPending(on)
    await workspaceApi.update(ws.id, { features: { [id]: on } }).finally(() => setPending(undefined))
  }
  return [pending ?? featureOn(ws, id), set] as const
}

function SetByOwner() {
  return <span className="text-muted" data-feature-locked>{t('Set by the workspace owner')}</span>
}

/** A workspace feature's row (D2): its switch is the workspace's. */
function WorkspaceRow({ feature, scope }: { feature: WorkspaceKey; scope: Scope }) {
  const [on, set] = useWorkspaceSwitch(scope.ws, WORKSPACE_ID[feature])
  return (
    <FeatureRow feature={feature} checked={on} disabled={!scope.canChange} onChange={(v) => act(set(v))}
      status={scope.manager ? null : <SetByOwner />} />
  )
}

/** Habits (D3): on when the workspace allows it and the user's preference is on; on turns both on, off only the user's. */
function HabitsRow({ scope }: { scope: Scope }) {
  const on = useHabitsEnabled()
  const [allowed, allow] = useWorkspaceSwitch(scope.ws, 'habits')
  const [said, setSaid] = useState(false)
  const locked = !allowed && !scope.canChange
  const flip = async (v: boolean) => {
    setSaid(v)
    if (v && !allowed) await allow(true)
    await setHabitsOn(v)
  }
  return (
    <FeatureRow feature="habits" checked={on} disabled={locked} onChange={(v) => act(flip(v))}
      status={locked && !scope.manager ? <SetByOwner />
        : said && on ? <span data-habits-on-note>{t('Habits has its own space in the sidebar.')} <button type="button" className="text-accent underline" onClick={() => navigate({ view: 'habits' })}>{t('Open Habits')}</button></span> : null} />
  )
}

/**
 * Desk (desk-switch-settings D3): the server's switch desks.enabled. The row follows the
 * press at once and the server's answer replaces it; it is disabled until read, offline and on the demo.
 */
function DeskRow({ canChange }: { canChange: boolean }) {
  const read = useLoaded(async () => (await api.desksSwitch.get()).enabled, [], { initial: null as boolean | null, when: canChange })
  const [pending, setPending] = useState<boolean | undefined>()
  const set = async (on: boolean) => {
    setPending(on)
    try {
      read.setData((await api.desksSwitch.put(on)).enabled)
    } finally {
      setPending(undefined)
    }
  }
  return (
    <FeatureRow feature="desk" scope="server" checked={pending ?? read.data ?? false}
      disabled={!canChange || read.data === null || pending !== undefined} onChange={(v) => act(set(v))} />
  )
}

export function FeaturesSettings({ isOwner = false }: { isOwner?: boolean }) {
  const prefs = useUserPrefsRow()
  const state = useWorkspaceState()
  const online = useOnline()
  const demo = !!useDemo()
  const ws = (state.all ? undefined : state.list.find((w) => w.id === state.current)) ?? state.list.find((w) => w.default)
  const manager = !ws || manages(ws.role)
  const scope: Scope = { ws, manager, canChange: !!ws && manager && online && !demo }
  const W = (feature: WorkspaceKey) => ws && <WorkspaceRow feature={feature} scope={scope} />
  return (
    <div className="space-y-8" data-testid="features-settings">
      {ws && !online && <p className="text-meta text-muted" data-features-offline>{t('Some switches need a connection to your server.')}</p>}
      <SettingsSection {...cardCopy('features-plan')}>
        {W('calendar')}
        {W('routines')}
        {W('reviews')}
        {featureOn(ws, 'reviews') && <FeatureRow feature="objectives" checked={objectivesOn(prefs)} onChange={(v) => act(setObjectivesOn(v))} />}
        {/* Off by default (OpenSpec change goals): off hides the Goals space and trackers, never deletes a goal. */}
        <FeatureRow feature="goals" checked={goalsEnabled(prefs)} onChange={(v) => act(setGoalsOn(v))} />
        <FeatureRow feature="sectors" checked={timeSectorsOn(prefs)} onChange={(v) => act(setTimeSectors(v))} />
      </SettingsSection>
      <SettingsSection {...cardCopy('features-work')}>
        {W('focus')}
        {W('tracking')}
        <FeatureRow feature="energy" checked={energyLevelsOn(prefs)} onChange={(v) => act(setEnergyLevels(v))} />
        {energyLevelsOn(prefs) && <OwnEnergyRow prefs={prefs} />}
        <FeatureRow feature="billing" checked={billingOn(prefs)} onChange={(v) => act(setBilling(v))} />
        {billingOn(prefs) && <BillingSnippetsRow stored={prefs?.billing_snippets ?? ''} />}
        {W('locations')}
        {W('sharing')}
        {isOwner && <DeskRow canChange={online && !demo} />}
      </SettingsSection>
      <SettingsSection {...cardCopy('features-notes')}>
        {W('notes')}
        <HabitsRow scope={scope} />
        {/* Off by default (OpenSpec change people): off hides the People space, never deletes a person. */}
        <FeatureRow feature="people" checked={peopleEnabled(prefs)} onChange={(v) => act(setPeopleOn(v))} />
        <FeatureRow feature="unlinked" checked={unlinkedMentionsOn(prefs)} onChange={(v) => act(setUnlinkedMentions(v))} />
        <FeatureRow feature="formatting" checked={formattingButtonOn(prefs)} onChange={(v) => act(setFormattingButton(v))} />
      </SettingsSection>
    </div>
  )
}
