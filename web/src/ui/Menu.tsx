// Menu items (OpenSpec change ui-primitives, design D5): rendered inside the
// overlay Menu with kind="menu", which provides the menu role, closing and the
// roving keyboard model below.
import { createContext, useContext, useId, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { Icon, type IconName } from './Icon'
import { Kbd } from './Kbd'
import { composing } from '../lib/composeKey'
import { isTypingTarget } from '../lib/shortcuts'
import { useMenuShortcuts } from './menuShortcuts'

/** Set by the overlay Menu (kind="menu"): closes it and returns focus to the trigger. */
export const MenuCloseContext = createContext<(() => void) | null>(null)

/**
 * Items a menu's surroundings add at its end (phone-header-room: Help in the phone bar's
 * menu). The overlay Menu (kind="menu") draws `render(trigger)` after its own items and
 * calls `claim` while it is mounted, so the surroundings know the items have a place.
 */
export interface MenuTail { render: (trigger: HTMLElement | null) => ReactNode; claim: () => () => void }
export const MenuTailContext = createContext<MenuTail | null>(null)

export interface MenuItemProps {
  label: string
  onSelect: () => void
  icon?: IconName
  /** Keyboard shortcut, e.g. "r" or "Shift+D"; activates the item in the menu and is shown and announced. */
  shortcut?: string
  /** Secondary text, e.g. why the item is unavailable. */
  description?: string
  danger?: boolean
  disabled?: boolean
  /** Checkable item (pin, start view): announced as checked or not. */
  checked?: boolean
  /** With `checked`: one choice of a group (a sort order), announced as a radio item. */
  radio?: boolean
  /** The menu stays open after the item is chosen (a choice of several kinds). */
  keepOpen?: boolean
  /** A small visual marker after the label (a status dot, an unread count, sidebar-v2 D7); its meaning belongs in `description`. */
  marker?: ReactNode
  /** Test and script hooks (`data-help-button`). */
  [hook: `data-${string}`]: string | boolean | undefined
}

export function MenuItem({ label, onSelect, icon, shortcut, description, danger, disabled, checked, radio, marker, keepOpen, ...hooks }: MenuItemProps) {
  const close = useContext(MenuCloseContext)
  const id = useId()
  const describedBy = [shortcut && `${id}-k`, description && `${id}-d`].filter(Boolean).join(' ') || undefined
  // The name comes from the visible label (WCAG 2.5.3 Label in Name); the description and
  // the shortcut hint are hidden from the name and announced as the item's description.
  return (
    <button
      {...hooks}
      type="button"
      role={checked === undefined ? 'menuitem' : radio ? 'menuitemradio' : 'menuitemcheckbox'}
      aria-checked={checked}
      aria-describedby={describedBy}
      aria-keyshortcuts={shortcut}
      disabled={disabled}
      data-menu-label={label}
      onClick={() => { onSelect(); if (!keepOpen) close?.() }}
      className={`flex w-full items-start gap-2 rounded-control px-2 py-1.5 text-start text-body outline-none transition duration-(--duration-ui) pointer-coarse:py-2
        hover:bg-hover focus-visible:bg-selected focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-focus
        disabled:cursor-not-allowed disabled:text-faint disabled:hover:bg-transparent
        ${danger ? 'press-danger-soft text-danger hover:bg-danger-soft focus-visible:bg-danger-soft dark:hover:bg-danger-soft dark:focus-visible:bg-danger-soft' : 'press-selected text-default'}`}
    >
      <span className="flex h-[1lh] w-4 shrink-0 items-center justify-center">
        {checked ? <Icon name="check" /> : icon ? <Icon name={icon} /> : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block">{label}</span>
        {description && <span id={`${id}-d`} aria-hidden className="block text-meta text-muted">{description}</span>}
      </span>
      {marker && <span aria-hidden className="flex h-[1lh] shrink-0 items-center" data-menu-marker>{marker}</span>}
      {shortcut && <Kbd id={`${id}-k`} aria-hidden className="-my-px shrink-0" k={shortcut} only />}
    </button>
  )
}

export function MenuGroup({ label, children }: { label?: string; children: ReactNode }) {
  const id = useId()
  return (
    <div role="group" aria-labelledby={label ? id : undefined}>
      {label && <div id={id} className="px-2 pb-1 pt-2 text-hint font-semibold uppercase tracking-wide text-faint">{label}</div>}
      {children}
    </div>
  )
}

export function MenuSeparator() {
  return <div role="separator" className="my-1 h-px bg-(--ot-border)" />
}

/** The next item index for a key, skipping nothing (callers pass enabled items only). */
export function nextIndex(key: string, current: number, count: number): number | null {
  if (count === 0) return null
  if (key === 'ArrowDown') return current < 0 ? 0 : (current + 1) % count
  if (key === 'ArrowUp') return current < 0 ? count - 1 : (current - 1 + count) % count
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  return null
}

/**
 * Keyboard model for menus: advertised shortcuts, ↑/↓ wrap, Home/End, type-ahead (500 ms buffer),
 * disabled items skipped. Returns the keyboard and focus handlers for the menu overlay.
 */
export function useRovingMenu() {
  const buffer = useRef({ text: '', at: 0 })
  const shortcuts = useMenuShortcuts()
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.defaultPrevented || composing(e) || isTypingTarget(e.target)) { shortcuts.clear(); return }
    const items = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]:not(:disabled)')]
    const commandModifier = e.ctrlKey || e.altKey || e.metaKey
    const modified = commandModifier || e.shiftKey
    const current = items.indexOf(document.activeElement as HTMLButtonElement)
    const step = modified ? null : nextIndex(e.key, current, items.length)
    if (step !== null) {
      shortcuts.clear()
      e.preventDefault()
      items[step].focus()
      return
    }
    if (e.key === 'Tab' || e.key === 'Escape' || (!modified && (e.key === 'Enter' || e.key === ' '))) {
      shortcuts.clear()
      return
    }
    if (shortcuts.handle(e, items)) { buffer.current = { text: '', at: 0 }; return }
    if (e.key.length === 1 && /\S/.test(e.key) && !commandModifier) {
      const now = Date.now()
      buffer.current = { text: now - buffer.current.at > 500 ? e.key.toLowerCase() : buffer.current.text + e.key.toLowerCase(), at: now }
      const q = buffer.current.text
      const order = [...items.slice(current + 1), ...items.slice(0, current + 1)]
      const hit = order.find((el) => (el.dataset.menuLabel ?? '').toLowerCase().startsWith(q))
        ?? (q.length > 1 ? undefined : order.find((el) => (el.dataset.menuLabel ?? '').toLowerCase().startsWith(q[0])))
      if (hit) {
        e.preventDefault()
        hit.focus()
      }
    }
  }
  return { onKeyDown, onBlur: shortcuts.clear }
}
