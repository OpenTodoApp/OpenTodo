// @vitest-environment happy-dom
// The signed-in account's avatar keeps its initials where a list names the person "You"
// ("Du"), as the sidebar draws them: an activity run, a comment, a time entry.
import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it } from 'vitest'
import { act } from 'react'
import { setOwnName } from '../lib/avatars'
import { resetModuleState } from '../lib/moduleState'
import { render } from '../ui/test-utils'
import { PersonAvatar } from './PersonAvatar'

const initialsOf = (root: ParentNode) => root.querySelector('[data-hue]')!.getAttribute('data-initials')

describe('PersonAvatar', () => {
  afterEach(() => resetModuleState())

  it('draws the signed-in account\'s own initials when it is named "You"', async () => {
    setOwnName('u-ada', 'Ada Lovelace')
    const r = await render(<PersonAvatar id="u-ada" name="Du" />)
    expect(initialsOf(r.container)).toBe('AL')
  })

  it('keeps the given name for anyone else, and before the shell has named the account', async () => {
    setOwnName('u-ada', 'Ada Lovelace')
    const other = await render(<PersonAvatar id="u-anna" name="Anna Schmidt" />)
    expect(initialsOf(other.container)).toBe('AS')
    resetModuleState()
    const early = await render(<PersonAvatar id="u-ada" name="You" />)
    expect(initialsOf(early.container)).toBe('Y')
  })

  it('follows a renamed account', async () => {
    setOwnName('u-ada', 'Ada Lovelace')
    const r = await render(<PersonAvatar id="u-ada" name="You" />)
    await act(async () => setOwnName('u-ada', 'Ada King'))
    expect(initialsOf(r.container)).toBe('AK')
  })
})
