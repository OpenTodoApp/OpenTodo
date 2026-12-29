// What an add line under a row understands (OpenSpec change subtask-line-tokens): the
// detail panel's "Add subtask", the list's add-subtask line and "Add task below" read the
// line as quick add does, with its options (D1), tint the recognised spans in the field and
// show one dismissible chip per attribute under it, as the title editors do. The project is
// the line's own (the parent's or the anchor's), so a `#name` is not read: it stays in the
// title and a note under the field says why (D2). With parsing off on the device the line is a plain title field.
import { type KeyboardEvent, type ReactNode, type RefObject, useEffect, useMemo, useState } from 'react'
import { composing } from '../../lib/composeKey'
import { energyLevelsOn } from '../../lib/energy'
import { useLabels, useMembershipMap, useUserPrefsRow } from '../../lib/localData'
import {
  chipAtCaret, type Chip, dismissChip, loadQuickAddSettings, type MemberRef, onQuickAddSettingsChange, parse,
  type ProjectRef, type QuickAddInput, rebaseDismissed, type Span, toTaskInput,
} from '../../lib/nlp'
import { Icon } from '../../ui'
import { ParseChips } from '../ParseChips'
import { createLabelByName, useParseContext } from '../QuickAdd'
import { usePersonRefs } from '../people/TaskPeople'
import { useTokenSuggest } from '../TokenSuggest'

const NO_PROJECTS: readonly ProjectRef[] = []
const NO_CHIPS: readonly Chip[] = []

export interface LineTokens {
  /** Writes the field's text, keeping dismissals where the text around them is unchanged. */
  change: (next: string) => void
  /** The props for the LineField: the tints, the suggestion combobox and the keys (call `keys` first in the field's own onKeyDown). */
  field: ReturnType<typeof useTokenSuggest>['fieldProps'] & { tints?: readonly Chip[] }
  /** Handles Backspace on a token, a highlighted chip and the suggestion list; true when the key was used. */
  keys: (e: KeyboardEvent<HTMLTextAreaElement>) => boolean
  /** The suggestion list and the chips under the field. */
  list: ReactNode
  preview: ReactNode
  /** The line as a new task's input, or null while it has no title yet; clears the dismissals. */
  take: () => Promise<QuickAddInput | null>
}

export function useLineTokens({ field, value, onValue, projectId, projectFixed }: {
  field: RefObject<HTMLTextAreaElement | null>
  value: string
  onValue: (next: string) => void
  /** The project the line adds to: `&name` names one of its members. */
  projectId: string | null
  /** Why a typed `#name` does not move the task, shown under the field while the line holds one (D2). */
  projectFixed: string
}): LineTokens {
  const labels = useLabels()
  const [settings, setSettings] = useState(loadQuickAddSettings)
  useEffect(() => onQuickAddSettingsChange(() => setSettings(loadQuickAddSettings())), [])
  const memberships = useMembershipMap()
  const members = useMemo<MemberRef[]>(() => (projectId ? memberships.get(projectId)?.members.map((m) => ({ projectId, id: m.userId, name: m.name, email: m.email })) ?? [] : []), [memberships, projectId])
  const context = useParseContext(settings, NO_PROJECTS, projectId, members, undefined, labels)
  const [dismissed, setDismissed] = useState<Span[]>([])
  const [highlight, setHighlight] = useState<number | null>(null)
  const parsed = useMemo(() => {
    const ctx = context()
    return ctx && value.trim() ? parse(value, { ...ctx, dismissed }) : null
  }, [context, value, dismissed])
  const chips = parsed?.chips ?? NO_CHIPS
  // A #name matches no project here: one note says the project is fixed (D2). An unknown &name is explained as in quick add.
  const misses = (parsed?.unmatched ?? []).filter((m) => m.of === 'member')
  const hashed = (parsed?.unmatched ?? []).some((m) => m.of !== 'member')

  const change = (raw: string) => {
    const next = raw.replace(/\r?\n/g, ' ')
    setDismissed((d) => rebaseDismissed(value, next, d))
    setHighlight(null)
    onValue(next)
  }
  const suggest = useTokenSuggest({ input: field, value, setValue: change, projects: NO_PROJECTS, labels, people: members, persons: usePersonRefs(), enabled: settings.enabled, energy: energyLevelsOn(useUserPrefsRow()), projectTokens: false })

  const dismiss = (chip: Chip) => {
    setDismissed((d) => dismissChip(d, chip))
    setHighlight(null)
    field.current?.focus()
  }

  const keys = (e: KeyboardEvent<HTMLTextAreaElement>): boolean => {
    if (composing(e)) return false
    if (suggest.onKeyDown(e)) return true
    if (e.key === 'Escape' && highlight !== null) { e.preventDefault(); e.stopPropagation(); setHighlight(null); return true }
    if (e.key === 'Backspace' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      // As in quick add: the first press at a token highlights its chip, the second keeps its words as text.
      if (highlight !== null && chips[highlight]) { e.preventDefault(); dismiss(chips[highlight]); return true }
      const idx = chipAtCaret(chips, value, e.currentTarget.selectionStart, e.currentTarget.selectionEnd)
      if (idx >= 0) { e.preventDefault(); setHighlight(idx); return true }
    }
    if (highlight !== null) setHighlight(null)
    return false
  }

  const take = async (): Promise<QuickAddInput | null> => {
    const line = value.trim()
    if (!line || (parsed && !parsed.title)) return null // only attributes so far: wait for a title
    const snapshot = parsed
    setDismissed([])
    setHighlight(null)
    // Unknown @names become labels first (one op each), as in quick add.
    return snapshot ? toTaskInput(snapshot, { labels, createLabel: createLabelByName }) : { title: line }
  }

  const preview = (
    <div role="status" aria-live="polite" className="empty:hidden">
      {(chips.length > 0 || misses.length > 0 || hashed) && (
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-meta" data-line-chips>
          <ParseChips chips={chips} misses={misses} projects={NO_PROJECTS} labels={labels} highlight={highlight}
            line={parsed ? { due: parsed.due, datedByPhrase: chips.some((x) => x.kind === 'due') } : undefined}
            onDismiss={dismiss} onMiss={(m) => suggest.openAt(m.span.end)} />
          {hashed && (
            <span data-project-fixed className="inline-flex items-center gap-1 rounded-full border border-dashed border-input px-2 py-0.5 text-muted">
              <Icon name="folder" size="xs" className="text-faint" />
              {projectFixed}
            </span>
          )}
        </div>
      )}
    </div>
  )

  return { change, field: { ...suggest.fieldProps, tints: settings.enabled ? chips : undefined }, keys, list: suggest.list, preview, take }
}
