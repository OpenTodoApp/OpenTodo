// Writing the person's look per workspace (workspace-look D2), loaded with Settings only.
import { db } from './db'
import { mutate } from './ops'
import type { UserPrefs } from './types'
import { USER_PREFS_ID } from './userPrefs'
import { CHOICE, parseObject, TITLE_MAX, workspaceThemes, type LookSide, type WorkspaceThemes } from './workspaceLook'

/** Sets one entry of a JSON object field, keeping every other entry as stored; `undefined` drops it, "" when none is left. */
function setEntry(raw: unknown, key: string, value: unknown): string {
  const o = { ...parseObject(raw) }
  if (value === undefined) delete o[key]
  else o[key] = value
  const keys = Object.keys(o).sort()
  if (keys.length === 0) return ''
  return JSON.stringify(Object.fromEntries(keys.map((k) => [k, o[k]])))
}

/** The stored value after choosing a side's theme in a workspace; `null` follows Appearance again. */
export function themesValue(row: Partial<UserPrefs> | null | undefined, workspaceId: string, side: LookSide, choice: string | null): string {
  if (choice !== null && !CHOICE.test(choice)) throw new Error(`not a theme choice: ${choice}`)
  const now = workspaceThemes(row, workspaceId)
  const next: WorkspaceThemes = { ...now }
  if (choice === null) delete next[side]
  else next[side] = choice
  return setEntry(row?.workspace_themes, workspaceId, next.light === undefined && next.dark === undefined ? undefined : next)
}

/** The stored value after setting a workspace's tab title; empty drops it. */
export function titlesValue(row: Partial<UserPrefs> | null | undefined, workspaceId: string, title: string): string {
  const v = title.trim().slice(0, TITLE_MAX)
  return setEntry(row?.workspace_titles, workspaceId, v || undefined)
}

/** The row as stored now, so two quick writes never compute from the same old value. */
const storedRow = () => db.userPrefs.get(USER_PREFS_ID)

export async function setWorkspaceTheme(workspaceId: string, side: LookSide, choice: string | null): Promise<void> {
  const row = await storedRow()
  await mutate('user_prefs', USER_PREFS_ID, { workspace_themes: themesValue(row, workspaceId, side, choice) })
}

export async function setWorkspaceTitle(workspaceId: string, title: string): Promise<void> {
  const row = await storedRow()
  await mutate('user_prefs', USER_PREFS_ID, { workspace_titles: titlesValue(row, workspaceId, title) })
}

/** Drops the workspace's themes and title in one batch (Reset); the picture is dropped by the caller. */
export async function resetWorkspaceLook(workspaceId: string): Promise<void> {
  const row = await storedRow()
  await mutate('user_prefs', USER_PREFS_ID, {
    workspace_themes: setEntry(row?.workspace_themes, workspaceId, undefined),
    workspace_titles: setEntry(row?.workspace_titles, workspaceId, undefined),
  })
}
