import { describe, expect, it } from 'vitest'
import { distanceMetres, formatDistance, nearbyGroups } from './nearby'
import type { Place, Task } from './types'

const here = { lat: 45.4642, lon: 9.19 } // Milan, Piazza del Duomo

function task(id: string, location: Task['location'], extra: Partial<Task> = {}): Task {
  return { id, title: id, location, completed_at: null, deleted_at: null, project_id: null, labels: [], position: Number(id.replace(/\D/g, '')) || 0, ...extra } as Task
}

function place(id: string, name: string, lat: number, lon: number, extra: Partial<Place> = {}): Place {
  return { id, name, address: '', geo: { lat, lon }, position: 0, created_at: 0, deleted_at: null, ...extra } as Place
}

describe('distanceMetres', () => {
  it('measures a straight line on the globe', () => {
    // Duomo to Castello Sforzesco is about 1 km.
    const d = distanceMetres(here, { lat: 45.4705, lon: 9.1793 })
    expect(d).toBeGreaterThan(950)
    expect(d).toBeLessThan(1150)
    expect(distanceMetres(here, here)).toBe(0)
  })
})

describe('formatDistance', () => {
  it('reads metres under a kilometre and kilometres with one decimal under ten', () => {
    expect(formatDistance(347)).toBe('350 m')
    expect(formatDistance(3)).toBe('10 m')
    expect(formatDistance(1640)).toMatch(/^1[.,]6 km$/)
    expect(formatDistance(2000)).toBe('2 km')
    expect(formatDistance(12_400)).toBe('12 km')
  })
})

describe('nearbyGroups', () => {
  const gym = place('p1', 'Sport Center', 45.4660, 9.1900) // ~200 m
  const far = place('p2', 'Bergamo', 45.6983, 9.6773) // ~45 km
  const places = [gym, far]

  it('lists open tasks within the radius, nearest group first, grouped by saved location', () => {
    const tasks = [
      task('t2', { name: 'Shop', lat: 45.4700, lon: 9.2000 }), // ~1 km, own coordinates
      task('t1', { place_id: 'p1', name: 'old name', lat: 0, lon: 0 }),
      task('t3', { place_id: 'p1' }),
      task('t4', { place_id: 'p2' }),
      task('t5', { name: 'No coordinates' }),
    ]
    const groups = nearbyGroups(tasks, places, new Set(), 'me', here, 2000)
    expect(groups.map((g) => g.label)).toEqual(['Sport Center', 'Shop'])
    expect(groups[0].tasks.map((t) => t.id)).toEqual(['t1', 't3'])
    expect(groups[0].distance).toBeLessThan(300)
  })

  it('leaves out completed tasks, archived projects, encrypted locations and tasks someone else holds', () => {
    const tasks = [
      task('t1', { place_id: 'p1' }, { completed_at: 1 }),
      task('t2', { place_id: 'p1' }, { project_id: 'archived' }),
      task('t3', 'ciphertext' as unknown as Task['location']),
      task('t4', { place_id: 'p1' }, { assignee_id: 'someone' } as Partial<Task>),
      task('t5', { place_id: 'p1' }, { assignee_id: 'me' } as Partial<Task>),
    ]
    const groups = nearbyGroups(tasks, places, new Set(['archived']), 'me', here, 5000)
    expect(groups.flatMap((g) => g.tasks.map((t) => t.id))).toEqual(['t5'])
  })

  it('follows the saved location when it moves, and the snapshot when it is deleted', () => {
    const moved = place('p1', 'Sport Center', 45.6983, 9.6773)
    const linked = [task('t1', { place_id: 'p1', name: 'Gym', lat: 45.4660, lon: 9.19 })]
    expect(nearbyGroups(linked, [moved], new Set(), 'me', here, 5000)).toEqual([])
    const gone = place('p1', 'Sport Center', 45.6983, 9.6773, { deleted_at: 1 })
    expect(nearbyGroups(linked, [gone], new Set(), 'me', here, 5000).map((g) => g.label)).toEqual(['Gym'])
  })
})
