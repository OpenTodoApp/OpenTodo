import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { bootDefaultProjectViewMode, loadViewMode, saveViewMode } from './sections'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('default project layout', () => {
  it('opens projects as boards after the device boots, and keeps an explicit list choice', async () => {
    expect(await loadViewMode('p1')).toBe('list')
    await bootDefaultProjectViewMode()
    expect(await loadViewMode('p1')).toBe('board')
    await saveViewMode('p1', 'list')
    expect(await loadViewMode('p1')).toBe('list')
    expect(await loadViewMode('p2')).toBe('board')
  })
})
