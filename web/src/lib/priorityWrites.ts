// Writing the names of the priority levels (OpenSpec change priority-names, D1,
// D2): one synced user_prefs field per level, so a rename works offline, reaches
// the person's other devices and converges per level. Kept apart from
// lib/priority.ts, which every list reads, so only Settings loads it.
import { mutate } from './ops'
import { PRIORITY_NAME_MAX, readWorkspacePriorityNames, type WorkspacePriorityNames } from './priority'
import type { UserPrefs } from './types'
import { USER_PREFS_ID } from './userPrefs'

/** What is stored for a typed name: one line, trimmed, at most 24 characters; '' is the default. */
export function priorityNameValue(text: string): string {
  return [...text.replace(/\s+/g, ' ').trim()].slice(0, PRIORITY_NAME_MAX).join('')
}

/** Names one level; an empty name brings back the default. */
export function setPriorityName(n: 1 | 2 | 3 | 4, text: string): Promise<void> {
  return mutate('user_prefs', USER_PREFS_ID, { [`priority_name_${n}`]: priorityNameValue(text) })
}

/** Reset: the four levels back to their default names, in one change. */
export function resetPriorityNames(): Promise<void> {
  return mutate('user_prefs', USER_PREFS_ID, { priority_name_1: '', priority_name_2: '', priority_name_3: '', priority_name_4: '' })
}

/**
 * The value to store after changing one workspace's names (priority-names-per-workspace
 * D1): other workspaces' entries copied as they are, so names another device gave a
 * workspace this one has not seen survive; all-empty entries dropped; keys sorted;
 * '' when no workspace has a name.
 */
export function workspacePriorityNamesValue(names: WorkspacePriorityNames): string {
  const out: Record<string, readonly string[]> = {}
  for (const key of Object.keys(names).sort()) {
    if (names[key].some(Boolean)) out[key] = names[key]
  }
  return Object.keys(out).length > 0 ? JSON.stringify(out) : ''
}

/** Names one level in one workspace; an empty name inherits the general one. Nothing is written without a workspace. */
export async function setWorkspacePriorityName(row: Partial<UserPrefs> | null | undefined, workspace: string, n: 1 | 2 | 3 | 4, text: string): Promise<void> {
  if (!workspace) return
  const all = readWorkspacePriorityNames(row)
  const own = [...(all[workspace] ?? ['', '', '', ''])]
  own[n - 1] = priorityNameValue(text)
  return mutate('user_prefs', USER_PREFS_ID, { workspace_priority_names: workspacePriorityNamesValue({ ...all, [workspace]: own }) })
}

/** Reset in one workspace: its four levels inherit the general names again, other workspaces unchanged. */
export async function resetWorkspacePriorityNames(row: Partial<UserPrefs> | null | undefined, workspace: string): Promise<void> {
  if (!workspace) return
  const all = readWorkspacePriorityNames(row)
  if (!all[workspace]) return
  return mutate('user_prefs', USER_PREFS_ID, { workspace_priority_names: workspacePriorityNamesValue({ ...all, [workspace]: ['', '', '', ''] }) })
}
