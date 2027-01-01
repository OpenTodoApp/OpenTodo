import { Button, Checkbox, ErrorText, Icon } from '../ui'
import { keysOf } from '../lib/shortcuts'
import { Tooltip } from '../ui'
import { Suspense, useEffect, useMemo, useState } from 'react'
import { lazy } from '../lib/lazy'
import { useSeriesRecords } from '../lib/localData'
import { formatShort, logicalToday, weekday } from '../lib/dates'
import { habitRule } from '../lib/habits'
import { detachOccurrence, updateTask } from '../lib/ops'
import { skipOccurrence, recurrenceUndoable } from '../lib/undoActions'
import { canonicalOf, firstOccurrence, parseRule, previewOccurrences, RULE_SUGGESTIONS } from '../lib/recurrence'
import { loadQuickAddSettings, resolveDayMonthOrder, resolveLanguages } from '../lib/nlp'
import { ruleFromText, type RepeatPhraseContext } from '../lib/nlp/repeatPhrase'
import { ruleWords } from '../lib/recurrenceWords'
import { useDateTimeFormat } from './DateTimePrefsProvider'
import { pieceRule, seriesBudget } from '../lib/recurring'
import { walkOccurrences } from '../lib/occurrences'
import type { Task } from '../lib/types'
import { RepeatSentence } from './task-detail/RepeatSentence'
import { pickOf } from '../lib/repeatPick'
import { preferredLanguages, t, useLanguageVersion } from '../lib/i18n'
import { act } from './actionError'
import { composing } from '../lib/composeKey'
// The habit section loads with the first habit (habits-home): none of it is on the first load.
const HabitSection = lazy(() => import('./habits/HabitSection').then((m) => ({ default: m.HabitSection })))


/**
 * The detail panel's recurrence controls (OpenSpec change recurring-tasks): the
 * rule with suggestions and validation, a live preview of the next three
 * occurrences computed locally (works offline), and Skip / This occurrence only.
 * For a calendar rule it also offers "Track as a habit" and, for a habit, the
 * streak and the month history (OpenSpec change habits, design D5), all derived
 * from the records already on the device.
 */
/**
 * How the field reads a typed rule (repeat-field-language): the stored English
 * grammar, then quick add's repeat phrases in the same languages quick add reads.
 */
function useRepeatLanguages(today: string): RepeatPhraseContext {
  const { prefs, resolved } = useDateTimeFormat()
  const language = useLanguageVersion()
  return useMemo(() => {
    const settings = loadQuickAddSettings()
    const langs = preferredLanguages()
    return { languages: resolveLanguages(settings, langs), today, dayMonthOrder: resolveDayMonthOrder(settings, langs, prefs), weekStart: resolved.weekStart }
  }, [today, prefs, resolved, language]) // eslint-disable-line react-hooks/exhaustive-deps -- the interface language decides the languages read
}

/** "Reopen subtasks when it repeats" (recurring-checklists D1), under any rule of a repeating task that is not a habit. */
export function ReopenSubtasks({ task }: { task: Task }) {
  if (!task.recurrence || task.completed_at || task.habit) return null
  return (
    <Checkbox label={t('Reopen subtasks when it repeats')} checked={!!task.reopen_subtasks} className="pt-1"
      onChange={(e) => act(updateTask(task.id, { reopen_subtasks: e.target.checked }))} data-reopen-subtasks />
  )
}

/**
 * "Count from the day it's completed" (#4148): an interval rule ("every 2 weeks") repeats from its
 * completion instead of its date, the stored rule's "after completion", without typing it.
 */
export function RepeatFromCompletion({ task }: { task: Task }) {
  const parsed = task.recurrence && !task.completed_at && !task.habit ? parseRule(task.recurrence) : null
  if (!parsed?.ok || parsed.rule.kind !== 'interval') return null
  const rule = parsed.rule
  return (
    <Checkbox label={t("Count from the day it's completed")} checked={rule.afterCompletion} className="pt-1"
      onChange={(e) => act(recurrenceUndoable(task.id, canonicalOf({ ...rule, afterCompletion: e.target.checked })))} data-repeat-after-completion />
  )
}

// What Skip and This occurrence only do: their tooltips, and the lines under them on a touch screen.
const skipDoes = () => t('Move to the next occurrence without completing')
const detachDoes = () => t('Edit this occurrence alone and move the series on')

export function RecurrenceField({ task, onOpen }: { task: Task; onOpen?: (id: string) => void }) {
  const [draft, setDraft] = useState(task.recurrence ?? '')
  // Choices first (repeat-rule-pickers); typing when asked, or for a rule the choices cannot show.
  const [typing, setTyping] = useState(() => !!task.recurrence && pickOf(task.recurrence, task.due?.date ?? logicalToday()) === null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    setDraft(task.recurrence ?? '')
    setError(null)
  }, [task.id, task.recurrence])

  // Occurrence records of this series: the `for N times` count and the exception
  // dates the preview leaves out (series-exceptions).
  const related = useSeriesRecords(task.id)
  const today = logicalToday()
  const budget = useMemo(() => seriesBudget(task, related, task.due?.date, today), [task, related, today])

  const phrases = useRepeatLanguages(today)
  // The rule the text means: as stored, or as quick add reads it in the user's languages.
  const read = useMemo(() => ruleFromText(draft, phrases), [draft, phrases])
  const parsed = useMemo(() => (draft.trim() ? parseRule(read ?? draft) : null), [draft, read])
  const preview = useMemo(() => {
    if (!parsed?.ok) return []
    const due = task.due?.date ?? firstOccurrence(parsed.rule, today)
    // A completion-relative rule counts from today's completion; a calendar rule leaves the exceptions out.
    if (parsed.rule.afterCompletion) return previewOccurrences(parsed.rule, due, today, budget.taken, 3)
    return walkOccurrences(pieceRule(parsed.rule, budget), due, today, budget.taken, due, '9999-12-31', (d) => d, budget.except).dates.slice(0, 3)
  }, [parsed, task.due?.date, today, budget])

  const example = useMemo(() => {
    const words = ruleWords('every weekday', true)
    return ruleFromText(words, phrases) === 'every weekday' ? words : 'every weekday'
  }, [phrases])

  const commit = async () => {
    setNotice(null)
    const res = await recurrenceUndoable(task.id, read ?? draft)
    if (!res.ok) setError(res.error)
    else {
      setError(null)
      setDraft(res.rule ?? '')
    }
  }

  const recurring = !!task.recurrence && !task.completed_at
  // Habits (OpenSpec habits): only a calendar rule has a schedule to measure.
  const habitOffered = recurring && !task.deleted_at && habitRule(task) !== null
  const skip = async () => {
    setNotice((await skipOccurrence(task.id)) ? null : t('This is the last occurrence; complete or delete it instead.'))
  }
  const detach = async () => {
    const copy = await detachOccurrence(task.id)
    if (copy) onOpen?.(copy)
    else setNotice(t('This is the last occurrence; edit the task itself instead.'))
  }

  const choose = async (rule: string) => {
    setNotice(null)
    setDraft(rule)
    const res = await recurrenceUndoable(task.id, rule)
    if (!res.ok) setError(res.error)
    else setError(null)
  }
  const canChoose = pickOf(read ?? draft, task.due?.date ?? today) !== null

  return (
    <div className="space-y-1">
      {!typing ? (
        <RepeatSentence rule={task.recurrence ?? null} due={task.due?.date ?? today} onRule={(r) => act(choose(r))} />
      ) : (
      <div className="flex gap-2">
        <input
          className="ui-input"
          aria-label={t('Repeat rule')}
          list="recurrence-suggestions"
          // The example is in the user's language when the field reads it back, else in the stored English.
          placeholder={t('Does not repeat (e.g. {example})', { example })}
          value={draft}
          maxLength={200}
          aria-invalid={!!error}
          onChange={(e) => { setDraft(e.target.value); setError(null) }}
          onBlur={() => { if (draft !== (task.recurrence ?? '')) void commit() }}
          onKeyDown={(e) => {
            if (composing(e)) return
            if (e.key === 'Enter') { e.preventDefault(); void commit() }
            if (e.key === 'Escape') { setDraft(task.recurrence ?? ''); setError(null) }
          }}
        />
        {task.recurrence && (
          <Button variant="ghost" aria-label={t('Stop repeating')} onClick={() => { setDraft(''); act(recurrenceUndoable(task.id, null)) }}><Icon name="x" /></Button>
        )}
      </div>
      )}
      {typing && <datalist id="recurrence-suggestions">
        {RULE_SUGGESTIONS.map((s) => <option key={s} value={s} />)}
      </datalist>}
      {typing && !draft.trim() && !error && (
        <p className="text-meta text-faint" data-recurrence-hint>{t('Type any interval or pattern, such as {examples}.', { examples: 'every 3 months, every 2nd tuesday, every 10 days after completion' })}</p>
      )}
      {error && <ErrorText>{t('Not a rule I understand: {error}. The previous rule is kept.', { error })}</ErrorText>}
      {preview.length > 0 && (
        <p className="text-meta text-muted" data-recurrence-preview>
          {t('Next: {join}', { join: preview.map((d) => `${weekday(d, 'short')} ${formatShort(d)}`).join(' · ') })}
        </p>
      )}
      {parsed?.ok && preview.length === 0 && <p className="text-meta text-muted">{t('No further occurrences: the next completion ends the series.')}</p>}
      {(!typing || canChoose) && (
        <button type="button" data-repeat-mode={typing ? 'choose' : 'type'} onClick={() => setTyping(!typing)}
          className="flex min-h-8 items-center gap-1.5 text-meta text-muted underline-offset-4 hover:underline">
          <Icon name={typing ? 'list-checks' : 'keyboard'} size="xs" />{typing ? t('Choose instead') : t('Type a rule instead')}
        </button>
      )}
      {recurring && (
        <div className="flex flex-wrap gap-2 pt-1">
          <Tooltip label={skipDoes()} shortcut={keysOf('list.skip')}>
            <Button variant="ghost" size="sm" className="text-meta" onClick={() => act(skip())}>{t('⤼ Skip')}</Button>
          </Tooltip>
          <Tooltip label={detachDoes()} shortcut={keysOf('list.detach')}>
            <Button variant="ghost" size="sm" className="text-meta" onClick={() => void detach()}>{t('This occurrence only')}</Button>
          </Tooltip>
        </div>
      )}
      {/* What the two do, under them where a tap opens no tooltip (phone-control-facts). */}
      {recurring && (
        <dl className="space-y-0.5 text-meta text-faint pointer-fine:hidden" data-recurrence-actions-help>
          <div><dt className="inline text-muted">{t('⤼ Skip')}</dt>{' · '}<dd className="inline">{skipDoes()}</dd></div>
          <div><dt className="inline text-muted">{t('This occurrence only')}</dt>{' · '}<dd className="inline">{detachDoes()}</dd></div>
        </dl>
      )}
      {/* A recurring checklist (recurring-checklists D1); a habit has its own record of each day. */}
      <RepeatFromCompletion task={task} />
      <ReopenSubtasks task={task} />
      {notice && <p className="text-meta text-muted" role="status">{notice}</p>}
      {habitOffered && <Suspense fallback={null}><HabitSection task={task} related={related} today={today} /></Suspense>}
    </div>
  )
}
