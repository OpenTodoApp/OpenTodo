// @vitest-environment happy-dom
// General → Features (OpenSpec change settings-rethink, tasks 2.4 & 2.6).
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { useDatabase } from '../lib/db'
import { resetDeviceId } from '../lib/ops'
import type { User } from '../lib/types'
import { render, waitFor } from '../ui/test-utils'
import { FeaturesSettings } from './FeaturesSettings'
import { anchorTarget } from './settingsIndex'

/** The feature switches on General → Features, in order. */
const FEATURE_SWITCH_IDS = ['habits', 'time-sectors', 'objectives', 'energy-levels', 'billing', 'unlinked-mentions', 'formatting-button'] as const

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

  it('redirects old How you work switch anchors to General → Features', () => {
    for (const anchor of FEATURE_SWITCH_IDS) {
      expect(anchorTarget(member, 'account', anchor)).toEqual({
        section: 'general',
        page: 'features',
        anchor,
      })
    }
  })
})
