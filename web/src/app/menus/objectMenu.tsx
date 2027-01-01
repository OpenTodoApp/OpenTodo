// One order for the menus of a project, a section, a label and a view (OpenSpec change
// menus-one-order): Rename, Appearance and Pin to sidebar first, then Move up and Move
// down (each only where the row can go), then the object's own groups, then the
// destructive end (Archive, then Delete in the danger colour, last). The four menus
// build their groups through `objectMenu`, so the words, icons and order cannot drift.
import { useState, type ReactNode } from 'react'
import { CatalogueIcon, categoryLabel, HUES, hueFor, IconPicker, loadCatalogue, searchIcons, type ActionGroup, type ActionItem, type CatalogueEntry, type PickerSpec } from '../../ui'
import { hueName } from '../../lib/colourNames'
import { t } from '../../lib/i18n'
import { colourPickerSpec, iconPickerSpec } from './stylePickers'

/**
 * Rename, the same item in every menu. `key`: the menu belongs to a row where F2 renames
 * (a label's row, a section's heading), so the item shows it; elsewhere it shows no key.
 */
export function renameItem(onSelect: () => unknown, o: { key?: boolean } = {}): ActionItem {
  return { kind: 'action', id: 'rename', label: t('Rename'), icon: 'pencil', ...(o.key ? { shortcut: 'F2' } : {}), onSelect }
}

/**
 * Move up and Move down (Move left and Move right on a board), offered only where the row
 * can go: the first row has no Move up and the last no Move down, never a disabled item.
 * `keys`: the menu belongs to a row where Alt+↑ and Alt+↓ move it, so the items show them.
 */
export function moveItems(move: ((d: -1 | 1) => unknown) | undefined, place: { first: boolean; last: boolean }, o: { board?: boolean; keys?: boolean } = {}): ActionItem[] {
  if (!move) return []
  return [
    ...(place.first ? [] : [{ kind: 'action' as const, id: 'up', label: o.board ? t('Move left') : t('Move up'), icon: 'arrow-up' as const, ...(o.keys ? { shortcut: 'Alt+↑' } : {}), onSelect: () => move(-1) }]),
    ...(place.last ? [] : [{ kind: 'action' as const, id: 'down', label: o.board ? t('Move right') : t('Move down'), icon: 'arrow-down' as const, ...(o.keys ? { shortcut: 'Alt+↓' } : {}), onSelect: () => move(1) }]),
  ]
}

/** The four menus' groups in their one order; empty groups are left out. The end (Archive, Merge into, Delete) is one group, drawn last. */
export function objectMenu(p: { head: ActionItem[]; moves?: ActionItem[]; groups?: ActionGroup[]; end?: ActionItem[] }): ActionGroup[] {
  return [
    { items: p.head },
    { items: p.moves ?? [] },
    ...(p.groups ?? []),
    { items: p.end ?? [], end: true },
  ].filter((g) => g.items.length > 0)
}

/** The colour choice of an appearance step: the palette's hues, and "No colour" where the object may have none. */
export function ColourChoice({ value, onPick, none = false }: { value: string | null | undefined; onPick: (hex: string | null) => void; none?: boolean }) {
  const current = value ? hueFor(value) : null
  const ring = 'ring-2 ring-accent ring-offset-1 ring-offset-surface'
  return (
    // One even row across the panel's width with a mouse (the search field's and the icons' width and left edge),
    // two even rows of 44 px targets on touch: never 11 + 1.
    <div role="radiogroup" aria-label={t('Colour')} className={`grid ${none ? 'grid-cols-13 pointer-coarse:grid-cols-7' : 'grid-cols-12 pointer-coarse:grid-cols-6'} justify-items-center gap-y-1 p-1 in-data-[overlay=sheet]:px-2`} data-colour-choice>
      {none && (
        <button type="button" role="radio" aria-checked={current === null} aria-label={t('No colour')}
          className="touch-target inline-flex size-5 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-focus"
          onClick={() => onPick(null)}>
          <span className={`block size-4 rounded-full border border-dashed border-default pointer-coarse:size-5 ${current === null ? ring : ''}`} />
        </button>
      )}
      {HUES.map((h) => (
        <button key={h.name} type="button" role="radio" aria-checked={h.name === current} aria-label={t('Colour {name}', { name: hueName(h.name) })} data-hue-option={h.name}
          className="touch-target inline-flex size-5 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-focus"
          onClick={() => onPick(h.hex)}>
          <span data-hue={h.name} className={`block size-4 rounded-full bg-hue-solid pointer-coarse:size-5 ${h.name === current ? ring : ''}`} />
        </button>
      ))}
    </div>
  )
}

/** What an object's appearance holds: a colour, an icon, or both. */
export interface Appearance {
  colour?: { value: string | null | undefined; pick: (hex: string | null) => unknown; none?: boolean }
  icon?: { value: string | null | undefined; pick: (name: string | null) => unknown; noneMark?: ReactNode | ((colour: string | undefined) => ReactNode) }
}

/**
 * "Appearance…": one step with the object's colours above its icons, the name the new
 * project form already gives the same choice. A colour applies at once and keeps the step
 * open while there are icons to choose; an icon applies and closes it. In the command
 * palette it is one picker of both.
 */
export function appearanceItem(a: Appearance): ActionItem {
  return { kind: 'step', id: 'appearance', label: t('Appearance'), icon: 'palette', step: {
    title: t('Appearance'),
    // The icon grid (eight 36 px cells, 302 px with gaps) and a 13-dot colour row
    // need more than the 240–288 px menus that hold this step: at the menu width
    // the dots overlapped and the grid scrolled sideways (#3822). 22 rem leaves
    // room for the insets and the grid's own scrollbar; the menu list stays narrow.
    ...(a.icon ? { width: 'sm:w-[22rem]' } : {}),
    render: (done, back) => <AppearanceStep a={a} done={done} back={back} />,
    palette: appearancePalette(a),
  } }
}

/**
 * The step's body. The menu was built with the colour it had then, so a colour picked
 * here is kept here: the selected dot and the icons follow it at once (#4153).
 */
function AppearanceStep({ a, done, back }: { a: Appearance; done: () => void; back: () => void }) {
  const [colour, setColour] = useState(a.colour?.value)
  return (
    <div data-appearance-step>
      {a.colour && <ColourChoice value={colour} none={a.colour.none} onPick={(hex) => { setColour(hex); void a.colour!.pick(hex); if (!a.icon) done() }} />}
      {a.icon && (
        <span data-hue={colour ? hueFor(colour) : undefined} className={colour ? 'text-hue' : undefined}>
          <IconPicker value={a.icon.value} color={colour ?? undefined} noneMark={typeof a.icon.noneMark === 'function' ? a.icon.noneMark(colour ?? undefined) : a.icon.noneMark} onClose={back}
            onPick={(name) => { void a.icon!.pick(name); done() }} />
        </span>
      )}
    </div>
  )
}

type ColourOption = { colour: string | null; name: string }
type IconOption = { icon: string | null; entry?: CatalogueEntry }
type Choice = ColourOption | IconOption
const isColour = (c: Choice): c is ColourOption => 'colour' in c

/** The palette's form of the step: the colours that match, then the icons the search finds. */
// `any`: a menu mixes pickers of different item types (StepSpec.palette).
function appearancePalette(a: Appearance): PickerSpec<any> {
  if (!a.colour) return iconPickerSpec(a.icon!.value, a.icon!.pick)
  if (!a.icon) return colourPickerSpec(a.colour.value, a.colour.pick, { none: a.colour.none })
  const { colour, icon } = a
  const colours: ColourOption[] = [...(colour.none ? [{ colour: null, name: t('No colour') }] : []), ...HUES.map((h) => ({ colour: h.hex, name: hueName(h.name) }))]
  const currentHue = colour.value ? hueFor(colour.value) : null
  const spec: PickerSpec<Choice> = {
    title: t('Appearance'), placeholder: t('Search icons'), emptyText: t('No matches'),
    source: async (query) => {
      const q = query.trim().toLocaleLowerCase()
      const c = await loadCatalogue()
      const icons: IconOption[] = searchIcons(c.entries, query).map((entry) => ({ icon: entry.name, entry }))
      return { items: [...colours.filter((x) => !q || x.name.toLocaleLowerCase().includes(q)), ...(q ? [] : [{ icon: null }]), ...icons] }
    },
    getKey: (x) => (isColour(x) ? `colour:${x.colour ?? 'none'}` : `icon:${x.icon ?? 'none'}`),
    getLabel: (x) => (isColour(x) ? x.name : x.icon ? x.icon.replace(/-/g, ' ') : t('No icon')),
    getKeywords: (x) => (!isColour(x) && x.entry ? [...x.entry.keywords, categoryLabel(x.entry.category)].join(' ') : undefined),
    getGroup: (x) => (isColour(x) ? t('Colour') : x.entry ? categoryLabel(x.entry.category) : t('Icon')),
    selected: [`colour:${HUES.find((h) => h.name === currentHue)?.hex ?? 'none'}`, `icon:${icon.value ?? 'none'}`],
    renderLeading: (x) => (isColour(x)
      ? (x.colour ? <span className="block h-3 w-3 rounded-full bg-hue-solid" data-hue={hueFor(x.colour)} /> : <span className="block h-3 w-3 rounded-full border border-dashed border-default" />)
      : x.icon ? <CatalogueIcon name={x.icon} /> : <span className="block h-4 w-4" />),
    onPick: (x) => { void (isColour(x) ? colour.pick(x.colour) : icon.pick(x.icon)) },
  }
  return spec
}
