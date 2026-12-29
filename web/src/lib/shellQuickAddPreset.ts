// The web sheet and native quick-add channel open the same saved shortcut. IDs stay
// in the launcher so renaming a project or label is reflected at the next opening.
import type { ShellChannelErrorCode, ShellQuickAddPresetDraft } from '../generated/bridge'
import { addDaysISO, parseClock } from './dates'
import { db } from './db'
import { encryptionSnapshot } from './e2ee'
import { preferredLanguages, t } from './i18n'
import { fromISO, isValidDate } from './nlp/dates'
import { duePhrase } from './nlp/lineDue'
import { parse } from './nlp/parse'
import { findLabel } from './nlp/quickadd'
import { loadQuickAddSettings, resolveLanguages } from './nlp/settings'
import { labelToken, projectToken } from './nlp/suggest'
import { shellUrlAction } from './shellActions'
import { Partition, readWorkspaceState, switchTo } from './workspaces'

type Draft = ShellQuickAddPresetDraft | { error: ShellChannelErrorCode; message: string }

export async function preparePresetPath(path: unknown): Promise<Draft> {
  const search = typeof path === 'string' && path.startsWith('/?') ? path.slice(1) : ''
  const action = shellUrlAction(search)
  return action?.kind === 'add' ? preparePreset(action.text, search) : { error: 'invalid', message: t('Invalid query') }
}

function readPreset(text: string, search: string) {
  const p = new URLSearchParams(search)
  const workspace = p.get('workspace')?.trim().slice(0, 200) || undefined
  const project = p.get('project')?.trim().slice(0, 200) || undefined
  const labels = [...new Set(p.getAll('label').map((l) => l.trim().slice(0, 200)).filter(Boolean))].slice(0, 20)
  const rawPriority = Number(p.get('priority'))
  const priority = rawPriority === 1 || rawPriority === 2 || rawPriority === 3 || rawPriority === 4 ? rawPriority : undefined
  const rawDue = p.get('due')?.trim()
  const due = rawDue === 'today' || rawDue === 'tomorrow' || (rawDue && /^\d{4}-\d{2}-\d{2}$/.test(rawDue)) ? rawDue : undefined
  return { text, workspace, project, labels, priority, due }
}

/** The web sheet reports errors through its normal action handler. The native sheet receives the error code. */
export async function presetText(title: string, search: string): Promise<string> {
  const draft = await preparePreset(title, search)
  if ('error' in draft) throw new Error(draft.message)
  return draft.text
}

async function preparePreset(title: string, search: string): Promise<Draft> {
  const preset = readPreset(title, search)
  const enc = encryptionSnapshot()
  if (enc.enabled && !enc.unlocked) return { error: 'locked', message: t('Unlock your tasks') }
  const settings = loadQuickAddSettings()
  if (!settings.enabled && (preset.project || preset.labels.length || preset.priority || preset.due)) {
    return { error: 'invalid', message: t('Parse natural language in quick add') }
  }

  const [ws, projects, labels] = await Promise.all([readWorkspaceState(), db.projects.toArray(), db.labels.toArray()])
  const partition = new Partition(ws.defaultId, ws.list.map((w) => w.id), projects)
  const project = projects.find((p) => p.id === preset.project && !p.deleted_at && !p.archived)
  const chosenLabels = preset.labels.map((id) => labels.find((l) => l.id === id && !l.deleted_at))
  const firstLabel = chosenLabels[0]
  const target = preset.workspace ?? (project ? partition.project(project.id) : firstLabel ? partition.own(firstLabel.workspace_id) : ws.current)
  if (preset.workspace && !ws.list.some((w) => w.id === target)) return { error: 'not-found', message: t('That workspace is no longer available') }

  const scopedProjects = projects.filter((p) => partition.project(p.id) === target)
  const scopedLabels = labels.filter((l) => partition.own(l.workspace_id) === target)
  const ctx = { ...parseClock(), languages: resolveLanguages(settings, preferredLanguages()), projects: scopedProjects }
  const typed = parse(preset.text, ctx)
  const tokens: string[] = []
  if (preset.project && (!project || partition.project(project.id) !== target)) return { error: 'not-found', message: t('That project is not available any more.') }
  if (project && !typed.projectId) {
    const token = projectToken(project, scopedProjects)
    if (parse(token, ctx).projectId !== project.id) return { error: 'conflict', message: t('That project is not available any more.') }
    tokens.push(token)
  }
  for (const label of chosenLabels) {
    if (!label || partition.own(label.workspace_id) !== target) return { error: 'not-found', message: t('This label no longer exists.') }
    if (typed.labels.some((name) => findLabel(name, scopedLabels)?.id === label.id)) continue
    const token = labelToken(label)
    const name = parse(token, ctx).labels[0]
    if (!name || findLabel(name, scopedLabels)?.id !== label.id) return { error: 'conflict', message: t('This label no longer exists.') }
    tokens.push(token)
  }
  if (preset.priority && !typed.priority) tokens.push(`p${preset.priority}`)
  if (preset.due && (!typed.due || typed.dueTimeOnly)) {
    const date = preset.due === 'today' ? ctx.today : preset.due === 'tomorrow' ? addDaysISO(ctx.today, 1) : preset.due
    if (!isValidDate(...fromISO(date))) return { error: 'invalid', message: t('{key} is not valid.', { key: date }) }
    tokens.push(duePhrase({ date }, ctx))
  }
  // Keep the title at the caret; even an unfinished quote in the draft cannot swallow its defaults.
  const text = tokens.length ? `${tokens.join(' ')} ${preset.text}` : preset.text
  if (text.length > 4000) return { error: 'limit', message: t('The title is too long.') }
  if (target !== ws.current || (ws.all && (preset.workspace || project || firstLabel))) await switchTo(target)
  return { status: 'applied', text }
}
