// Whether a launch opens a route (native-today-android 3.2): the frame keeps its cold-start
// picture only of such a screen.
import { describe, expect, it } from 'vitest'
import { launchOpens } from './startView'

describe('launchOpens', () => {
  it('matches the start view, any list under Last used, and says nothing while unknown', () => {
    expect(launchOpens('/inbox', '/inbox')).toBe(true)
    expect(launchOpens('/today', '/inbox')).toBe(false)
    expect(launchOpens('/today', 'last')).toBe(true)
    expect(launchOpens('/task/abc', 'last')).toBe(false)
    expect(launchOpens('/today', null)).toBeUndefined()
  })
})
