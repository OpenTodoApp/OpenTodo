import { SwipeSettings } from './SwipeSettingsRows'
// Settings → Appearance (OpenSpec change theming, design D9; ux-overhaul,
// appearance-preferences "Appearance in Settings without a Rows choice"): mode,
// accent theme, density and the promoted sidebar destinations, all in the synced user_prefs row and
// applied at once. Theme tiles are a radio group with roving focus; each tile
// previews its theme through the real tokens (a data-accent subtree). Below
// 640 px the tiles are one scrollable row of named swatches. On a device that can
// vibrate, a switch turns the haptic tick off (motion-v2 D6). Task details holds how a
// task opens from a list, as a page or in a side panel (task-side-panel D1).
// The Custom tile (accent-colour D5) ends the theme row and opens the lazily loaded
// colour picker in a popover (a bottom sheet below 640 px).
// The Theme row (theme-engine D14) comes right after Mode: one list of theme cards
// for a fixed mode, a Light and a Dark list under System, one op per choice. While
// the side shown has a theme other than OpenTodo's, the accent comes from that theme
// and the tiles are not offered (D7).
import { type DragEvent, type KeyboardEvent, type ReactNode, Suspense, useRef, useState } from 'react'
import { lazy } from '../lib/lazy'
import { useFeatures } from '../lib/features'
import { cachedCustom, customAccentStyle, type CustomAccentValues, deriveCustom, DENSITIES, type Density, destinationOrder, destinationsIn, type DestinationId, FIXED_DESTINATIONS, type HideablePrimary, moveDestination, PROMOTABLE, type Promotable, readAppearance, readHiddenDestinations, readSidebarCounts, readSidebarScheduleShown, setAppearance, setCustomAccent, setDestinationShown, setPromoted, setSidebarCounts, setSidebarScheduleShown, SIDEBAR_COUNTS, type SidebarCounts, THEME_MODES, type Appearance } from '../lib/appearance'
import { setDeviceColours, useDeviceColours, withDeviceColours } from '../lib/deviceColours'
import { useUserPrefsRow } from '../lib/localData'
import type { ThemeModePref, UserPrefs } from '../lib/types'
import { Badge, Button, ErrorText, Icon, IconButton, LazyAccentPicker, Popover, Select, SettingRow, SettingsSection, Skeleton, Switch, ActionMenu } from '../ui'
import { ACCENTS, CUSTOM_ACCENT, type ThemeAccent } from '../ui'
import { t, msg, translatedMap } from '../lib/i18n'
import { accentName } from '../lib/colourNames'
import { act } from './actionError'
import { TaskFieldsBlock } from './TaskFieldsSettings'
import { cardCopy, rowCopy } from '../lib/settingsCopy'
import { hapticsPrefOn, setHapticsPref } from '../lib/haptics'
import { completionSoundOn, setCompletionSound } from '../lib/completionSoundPref'
import { canPlayCompletionSound } from './completionSound'
import { deadlineDatesOn, setDeadlineDates } from '../lib/deadlineDates'
import { fullTitlesOn, setFullTitles } from '../lib/fullTitles'
import { canVibrate } from './motion'
import { canSetZoom, setAllowZoom, useAllowZoom } from '../lib/touchZoom'
import { requestFrameSetting, useFrameState } from './nativeFrame'
import { setTextSize, TEXT_SIZES, type TextSize, useTextSize } from '../lib/textSize'
import { readTaskOpen, setTaskOpen, type TaskOpenPref } from '../lib/userPrefs'
import { useLoaded } from '../lib/useLoaded'
import { backgroundPreset, chooseBackgroundPicture, chooseBackgroundPreset } from '../lib/backgroundPictureFile'
import { BackgroundGallery } from './BackgroundGallery'
import { BACKGROUND_PICTURE_MODES, removeBackgroundPicture, setBackgroundPictureMode, useBackgroundPicture, useBackgroundPictureMode, type BackgroundPictureMode, type PictureError } from '../lib/backgroundPicture'
import { panelOpensPage, readRowClick, ROW_CLICK_LABEL, ROW_CLICK_PREFS, setPanelOpensPage, setRowClick, useServerRowClick, type RowClickMode, type RowClickPref } from '../lib/rowClickPref'
import { accountRowLayout, ROW_LAYOUTS, setAccountRowLayout, type RowLayout } from '../lib/rowLayout'
import { ROW_LAYOUT_LABEL } from './views/DisplayPanel'
import { PRIORITY_CIRCLE_STYLES, readPriorityCircleStyle, setPriorityCircleStyle, type PriorityCircleStyle } from '../lib/priorityCircleStyle'
import { readThemeChoices } from '../lib/theme/choice'
import { useInstanceThemes } from '../lib/theme/choice'
import { knownThemes, useCatalogue, type ThemeSettingsProps } from './themeCatalogue'

const ThemeSettings = lazy(() => import('./ThemeRow'))
import { effectiveSide } from '../lib/appearance'
import { inlineKey } from '../lib/direction'

const MODE_LABEL = translatedMap<ThemeModePref>({ system: msg('System'), light: msg('Light'), dark: msg('Dark') })
const DENSITY_LABEL = translatedMap<Density>({ comfortable: msg('Comfortable'), compact: msg('Compact') })
const TEXT_SIZE_LABEL = translatedMap<TextSize>({ default: msg('Default'), large: msg('Large'), larger: msg('Larger'), largest: msg('Largest') })
const PRIORITY_CIRCLE_LABEL = translatedMap<PriorityCircleStyle>({ filled: msg('Filled'), outline: msg('Outline only') })
const TASK_OPEN: readonly TaskOpenPref[] = ['panel', 'page', 'dialog']
const TASK_OPEN_LABEL = translatedMap<TaskOpenPref>({ page: msg('As a page'), panel: msg('In a side panel'), dialog: msg('In a dialog') })

/** The destinations of the sidebar's More group, as the switches name them (app-shell "Sidebar structure"). */
export const PROMOTABLE_LABEL = translatedMap<Promotable>({
  completed: msg('Completed'), feed: msg('Updates'), trash: msg('Trash'), filter: msg('New view'), focus: msg('Focus'), review: msg('Review'),
})

export interface AppearanceViewProps {
  value: Appearance
  /** This device's own mode, theme and accent instead of the account's (own-colours-per-device). */
  ownColours?: { on: boolean; onChange: (on: boolean) => void }
  onMode: (m: ThemeModePref) => void
  /** A built-in theme, or `custom` to use the stored custom colour again. */
  onAccent: (a: ThemeAccent) => void
  /** The custom accent (accent-colour D5): its derived values for the tile, and writing a picked colour. */
  custom?: { values: CustomAccentValues | null; onPick: (hex: string) => void }
  onDensity?: (d: Density) => void
  /** The account's task row layout (row-layouts D4): every list without its own choice. */
  rows?: { value: RowLayout; onChange: (r: RowLayout) => void }
  priorityCircles?: { value: PriorityCircleStyle; onChange: (style: PriorityCircleStyle) => void }
  /** Full task titles (full-task-titles D1): wrap titles instead of cutting them. */
  titles?: { on: boolean; onChange: (on: boolean) => void }
  /** Deadlines as dates (deadline-dates D1): the date in rows instead of the countdown. */
  deadlineDates?: { on: boolean; onChange: (on: boolean) => void }
  /** The haptics switch, only on a device that can vibrate (appearance-preferences "Haptic feedback preference"). */
  haptics?: { on: boolean; onChange: (on: boolean) => void }
  completionSound?: { on: boolean; onChange: (on: boolean) => void }
  /** The pinch-zoom switch, only on a touch device (design-system "Fields never zoom the screen on touch", #1386). */
  zoom?: { on: boolean; onChange: (on: boolean) => void }
  /** Native screens (native-chrome-android D3), only in an app that offers the native frame; this device only. */
  nativeScreens?: { on: boolean; onChange: (on: boolean) => void }
  /** This device's text size (text-size, #1414): Default follows the device. */
  textSize?: { value: TextSize; onChange: (v: TextSize) => void }
  /** The theme of each side (theme-engine D14): the lists to show and writing a choice. */
  themes?: ThemeSettingsProps
}

const BACKGROUND_LABEL = translatedMap<BackgroundPictureMode>({ off: msg('Off'), veil: msg('Veil'), header: msg('Header') })
const PICTURE_ERROR = translatedMap<PictureError>({
  file: msg('Choose a JPEG, PNG or WebP picture under 15 MB.'),
  storage: msg("This device couldn't keep that picture. Try a smaller one."),
  download: msg("Couldn't load that picture. Try again when you're online."),
})

/**
 * A background picture on this device (background-picture D1): one that comes with OpenTodo
 * or one's own (background-presets D3), then Off, Veil (blurred behind the whole app) or
 * Header (behind a day page's title).
 */
function BackgroundPictureRow() {
  const mode = useBackgroundPictureMode()
  const picture = useBackgroundPicture()
  const preset = picture ? backgroundPreset() : null
  const [error, setError] = useState<PictureError | null>(null)
  const copy = rowCopy('appearance', 'backgroundPicture')
  return (
    <div id="appearance-background-picture" tabIndex={-1} data-setting-row="appearance-background-picture"
      className="space-y-3 py-4 outline-none focus-visible:rounded-control focus-visible:ring-2 focus-visible:ring-focus">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-8">
        <div className="min-w-0">
          {/* settings-see-and-try D4, D5: the label only, and This device, as on the other rows that stay on one. */}
          <p className="flex flex-wrap items-center gap-2 text-body font-medium text-strong">{copy.label}<Badge hue="slate" title={t('This device only')}>{t('This device')}</Badge></p>
        </div>
        {picture && (
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            <Segmented label={t('Background picture')} items={BACKGROUND_PICTURE_MODES} labels={BACKGROUND_LABEL} value={mode} onChange={setBackgroundPictureMode} testId="appearance-background-picture" />
            <Button variant="ghost" size="sm" onClick={() => { setError(null); removeBackgroundPicture() }}>{t('Remove picture')}</Button>
          </div>
        )}
      </div>
      <BackgroundGallery picture={picture} preset={preset} testId="background-picture"
        onPreset={async (id) => setError(await chooseBackgroundPreset(id))}
        onFile={async (file) => setError(await chooseBackgroundPicture(file))} />
      {error && <ErrorText role="alert">{PICTURE_ERROR[error]}</ErrorText>}
    </div>
  )
}

/** Roving focus over a radio group: arrows move and select, Home and End jump. */
function roving<T>(e: KeyboardEvent, items: readonly T[], current: T, choose: (v: T) => void, focus: (i: number) => void) {
  const i = items.indexOf(current)
  let next = -1
  if (inlineKey(e) === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % items.length
  else if (inlineKey(e) === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + items.length) % items.length
  else if (e.key === 'Home') next = 0
  else if (e.key === 'End') next = items.length - 1
  if (next < 0) return
  e.preventDefault()
  choose(items[next])
  focus(next)
}

function Segmented<T extends string>({ label, items, labels, value, onChange, testId }: {
  label: string; items: readonly T[]; labels: Record<T, string>; value: T; onChange: (v: T) => void; testId: string
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-control border border-input bg-surface p-0.5" data-testid={testId}>
      {items.map((m, i) => (
        <button key={m} ref={(el) => { refs.current[i] = el }} type="button" role="radio" aria-checked={value === m} tabIndex={value === m ? 0 : -1}
          className={`rounded-control px-3 py-1 text-meta touch-target ${value === m ? 'bg-accent text-on-accent' : 'text-default hover:bg-sunken dark:hover:bg-raised'}`}
          onClick={() => onChange(m)}
          onKeyDown={(e) => roving(e, items, value, onChange, (n) => refs.current[n]?.focus())}>
          {labels[m]}
        </button>
      ))}
    </div>
  )
}

export function AppearanceView({ value, ownColours, onMode, onAccent, custom, onDensity, rows, priorityCircles, titles, deadlineDates, haptics, completionSound, zoom, nativeScreens, textSize, themes }: AppearanceViewProps) {
  const tileRefs = useRef<(HTMLButtonElement | null)[]>([])
  const [picking, setPicking] = useState(false)
  const customRef = useRef<HTMLButtonElement | null>(null)
  const ids: ThemeAccent[] = [...ACCENTS.map((a): ThemeAccent => a.id), ...(custom ? [CUSTOM_ACCENT] as const : [])]
  // Arrows select a built-in theme; on the Custom tile they select the stored colour, or only move there.
  const choose = (a: ThemeAccent) => { if (a !== CUSTOM_ACCENT || value.custom) onAccent(a) }
  const customOn = value.accent === CUSTOM_ACCENT
  const swatch = custom?.values && value.custom ? custom.values : null
  // settings-see-and-try D1, D4: three groups, one line per row; a row that stays on this device says so.
  return (
    <>
    <SettingsSection title={t('Colours')} id="appearance-colours">
      {ownColours && (
        <SettingRow id="appearance-own-colours" label={rowCopy('appearance', 'ownColours').label} scope="device" htmlFor="appearance-own-colours-switch"
          control={<Switch id="appearance-own-colours-switch" checked={ownColours.on} onChange={ownColours.onChange} label={t('Own colours')} hideLabel />} />
      )}
      <SettingRow id="appearance-mode" label={rowCopy('appearance', 'mode').label}
        control={<span data-appearance-mode><Segmented label={t('Mode')} items={THEME_MODES} labels={MODE_LABEL} value={value.mode} onChange={onMode} testId="appearance-mode" /></span>} />
      {themes && <Suspense fallback={<Skeleton count={2} />}><ThemeSettings {...themes} /></Suspense>}
      <div className="py-3.5" id="appearance-theme" tabIndex={-1} data-setting-row="appearance-theme">
        <p id="appearance-theme-label" className="mb-2.5 text-body font-medium text-default">{rowCopy('appearance', 'theme').label}</p>
        {themes?.accentFromTheme ? <p className="text-meta text-muted" data-accent-from-theme>{t('From the theme')}</p> : (
        <div role="radiogroup" aria-labelledby="appearance-theme-label" data-appearance-themes
          className="flex flex-wrap gap-2">
          {ACCENTS.map((a, i) => {
            const on = value.accent === a.id
            return (
              <button key={a.id} ref={(el) => { tileRefs.current[i] = el }} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1}
                data-accent={a.id} data-theme-tile={a.id}
                className={`inline-flex min-h-9 pointer-coarse:min-h-11 items-center gap-2 rounded-control border bg-surface px-3 py-1.5 text-meta font-medium text-default outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-focus ${on ? 'border-accent ring-2 ring-accent' : 'border-default hover:bg-hover'}`}
                onClick={() => onAccent(a.id)}
                onKeyDown={(e) => roving(e, ids, a.id, choose, (n) => tileRefs.current[n]?.focus())}>
                <span className="h-3.5 w-3.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                <span>{accentName(a.label)}</span>
              </button>
            )
          })}
          {custom && (
            <button ref={(el) => { tileRefs.current[ACCENTS.length] = el; customRef.current = el }} type="button" role="radio" aria-checked={customOn} tabIndex={customOn ? 0 : -1}
              data-accent={swatch ? CUSTOM_ACCENT : undefined} style={swatch ? customAccentStyle(swatch) : undefined} data-theme-tile={CUSTOM_ACCENT}
              className={`inline-flex min-h-9 pointer-coarse:min-h-11 items-center gap-2 rounded-control border bg-surface px-3 py-1.5 text-meta font-medium text-default outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-focus ${customOn ? 'border-accent ring-2 ring-accent' : 'border-default hover:bg-hover'}`}
              onClick={() => { if (value.custom && !customOn) onAccent(CUSTOM_ACCENT); setPicking(true) }}
              onKeyDown={(e) => roving(e, ids, CUSTOM_ACCENT, choose, (n) => tileRefs.current[n]?.focus())}>
              {swatch
                ? <span className="h-3.5 w-3.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                : <Icon name="plus" size="xs" className="text-muted" />}
              <span>{t('Custom')}{value.custom ? <span className="ms-1 font-mono font-normal text-muted">{value.custom}</span> : null}</span>
            </button>
          )}
        </div>
        )}
        {custom && !themes?.accentFromTheme && (
          <Popover open={picking} onClose={() => setPicking(false)} anchor={customRef} label={t('Custom colour')} align="start" width="sm:w-80" className="p-3">
            <Suspense fallback={<Skeleton count={3} />}>
              <LazyAccentPicker value={value.custom} onPick={custom.onPick} onDone={() => setPicking(false)} />
            </Suspense>
          </Popover>
        )}
      </div>
      <BackgroundPictureRow />
    </SettingsSection>
    <SettingsSection title={t('Lists')} id="appearance-lists">
      {textSize && (
        <SettingRow id="appearance-text-size" label={rowCopy('appearance', 'textSize').label} scope="device" htmlFor="appearance-text-size-select" control={
          <Select id="appearance-text-size-select" className="sm:w-48" value={textSize.value} onChange={(e) => textSize.onChange(e.target.value as TextSize)}>
            {TEXT_SIZES.map((v) => <option key={v} value={v}>{TEXT_SIZE_LABEL[v]}</option>)}
          </Select>
        } />
      )}
      {onDensity && (
        <SettingRow id="appearance-density" label={rowCopy('appearance', 'density').label}
          control={<Segmented label={t('Density')} items={DENSITIES} labels={DENSITY_LABEL} value={value.density ?? 'comfortable'} onChange={onDensity} testId="appearance-density" />} />
      )}
      {rows && (
        <SettingRow id="appearance-rows" label={rowCopy('appearance', 'rows').label}
          control={<Segmented label={t('Task rows')} items={ROW_LAYOUTS} labels={ROW_LAYOUT_LABEL} value={rows.value} onChange={rows.onChange} testId="appearance-rows" />} />
      )}
      {rows && <SwipeSettings />}
      {priorityCircles && (
        <SettingRow id="appearance-priority-circles" label={rowCopy('appearance', 'priorityCircles').label}
          control={<Segmented label={t('Priority circles')} items={PRIORITY_CIRCLE_STYLES} labels={PRIORITY_CIRCLE_LABEL} value={priorityCircles.value} onChange={priorityCircles.onChange} testId="appearance-priority-circles" />} />
      )}
      {titles && (
        <SettingRow id="appearance-titles" label={rowCopy('appearance', 'titles').label} htmlFor="appearance-titles-switch"
          control={<Switch id="appearance-titles-switch" checked={titles.on} onChange={titles.onChange} label={t('Show full task titles')} hideLabel />} />
      )}
      {deadlineDates && (
        <SettingRow id="appearance-deadline-dates" label={rowCopy('appearance', 'deadlineDates').label} htmlFor="appearance-deadline-dates-switch"
          control={<Switch id="appearance-deadline-dates-switch" checked={deadlineDates.on} onChange={deadlineDates.onChange} label={t('Show deadlines as dates')} hideLabel />} />
      )}
    </SettingsSection>
    {(haptics || completionSound || zoom || nativeScreens) && (
    <SettingsSection title={t('Feel')} id="appearance-feel">
      {haptics && (
        <SettingRow id="appearance-haptics" label={rowCopy('appearance', 'haptics').label} scope="device" htmlFor="appearance-haptics-switch"
          control={<Switch id="appearance-haptics-switch" checked={haptics.on} onChange={haptics.onChange} label={t('Haptic feedback')} hideLabel />} />
      )}
      {completionSound && (
        <SettingRow id="appearance-completion-sound" label={rowCopy('appearance', 'completionSound').label} htmlFor="appearance-completion-sound-switch"
          control={<Switch id="appearance-completion-sound-switch" checked={completionSound.on} onChange={completionSound.onChange} label={t('Task completion sound')} hideLabel />} />
      )}
      {zoom && (
        <SettingRow id="appearance-zoom" label={rowCopy('appearance', 'zoom').label} scope="device" htmlFor="appearance-zoom-switch"
          control={<Switch id="appearance-zoom-switch" checked={zoom.on} onChange={zoom.onChange} label={t('Allow pinch zoom')} hideLabel />} />
      )}
      {nativeScreens && (
        <SettingRow id="appearance-native-screens" label={rowCopy('appearance', 'nativeScreens').label} scope="device" htmlFor="appearance-native-screens-switch"
          control={<Switch id="appearance-native-screens-switch" checked={nativeScreens.on} onChange={nativeScreens.onChange} label={t('Native screens')} hideLabel />} />
      )}
    </SettingsSection>
    )}
    </>
  )
}

/** The fixed primary destinations, as the destination list names them. */
const FIXED_LABEL = translatedMap<(typeof FIXED_DESTINATIONS)[number]>({ inbox: msg('Inbox'), today: msg('Today'), upcoming: msg('Upcoming'), anytime: msg('Anytime'), calendar: msg('Calendar'), views: msg('Views') })
const destinationLabel = (id: DestinationId): string => ((FIXED_DESTINATIONS as readonly string[]).includes(id) ? FIXED_LABEL[id as (typeof FIXED_DESTINATIONS)[number]] : PROMOTABLE_LABEL[id as Promotable])
const COUNTS_LABEL = translatedMap<SidebarCounts>({ today: msg('Inbox and Today'), all: msg('Every list') })

export interface SidebarViewProps {
  promoted: readonly Promotable[]
  onPromote: (id: Promotable, on: boolean) => void
  /** Default-primary destinations hidden into More (sidebar-hide-all-items, #3292). */
  hidden?: readonly HideablePrimary[]
  /** Shows or hides any optional destination in the list; falls back to `onPromote` for promotable ones. */
  onToggle?: (id: DestinationId, on: boolean) => void
  /** Whether the bottom Schedule box is shown in the sidebar (only while Calendar is on, #3292). */
  schedule?: { on: boolean; onChange: (on: boolean) => void }
  /** Open Loops first: the method fixes the sidebar, so the list is disabled and kept. */
  arranged?: boolean
  /** The sidebar counts preference (appearance-preferences "Sidebar counts preference"). */
  counts?: SidebarCounts
  onCounts?: (v: SidebarCounts) => void
  /** Every destination that can be primary, in the user's order (sidebar-polish D3). */
  order?: readonly DestinationId[]
  /** Moves a destination by `delta` places (one, or a drag's distance); resolves once stored. */
  onMove?: (id: DestinationId, delta: number) => Promise<unknown>
}

/**
 * The sidebar card (app-shell "Sidebar structure", sidebar-polish D1, D3, sidebar-hide-all-items):
 * the counts choice, the optional bottom Schedule box switch, then every destination that can be
 * primary in the user's order, each with a drag handle (Alt+↑ and Alt+↓ on it), Move up / Move down
 * in its menu, and a show/hide switch on every optional destination (all except Inbox).
 */
export function SidebarView({ promoted, onPromote, hidden = [], onToggle, schedule, arranged = false, counts = 'today', onCounts, order = [...FIXED_DESTINATIONS, ...PROMOTABLE], onMove }: SidebarViewProps) {
  const [announce, setAnnounce] = useState('')
  const [dragId, setDragId] = useState<DestinationId | null>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const move = async (id: DestinationId, delta: -1 | 1, focus = true) => {
    if (!onMove) return
    const from = order.indexOf(id)
    const to = from + delta
    if (from < 0 || to < 0 || to >= order.length) return
    await onMove(id, delta)
    setAnnounce(t('{name} moved to position {n} of {count}', { name: destinationLabel(id), n: to + 1, count: order.length }))
    if (focus) window.setTimeout(() => listRef.current?.querySelector<HTMLElement>(`[data-destination-row="${id}"] [data-destination-handle]`)?.focus(), 30)
  }
  const onHandleKey = (e: KeyboardEvent, id: DestinationId) => {
    if (arranged || !e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
    e.preventDefault()
    act(move(id, e.key === 'ArrowUp' ? -1 : 1))
  }
  const onDrop = async (e: DragEvent, target: DestinationId) => {
    e.preventDefault()
    const id = dragId
    setDragId(null)
    if (!id || arranged) return
    const from = order.indexOf(id)
    const to = order.indexOf(target)
    if (from < 0 || to < 0 || from === to) return
    await onMove?.(id, to - from)
    setAnnounce(t('{name} moved to position {n} of {count}', { name: destinationLabel(id), n: to + 1, count: order.length }))
  }
  return (
    <SettingsSection {...cardCopy('sidebar', { variant: arranged ? 'arranged' : 'standard' })}>
      {onCounts && (
        <SettingRow id="sidebar-counts" {...rowCopy('sidebar', 'counts')}
          control={<Segmented label={t('Sidebar counts')} items={SIDEBAR_COUNTS} labels={COUNTS_LABEL} value={counts} onChange={onCounts} testId="sidebar-counts" />} />
      )}
      {schedule && (
        <SettingRow id="sidebar-schedule" {...rowCopy('sidebar', 'schedule')} htmlFor="sidebar-schedule-switch"
          control={<Switch id="sidebar-schedule-switch" checked={schedule.on} onChange={schedule.onChange} label={rowCopy('sidebar', 'schedule').label} hideLabel />} />
      )}
      <div className="py-3" id="sidebar-destinations" tabIndex={-1} data-setting-row="sidebar-destinations">
        <p id="sidebar-destinations-label" className="text-body font-medium text-default">{rowCopy('sidebar', 'destinations').label}</p>
        <p className="mt-0.5 mb-2 text-meta text-muted">{rowCopy('sidebar', 'destinations').description}</p>
        <ul ref={listRef} aria-labelledby="sidebar-destinations-label" className="divide-y divide-soft" data-destination-list>
          {order.map((id, i) => {
            const name = destinationLabel(id)
            const promotable = (PROMOTABLE as readonly string[]).includes(id)
            const optional = id !== 'inbox'
            const shown = promotable ? promoted.includes(id as Promotable) : !hidden.includes(id as HideablePrimary)
            const toggle = (on: boolean) => (onToggle ? onToggle(id, on) : promotable ? onPromote(id as Promotable, on) : undefined)
            const ghost = dragId === id ? 'opacity-50' : '' // tone-lint-allow: the dragged destination's ghost
            return (
              <li data-drag-id="nav-destination" key={id} id={optional ? `sidebar-${id}` : undefined} data-setting-row={optional ? `sidebar-${id}` : undefined} data-destination-row={id}
                tabIndex={optional ? -1 : undefined} draggable={!arranged && !!onMove} onDragStart={() => setDragId(id)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => void onDrop(e, id)}
                className={`flex items-center gap-2 py-1.5 outline-none focus-visible:ring-2 focus-visible:ring-focus ${ghost}`}>
                {onMove && (
                  <IconButton icon="grip-vertical" label={t('Move {name} (Alt+Up or Alt+Down)', { name })} size="sm" className="shrink-0 cursor-grab" data-destination-handle disabled={arranged} onKeyDown={(e) => onHandleKey(e, id)} />
                )}
                {optional
                  ? <label htmlFor={`sidebar-switch-${id}`} className="min-w-0 flex-1 truncate text-body text-default">{name}</label>
                  : <span className="min-w-0 flex-1 truncate text-body text-default">{name}</span>}
                {optional && (
                  <Switch id={`sidebar-switch-${id}`} checked={shown} disabled={arranged} onChange={toggle}
                    label={t('Show {name} among the primary items', { name })} hideLabel />
                )}
                {onMove && !arranged && (
                  <ActionMenu label={t('Menu for {name}', { name })} title={name} groups={[{ items: [
                    { kind: 'action', id: 'up', label: t('Move up'), icon: 'arrow-up', disabled: i === 0, reason: t('Already first'), onSelect: () => act(move(id, -1, false)) },
                    { kind: 'action', id: 'down', label: t('Move down'), icon: 'arrow-down', disabled: i === order.length - 1, reason: t('Already last'), onSelect: () => act(move(id, 1, false)) },
                  ] }]} triggerClassName="touch-target rounded-control px-1.5 py-0.5 text-faint hover:bg-sunken dark:hover:bg-raised" />
                )}
              </li>
            )
          })}
        </ul>
        <span role="status" aria-live="polite" className="sr-only">{announce}</span>
      </div>
    </SettingsSection>
  )
}

function usePrefsRow(): Partial<UserPrefs> | null {
  return useUserPrefsRow() ?? null
}

/**
 * The derived values of the stored custom colour for the Custom tile: the ones cached
 * on this device at once, else from the derivation, which loads on first use.
 */
function useCustomValues(hex: string | undefined): CustomAccentValues | null {
  const cached = cachedCustom(hex)
  const hasCached = !!cached
  const { data: got } = useLoaded<{ hex: string; values: CustomAccentValues } | null>(
    async () => (hex ? { hex, values: await deriveCustom(hex) } : null), [hex], { initial: null, when: !!hex && !hasCached })
  if (!hex) return null
  return cached ?? (got?.hex === hex ? got.values : null)
}

/** The panel with its data: the synced row, written through ops. */
export function AppearanceSection({ author = '' }: { author?: string }) {
  const account = usePrefsRow()
  const own = useDeviceColours()
  const row = withDeviceColours<Partial<UserPrefs>>(account ?? {}, own)
  const value = readAppearance(row)
  const allowZoom = useAllowZoom()
  const frame = useFrameState()
  const textSize = useTextSize()
  const values = useCustomValues(value.custom)
  const catalogue = useCatalogue()
  // The server's default and themes (theme-instance-default): re-rendered when they change.
  const inst = useInstanceThemes()
  const choices = readThemeChoices(row, knownThemes(catalogue), null, inst)
  const themes: ThemeSettingsProps = { mode: value.mode, choices, catalogue, accentFromTheme: choices[effectiveSide(value.mode)].status === 'theme', author }
  return <AppearanceView value={value} ownColours={{ on: !!own, onChange: (on) => setDeviceColours(on, account) }} onMode={(m) => act(setAppearance('theme_mode', m))} onAccent={(a) => act(setAppearance('theme_accent', a))}
    custom={{ values, onPick: (hex) => act(setCustomAccent(hex)) }} themes={themes}
    onDensity={(d) => act(setAppearance('density', d))}
    rows={{ value: accountRowLayout(row), onChange: (r) => act(setAccountRowLayout(r)) }}
    priorityCircles={{ value: readPriorityCircleStyle(row), onChange: (style) => act(setPriorityCircleStyle(style)) }}
    titles={{ on: fullTitlesOn(row), onChange: (on) => act(setFullTitles(on)) }}
    deadlineDates={{ on: deadlineDatesOn(row), onChange: (on) => act(setDeadlineDates(on)) }}
    haptics={canVibrate() ? { on: hapticsPrefOn(row), onChange: (on) => act(setHapticsPref(on)) } : undefined}
    completionSound={canPlayCompletionSound() ? { on: completionSoundOn(row), onChange: (on) => act(setCompletionSound(on)) } : undefined}
    zoom={canSetZoom() ? { on: allowZoom, onChange: setAllowZoom } : undefined}
    nativeScreens={frame.available ? { on: frame.setting, onChange: requestFrameSetting } : undefined}
    textSize={{ value: textSize, onChange: setTextSize }} />
}

export function SidebarSection() {
  // Moves rewrite the whole order, so they wait for the stored one (it may hold ids this client does not know).
  const loaded = useUserPrefsRow() !== undefined
  const row = usePrefsRow()
  const value = readAppearance(row)
  // No destination of a feature the current workspace has off (workspace-feature-switches D4).
  const on = useFeatures()
  return <SidebarView promoted={value.sidebar ?? []} hidden={readHiddenDestinations(row)}
    onPromote={(id, on) => act(setPromoted(row, id, on))} onToggle={(id, on) => act(setDestinationShown(row, id, on))}
    schedule={on('calendar') ? { on: readSidebarScheduleShown(row), onChange: (v) => act(setSidebarScheduleShown(row, v)) } : undefined}
    counts={readSidebarCounts(row)} onCounts={(v) => act(setSidebarCounts(v))}
    order={destinationsIn(destinationOrder(row), on)} onMove={loaded ? (id, delta) => moveDestination(row, id, delta) : undefined} />
}

/** Settings → Appearance → Task details (task-side-panel D1): the synced choice, written through ops. */
export function TaskDetailsSection() {
  const row = usePrefsRow()
  const serverClick = useServerRowClick()
  return <TaskDetailsView value={readTaskOpen(row)} onChange={(v) => act(setTaskOpen(v))}
    click={{ value: readRowClick(row), server: serverClick, onChange: (v) => act(setRowClick(v)) }}
    page={{ on: panelOpensPage(row), onChange: (on) => act(setPanelOpensPage(on)) }}
    fields={<TaskFieldsBlock />} />
}

export function TaskDetailsView({ value, onChange, click, page, fields }: { value: TaskOpenPref; onChange: (v: TaskOpenPref) => void; click?: { value: RowClickPref; server: RowClickMode; onChange: (v: RowClickPref) => void }; page?: { on: boolean; onChange: (on: boolean) => void }; fields?: ReactNode }) {
  return (
    <SettingsSection {...cardCopy('task-details')}>
      <SettingRow id="task-open" {...rowCopy('task-details', 'open')}
        control={<Segmented label={t('Open tasks')} items={TASK_OPEN} labels={TASK_OPEN_LABEL} value={value} onChange={onChange} testId="task-open" />} />
      {/* #3311: with the side panel, a double-click or Enter may keep the task there. */}
      {page && value === 'panel' && (
        <SettingRow id="panel-page" {...rowCopy('task-details', 'page')}
          control={<Switch checked={page.on} onChange={page.onChange} label={rowCopy('task-details', 'page').label} hideLabel />} />
      )}
      {/* Click a task to (click-default D1): the account's choice, or the server's default. */}
      {click && (
        <SettingRow id="row-click" {...rowCopy('task-details', 'click')} htmlFor="row-click-select" control={
          <Select id="row-click-select" className="sm:w-64" value={click.value} onChange={(e) => click.onChange(e.target.value as RowClickPref)}>
            {ROW_CLICK_PREFS.map((p) => <option key={p} value={p}>{p ? ROW_CLICK_LABEL[p] : t('Use the server default ({choice})', { choice: ROW_CLICK_LABEL[click.server] })}</option>)}
          </Select>
        } />
      )}
      {/* Fields (task-fields D5): the person's layout of a task's fields. */}
      {fields}
    </SettingsSection>
  )
}
