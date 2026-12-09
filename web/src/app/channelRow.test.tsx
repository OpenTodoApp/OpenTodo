// @vitest-environment happy-dom
// Settings → About in a shell with native surfaces (bridge-contract task 3.6): the version 2
// channel's state and its dropped messages, from the channel itself.
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ChannelRow } from './ChannelRow'
import { openShellChannel, resetShellChannel } from '../lib/shellChannel'
import { channelState } from '../lib/shellChannelState'

afterEach(() => {
  resetShellChannel()
  delete window.opentodoShellChannel
})

describe('the channel row', () => {
  it('shows nothing where the shell offers no channel', () => {
    expect(renderToStaticMarkup(<ChannelRow state={null} />)).toBe('')
  })

  it('says off until the channel opens', () => {
    const html = renderToStaticMarkup(<ChannelRow state={channelState()} />)
    expect(html).toContain('Native channel')
    expect(html).toContain('Off')
    expect(html).not.toContain('data-about-channel-dropped')
  })

  it('shows the open channel, its contract version and what it dropped by reason', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    window.opentodoShellChannel = { postMessage: () => {}, onmessage: null }
    const ch = openShellChannel({ capabilities: ['surfaces'], schema: 1 })!
    ch.receive('not json')
    ch.receive('{"v":2}')
    ch.receive('{"v":2}')
    const html = renderToStaticMarkup(<ChannelRow state={channelState()} />)
    expect(html).toContain('On · 1')
    expect(html).toContain('Dropped messages: json 1, invalid 2')
    resetShellChannel()
    expect(channelState()).toEqual({ open: false, schema: null, dropped: {} })
  })
})
