// @vitest-environment happy-dom
// Settings → Features (OpenSpec changes settings-rethink, settings-features-section).
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { useDatabase } from '../lib/db'
import { resetDeviceId } from '../lib/ops'
import type { User } from '../lib/types'
import { render, waitFor } from '../ui/test-utils'
import { FeaturesSettings } from './FeaturesSettings'
import { anchorTarget } from './settingsIndex'

/** The feature rows on Settings → Features, in order: Planning, then Tasks and notes. */
const FEATURE_SWITCH_IDS = ['habits', 'goals', 'objectives', 'time-sectors', 'energy-levels', 'billing', 'unlinked-mentions', 'formatting-button'] as const

const member: User = { id: 'u1', email: 'sam@example.com', name: 'Sam', role: 'member', createdAt: 1 }

let n = 0
beforeEach(() => {
  useDatabase(`features-settings-${Date.now()}-${n++}`)
  resetDeviceId()
})

describe('FeaturesSettings', () => {
  it('renders every feature switch in the specified order', async () => {
    const r = await render(<FeaturesSettings />)
    await waitFor(() => !!r.container.querySelector('#habits'))
    const ids = [...r.container.querySelectorAll('[id]')].map((el) => el.id).filter((id) => (FEATURE_SWITCH_IDS as readonly string[]).includes(id))
    expect(ids).toEqual([...FEATURE_SWITCH_IDS])
    await r.unmount()
  })

  it('gives each row its icon, and a Learn more that opens the feature\'s guide', async () => {
    const r = await render(<FeaturesSettings />)
    await waitFor(() => !!r.container.querySelector('#habits'))
    for (const id of FEATURE_SWITCH_IDS) {
      const row = r.container.querySelector(`#${id}`)!
      expect(row.querySelector('[data-setting-icon] svg'), id).not.toBeNull()
      expect(row.querySelector('[data-learn-more]')?.getAttribute('data-help-screen'), id).toBe(`features/${id}`)
      expect(row.querySelector(`#${id}-switch`), id).not.toBeNull()
    }
    const groups = [...r.container.querySelectorAll('[data-settings-card] h2')].map((h) => h.textContent)
    expect(groups).toEqual(['Planning', 'Tasks and notes'])
    await r.unmount()
  })

  it('redirects old How you work switch anchors to Features', () => {
    for (const anchor of FEATURE_SWITCH_IDS) {
      expect(anchorTarget(member, 'account', anchor)).toEqual({ section: 'features', anchor })
    }
  })
})
