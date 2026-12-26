// The person's look in each workspace (OpenSpec change workspace-look, design D2):
// a theme per side and a browser tab title, in two synced user_prefs fields, each a
// JSON object keyed by workspace id. A side or title left out follows Appearance.
// The theme overlay is applied to the preferences row before the theme choice is
// read, so everything after it (loading, the device cache, the bars) is unchanged.
// A writer keeps the entries of workspaces it does not know; a malformed value or
// entry reads as none and stays stored. The picture per workspace is device-only
// (backgroundPicture.ts). Writing is in workspaceLookEdit.ts, which only Settings loads.
import type { UserPrefs } from './types'

export type LookSide = 'light' | 'dark'

/** A workspace's own theme choices; a side left out follows Appearance. */
export interface WorkspaceThemes {
  light?: string
  dark?: string
}

/** A value theme_light / theme_dark accept: "" (the side's default) or a named theme. */
export const CHOICE = /^((builtin|user|instance):[a-z0-9-]{1,64})?$/
export const TITLE_MAX = 60

export function parseObject(raw: unknown): Record<string, unknown> {
  if (typeof raw !== 'string' || !raw) return {}
  try {
    const v: unknown = JSON.parse(raw)
    return v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {}
  } catch {
    return {}
  }
}

function readSides(v: unknown): WorkspaceThemes {
  if (!v || typeof v !== 'object') return {}
  const o = v as Record<string, unknown>
  const out: WorkspaceThemes = {}
  for (const side of ['light', 'dark'] as const) {
    const c = o[side]
    if (typeof c === 'string' && CHOICE.test(c)) out[side] = c
  }
  return out
}

/** The workspace's own theme choices (none for '' or All workspaces). */
export function workspaceThemes(row: Partial<UserPrefs> | null | undefined, workspaceId: string): WorkspaceThemes {
  if (!workspaceId) return {}
  return readSides(parseObject(row?.workspace_themes)[workspaceId])
}

/** The workspace's tab title, trimmed, or '' when it has none. */
export function workspaceTitle(row: Partial<UserPrefs> | null | undefined, workspaceId: string): string {
  if (!workspaceId) return ''
  const v = parseObject(row?.workspace_titles)[workspaceId]
  return typeof v === 'string' ? v.trim().slice(0, TITLE_MAX) : ''
}

/** The row with the workspace's theme choices in place of Appearance's (design D2); the row itself is not changed. */
export function withWorkspaceThemes<T extends Partial<UserPrefs>>(row: T, workspaceId: string): T {
  const own = workspaceThemes(row, workspaceId)
  if (own.light === undefined && own.dark === undefined) return row
  return {
    ...row,
    ...(own.light !== undefined ? { theme_light: own.light } : {}),
    ...(own.dark !== undefined ? { theme_dark: own.dark } : {}),
  }
}
