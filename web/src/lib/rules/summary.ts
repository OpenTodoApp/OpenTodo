// The one-line wording of an automation rule for the Rules page (automation-rules
// D11): "When label waiting is added · in Work → section Waiting of Work". The
// action half reuses the column rule's wording (describeRule).
import { weekday } from '../dates'
import { formatList, msg, t, translatedMap } from '../i18n'
import type { OnDropRule, Rule, RuleActions, RuleCondition, RuleTrigger, TaskChangeField } from '../types'
import { ruleParts, type RuleNames } from '.'
import { addDays, listOf } from './match'

const CHANGE_FIELD_WORD = translatedMap<TaskChangeField>({
  due: msg('date'), deadline: msg('deadline'), start: msg('start date'), project: msg('project'), section: msg('section'), priority: msg('priority'), assignee: msg('assignee'),
})

// 2026-10-19 is a Monday: weekday n (1 Monday … 7 Sunday) in the date locale.
const dayName = (n: number): string => weekday(addDays('2026-10-19', n - 1))

const nameOf = (list: readonly { id: string; name: string; deleted_at: number | null }[], id: string | null | undefined): string =>
  list.find((x) => x.id === id && !x.deleted_at)?.name ?? t('a removed item')

/** The trigger as a phrase ("when a task is created"). */
export function triggerText(tr: RuleTrigger | null | undefined, names: RuleNames): string {
  switch (tr?.kind) {
    case 'task.created': return t('when a task is created')
    case 'task.completed': return t('when a task is completed')
    case 'task.reopened': return t('when a task is reopened')
    case 'label.added': return t('when label {label} is added', { label: nameOf(names.labels, tr.label_id) })
    case 'label.removed': return t('when label {label} is removed', { label: nameOf(names.labels, tr.label_id) })
    case 'assigned.to_me': return t('when a task is assigned to me')
    case 'task.moved': return tr.section_id
      ? t('when a task is moved to {section} of {project}', { section: nameOf(names.sections, tr.section_id), project: nameOf(names.projects, tr.project_id) })
      : t('when a task is moved to {project}', { project: nameOf(names.projects, tr.project_id) })
    case 'task.changed': return t('when a task changes ({fields})', { fields: (tr.fields ?? []).map((f) => CHANGE_FIELD_WORD[f]).join(', ') })
    case 'due.reached': return t('when a task is due')
    case 'overdue': return t('when a task’s date passes')
    case 'manual': return tr.on === 'note' ? t('only when I run it on a note') : t('only when I run it')
    case 'note.created': return t('when a note is created')
    case 'note.edited': return t('when a note is edited')
    case 'note.label.added': return t('when a note gets the label {label}', { label: nameOf(names.labels, tr.label_id) })
    case 'schedule': {
      if (tr.month_days?.length) {
        const nums = tr.month_days.filter((d): d is number => typeof d === 'number').sort((a, b) => a - b).map(String)
        const list = formatList([...nums, ...(tr.month_days.includes('last') ? [t('the last day')] : [])])
        return t('every month on {days} at {time}', { days: list, time: tr.at ?? '' })
      }
      const days = (tr.weekdays ?? []).slice().sort()
      const every = days.length === 7 ? t('every day') : days.map(dayName).join(', ')
      return t('{days} at {time}', { days: every, time: tr.at ?? '' })
    }
    default: return t('when something this version does not know happens')
  }
}

// A date test as one phrase that names its field once ("due earlier", "due within 3 days";
// not "due: due earlier", routines-editor-polish).
function dueText(p: RuleCondition['due']): string {
  if (p === 'none') return t('no date')
  if (p === 'set') return t('has a date')
  if (p === 'today') return t('due today')
  if (p === 'overdue') return t('due earlier')
  if (p && typeof p === 'object') return t('{n, plural, one {due within # day} other {due within # days}}', { n: p.within_days })
  return ''
}

function deadlineText(p: RuleCondition['due']): string {
  if (p === 'none') return t('no deadline')
  if (p === 'set') return t('has a deadline')
  if (p === 'today') return t('deadline today')
  if (p === 'overdue') return t('past the deadline')
  if (p && typeof p === 'object') return t('{n, plural, one {deadline within # day} other {deadline within # days}}', { n: p.within_days })
  return ''
}

/** The condition as short phrases ("label errand", "priority 1"). */
export function conditionParts(c: RuleCondition | null | undefined, names: RuleNames): string[] {
  if (!c) return []
  const parts: string[] = []
  const labels = (ids: string[] | undefined) => (ids ?? []).map((id) => nameOf(names.labels, id)).join(', ')
  if (c.project === 'none') parts.push(t('no project'))
  else if (c.project) {
    const { ids, not } = listOf(c.project)
    const projects = ids.map((id) => nameOf(names.projects, id)).join(', ')
    parts.push(not ? t('not in {projects}', { projects }) : t('in {projects}', { projects }))
  }
  if (c.section === 'none') parts.push(t('no section'))
  else if (c.section) {
    const { ids, not } = listOf(c.section)
    const sections = ids.map((id) => nameOf(names.sections, id)).join(', ')
    parts.push(not ? t('not in section {sections}', { sections }) : t('section {sections}', { sections }))
  }
  if (c.labels?.any?.length) parts.push(t('any of {labels}', { labels: labels(c.labels.any) }))
  if (c.labels?.all?.length) parts.push(t('label {labels}', { labels: labels(c.labels.all) }))
  if (c.labels?.none?.length) parts.push(t('without {labels}', { labels: labels(c.labels.none) }))
  if (c.priority) {
    const { ids, not } = listOf(c.priority)
    parts.push(not ? t('not priority {p}', { p: ids.join(', ') }) : t('priority {p}', { p: ids.join(', ') }))
  }
  if (c.due !== undefined) parts.push(dueText(c.due))
  if (c.deadline !== undefined) parts.push(deadlineText(c.deadline))
  if (c.start === 'someday') parts.push(t('someday'))
  else if (c.start === 'deferred') parts.push(t('deferred'))
  else if (c.start === 'none') parts.push(t('no start'))
  if (c.evening !== undefined) parts.push(c.evening ? t('this evening') : t('not this evening'))
  if (c.blocked !== undefined) parts.push(c.blocked ? t('blocked') : t('not blocked'))
  if (c.assignee === 'me') parts.push(t('assigned to me'))
  else if (c.assignee === 'none') parts.push(t('unassigned'))
  else if (c.assignee === 'anyone') parts.push(t('assigned'))
  if (c.origin === 'none') parts.push(t('no origin'))
  else if (c.origin) parts.push(t('origin {kind}', { kind: c.origin.kind }))
  if (c.habit !== undefined) parts.push(c.habit ? t('habit') : t('not a habit'))
  if (c.estimate === 'none') parts.push(t('no estimate'))
  else if (c.estimate && 'min_minutes' in c.estimate) parts.push(t('estimate at least {n} min', { n: c.estimate.min_minutes }))
  else if (c.estimate) parts.push(t('estimate at most {n} min', { n: c.estimate.max_minutes }))
  if (c.tracked === 'none') parts.push(t('nothing tracked'))
  else if (c.tracked) parts.push(t('tracked at least {n} min', { n: c.tracked.min_minutes }))
  if (c.unchanged) parts.push(t('{n, plural, one {not changed for # day} other {not changed for # days}}', { n: c.unchanged.days }))
  return parts
}

/** The actions as short phrases, the column rule's wording plus the automation keys. */
export function actionParts(a: RuleActions | null | undefined, names: RuleNames): string[] {
  if (!a) return []
  const parts = ruleParts(a as OnDropRule, names)
  if (a.due && typeof a.due === 'object') parts.push(t('{n, plural, one {due in # day} other {due in # days}}', { n: a.due.in_days }))
  if (a.deadline === 'clear') parts.push(t('deadline cleared'))
  else if (a.deadline) parts.push(t('{n, plural, one {deadline in # day} other {deadline in # days}}', { n: a.deadline.in_days }))
  if (a.assignee === 'me') parts.push(t('assigns to me'))
  else if (a.assignee === 'clear') parts.push(t('unassigns'))
  if (a.comment) parts.push(t('adds a comment'))
  if (a.notify) parts.push(t('notifies me'))
  if (a.webhook) parts.push(t('sends a webhook'))
  return parts
}

/** The rule in one line: trigger · condition → actions. */
export function summarizeRule(rule: Pick<Rule, 'trigger' | 'condition' | 'actions'>, names: RuleNames): string {
  const when = triggerText(rule.trigger, names)
  const cond = conditionParts(rule.condition, names).join(', ')
  const head = (cond ? `${when} · ${cond}` : when)
  const text = `${head} → ${actionParts(rule.actions, names).join(', ')}`
  return text.charAt(0).toLocaleUpperCase() + text.slice(1)
}
