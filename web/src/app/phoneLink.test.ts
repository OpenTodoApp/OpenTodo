// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest'
import type { Task } from '../lib/types'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  history.replaceState(null, '', '/')
  vi.doUnmock('../phone/PhoneChrome')
  vi.doUnmock('../phone/screens/PhoneTaskPage')
  vi.doUnmock('../phone/screens/PhoneHabits')
  vi.doUnmock('./habits/HabitPage')
})

it.each([
  ['/habits/read', false, ['chrome', 'habits']],
  ['/today?task=t1', false, ['chrome', 'task']],
  ['/?task=t1', false, ['chrome', 'task']],
  ['/task/t1', false, ['chrome', 'task']],
  ['/task/read', false, ['chrome', 'habit']],
  ['/?task=read', false, ['chrome', 'habit']],
  ['/today?task=read', false, ['chrome', 'habit']],
  ['/task/record', false, ['chrome', 'task']],
  ['/task/missing', false, ['chrome', 'task']],
  ['/task/read', true, []],
  ['/habits/read', true, []],
  ['/today', false, []],
] as const)('loads only the requested phone screen at %s (wide %s)', async (path, wide, expected) => {
  vi.resetModules()
  const loads: string[] = []
  vi.doMock('../phone/PhoneChrome', () => { loads.push('chrome'); return { PhoneChrome: () => null } })
  vi.doMock('../phone/screens/PhoneTaskPage', () => { loads.push('task'); return { PhoneTaskPage: () => null } })
  vi.doMock('../phone/screens/PhoneHabits', () => { loads.push('habits'); return { PhoneHabits: () => null } })
  vi.doMock('./habits/HabitPage', () => { loads.push('habit'); return { HabitPage: () => null } })
  history.replaceState(null, '', path)
  const { preloadPhoneLink } = await import('./Shell')
  const read = vi.spyOn(await import('../lib/localData'), 'getTask').mockImplementation(async (id) =>
    id === 'missing' ? undefined : { id, habit: id !== 't1', series_id: id === 'record' ? 'read' : null } as Task)
  vi.stubGlobal('matchMedia', () => ({ matches: wide }))
  await preloadPhoneLink()
  expect([...loads].sort()).toEqual(expected)
  if (wide || path === '/today' || path.startsWith('/habits')) expect(read).not.toHaveBeenCalled()
})
