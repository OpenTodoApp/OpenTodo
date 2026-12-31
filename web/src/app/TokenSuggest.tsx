// Suggestions while typing `#project` or `@label` (OpenSpec change smart-title-tokens,
// natural-language-capture "Token suggestions", design D1): a listbox under the field
// for the token at the caret, filtered on any word of the name, with Create last when
// nothing has exactly that name. Arrows move, Enter or Tab picks, Esc closes and keeps
// the text. Create is highlighted only when the user moves to it (↓ to the end), so
// Enter never makes a project by accident (#2409). Picking inserts a token the parser resolves to exactly that item. The
// field keeps focus throughout (the combobox pattern); the hook hands the field its
// ARIA attributes and a key handler that runs before the field's own.
import { type KeyboardEvent, type RefObject, useEffect, useId, useMemo, useRef, useState } from 'react'
import { createProject } from '../lib/ops'
import { energySuggestions, hasExact, insertToken, labelSuggestions, labelToken, memberSuggestions, personSuggestions, PRIORITY_SUGGESTIONS, projectSuggestions, tokenAtCaret, type TokenAtCaret } from '../lib/nlp/suggest'
import { priorityName } from '../lib/priority'
import type { LabelRef, MemberRef, ProjectRef } from '../lib/nlp'
import type { PersonRef } from '../lib/nlp/attributes'
import { t } from '../lib/i18n'
import { energyName, ownEnergy } from '../lib/energy'
import { hueFor, Icon, useAnchored } from '../ui'
import { useTickedItems, type TickedItem } from '../lib/tickedItems'
import { splitQuantity, withTypedQuantity } from '../lib/reusable'
import type { NextChoice } from '../lib/method/rules'
import { useTickedSuggest } from './quickadd/TickedSuggest'
import { choiceHint } from './method/chooseNext'
import { composing } from '../lib/composeKey'

interface Item { key: string; label: string; secondary?: string; color?: string; level?: number; create?: boolean; run: () => Promise<string> | string }

/** The level's ring in the suggestion list, like the quick-add Priority row: the p1–p4 tokens. */
const PRIORITY_RING: Record<number, string> = { 1: 'border-p1', 2: 'border-p2', 3: 'border-p3', 4: 'border-p4' }

export interface TokenSuggestOptions {
  input: RefObject<HTMLInputElement | HTMLTextAreaElement | null>
  value: string
  /** Writes a new value (the field's own change handler). */
  setValue: (next: string) => void
  projects: readonly ProjectRef[]
  labels: readonly LabelRef[]
  /** The members of the line's target project, suggested after `&` (quick-add-assignee D5); none in a personal project. */
  people?: readonly MemberRef[]
  /** The user's people (people-in-quick-add D3), suggested after `&` below the members; none while People is off. */
  persons?: readonly PersonRef[]
  /** Off with the per-device parsing switch, and for viewers. */
  enabled: boolean
  /** The account offers energy (task-energy D3): `~` suggests the levels. */
  energy?: boolean
  /** A reusable list: its ticked items are suggested by name while no token is (reusable-suggest, #1839). */
  reuseProjectId?: string | null
  /** The typed name without its tokens, matched against the ticked items. */
  tickedQuery?: string
  /** Adds a ticked item by its exact name, which reopens it. */
  onTicked?: (title: string) => void
  /** A project's open tasks to choose as its next action, suggested in place of ticked items (choose-next-action). */
  choices?: { items: readonly NextChoice[]; onPick: (choice: NextChoice) => void }
  /** Whether `#` offers projects; off where the project is fixed (an add-subtask line, subtask-line-tokens D2). */
  projectTokens?: boolean
}

const NO_PEOPLE: readonly MemberRef[] = []
const NO_PERSONS: readonly PersonRef[] = []

export function useTokenSuggest({ input, value, setValue, projects, labels, people = NO_PEOPLE, persons = NO_PERSONS, enabled, energy = false, reuseProjectId, tickedQuery, onTicked, choices, projectTokens = true }: TokenSuggestOptions) {
  const listId = useId()
  const [caret, setCaret] = useState<number | null>(null)
  // The highlighted entry of one list (kind, token start and query): a new query starts again.
  const [cursor, setCursor] = useState({ list: '', i: 0 })
  // The token start the user closed with Esc: the list stays shut until the caret leaves it.
  const [closedAt, setClosedAt] = useState<number | null>(null)
  // Opened from a field button: the list sits under that button, not at the field's start,
  // until it closes; a token typed by hand keeps the list under the field.
  const anchor = useRef<HTMLElement | null>(null)
  const listRef = useRef<HTMLUListElement>(null)
  // The caret the button left after its token: the list stays next to the button for that token only.
  const [anchoredEnd, setAnchoredEnd] = useState<number | null>(null)
  const found: TokenAtCaret | null = enabled && caret !== null ? tokenAtCaret(value, caret, { energy, members: people.length > 0 || persons.length > 0 }) : null
  const at = found && (projectTokens || found.kind !== 'project') ? found : null
  const open = !!at && closedAt !== at.start
  // Only while the field has focus (caret), and no query at all until two characters are typed.
  const typed = (tickedQuery ?? value).trim().length >= 2
  const tickedItems = useTickedItems(typed && !choices ? reuseProjectId : null)
  const ticked = useTickedSuggest<TickedItem | NextChoice>(choices
    ? { kind: 'next', items: choices.items, query: tickedQuery ?? value, enabled: !open && caret !== null, onPick: (item) => choices.onPick(item as NextChoice), hintOf: (item) => choiceHint(item as NextChoice) }
    // Matched on the typed name; a typed quantity is kept on the picked item (reusable-quantities D3).
    : { items: tickedItems, query: splitQuantity(tickedQuery ?? value).name, enabled: !open && !!onTicked && caret !== null, onPick: (item) => onTicked?.(withTypedQuantity(item.title, tickedQuery ?? value)) })

  const items = useMemo<Item[]>(() => {
    if (!at) return []
    const q = at.query
    // `~` offers the levels and never a Create entry (task-energy D4).
    if (at.kind === 'energy') return energySuggestions(q, ownEnergy()).map((s) => ({ key: s.level, label: energyName(s.level), run: () => s.token }))
    // `p` lists the levels as "p1 · Must" (priority-names D4); never a Create entry.
    if (at.kind === 'priority') return PRIORITY_SUGGESTIONS.map((s) => ({ key: s.token, label: `${s.token} · ${priorityName(s.level)}`, level: s.level, run: () => s.token }))
    // `&` lists the target project's members, then the user's people; never a Create entry (quick-add-assignee D5, people-in-quick-add D3).
    if (at.kind === 'member') return [
      ...memberSuggestions(q, people).map((s): Item => ({ key: s.member.id, label: s.member.name || s.member.email || s.member.id, secondary: s.member.name ? s.member.email : undefined, run: () => s.token })),
      ...personSuggestions(q, persons, people).map((s): Item => ({ key: `person:${s.person.id}`, label: s.person.name, secondary: t('People'), run: () => s.token })),
    ].slice(0, 8)
    const list: Item[] = at.kind === 'project'
      ? projectSuggestions(q, projects).map((s) => ({ key: s.project.id, label: s.project.name, secondary: s.path.join(' › ') || undefined, run: () => s.token }))
      : labelSuggestions(q, labels).map((s) => ({ key: s.label.id, label: s.label.name, color: s.label.color, run: () => s.token }))
    if (q.trim() && !hasExact(at.kind, q, projects, labels)) {
      const name = q.trim()
      list.push(at.kind === 'project'
        // A project is made now, top-level and personal, through the op log (works offline).
        ? { key: 'create', label: t('Create project “{name}”', { name }), create: true, run: async () => { await createProject({ name }); return `#${name.replace(/\s+/g, '')}` } }
        // A label is made when the task is saved (toTaskInput), as for any @name.
        : { key: 'create', label: t('Create label “{name}”', { name }), create: true, run: () => labelToken({ id: '', name }) })
    }
    return list
  }, [at, projects, labels, people, persons])

  // Create is never highlighted on its own: not first in a list of only Create, not after
  // ↑ from the first entry, not left there when the list narrows (#2409). -1 is none.
  const listKey = at ? `${at.kind}:${at.start}:${at.query}` : ''
  const last = items.length - 1
  const first = items[0]?.create ? -1 : 0
  const lastPick = items[last]?.create ? last - 1 : last
  const active = cursor.list === listKey ? Math.min(cursor.i, last) : first

  const track = () => {
    const el = input.current
    setCaret(el ? el.selectionStart : null)
  }
  // A next-action field focused as it mounts (the walk's dialog) offers its choices before any event.
  // Only there: any other field would open a token's list on a prefilled line (the palette, the sheet).
  useEffect(() => { if (choices && input.current && input.current === document.activeElement) track() }, []) // eslint-disable-line react-hooks/exhaustive-deps -- on mount only

  const pick = async (item: Item) => {
    if (!at) return
    const token = await item.run()
    const next = insertToken(value, at, token)
    setValue(next.value)
    setCursor({ list: '', i: 0 })
    requestAnimationFrame(() => {
      const el = input.current
      if (!el) return
      el.focus()
      el.setSelectionRange(next.caret, next.caret)
      setCaret(next.caret)
    })
  }

  /** Runs before the field's own key handling; true when the key was the list's. */
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>): boolean => {
    if (composing(e)) return false
    if (!open || !items.length) return ticked.onKeyDown(e)
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const i = e.key === 'ArrowDown' ? (active >= last ? first : active + 1) : (active <= 0 ? lastPick : active - 1)
      setCursor({ list: listKey, i })
      return true
    }
    // Nothing highlighted (only Create on offer): Enter and Tab are the field's, and the token stays in the title.
    if ((e.key === 'Enter' || e.key === 'Tab') && active >= 0) {
      e.preventDefault()
      void pick(items[active])
      return true
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      setClosedAt(at!.start)
      return true
    }
    return false
  }

  /**
   * Opens the list for the token at `end` (an unmatched chip asks for it). `from`, a field
   * button, places the list next to it until the list closes (floating-surfaces D4).
   */
  const openAt = (end: number, from?: HTMLElement) => {
    setClosedAt(null)
    // A button with no box (hidden below 640 px) has nowhere to anchor: the list stays under the field.
    const shown = from && from.getClientRects().length > 0 ? from : null
    anchor.current = shown
    setAnchoredEnd(shown ? end : null)
    requestAnimationFrame(() => {
      const el = input.current
      if (!el) return
      el.focus()
      el.setSelectionRange(end, end)
      setCaret(end)
    })
  }

  const shown = open && items.length > 0
  // In the add bar at the bottom the list opens above the bar, where every bar choice shows (bottom-bar D2).
  const inBar = shown && !!input.current?.closest('[data-bottom-bar]')
  const placed = shown && anchoredEnd !== null && tokenAtCaret(value, anchoredEnd, { energy, members: people.length > 0 || persons.length > 0 })?.start === at!.start
  const pos = useAnchored(placed ? at!.kind : null, anchor, listRef, { placement: 'bottom-end', gap: 4, padding: 8, logical: true, follow: true })
  const activeId = shown && active >= 0 ? `${listId}-${active}` : undefined
  const fieldProps = {
    role: 'combobox' as const,
    'aria-autocomplete': 'list' as const,
    'aria-expanded': shown,
    'aria-controls': shown ? listId : undefined,
    'aria-activedescendant': activeId,
    'data-claims-escape': shown ? '' : undefined, // Esc closes the list, not the sheet around it
    // The caret moves with typing (input), keys, clicks and selection.
    onInput: track,
    onSelect: track,
    onKeyUp: track,
    onClick: track,
    onFocus: track,
    onBlur: () => { setCaret(null); setAnchoredEnd(null) },
    ...ticked.aria,
  }

  const list = shown ? (
    <ul ref={listRef} id={listId} role="listbox" aria-label={at!.kind === 'project' ? t('Projects') : at!.kind === 'energy' ? t('Energy') : at!.kind === 'priority' ? t('Priority') : at!.kind === 'member' ? t('Members') : t('Labels')} data-token-suggestions={at!.kind}
      data-anchored={placed ? '' : undefined}
      className={`surface-overlay max-h-64 overflow-y-auto overscroll-contain p-1 ${placed ? `fixed z-overlay w-60 max-w-[calc(100vw-1rem)] ${pos ? 'overlay-fade-in' : ''}` : (inBar ? 'absolute inset-s-0 bottom-full z-panel mb-2 w-72 max-w-full' : 'absolute inset-s-0 inset-e-0 top-full z-panel mt-1 sm:inset-e-auto sm:w-72')}`}
      style={placed ? { /* physical: useAnchored returns viewport coordinates */ top: pos?.top ?? 0, left: pos?.left ?? 0, opacity: pos ? 1 : 0 } : undefined}>
      {items.map((item, i) => (
        <li key={item.key} id={`${listId}-${i}`} role="option" aria-selected={i === active}
          className={`pop-option ${i === active ? 'bg-selected' : ''}`}
          // Keep focus in the field: the pick happens on mouse down.
          onMouseDown={(e) => { e.preventDefault(); void pick(item) }} onMouseEnter={() => setCursor({ list: listKey, i })} data-suggestion={item.create ? 'create' : item.key}>
          {item.create
            ? <Icon name="plus" size="xs" className="text-faint" />
            : at!.kind === 'project'
              ? <Icon name="folder" size="xs" className="text-faint" />
              : at!.kind === 'energy'
              ? <Icon name="zap" size="xs" className="text-faint" />
              : at!.kind === 'member'
              ? <Icon name="user-round" size="xs" className="text-faint" />
              : at!.kind === 'priority'
              ? <span aria-hidden="true" className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full border-[1.5px] ${PRIORITY_RING[item.level ?? 4]}`} />
              : <span aria-hidden="true" data-hue={item.color ? hueFor(item.color) : undefined} className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${item.color ? 'bg-hue-solid' : 'bg-faint'}`} />}
          <span className="min-w-0 flex-1 truncate">{item.label}</span>
          {item.secondary && <span className="min-w-0 max-w-[50%] truncate text-meta text-faint">{item.secondary}</span>}
        </li>
      ))}
    </ul>
  ) : null

  return { fieldProps, onKeyDown, list: list ?? ticked.list, live: ticked.live, openAt, open: shown }
}
