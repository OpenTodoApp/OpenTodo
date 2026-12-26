// The person's look per workspace (workspace-look D2): reading and writing the two
// JSON fields keeps unknown entries, drops empty ones and reads anything malformed as none.
import { describe, expect, it } from 'vitest'
import { withWorkspaceThemes, workspaceThemes, workspaceTitle } from './workspaceLook'
import { themesValue, titlesValue } from './workspaceLookEdit'

describe('workspace themes', () => {
  it('overlays only the sides the workspace chose', () => {
    const row = { theme_light: 'builtin:paper', theme_dark: '', workspace_themes: JSON.stringify({ w1: { dark: 'builtin:night' } }) }
    expect(withWorkspaceThemes(row, 'w1')).toMatchObject({ theme_light: 'builtin:paper', theme_dark: 'builtin:night' })
    expect(withWorkspaceThemes(row, 'w2')).toBe(row)
    expect(withWorkspaceThemes(row, '')).toBe(row)
  })

  it('reads malformed values and entries as none', () => {
    expect(workspaceThemes({ workspace_themes: 'not json' }, 'w1')).toEqual({})
    expect(workspaceThemes({ workspace_themes: '[1]' }, 'w1')).toEqual({})
    expect(workspaceThemes({ workspace_themes: JSON.stringify({ w1: { light: 'http://x', dark: 3 } }) }, 'w1')).toEqual({})
    expect(workspaceThemes({ workspace_themes: JSON.stringify({ w1: { light: '' } }) }, 'w1')).toEqual({ light: '' })
  })

  it('keeps other workspaces and drops an entry left empty', () => {
    const row = { workspace_themes: JSON.stringify({ other: { light: 'user:abc' } }) }
    const one = themesValue(row, 'w1', 'dark', 'builtin:night')
    expect(JSON.parse(one)).toEqual({ other: { light: 'user:abc' }, w1: { dark: 'builtin:night' } })
    expect(JSON.parse(themesValue({ workspace_themes: one }, 'w1', 'dark', null))).toEqual({ other: { light: 'user:abc' } })
    expect(themesValue({ workspace_themes: JSON.stringify({ w1: { dark: 'builtin:night' } }) }, 'w1', 'dark', null)).toBe('')
    expect(() => themesValue(row, 'w1', 'dark', 'javascript:x')).toThrow()
  })
})

describe('workspace titles', () => {
  it('trims, caps and drops empty titles', () => {
    const v = titlesValue({ workspace_titles: JSON.stringify({ other: 'Home' }) }, 'w1', '  Work  ')
    expect(JSON.parse(v)).toEqual({ other: 'Home', w1: 'Work' })
    expect(workspaceTitle({ workspace_titles: v }, 'w1')).toBe('Work')
    expect(workspaceTitle({ workspace_titles: v }, '')).toBe('')
    expect(JSON.parse(titlesValue({ workspace_titles: v }, 'w1', '   '))).toEqual({ other: 'Home' })
    expect(workspaceTitle({ workspace_titles: titlesValue(null, 'w1', 'x'.repeat(80)) }, 'w1')).toHaveLength(60)
  })
})
