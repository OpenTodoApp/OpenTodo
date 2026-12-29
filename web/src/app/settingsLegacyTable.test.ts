// Old settings addresses (settings-see-and-try 3.2): every row of the legacy table opens
// a page that exists for an owner, and a card anchor names a card of the copy table.
import { describe, expect, it } from 'vitest'
import { SETTINGS_COPY } from '../lib/settingsCopy'
import type { User } from '../lib/types'
import { LEGACY_SUBPAGES, parseRoute, type SettingsSectionId } from './router'
import { resolvePage, resolveSection } from './settingsSections'

const owner: User = { id: 'u3', email: 'ada@example.com', name: 'Ada', role: 'owner', createdAt: 1 }

describe('legacy settings addresses (settings-see-and-try 3.2)', () => {
  it.each(Object.entries(LEGACY_SUBPAGES))('/settings/%s opens %s', (from, to) => {
    const [target, anchor] = to.split('#')
    const [section, page] = target.split('/')
    const route = parseRoute(`/settings/${from}`)
    expect(route).toEqual({ view: 'settings', section, page, ...(anchor ? { anchor } : {}) })
    const s = resolveSection(owner, section as SettingsSectionId)
    expect(s?.id, `section ${section}`).toBe(section)
    // A section whose pages fold into one lists none (visiblePages), but its page still exists.
    const own = (s!.pages ?? []).find((p) => p.id === page && (!p.visible || p.visible(owner, false)))
    expect(resolvePage(owner, s!, page, false)?.id ?? own?.id, `page ${target}`).toBe(page)
    if (anchor?.endsWith('-heading')) expect(SETTINGS_COPY, anchor).toHaveProperty(anchor.slice(0, -'-heading'.length))
  })
})
