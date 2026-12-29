// Moving circles by hand (#3935).
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import { moveCircle, saveCircle } from './circleActions'
import { getDeviceId, resetDeviceId } from './ops'
import { liveCircles } from './touch'
import { undoBatch } from './undo'

let n = 0
beforeEach(async () => {
  useDatabase(`circles-${Date.now()}-${n++}`)
  resetDeviceId()
  await getDeviceId()
})

const names = async () => liveCircles(await db.circles.toArray()).map((c) => c.name)

describe('moveCircle', () => {
  it('moves a circle up and down among the live ones, and Undo takes it back', async () => {
    for (const name of ['Family', 'Friends', 'Work']) await saveCircle(null, { name, color: '', every: 0, members: new Set() }, [])
    // Created in the same millisecond, they may share a position: the move still places them.
    const circles = liveCircles(await db.circles.toArray())
    const order = circles.map((c) => c.name)
    const work = circles.find((c) => c.name === order[2])!
    const r = await moveCircle(circles, work.id, -1)
    expect(await names()).toEqual([order[0], order[2], order[1]])
    await undoBatch(r!.entry!.id)
    expect(await names()).toEqual(order)
    expect(await moveCircle(liveCircles(await db.circles.toArray()), circles[0].id, -1)).toBeNull()
    await moveCircle(liveCircles(await db.circles.toArray()), circles[0].id, 1)
    expect(await names()).toEqual([order[1], order[0], order[2]])
  })
})
