import { type ButtonHTMLAttributes, type ReactNode, type RefObject, isValidElement, useContext, useLayoutEffect, useRef, useState } from 'react'
import { Icon } from '../Icon'
import { MenuCloseContext, MenuSeparator, MenuTailContext, useRovingMenu } from '../MenuItem'
import { Tooltip } from '../Tooltip'
import { Popover } from './Popover'

/**
 * A button that opens a Popover (replaces the `<details>` menus): `aria-haspopup`,
 * `aria-expanded`, and focus back on the button when the menu closes. `children`
 * may be a function receiving `close`. Controlled when `open` is given.
 *
 * kind="menu" (OpenSpec change ui-primitives D5) is for action menus built from
 * MenuItem: menu roles, focus on the first item, arrow keys, Home/End and
 * type-ahead, and an item closes the menu. kind="dialog" is for panels with form
 * controls (label colours, the project "Move to" select). The kind has no default
 * (design-system-consolidation D8): a forgotten one used to drop menu semantics.
 */
export function Menu({ label, title, trigger, triggerClassName = '', triggerProps, tip, tipSide, tipShortcut, align = 'end', width, className = 'p-1', open: openProp, onOpenChange, kind, namedByContent = false, anchor, anchored = false, headless = false, onBack, children }: {
  /** Accessible name of the trigger. */
  label: string
  /** The trigger shows its whole name as text (with a badge, say): it is named by that text, not by `label`. */
  namedByContent?: boolean
  /** Title of the panel (sheet title on phones); defaults to `label`. */
  title?: string
  trigger: ReactNode
  triggerClassName?: string
  /** Extra attributes for the trigger (`aria-current`, test hooks). */
  triggerProps?: ButtonHTMLAttributes<HTMLButtonElement> & Record<`data-${string}`, string | boolean | undefined>
  /** A tooltip on the trigger (a truncated name, the icon rail); an icon-only trigger shows `label` without it. */
  tip?: string
  tipSide?: 'top' | 'bottom' | 'right'
  /** The keys shown in the trigger's tooltip (rows-v2 D7: "Priority · 1 / 2 / 3 / 4"). */
  tipShortcut?: string
  align?: 'start' | 'end'
  width?: string
  className?: string
  open?: boolean
  onOpenChange?: (open: boolean) => void
  kind: 'menu' | 'dialog'
  /** Places the panel at this element instead of the trigger (a row's More button for a menu whose trigger is hidden). */
  anchor?: RefObject<HTMLElement | null>
  /** Stay next to the trigger on a phone, instead of becoming a sheet. */
  anchored?: boolean
  /** A step is open in the panel: on a phone the sheet's title row starts with Back (Popover `onBack`). */
  onBack?: () => void
  /** No trigger of its own: opened with `open`, placed at `anchor`, focus back there (a phone bar's overflow item). */
  headless?: boolean
  children: ReactNode | ((close: () => void) => ReactNode)
}) {
  const [own, setOwn] = useState(false)
  const open = openProp ?? own
  const set = (v: boolean) => { if (openProp === undefined) setOwn(v); onOpenChange?.(v) }
  const ref = useRef<HTMLButtonElement>(null)
  const close = () => set(false)
  const roving = useRovingMenu()
  // Items the surroundings add at the end (the phone bar's Help): this menu holds them from
  // the first time it is a menu, also while a picker step shows in its place.
  const tail = useContext(MenuTailContext)
  const [holdsTail, setHoldsTail] = useState(kind === 'menu')
  if (kind === 'menu' && !holdsTail) setHoldsTail(true)
  useLayoutEffect(() => (tail && holdsTail && !headless ? tail.claim() : undefined), [tail, holdsTail, headless])
  const content = typeof children === 'function' ? children(close) : children
  const button = (
    <button ref={ref} type="button" {...triggerProps} className={triggerClassName} aria-label={namedByContent ? undefined : label} aria-haspopup={kind} aria-expanded={open}
      onClick={() => set(!open)}>{trigger}</button>
  )
  // An icon-only trigger is named by its tooltip, like IconButton (issue 528).
  const tipText = tip ?? (isValidElement(trigger) && trigger.type === Icon ? label : undefined)
  return (
    <>
      {headless ? null : tipText ? <Tooltip label={tipText} side={tipSide} shortcut={tipShortcut}>{button}</Tooltip> : button}
      {/* Headless, it opens only at an anchor: there is no trigger to place it at or give focus back to. */}
      <Popover open={open && (!headless || !!anchor?.current)} onClose={close} anchor={anchor?.current ? anchor : ref} label={title ?? label} align={align} width={width} className={className} role={kind} anchored={anchored} onBack={onBack}>
        {kind === 'menu'
          ? <MenuCloseContext.Provider value={close}><div role="none" onKeyDown={roving}><MenuTailContext.Provider value={null}>{content}</MenuTailContext.Provider>{tail && !headless && <><MenuSeparator />{tail.render(ref.current)}</>}</div></MenuCloseContext.Provider>
          : <MenuTailContext.Provider value={null}>{content}</MenuTailContext.Provider>}
      </Popover>
    </>
  )
}
