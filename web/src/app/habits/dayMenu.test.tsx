// @vitest-environment happy-dom
// A past day's menu (#3509): picking the state the day already has clears it, as the
// week board's mark does, instead of writing the same state again.
import { describe, expect, it, vi } from 'vitest'
import { click, render, waitFor } from '../../ui/test-utils'
import { DayMenu } from './DayMenu'

async function pick(state: string, label: string) {
  const onPick = vi.fn()
  await render(<DayMenu cell={{ date: '2026-12-20', state: state as never }} label="20 December" onPick={onPick} trigger="20" />)
  await click(document.querySelector<HTMLElement>('[data-day="2026-12-20"]')!)
  await waitFor(() => document.querySelectorAll('[role="menuitemcheckbox"]').length > 0, 'the day menu')
  const item = [...document.querySelectorAll<HTMLElement>('[role="menuitemcheckbox"]')].find((x) => x.textContent?.includes(label))!
  await click(item)
  return onPick
}

describe('a past day menu', () => {
  it('Done on a done day clears it', async () => {
    expect(await pick('done', 'Done')).toHaveBeenCalledWith('clear')
  })
  it('Skipped on a skipped day clears it', async () => {
    expect(await pick('skipped', 'Skipped')).toHaveBeenCalledWith('clear')
  })
  it('Done on a missed day marks it done', async () => {
    expect(await pick('missed', 'Done')).toHaveBeenCalledWith('done')
  })
})
