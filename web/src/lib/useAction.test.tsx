// @vitest-environment happy-dom
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { render } from '../ui/test-utils'
import { ApiError } from './api'
import { errorText, messageOf } from './errorText'
import { useAction, type Action, type ActionOptions } from './useAction'

describe('errorText', () => {
  it('capitalises the server message, uses a code sentence, and words a network failure', () => {
    expect(errorText(new ApiError(400, 'unknown_code', 'url is required'))).toBe('Url is required')
    expect(errorText(new ApiError(400, 'unknown_code', 'url is required'), { capitalise: false })).toBe('url is required')
    expect(errorText(new ApiError(409, 'conflict', 'x'), { codes: { conflict: 'Busy.' } })).toBe('Busy.')
    expect(errorText(new ApiError(502, 'email_failed', 'smtp down'), { codes: { email_failed: (e) => `No: ${e.serverMessage}` } })).toBe('No: smtp down')
    expect(errorText(new TypeError('Failed to fetch'))).toBe('The server could not be reached.')
    expect(errorText(new TypeError('Failed to fetch'), { offline: 'Offline.' })).toBe('Offline.')
  })

  it('messageOf reads any thrown value', () => {
    expect(messageOf(new Error('boom'))).toBe('boom')
    expect(messageOf('plain')).toBe('plain')
  })
})

async function mount(options?: ActionOptions) {
  const box: { current: Action | null } = { current: null }
  function Probe() {
    box.current = useAction(options)
    return null
  }
  await render(<Probe />)
  return () => box.current!
}

describe('useAction', () => {
  it('is busy while the action runs and returns its value', async () => {
    const action = await mount()
    let finish: (v: number) => void = () => {}
    let pending!: Promise<number | undefined>
    await act(async () => { pending = action().run(() => new Promise<number>((r) => { finish = r })) })
    expect(action().busy).toBe(true)
    await act(async () => { finish(7) })
    expect(await pending).toBe(7)
    expect(action().busy).toBe(false)
    expect(action().error).toBeNull()
  })

  it('turns a failure into the error text; run resolves undefined, act rethrows', async () => {
    const seen: unknown[] = []
    let started = 0
    const action = await mount({ onStart: () => { started++ }, onError: (err) => seen.push(err) })
    const failure = new ApiError(400, 'invalid_input', 'bad thing')
    await act(async () => { expect(await action().run(() => Promise.reject(failure))).toBeUndefined() })
    expect(action().error).toBe(errorText(failure))
    expect(action().busy).toBe(false)
    expect(seen).toEqual([failure])
    await act(async () => { await expect(action().act(() => Promise.reject(failure))).rejects.toBe(failure) })
    expect(started).toBe(2)
    // The next attempt starts with the error cleared.
    await act(async () => { await action().run(async () => undefined) })
    expect(action().error).toBeNull()
  })

  it('ignores a call in the same tick as a running one; it settles with that run, resolving undefined', async () => {
    const action = await mount()
    let runs = 0
    let finish: () => void = () => {}
    const fn = () => { runs++; return new Promise<number>((r) => { finish = () => r(1) }) }
    let first!: Promise<number | undefined>
    let second!: Promise<number | undefined>
    await act(async () => {
      first = action().act(fn)
      second = action().act(fn)
    })
    expect(runs).toBe(1)
    let settled = false
    void second.then(() => { settled = true })
    await act(async () => {})
    expect(settled).toBe(false)
    await act(async () => { finish() })
    expect(await first).toBe(1)
    expect(await second).toBeUndefined()
    // Done: the next call runs.
    await act(async () => { await action().run(async () => { runs++ }) })
    expect(runs).toBe(2)
  })

  it('an ignored call fails with the running call', async () => {
    const action = await mount()
    const failure = new Error('no')
    let fail: () => void = () => {}
    let first!: Promise<unknown>
    let second!: Promise<unknown>
    await act(async () => {
      first = action().act(() => new Promise((_, reject) => { fail = () => reject(failure) }))
      second = action().act(async () => 'never')
    })
    const outcomes = Promise.allSettled([first, second])
    await act(async () => { fail() })
    expect((await outcomes).map((o) => (o.status === 'rejected' ? o.reason : o.value))).toEqual([failure, failure])
    expect(action().busy).toBe(false)
  })

  it('a throwing onStart fails the call and releases the guard', async () => {
    let throwing = true
    const action = await mount({ describe: messageOf, onStart: () => { if (throwing) throw new Error('start') } })
    await act(async () => { expect(await action().run(async () => 1)).toBeUndefined() })
    expect(action().busy).toBe(false)
    expect(action().error).toBe('start')
    throwing = false
    await act(async () => { expect(await action().run(async () => 2)).toBe(2) })
  })

  it('concurrent lets calls overlap', async () => {
    const action = await mount({ concurrent: true })
    let runs = 0
    await act(async () => { await Promise.all([action().run(async () => { runs++ }), action().run(async () => { runs++ })]) })
    expect(runs).toBe(2)
  })

  it('holdOnSuccess stays busy and ignores calls after a success', async () => {
    const action = await mount({ holdOnSuccess: true })
    let runs = 0
    await act(async () => { await action().run(async () => { runs++ }) })
    expect(action().busy).toBe(true)
    await act(async () => { expect(await action().run(async () => { runs++; return 1 })).toBeUndefined() })
    expect(runs).toBe(1)
    expect(action().busy).toBe(true)
  })

  it('a failure ends busy and releases the guard, holdOnSuccess or not', async () => {
    for (const holdOnSuccess of [false, true]) {
      const action = await mount({ holdOnSuccess })
      await act(async () => { await action().run(() => Promise.reject(new Error('no'))) })
      expect(action().busy).toBe(false)
      await act(async () => { expect(await action().run(async () => 2)).toBe(2) })
    }
  })

  it('leaves no error when describe returns null (a cancelled prompt)', async () => {
    const action = await mount({ describe: () => null })
    await act(async () => { await action().run(() => Promise.reject(new Error('cancelled'))) })
    expect(action().error).toBeNull()
  })
})
