import { type FormEvent, forwardRef, useCallback, type KeyboardEvent, type RefObject, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { useMe } from '../lib/sharing'
import { keysOf } from '../lib/shortcuts'
import { useShortcutHints } from '../lib/shortcutHints'
import { Icon, Kbd } from '../ui'
import { parseClock } from '../lib/dates'
import { useDateTimeFormat } from './DateTimePrefsProvider'
import { dayPartsOn } from '../lib/dayParts'
import { timeSectorsOn } from '../lib/sectorNames'
import { energyLevelsOn, ownEnergy } from '../lib/energy'
import { useMembershipMap, useUserPrefsRow } from '../lib/localData'
import { useAllLiveSections } from '../lib/liveData'
import { createLabel, LabelExistsError } from '../lib/labels'
import {
  chipAtCaret, type Chip, dismissChip, type LabelRef, loadQuickAddSettings, type MemberRef, onQuickAddSettingsChange, parse,
  type ParseContext, type ProjectRef, type QuickAddInput, type QuickAddSettings, rebaseDismissed, resolveDayMonthOrder, resolveLanguages, type Span, toTaskInput,
} from '../lib/nlp'
import { useDictation } from './useDictation'
import { useTokenSuggest } from './TokenSuggest'
import { useBarSuggestions } from './quickadd/BarSuggestions'
import { usePersonRefs } from './people/TaskPeople'
import { ParseChips, type ParseChipsProps } from './ParseChips'
import { QuickAddTint } from './QuickAddTint'
import { composing, composingEnter } from '../lib/composeKey'
import { t, preferredLanguages } from '../lib/i18n'
import { chipRange, fieldOf, type FieldKind, fieldRows, type FieldRow, type QuickAddProject } from './quickadd/fields'
import { useStartedToken } from './quickadd/startedToken'
import { countExampleUse, LineExample } from './quickadd/exampleUses'
import { FieldRows, QuickAddFooter } from './quickadd/FieldRows'
import { SheetBar } from './quickadd/SheetBar'
import { LineDatePicker, LineDatePopover, useLineDate } from './quickadd/LineDatePicker'
import { LineTools } from './quickadd/LineTools'
import { LineReminderPicker, useLineReminder } from './quickadd/LineReminder'
import { usePasteOffer } from './quickadd/PasteOffer'
import { addOpenKey, NotesLine, useNotesField } from './quickadd/NotesLine'
import { touchOnly } from '../lib/keyboardLikely'
import { VoiceButton, VoiceNotice } from './quickadd/VoiceParts'
import type { NextChoice } from '../lib/method/rules'
import type { Due } from '../lib/types'
import { usePastedFiles } from './quickadd/PendingFiles'
import { useInitialQuickAddDraft, useSyncQuickAddDraft } from './quickadd/draft'

export type { QuickAddInput }

/** Whether the field's caret is outside `span` (an unmatched token is explained only then). */
function caretOutside(el: HTMLTextAreaElement | null, span: Span): boolean {
  const c = el?.selectionStart ?? -1
  return c < span.start || c > span.end
}

/** Puts the field's caret at `at` (or selects `at`–`end`) once it shows the current text. */
function caretIn(field: RefObject<HTMLTextAreaElement | null>, at: number, end = at) {
  requestAnimationFrame(() => {
    const el = field.current
    if (!el) return
    el.focus()
    el.setSelectionRange(at, end)
  })
}

/** The picker's helper; a label created meanwhile (another tab, a sync) is reused. */
export async function createLabelByName(name: string): Promise<string> {
  try {
    return await createLabel({ name })
  } catch (err) {
    if (err instanceof LabelExistsError) return err.existing.id
    throw err
  }
}

/**
 * Pasted lines as quick-add inputs (paste-to-tasks D3): each line parsed on its own
 * with the field's options and no dismissed chips; a line whose parse leaves no title
 * (only "tomorrow") keeps its text as the title. `context` is null when parsing is off.
 */
export async function pastedInputs(lines: readonly string[], context: Omit<ParseContext, 'dismissed'> | null, labels: readonly LabelRef[] = []): Promise<QuickAddInput[]> {
  const out: QuickAddInput[] = []
  for (const line of lines) {
    const parsed = context ? parse(line, { ...context, dismissed: [] }) : null
    out.push(parsed && parsed.title ? await toTaskInput(parsed, { labels, createLabel: createLabelByName }) : { title: line })
  }
  return out
}

/**
 * The line as parsed. Logging a win (today-closed-list D6), recurrence and reminder
 * phrases are refused: re-read as dismissed, so their words stay in the title.
 */
function parseLine(value: string, ctx: Omit<ParseContext, 'dismissed'> | null, dismissed: Span[], logDone: boolean) {
  if (!ctx || !value.trim()) return { parsed: null, refused: false }
  const first = parse(value, { ...ctx, dismissed })
  const refuse = logDone ? first.chips.filter((c) => c.kind === 'recurrence' || c.kind === 'reminder') : []
  if (!refuse.length) return { parsed: first, refused: false }
  return { parsed: parse(value, { ...ctx, dismissed: refuse.reduce(dismissChip, dismissed) }), refused: true }
}

/** Quick add in a list: the understood chips; the field shows the title (list-line-no-title-echo). */
function LinePreview({ emptyTitle, ...chips }: ParseChipsProps & { emptyTitle: boolean }) {
  return (
    <div id="quick-add-preview" role="status" aria-live="polite" className="empty:hidden">
      {(chips.chips.length > 0 || (chips.misses?.length ?? 0) > 0) && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 ps-9 text-meta">
          <ParseChips {...chips} />
          {emptyTitle && <em className="text-muted">{t('Type a title')}</em>}
        </div>
      )}
    </div>
  )
}

/** The note under a win whose line asked to repeat or remind. */
function WinRefused() {
  return (
    <p className="flex items-center gap-1.5 px-4 pb-2 text-meta text-muted" data-win-refused>
      <Icon name="repeat" size="xs" className="shrink-0" />{t('A win does not repeat or remind; the words stay in the title.')}
    </p>
  )
}

/**
 * The people an `&name` may name (quick-add-assignee D2): the members of the shared
 * projects the field offers, and no others, so a name from another workspace never matches.
 */
export function useAssignable(projects: readonly ProjectRef[]): MemberRef[] {
  const memberships = useMembershipMap()
  return useMemo(() => projects.flatMap((p) => memberships.get(p.id)?.members.map((m) => ({ projectId: p.id, id: m.userId, name: m.name, email: m.email })) ?? []), [projects, memberships])
}

const NO_LABELS: readonly LabelRef[] = []

/** The parse options of a line typed now (a time alone on `day` when given), or null while parsing is off. */
export function useParseContext(settings: QuickAddSettings, projects: readonly ProjectRef[], projectId: string | null, members: readonly MemberRef[], day?: string, labels: readonly LabelRef[] = NO_LABELS): () => Omit<ParseContext, 'dismissed'> | null {
  // The user's date format fills the automatic numeric order, and their first day of
  // the week decides "next week" (date-time-preferences D5, D6).
  const { prefs: dtPrefs, resolved } = useDateTimeFormat()
  // Part phrases only while the account uses day parts (day-parts D5).
  const prefs = useUserPrefsRow()
  const dayParts = dayPartsOn(prefs)
  // The `~deep` tokens only while the account offers energy (task-energy D3).
  const energy = energyLevelsOn(prefs)
  const energyOwn = ownEnergy()
  // Sector phrases only while the account uses time sectors (time-sectors D8).
  const sectors = timeSectorsOn(prefs)
  // Links need an author for their attachment: before the first sign-in they stay text (quick-add-links D2).
  const signedIn = !!useMe()
  // An `&name` no member answers to may name someone in People (people-in-quick-add D1).
  const persons = usePersonRefs()
  // `#Project/Section` adds to that section (#3784).
  const sections = useAllLiveSections()
  return useCallback(() => {
    if (!settings.enabled) return null
    const langs = preferredLanguages()
    return {
      ...parseClock(),
      languages: resolveLanguages(settings, langs),
      dayMonthOrder: resolveDayMonthOrder(settings, langs, dtPrefs),
      weekStart: resolved.weekStart,
      projects,
      sections,
      // A spoken "label urgent" names one of these (quick-add-spoken-tokens).
      labels,
      dayParts,
      energy, energyOwn,
      sectors,
      // A link typed or pasted becomes a link attachment (quick-add-links).
      links: signedIn,
      // `&name` assigns a member of the line's project, else of the field's (quick-add-assignee).
      projectId,
      members,
      persons,
      // The calendar's Add a task on <day>: a time alone falls on that day (#3116).
      ...(day ? { day } : {}),
      // "Keep dates in the title" (#3432): the due date's words stay in the title.
      ...(settings.keepDates ? { keepDates: true } : {}),
    }
  }, [settings, projects, labels, dtPrefs, resolved, dayParts, energy, energyOwn, sectors, signedIn, projectId, members, persons, day, sections])
}

/**
 * One-line capture. With natural-language parsing on (per-device setting), the
 * line is parsed on every keystroke and each recognised attribute is shown as a
 * dismissible chip; `onAdd` receives the title plus only the attributes the line
 * set, so the view's defaults fill the rest. A long line wraps in the field and
 * scrolls past five lines; Shift+Enter (or the sheet's Notes tool) opens a notes
 * field under it, saved as the task's notes (quick-add-notes D1, D2).
 *
 * Three presentations of the same field and parse (palette-quick-add D1): `line`
 * (chips under the field), `palette` (the command bar's field rows and footer) and
 * `sheet` (the phone's neutral chips and tool row).
 */
export const QuickAdd = forwardRef<HTMLTextAreaElement, {
  placeholder: string
  projects?: readonly QuickAddProject[]
  /** Every label (deleted ones are ignored) for resolving and colouring `@name` chips. */
  labels?: readonly LabelRef[]
  onAdd: (input: QuickAddInput) => Promise<void> | void
  /** A reusable list: quick add suggests its ticked items by name (reusable-suggest, #1839). */
  reuseProjectId?: string | null
  /** The project a line without a #project lands in: an `&name` names one of its members (quick-add-assignee D2). */
  projectId?: string | null
  /** Prefilled line (the capture screen proposes the shared page's title); parsed like typed text. */
  initialValue?: string
  /** Parts of the initial line kept as words (a native sheet's dismissed chips, native-quick-add D3). */
  initialDismissed?: readonly Span[]
  /** Form id, so a button elsewhere can submit it with `form=`. */
  formId?: string
  /** Hide the `q` shortcut hint (it does not apply outside the task views). */
  hideHint?: boolean
  autoFocus?: boolean
  /** Accessible name of the input; "Add a task" by default. */
  label?: string
  /** Shift+V outside text fields dictates into this quick add (the view's main one only). */
  voiceShortcut?: boolean
  /** A list's own add row from 768 px: suggestions under it, from the open tasks (add-row-as-before D2). */
  suggestions?: boolean
  layout?: 'line' | 'palette' | 'sheet'
  /** Shift+Enter in the palette: add, then open the new task. */
  onAddAndOpen?: (input: QuickAddInput) => Promise<void> | void
  /** The palette footer's Escape: its label (Close or Back) and action. */
  escape?: { label: string; run: () => void }
  /**
   * A pasted list confirmed as one task per line (paste-to-tasks D3): every input at
   * once, so the screen writes them as one batch. Without it, `onAdd` runs per line.
   */
  onAddMany?: (inputs: QuickAddInput[]) => Promise<void> | void
  /** Log a win (today-closed-list D6): recurrence and reminder phrases are refused with a note. */
  logDone?: boolean
  /** Whether Shift+Enter opens the notes field (quick-add-notes D2); off where the screen has its own notes, and in the palette, whose Shift+Enter adds and opens. */
  notes?: boolean
  /** A project's open tasks, offered while typing to choose one as its next action instead of adding (choose-next-action). */
  choices?: { items: readonly NextChoice[]; onPick: (choice: NextChoice) => void }
  /** Whether pasted files wait under the field and are attached to the new task (quick-add-files); off where the screen lists files itself. */
  pasteFiles?: boolean
  /** Device storage key for persisting the draft across unmounts and reloads. */
  draftKey?: string
  /** The day a time alone falls on (the calendar's Add a task on <day>, #3116). */
  day?: string
  /** The sheet: the list's day for a task (Today's today, Upcoming's tomorrow), shown as a set date chip until the line names a date or a start; its × calls `drop`. */
  impliedDue?: { due: Due; drop: () => void } | null
}>(function QuickAdd({ placeholder, projects = [], labels = [], onAdd, reuseProjectId, projectId = null, initialValue, initialDismissed, formId, hideHint, autoFocus, label, voiceShortcut, suggestions = false, layout = 'line', onAddAndOpen, escape, onAddMany, logDone, notes: notesOn = true, choices, pasteFiles = true, draftKey, day, impliedDue }, ref) {
  // The `q` badge is printed only while "Show shortcut hints" is on (keyboard-shortcuts).
  const hints = useShortcutHints()
  const initialDraft = useInitialQuickAddDraft(draftKey, initialValue)
  const [value, setValue] = useState(initialValue ?? initialDraft?.value ?? '')
  const valueRef = useRef(value)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const tints = useRef<HTMLDivElement>(null)
  // The tint layer follows the field's vertical scroll after every change of text or caret.
  // The tints mirror the text, so their scroll follows the field when the text changes (the field's
  // onScroll does the rest). On every render it read the field's scroll, a layout of the whole page,
  // after each write in a 2,000-row list (list-rendering-at-scale).
  useEffect(() => { if (tints.current && inputRef.current) tints.current.scrollTop = inputRef.current.scrollTop }, [value])
  useImperativeHandle(ref, () => inputRef.current as HTMLTextAreaElement, [])
  // The notes field under the line (quick-add-notes D2).
  const notesField = useNotesField(inputRef, initialDraft?.notes ?? null)
  const notesAllowed = notesOn && layout !== 'palette'
  const [dismissed, setDismissed] = useState<Span[]>(() => initialDismissed ? [...initialDismissed] : initialDraft?.dismissed ?? [])
  useSyncQuickAddDraft(draftKey, value, notesField.notes, dismissed)
  const [highlight, setHighlight] = useState<number | null>(null)
  const [settings, setSettings] = useState(loadQuickAddSettings)
  useEffect(() => onQuickAddSettingsChange(() => setSettings(loadQuickAddSettings())), [])
  const members = useAssignable(projects)
  const context = useParseContext(settings, projects, projectId, members, day, labels)
  const { parsed, refused } = useMemo(() => parseLine(value, context(), dismissed, !!logDone), [value, dismissed, context, logDone])
  const chips = useMemo(() => parsed?.chips ?? [], [parsed])
  const emptyTitle = parsed !== null && parsed.title === ''
  // The palette's field rows and the one ↑/↓ highlighted (palette-quick-add D3).
  const rows = useMemo(() => fieldRows(chips), [chips])
  const [row, setRow] = useState<number | null>(null)
  const pasted = usePastedFiles(inputRef, pasteFiles) // pasted files wait for the task (quick-add-files D2, D3)

  function change(raw: string) {
    // A title is one line: a line break pasted or dictated into it becomes a space.
    const next = raw.replace(/\r?\n/g, ' ')
    // The previous text comes from a ref: dictation calls this from engine events.
    const prev = valueRef.current
    valueRef.current = next
    setDismissed((d) => rebaseDismissed(prev, next, d))
    setValue(next)
    setHighlight(null)
    setRow(null)
  }

  // `#` and `@` suggestions (smart-title-tokens D1): a listbox under the field for the token at the caret.
  const energyOn = energyLevelsOn(useUserPrefsRow())
  const persons = usePersonRefs() // then the user's people (people-in-quick-add D3)
  const target = parsed?.projectId ?? projectId, people = useMemo(() => members.filter((m) => m.projectId === target), [members, target]) // `&` suggests the line's project's members, else the field's (quick-add-assignee D5)
  const suggest = useTokenSuggest({ input: inputRef, value, setValue: change, projects, labels, people, persons, enabled: settings.enabled, energy: energyOn, reuseProjectId, tickedQuery: parsed?.title ?? value, onTicked: (title) => { void add(false, title) },
    choices: choices && { items: choices.items, onPick: (choice) => { change(''); setDismissed([]); choices.onPick(choice) } } })
  // Unmatched #tokens are explained once the caret has left them (natural-language-capture "Unmatched tokens are explained").
  const misses = (parsed?.unmatched ?? []).filter((m) => !suggest.open || caretOutside(inputRef.current, m.span))
  const barPills = useBarSuggestions({ on: suggestions && settings.enabled, value, chipKinds: chips.map((c) => c.kind).join(' '), projects, labels, persons, input: inputRef, line: valueRef, setLine: change })
  const lineDate = useLineDate({ input: inputRef, value, chips, context, change }) // the date picker (phone-quickadd-date-picker, quick-add-calendar)
  const webCalendar = layout !== 'sheet' && settings.enabled // on the web: the When row and the line's calendar button
  const lineReminder = useLineReminder({ input: inputRef, value, chips, context, change }) // the bell's presets (quick-add-reminder)
  const voice = useDictation({
    inputRef, getText: () => valueRef.current, setText: change, settings, projects, labels, shortcut: voiceShortcut,
  })

  function dismiss(chip: Chip) {
    setDismissed((d) => dismissChip(d, chip))
    setHighlight(null)
  }

  const caretTo = (at: number, end = at) => caretIn(inputRef, at, end)
  const token = useStartedToken(valueRef, change, caretTo) // a field's token nothing is picked for is taken back (unpicked-field-token)

  /** Edits a field through the line (D2): a set field's words are selected, an unset one's token is started; `from`, a field button, gets the suggestions next to it (floating-surfaces D4). */
  function edit(target: FieldRow | FieldKind, from?: HTMLElement) {
    const r = typeof target === 'string' ? { kind: target } : target
    token.drop(); setRow(null); lineReminder.hide()
    if (r.kind === 'when' && webCalendar) lineDate.show() // the calendar opens; a set date's words are still selected below
    else lineDate.hide()
    if (r.kind === 'when' && webCalendar && !r.chip) return caretTo(valueRef.current.length)
    if (r.chip) {
      const { start, end } = chipRange(r.chip)
      caretTo(start, end)
      return
    }
    const next = token.start(r.kind)
    if (r.kind === 'project' || r.kind === 'label' || r.kind === 'energy' || r.kind === 'priority' || r.kind === 'assignee') suggest.openAt(next.caret, from)
    else caretTo(next.caret)
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    void add(false)
  }

  async function add(open: boolean, title?: string) { // `title`: a picked ticked item (reusable-suggest) in place of the typed title, tokens kept
    const text = token.unpicked() ?? value, line = text.trim() // a started token nothing was picked for is not saved
    const snapshot = text === value ? parsed : parseLine(text, context(), dismissed, !!logDone).parsed
    if (!line || (snapshot && !snapshot.title && !title)) return // only attributes typed so far; wait for a title
    const description = notesField.notes?.trim()
    const send = pasted.take(); if (layout === 'line' && chips.length) countExampleUse() // the pasted files go with the task (quick-add-files D1); a line with chips counts toward the example (add-row-c D5)
    // Clear first so the next entry can be typed while labels are being created.
    valueRef.current = ''
    setValue('')
    setDismissed([])
    setHighlight(null)
    if (notesField.notes !== null) notesField.close()
    // Unknown @names become labels first (one op each), then the task references their ids.
    const typed: QuickAddInput = snapshot ? await toTaskInput(snapshot, { labels, createLabel: createLabelByName }) : { title: line }
    const parsedInput = title ? { ...typed, title } : typed
    const input = barPills.apply(description ? { ...parsedInput, description } : parsedInput)
    await send(input, (i) => (open && onAddAndOpen ? onAddAndOpen(i) : onAdd(i)), () => { if (!valueRef.current) change(text) })
  }

  // A pasted list (paste-to-tasks D1): offered as one task per line, or pasted as one line.
  const paste = usePasteOffer({
    field: inputRef,
    kind: 'tasks',
    onConfirm: async (lines) => {
      const inputs = await pastedInputs(lines, context(), labels)
      if (inputs[0]) inputs[0] = await pasted.attach(inputs[0]) // pasted files go with the first task (quick-add-files D4)
      if (onAddMany) await onAddMany(inputs)
      else for (const input of inputs) await onAdd(input)
      change('')
      setDismissed([])
      pasted.clear()
    },
    onPasteAsLine: (text) => { change(text); caretTo(text.length) },
  })

  const lineInfo = parsed ? { due: parsed.due, datedByPhrase: chips.some((x) => x.kind === 'due') } : undefined
  const palette = layout === 'palette'

  /** The palette's own keys (D3): ↑/↓ over the rows, Tab edits the highlighted one, Shift+Enter adds and opens, Escape clears the highlight. */
  function fieldKeys(e: KeyboardEvent<HTMLTextAreaElement>): boolean {
    if (composing(e)) return false
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setRow((r) => (e.key === 'ArrowDown' ? (r === null ? 0 : Math.min(r + 1, rows.length - 1)) : r === null || r === 0 ? null : r - 1))
      return true
    }
    if (e.key === 'Tab' && !e.shiftKey && row !== null && rows[row]) {
      e.preventDefault()
      edit(rows[row])
      return true
    }
    if (e.key === 'Enter' && e.shiftKey && onAddAndOpen && !touchOnly()) {
      e.preventDefault()
      void add(true)
      return true
    }
    if (e.key === 'Escape' && row !== null) {
      e.stopPropagation()
      setRow(null)
      return true
    }
    return false
  }

  // The field's text size: the prose step (15 px) in the palette and on the phone's sheet.
  const size = layout === 'line' ? '' : 'text-prose'
  // The marks beside the field stay on its first line when the line wraps (quick-add-notes D1).
  const lead = `quick-add-lead ${size || 'text-body'}`
  return (
    <form id={formId} onSubmit={submit} data-quick-add-layout={layout}>
      <div className={`relative flex items-start ${palette ? 'gap-2.5 border-b border-default px-4 py-2.5 sm:pe-11' : layout === 'sheet' ? 'gap-2 px-3 pb-2' : 'quick-add-surface flex-wrap gap-2'}`}>
        {palette ? <span className={lead}><Icon name="plus" className="text-faint" /></span> : layout === 'line' && <span className={lead}><span data-quick-add-plus aria-hidden="true">+</span><button type="submit" tabIndex={-1} data-quick-add-send aria-label={t('Add task')} hidden={!value.trim()} onMouseDown={(e) => e.preventDefault()}><Icon name="arrow-up" size={14} /></button></span>}
        {/* The recognised spans tinted behind the text (moments-and-onboarding D8, QuickAddTint). The tints are the field's sizer (quick-add-notes D1): in one grid cell with the field, they wrap the same text and set the height, up to five lines. */}
        {/* In a narrow line the field keeps 8 rem and the buttons wrap below it (target size). */}
        <span className={`quick-add-grid flex-1 ${layout === 'line' ? 'min-w-32' : 'min-w-0'}`}>
        <QuickAddTint ref={tints} value={value} chips={chips} className={size} />
        <textarea
          ref={inputRef}
          rows={1}
          className={`quick-add-field ui-input border-transparent bg-transparent px-1 shadow-none focus:border-transparent focus:ring-0 dark:bg-transparent ${size}`}
          placeholder={placeholder}
          value={value}
          onChange={(e) => change(e.target.value)}
          onScroll={(e) => { if (tints.current) tints.current.scrollTop = e.currentTarget.scrollTop }}
          {...token.fieldProps(suggest.fieldProps)}
          onPaste={(e) => { if (!pasted.onPaste(e)) paste.onPaste(e) }}
          onKeyDown={(e) => {
            if (composingEnter(e)) { e.preventDefault(); return }
            if (composing(e)) return
            if (lineDate.escape(e) || lineReminder.escape(e) || token.escape(e)) return
            if (suggest.onKeyDown(e) || barPills.onKeyDown(e)) return
            if (onAddAndOpen && addOpenKey(e)) { e.preventDefault(); void add(true); return } // in a list's line and the command bar alike (#3138)
            if (palette && fieldKeys(e)) return
            if (e.key === 'Enter') {
              e.preventDefault()
              // Enter adds; Shift+Enter starts the notes, except on a touch screen, whose Shift is the keyboard's capital (#4149).
              if (e.shiftKey && notesAllowed && !touchOnly()) notesField.open()
              else e.currentTarget.form?.requestSubmit()
              return
            }
            if (e.key === 'Escape') {
              if (highlight !== null) { e.stopPropagation(); setHighlight(null) } else e.currentTarget.blur()
              return
            }
            if (e.key === 'Backspace' && !e.metaKey && !e.ctrlKey && !e.altKey) {
              const input = e.currentTarget
              if (highlight !== null && chips[highlight]) {
                e.preventDefault()
                dismiss(chips[highlight])
                return
              }
              const idx = chipAtCaret(chips, value, input.selectionStart, input.selectionEnd)
              if (idx >= 0) {
                e.preventDefault()
                setHighlight(idx)
                return
              }
            }
            if (highlight !== null) setHighlight(null)
          }}
          aria-label={label ?? t('Add a task')}
          autoFocus={autoFocus}
          aria-describedby={chips.length ? 'quick-add-preview' : undefined}
        />
        </span>
        {/* The line's field buttons (add-task-button D2): the calendar while recognition is on, then Priority, Project and Label. */}
        {layout === 'line' && settings.enabled && <span className={lead}><LineTools chips={chips} date={lineDate} reminder={lineReminder} onEdit={edit} /></span>}
        {(voice.enabled || voice.offer) && <span className={lead}><VoiceButton voice={voice} shortcut={voiceShortcut} /></span>}
        {!hideHint && hints && <span className={`${lead} max-sm:hidden`} data-kbd-hint><Kbd k={keysOf('list.quick-add')} only data-quick-add-hint /></span>}
        {layout !== 'sheet' && suggest.list}{suggest.live}{paste.offer}
      </div>
      {layout === 'line' && webCalendar && <><LineDatePopover date={lineDate} field={inputRef} /><LineReminderPicker reminder={lineReminder} floating /></>}
      {layout === 'sheet' && suggest.list && <div className="px-3 pb-2 [&>ul]:static [&>ul]:mt-0 [&>ul]:w-full" data-sheet-suggestions>{suggest.list}</div>}
      {notesField.notes !== null && (
        <NotesLine ref={notesField.ref} value={notesField.notes} onChange={notesField.setNotes} onClose={notesField.close} onAddAndOpen={onAddAndOpen ? () => { void add(true) } : undefined}
          className={layout === 'sheet' ? 'px-3 pb-2' : 'ps-5'} size={size} />
      )}
      {pasted.view(layout === 'sheet' ? 'px-3 pb-2' : palette ? 'px-4 py-2' : 'ps-5 pt-1.5')}
      {voice.enabled && <VoiceNotice voice={voice} />}
      {palette && <>
        <div id="quick-add-preview" role="status" aria-live="polite">
          <FieldRows rows={rows} highlight={row} chipHighlight={highlight} projects={projects} labels={labels} line={lineInfo} onEdit={edit} onDismiss={(r) => r.chip && dismiss(r.chip)} />
          {misses.length > 0 && <div className="flex flex-wrap gap-1.5 px-4 pb-2 text-meta"><ParseChips chips={[]} misses={misses} projects={projects} labels={labels} onDismiss={dismiss} onMiss={(m) => suggest.openAt(m.span.end)} /></div>}
          {refused && <WinRefused />}
        </div>
        {webCalendar && lineDate.open && <LineDatePicker id={lineDate.id} due={lineDate.due} onPick={lineDate.pick} onKeyDown={lineDate.escape} />}
        <QuickAddFooter title={parsed ? parsed.title : null} empty={emptyTitle} escape={escape} />
      </>}
      {layout === 'sheet' && (
        <div id="quick-add-preview" role="status" aria-live="polite">
          {misses.length > 0 && <div className="flex flex-wrap gap-1.5 px-3 pb-2 text-meta"><ParseChips chips={[]} misses={misses} projects={projects} labels={labels} onDismiss={dismiss} onMiss={(m) => suggest.openAt(m.span.end)} /></div>}
          <SheetBar chips={chips} implied={chips.some((c) => c.kind === 'due' || c.kind === 'start') ? null : impliedDue} projects={projects} labels={labels} line={lineInfo} onDismiss={dismiss} onStart={edit} canSend={!!value.trim() && !emptyTitle} energy={energyOn && settings.enabled}
            notes={notesAllowed ? { open: notesField.notes !== null, start: notesField.open } : undefined} date={settings.enabled ? lineDate : undefined} reminder={settings.enabled ? lineReminder : undefined} />
        </div>
      )}
      {layout === 'line' && /* the chips, then the suggestions at the line's end (add-row-as-before D2, D3) */ <div className="quick-add-below" data-quick-add-below><LinePreview chips={chips} misses={misses} projects={projects} labels={labels} highlight={highlight} line={lineInfo}
        onDismiss={dismiss} onMiss={(m) => suggest.openAt(m.span.end)} emptyTitle={emptyTitle} onEdit={(c, i, el) => edit({ kind: fieldOf(c.kind), chip: c, chipIndex: i }, el)} /><LineExample empty={chips.length === 0 && misses.length === 0 && !value.trim()} />{!suggest.list && barPills.pills}</div>}
    </form>
  )
})
