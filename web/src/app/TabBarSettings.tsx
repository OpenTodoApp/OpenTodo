// Settings → Appearance → Layout → Tab bar (OpenSpec change tab-bar-places, design D1):
// the phone tab bar's four places in order, each a select of the places with Move up and
// Move down in its menu, and Reset once the bar differs from the default. Shown only
// where a tab bar or the touch tablet's rail is drawn; the choice is synced.
import { useState } from 'react'
import { ActionMenu, Button, DESKTOP_HEADER_QUERY, Icon, Select, SettingsSection, useMediaQuery } from '../ui'
import { t } from '../lib/i18n'
import { useUserPrefsRow } from '../lib/localData'
import { cardCopy } from '../lib/settingsCopy'
import { BUILTIN_PLACES, movedPlace, placeAvailable, placesChosen, resetPlaces, storePlaces, tabBarPlaces, withPlace, type TabPlace } from '../lib/tabBar'
import { act } from './actionError'
import { useFrameState } from './nativeFrame'
import { useTabletUi } from './tablet'
import { describePlace, usePlaceContext, type BarPlace } from './tabBarPlaces'

/** A choice of the selects: built-in places first, then the saved views and the projects, each group in sidebar order. */
export interface PlaceOption { id: TabPlace; label: string; group: 'place' | 'view' | 'project' }

export interface TabBarViewProps {
  places: readonly BarPlace[]
  options: readonly PlaceOption[]
  /** The bar differs from the default: Reset is offered. */
  chosen: boolean
  onChange: (places: TabPlace[]) => void
  onReset: () => void
}

/** The card without data, for tests and stories. */
export function TabBarView({ places, options, chosen, onChange, onReset }: TabBarViewProps) {
  const [announce, setAnnounce] = useState('')
  const ids = places.map((p) => p.id)
  const move = (i: number, delta: -1 | 1) => {
    const next = movedPlace(ids, i, delta)
    if (!next) return
    onChange(next)
    setAnnounce(t('{name} moved to position {n} of {count}', { name: places[i]!.label, n: i + delta + 1, count: places.length }))
  }
  const groups = [
    { key: 'place', label: '', items: options.filter((o) => o.group === 'place') },
    { key: 'view', label: t('Saved views'), items: options.filter((o) => o.group === 'view') },
    { key: 'project', label: t('Projects'), items: options.filter((o) => o.group === 'project') },
  ]
  return (
    <SettingsSection {...cardCopy('tab-bar')} testId="tab-bar-settings">
      <ol className="divide-y divide-soft" data-tab-bar-places>
        {places.map((p, i) => (
          <li key={i} className="flex items-center gap-3 py-1.5" data-tab-bar-place={p.id}>
            <span aria-hidden="true" className="flex shrink-0 text-muted"><Icon name={p.icon} size="md" /></span>
            <Select aria-label={`${t('Tab bar')} ${i + 1}`} value={p.id} className="min-w-0 flex-1 max-sm:min-h-11" data-tab-bar-select={i}
              onChange={(e) => onChange(withPlace(ids, i, e.target.value as TabPlace))}>
              {groups.map((g) => {
                const list = g.items.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)
                return g.label ? (g.items.length ? <optgroup key={g.key} label={g.label}>{list}</optgroup> : null) : list
              })}
            </Select>
            <ActionMenu label={t('Menu for {name}', { name: p.label })} title={p.label} groups={[{ items: [
              { kind: 'action', id: 'up', label: t('Move up'), icon: 'arrow-up', disabled: i === 0, reason: t('Already first'), onSelect: () => move(i, -1) },
              { kind: 'action', id: 'down', label: t('Move down'), icon: 'arrow-down', disabled: i === places.length - 1, reason: t('Already last'), onSelect: () => move(i, 1) },
            ] }]} triggerClassName="touch-target rounded-control px-1.5 py-0.5 text-faint hover:bg-sunken dark:hover:bg-raised" />
          </li>
        ))}
      </ol>
      {chosen && (
        <div className="py-3">
          <Button size="sm" variant="ghost" className="max-sm:min-h-11" onClick={onReset} data-tab-bar-reset>{t('Reset')}</Button>
        </div>
      )}
      <span role="status" aria-live="polite" className="sr-only">{announce}</span>
    </SettingsSection>
  )
}

/** The card with its data: shown on a phone, a touch tablet or in the native frame, where the bar is drawn. */
export function TabBarSection() {
  const phone = !useMediaQuery(DESKTOP_HEADER_QUERY)
  const tablet = useTabletUi()
  const framed = useFrameState().hosted
  const row = useUserPrefsRow()
  const ctx = usePlaceContext()
  if (!(phone || tablet || framed) || row === undefined) return null
  const places = tabBarPlaces(row, ctx).map((id) => describePlace(id, ctx))
  const options: PlaceOption[] = [
    ...BUILTIN_PLACES.filter((id) => placeAvailable(id, ctx)).map((id) => ({ id: id as TabPlace, label: describePlace(id, ctx).label, group: 'place' as const })),
    ...[...ctx.viewNames].map(([id, name]) => ({ id: `view:${id}` as TabPlace, label: name, group: 'view' as const })),
    ...[...ctx.projectNames].map(([id, name]) => ({ id: `project:${id}` as TabPlace, label: name, group: 'project' as const })),
  ]
  return <TabBarView places={places} options={options} chosen={placesChosen(row)}
    onChange={(next) => act(storePlaces(row, next))} onReset={() => act(resetPlaces())} />
}
