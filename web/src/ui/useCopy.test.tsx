// @vitest-environment happy-dom
// The one copy state (useCopy) and its button: copied, refused, reset after a while or
// when the text changes, and no timer left behind on unmount.
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { copyText } from '../lib/clipboard'
import { CopyButton } from './CopyButton'
import { click, render } from './test-utils'
import { type CopyState, useCopy } from './useCopy'

vi.mock('../lib/clipboard', () => ({ copyText: vi.fn(async () => undefined) }))
const clipboard = vi.mocked(copyText)

let state: CopyState
function Probe({ resetMs }: { resetMs?: number }) {
  state = useCopy({ resetMs })
  return null
}

beforeEach(() => {
  clipboard.mockReset()
  clipboard.mockResolvedValue(undefined)
})
afterEach(() => vi.useRealTimers())

describe('useCopy', () => {
  it('says copied, with the target, and stays without resetMs until reset', async () => {
    await render(<Probe />)
    let ok = false
    await act(async () => { ok = await state.copy('https://x/invite', 'i1') })
    expect(ok).toBe(true)
    expect(clipboard).toHaveBeenCalledWith('https://x/invite')
    expect([state.copied, state.failed, state.target]).toEqual([true, false, 'i1'])
    await act(async () => state.reset())
    expect([state.copied, state.failed, state.target]).toEqual([false, false, null])
  })

  it('copies what a function resolves to', async () => {
    await render(<Probe />)
    await act(async () => { await state.copy(async () => 'answer') })
    expect(clipboard).toHaveBeenCalledWith('answer')
    expect(state.copied).toBe(true)
  })

  it('reports a refused copy, and a later copy that works clears it', async () => {
    clipboard.mockRejectedValueOnce(new Error('clipboard unavailable'))
    await render(<Probe />)
    let ok = true
    await act(async () => { ok = await state.copy('x') })
    expect(ok).toBe(false)
    expect([state.copied, state.failed]).toEqual([false, true])
    await act(async () => { await state.copy('x') })
    expect([state.copied, state.failed]).toEqual([true, false])
  })

  it('treats a text function that throws as refused', async () => {
    await render(<Probe />)
    await act(async () => { await state.copy(() => { throw new Error('gone') }) })
    expect(clipboard).not.toHaveBeenCalled()
    expect(state.failed).toBe(true)
  })

  it('resets after resetMs, counted from the latest copy', async () => {
    vi.useFakeTimers()
    await render(<Probe resetMs={2000} />)
    await act(async () => { await state.copy('a') })
    await act(async () => { vi.advanceTimersByTime(1500) })
    await act(async () => { await state.copy('b') })
    await act(async () => { vi.advanceTimersByTime(1500) })
    expect(state.copied).toBe(true)
    await act(async () => { vi.advanceTimersByTime(500) })
    expect(state.copied).toBe(false)
  })

  it('leaves no timer behind on unmount, nor when a copy settles after it', async () => {
    vi.useFakeTimers()
    const r = await render(<Probe resetMs={2000} />)
    await act(async () => { await state.copy('a') })
    expect(vi.getTimerCount()).toBe(1)
    await r.unmount()
    expect(vi.getTimerCount()).toBe(0)

    let settle!: () => void
    clipboard.mockImplementationOnce(() => new Promise<void>((ok) => { settle = ok }))
    const r2 = await render(<Probe resetMs={2000} />)
    let pending!: Promise<boolean>
    act(() => { pending = state.copy('b') })
    await r2.unmount()
    settle()
    expect(await pending).toBe(true)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('drops a copy still in flight on reset, and its timer', async () => {
    vi.useFakeTimers()
    let settle!: () => void
    clipboard.mockImplementationOnce(() => new Promise<void>((ok) => { settle = ok }))
    await render(<Probe resetMs={2000} />)
    let pending!: Promise<boolean>
    act(() => { pending = state.copy('old address') })
    await act(async () => state.reset())
    await act(async () => { settle(); await pending })
    expect([state.copied, state.failed, state.target]).toEqual([false, false, null])
    expect(vi.getTimerCount()).toBe(0)

    await act(async () => { await state.copy('new address') })
    expect(state.copied).toBe(true)
    await act(async () => state.reset())
    expect(vi.getTimerCount()).toBe(0)
  })

  it('ends on the latest copy when an earlier one settles after it', async () => {
    let settleA!: () => void
    clipboard.mockImplementationOnce(() => new Promise<void>((ok) => { settleA = ok }))
    await render(<Probe />)
    let a!: Promise<boolean>
    act(() => { a = state.copy('link A', 'A') })
    await act(async () => { await state.copy('link B', 'B') })
    expect([state.copied, state.target]).toEqual([true, 'B'])
    await act(async () => { settleA(); await a })
    expect([state.copied, state.target]).toEqual([true, 'B'])
  })

  it('keeps copy and reset the same functions across renders', async () => {
    const r = await render(<Probe />)
    const { copy, reset } = state
    await act(async () => { await state.copy('a') })
    await r.rerender(<Probe />)
    expect(state.copy).toBe(copy)
    expect(state.reset).toBe(reset)
  })
})

describe('CopyButton', () => {
  it('says Copied once copied and its name again when the text changes', async () => {
    const r = await render(<CopyButton text="one">Copy link</CopyButton>)
    const button = r.container.querySelector('button')!
    expect(button.textContent).toBe('Copy link')
    await click(button)
    await act(async () => {})
    expect(button.textContent).toBe('Copied')
    await r.rerender(<CopyButton text="two">Copy link</CopyButton>)
    expect(button.textContent).toBe('Copy link')
  })

  it('reports a refusal through onCopy and keeps its name', async () => {
    clipboard.mockRejectedValueOnce(new Error('clipboard unavailable'))
    const onCopy = vi.fn()
    const r = await render(<CopyButton text="x" copiedLabel="Copied." onCopy={onCopy}>Copy diagnostics</CopyButton>)
    const button = r.container.querySelector('button')!
    await click(button)
    await act(async () => {})
    expect(onCopy).toHaveBeenCalledWith(false)
    expect(button.textContent).toBe('Copy diagnostics')
    await click(button)
    await act(async () => {})
    expect(onCopy).toHaveBeenLastCalledWith(true)
    expect(button.textContent).toBe('Copied.')
  })
})
