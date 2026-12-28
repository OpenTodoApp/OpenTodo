// Action menus described as data (OpenSpec change labels-and-menus, design D1–D2).
// One component renders every object menu (views, labels, sections, projects) so
// order, icons, disabled reasons and confirmations cannot drift apart. A picker item
// swaps the items for a Combobox inside the same overlay; a confirm item closes the
// menu and opens a confirmation dialog; a submenu item swaps the items for its own
// (Priority, Date), so a long list of choices costs the menu one row.
import { useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { Button } from './Button'
import { Icon, type IconName } from './Icon'
import { Menu } from './overlay/Menu'
import { Tooltip } from './Tooltip'
import { MenuCloseContext, MenuGroup, MenuItem, MenuSeparator } from './Menu'
import { ComboboxPanel } from './Combobox/Combobox'
import type { ComboboxConfig } from './Combobox/useCombobox'
import { ConfirmDialog } from './patterns/ConfirmDialog'
import { t } from '../lib/i18n'
import { useLoaded } from '../lib/useLoaded'

interface ItemBase {
  id: string
  label: string
  icon?: IconName
  /** Keyboard shortcut shown right-aligned ("F2", "Alt+↑"). */
  shortcut?: string
  /** Disabled items keep their place and say why (spec: "Disabled items say why"). */
  disabled?: boolean
  reason?: string
  /** A one-line description under the label (a submenu's choices); a disabled item's reason wins. */
  description?: string
  tone?: 'danger'
}

export interface ConfirmSpec {
  title: string
  /** What will happen, in the user's terms; computed when the dialog opens. */
  body: ReactNode | (() => ReactNode | Promise<ReactNode>)
  /** The action verb ("Delete label", "Merge"). */
  confirmLabel: string
  tone?: 'danger' | 'default'
  onConfirm: () => unknown
}

/** A picker step: a Combobox over the valid targets; picking may lead to a confirmation. */
export interface PickerSpec<T> extends Omit<ComboboxConfig<T>, 'onPick' | 'onClose'> {
  /** Field label and step title ("Move to", "Merge into"). */
  title: string
  placeholder?: string
  emptyText?: string
  renderLeading?: (item: T) => ReactNode
  /** Returns a confirmation to show, or nothing to apply at once. */
  onPick: (item: T) => ConfirmSpec | void | Promise<ConfirmSpec | void>
}

export type ActionItem =
  | (ItemBase & { kind: 'action'; onSelect: () => unknown; closeBeforeSelect?: boolean })
  | (ItemBase & { kind: 'check'; checked: boolean; onSelect: () => unknown })
  // The picker's item type is erased here; each hook builds it with a concrete T.
  // `any`: a menu mixes pickers of different item types.
  | (ItemBase & { kind: 'picker'; picker: PickerSpec<any> })
  | (ItemBase & { kind: 'confirm'; confirm: ConfirmSpec })
  // A step swaps the items for its own content in the same overlay (the icon picker,
  // a colour palette); `done` closes the menu, `back` returns to the items.
  | (ItemBase & { kind: 'step'; step: StepSpec; /** Checked while what the step sets is on (the Filter menu's Custom…). */ checked?: boolean })
  // A submenu swaps the items for its own in the same menu (still a menu: arrow keys,
  // type-ahead, an item closes it); its first item and Escape go back.
  | (ItemBase & { kind: 'submenu'; items: ActionItem[] })

export interface StepSpec {
  title: string
  /** The panel's width while this step is open, when its content needs more room than the menu list (#3822). */
  width?: string
  render: (done: () => void, back: () => void) => ReactNode
  /** The same choice as a Combobox picker, for the command palette. */
  // `any`: a menu mixes pickers of different item types.
  palette?: PickerSpec<any>
}

export interface ActionGroup {
  label?: string
  items: ActionItem[]
  /** The menu's closing group (Archive and Delete, Merge into and Delete): kept whole, last, with its danger items at its end (menus-one-order). */
  end?: boolean
}

/**
 * Danger items always come last: a group of them is moved after every other group, or,
 * when a group is marked `end`, to the end of that group, which is drawn last.
 */
export function orderGroups(groups: ActionGroup[]): ActionGroup[] {
  const visible = groups.map((g) => ({ ...g, items: g.items })).filter((g) => g.items.length > 0)
  const safe = visible.map((g) => ({ ...g, items: g.items.filter((i) => i.tone !== 'danger') })).filter((g) => g.items.length > 0 && !g.end)
  const danger = visible.flatMap((g) => g.items.filter((i) => i.tone === 'danger'))
  const end = visible.find((g) => g.end)
  if (end) return [...safe, { ...end, items: [...end.items.filter((i) => i.tone !== 'danger'), ...danger] }]
  return danger.length ? [...safe, { items: danger }] : safe
}

/**
 * A label for an item that needs another step (a picker, a confirmation, a step, a
 * submenu): one "…" after it. Those labels are written without one; a label that
 * already ends in "…" keeps a single one (bug #2028: "Move to workspace……").
 */
export function withEllipsis(label: string): string {
  return label.endsWith('…') ? label : `${label}…`
}

/** Keeps a MenuItem from closing the menu (picker steps and confirmations close it themselves). */
function NoClose({ children }: { children: ReactNode }) {
  return <MenuCloseContext.Provider value={() => {}}>{children}</MenuCloseContext.Provider>
}

/** Every item of the groups, a submenu's items in its place (the command palette, shortcuts). */
export function flatItems(groups: ActionGroup[]): Exclude<ActionItem, { kind: 'submenu' }>[] {
  return groups.flatMap((g) => g.items).flatMap((i) => (i.kind === 'submenu' ? flatItems([{ items: i.items }]) : [i]))
}

function Items({ groups, onPicker, onStep, onConfirm, onSubmenu }: {
  groups: ActionGroup[]
  // `any`: a menu mixes pickers of different item types.
  onPicker: (id: string, p: PickerSpec<any>) => void
  onStep: (s: StepSpec) => void
  onConfirm: (c: ConfirmSpec) => void
  onSubmenu: (id: string) => void
}) {
  const close = useContext(MenuCloseContext)
  return (
    <>
      {/* Keyed by the group's first item, not its index: a group that appears once the menu's
          data loads (Start tracking) must not remount the ones after it and drop the focus. */}
      {orderGroups(groups).map((g, gi) => (
        <div key={g.items[0].id}>
          {gi > 0 && <MenuSeparator />}
          <MenuGroup label={g.label}>
            {g.items.map((item) => {
              const common = {
                label: item.label, icon: item.icon, shortcut: item.shortcut, disabled: item.disabled,
                description: item.disabled ? item.reason : item.description, danger: item.tone === 'danger', 'data-action': item.id,
              }
              switch (item.kind) {
                case 'action':
                  return <MenuItem key={item.id} {...common} keepOpen={item.closeBeforeSelect} onSelect={() => {
                    // Release the mobile menu's inert background before focusing an editor there.
                    if (item.closeBeforeSelect) flushSync(() => close?.())
                    void item.onSelect()
                  }} />
                case 'check':
                  return <MenuItem key={item.id} {...common} checked={item.checked} onSelect={() => void item.onSelect()} />
                case 'picker':
                  return <NoClose key={item.id}><MenuItem {...common} label={withEllipsis(item.label)} onSelect={() => onPicker(item.id, item.picker)} /></NoClose>
                case 'confirm':
                  return <NoClose key={item.id}><MenuItem {...common} label={withEllipsis(item.label)} onSelect={() => { close?.(); onConfirm(item.confirm) }} /></NoClose>
                case 'step':
                  return <NoClose key={item.id}><MenuItem {...common} checked={item.checked} label={withEllipsis(item.label)} onSelect={() => onStep(item.step)} /></NoClose>
                case 'submenu':
                  return <NoClose key={item.id}><MenuItem {...common} label={withEllipsis(item.label)} onSelect={() => onSubmenu(item.id)} /></NoClose>
              }
            })}
          </MenuGroup>
        </div>
      ))}
    </>
  )
}

// `any`: a menu mixes pickers of different item types.
function PickerStep({ picker, onBack, onDone, onConfirm }: { picker: PickerSpec<any>; onBack: () => void; onDone: () => void; onConfirm: (c: ConfirmSpec) => void }) {
  const { title, placeholder, emptyText, renderLeading, onPick, ...cfg } = picker
  return (
    <div className="space-y-1 p-1" data-picker-step>
      {/* On a phone the sheet's own title row holds Back and the title (menus-one-order): one header, not two. */}
      <div className="flex items-center gap-1 in-data-[overlay=sheet]:hidden">
        <Tooltip label={t('Back')} shortcut="Esc">
          <Button variant="ghost" size="sm" className="touch-target px-1.5 py-1" aria-label={t('Back')} onClick={onBack}>
            <Icon name="arrow-left" />
          </Button>
        </Tooltip>
        <span className="text-meta font-semibold text-muted">{title}</span>
      </div>
      <ComboboxPanel {...cfg} label={title} placeholder={placeholder} emptyText={emptyText} renderLeading={renderLeading}
        // Creating from the query ("Create “Shopping”") is a pick too: it closes the menu.
        onCreate={cfg.onCreate && (async (query: string) => { await cfg.onCreate?.(query); onDone() })}
        onPick={async (item) => {
          const next = await onPick(item)
          // A multiple picker (bulk labels) stays open for more picks.
          if (!cfg.multiple || next) onDone()
          if (next) onConfirm(next)
        }} />
    </div>
  )
}

function StepFrame({ step, onBack, onDone }: { step: StepSpec; onBack: () => void; onDone: () => void }) {
  return (
    <div className="space-y-1 p-1" data-menu-step>
      <div className="flex items-center gap-1 in-data-[overlay=sheet]:hidden">
        <Tooltip label={t('Back')} shortcut="Esc">
          <Button variant="ghost" size="sm" className="touch-target px-1.5 py-1" aria-label={t('Back')} onClick={onBack}>
            <Icon name="arrow-left" />
          </Button>
        </Tooltip>
        <span className="text-meta font-semibold text-muted">{step.title}</span>
      </div>
      {step.render(onDone, onBack)}
    </div>
  )
}

/** The confirmation of a destructive or impactful action, with its consequence computed on open. */
/** A confirm item's dialog, its body computed when it opens (also used by the command palette). */
export function Confirmation({ spec, onClose }: { spec: ConfirmSpec; onClose: () => void }) {
  const given = spec.body
  const { data: body } = useLoaded<ReactNode>(async () => (typeof spec.body === 'function' ? spec.body() : null), [spec],
    { initial: typeof given === 'function' ? null : given, when: typeof given === 'function' })
  return (
    <ConfirmDialog title={spec.title} consequence={body ?? '…'} confirmLabel={spec.confirmLabel} tone={spec.tone ?? 'danger'}
      onConfirm={spec.onConfirm} onCancel={onClose} />
  )
}

/**
 * Renders a menu from groups. `picker` (with `open`) starts directly in that
 * picker step, as the project menu's `m` shortcut does.
 */
export function ActionMenu({ label, title, groups, header, trigger, triggerClassName, triggerProps, align = 'end', width = 'sm:w-64', open: openProp, onOpenChange, startPicker, anchor, pending = false, headless = false }: {
  label: string
  /** Content above the first group (the project colour swatches). */
  header?: ReactNode
  title?: string
  groups: ActionGroup[]
  trigger?: ReactNode
  triggerClassName?: string
  /** Extra attributes on the trigger button (the right-click menu's fixed position at the pointer). */
  triggerProps?: React.ComponentProps<typeof Menu>['triggerProps']
  align?: 'start' | 'end'
  width?: string
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Id of a picker or step item to open straight into (keyboard shortcut, a chip). */
  startPicker?: string | null
  /** Places the menu at this element instead of its trigger. */
  anchor?: RefObject<HTMLElement | null>
  /** No trigger: opened with `open`, placed at `anchor` (Menu's `headless`). */
  headless?: boolean
  /**
   * The groups still wait for data: an open menu is held back until they are final, so
   * it is placed once, complete, instead of growing and moving after its first paint (issue 840).
   */
  pending?: boolean
}) {
  const [ownOpen, setOwnOpen] = useState(false)
  const open = openProp ?? ownOpen
  // `any`: a menu mixes pickers of different item types.
  const [picker, setPicker] = useState<{ id: string; spec: PickerSpec<any> } | null>(null)
  const [confirm, setConfirm] = useState<ConfirmSpec | null>(null)
  const [step, setStep] = useState<StepSpec | null>(null)
  const [submenu, setSubmenu] = useState<string | null>(null)
  const setOpen = (v: boolean) => {
    if (openProp === undefined) setOwnOpen(v)
    onOpenChange?.(v)
  }
  // A shortcut can open the menu straight into one picker step.
  useEffect(() => {
    if (!open || !startPicker) return
    const item = groups.flatMap((g) => g.items).find((i) => (i.kind === 'picker' || i.kind === 'step') && i.id === startPicker && !i.disabled)
    if (item?.kind === 'picker') setPicker({ id: item.id, spec: item.picker })
    // A step too (quick-filters D1: the query chip opens Custom…).
    if (item?.kind === 'step') setStep(item.step)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the menu opens with a requested picker; groups is rebuilt every render
  }, [open, startPicker])
  // The open picker follows the menu's groups, so marks read after it opened (the bulk
  // labels' common set) and after each pick show; the spec it opened with is the fallback.
  const live = picker ? groups.flatMap((g) => g.items).find((i) => i.kind === 'picker' && i.id === picker.id) : undefined
  const current = live?.kind === 'picker' ? live.picker : picker?.spec ?? null
  const sub = submenu ? groups.flatMap((g) => g.items).find((i) => i.kind === 'submenu' && i.id === submenu) : undefined
  const subItems = sub?.kind === 'submenu' ? sub : null
  // Focus follows the swap: into the submenu's first choice, and back onto its item when it closes.
  const body = useRef<HTMLDivElement>(null)
  const leftSub = useRef<string | null>(null)
  useLayoutEffect(() => {
    const el = body.current
    if (!el) return
    const target = subItems
      ? el.querySelectorAll<HTMLElement>('[role^="menuitem"]:not(:disabled)')[1]
      : leftSub.current ? el.querySelector<HTMLElement>(`[data-action="${leftSub.current}"]`) : null
    leftSub.current = subItems?.id ?? null
    target?.focus({ preventScroll: true })
  }, [subItems?.id]) // eslint-disable-line react-hooks/exhaustive-deps -- only when a submenu opens or closes
  return (
    <>
      <Menu label={label} title={current?.title ?? step?.title ?? title} kind={current || step ? 'dialog' : 'menu'} align={align} width={step?.width ?? width} className="p-1"
        onBack={current ? () => setPicker(null) : step ? () => setStep(null) : undefined}
        trigger={trigger ?? <Icon name="ellipsis" />}
        triggerClassName={triggerClassName ?? 'ui-btn ui-btn--ghost ui-btn--sm touch-target px-1.5 py-0.5 text-faint'}
        triggerProps={triggerProps}
        open={open && !pending} anchor={anchor} headless={headless}
        onOpenChange={(v) => {
          // The first Escape (or outside tap) in a picker step or a submenu goes back to the items.
          if (!v && (current || step || subItems)) { setPicker(null); setStep(null); setSubmenu(null); return }
          setPicker(null)
          setStep(null)
          setSubmenu(null)
          setOpen(v)
        }}>
        {current
          ? <PickerStep picker={current} onBack={() => setPicker(null)} onDone={() => { setPicker(null); setOpen(false) }} onConfirm={setConfirm} />
          : step
            ? <StepFrame step={step} onBack={() => setStep(null)} onDone={() => { setStep(null); setOpen(false) }} />
            : subItems
              ? <div ref={body}><NoClose><MenuItem label={subItems.label} icon="arrow-left" data-submenu-back onSelect={() => setSubmenu(null)} /></NoClose><MenuSeparator />
                <Items groups={[{ items: subItems.items }]} onPicker={(id, spec) => setPicker({ id, spec })} onStep={setStep} onConfirm={setConfirm} onSubmenu={setSubmenu} /></div>
              : <div ref={body}>{header}{header && <MenuSeparator />}<Items groups={groups} onPicker={(id, spec) => setPicker({ id, spec })} onStep={setStep} onConfirm={setConfirm} onSubmenu={setSubmenu} /></div>}
      </Menu>
      {confirm && <Confirmation spec={confirm} onClose={() => setConfirm(null)} />}
    </>
  )
}

/**
 * A confirmation outside a menu (row shortcuts, banners): `ask(spec)` shows the
 * dialog; `element` must be rendered.
 */
export function useConfirm(): { element: ReactNode; ask: (spec: ConfirmSpec) => void } {
  const [spec, setSpec] = useState<ConfirmSpec | null>(null)
  return { element: spec ? <Confirmation spec={spec} onClose={() => setSpec(null)} /> : null, ask: setSpec }
}
