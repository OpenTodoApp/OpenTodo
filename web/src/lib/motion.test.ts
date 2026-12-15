// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { motionMs } from './motion'

describe('motionMs', () => {
  afterEach(() => document.documentElement.removeAttribute('style'))

  it('reads the step from the root', () => {
    document.documentElement.style.setProperty('--duration-moment', '400ms')
    document.documentElement.style.setProperty('--duration-emphasis', '0.25s')
    expect(motionMs('moment')).toBe(400)
    expect(motionMs('emphasis')).toBe(250)
  })

  it('is zero under no motion', () => {
    document.documentElement.style.setProperty('--duration-moment', '0ms')
    expect(motionMs('moment')).toBe(0)
  })

  it('falls back to the stylesheet values without the stylesheet', () => {
    expect(motionMs('ui')).toBe(120)
  })
})
