// The kit gallery's contact sheet (native-kit task 4.3): PNGs in, one sheet out.
import assert from 'node:assert/strict'
import { deflateSync } from 'node:zlib'
import { test } from 'node:test'
import { decodePng, encodePng, layout, parseName, scaleTo } from './contact-sheet.mjs'

const solid = (width, height, rgba) => {
  const pixels = Buffer.alloc(width * height * 4)
  for (let i = 0; i < width * height; i++) pixels.set(rgba, i * 4)
  return { width, height, pixels }
}

test('names read as state and variant on both platforms', () => {
  assert.deepEqual(parseName('task-row-dark-2.0x.png'), { state: 'task-row', variant: 'dark-2.0x' })
  assert.deepEqual(parseName('undo-toast-ipad-light-accessibility3.png'), { state: 'undo-toast', variant: 'ipad-light-accessibility3' })
  assert.equal(parseName('notes.txt'), null)
})

test('a PNG survives the round trip, and every filter decodes', () => {
  const img = solid(3, 2, [10, 20, 30, 255])
  img.pixels.set([200, 100, 50, 128], 4)
  assert.deepEqual(decodePng(encodePng(img)), img)
  // An RGB image with Sub, Up, Average and Paeth lines, filtered by hand.
  const rows = [[1, 10, 20, 30, 5, 5, 5], [2, 1, 1, 1, 2, 2, 2], [3, 0, 0, 0, 0, 0, 0], [4, 0, 0, 0, 1, 1, 1]]
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(2, 0); ihdr.writeUInt32BE(4, 4); ihdr[8] = 8; ihdr[9] = 2
  const png = encodePng(solid(1, 1, [0, 0, 0, 0]))
  const head = png.subarray(0, 8)
  const chunk = (kind, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
    // decodePng does not check CRCs.
    return Buffer.concat([len, Buffer.from(kind, 'latin1'), data, Buffer.alloc(4)])
  }
  const rgb = Buffer.concat([head, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(Buffer.from(rows.flat()))), chunk('IEND', Buffer.alloc(0))])
  const out = decodePng(rgb)
  const px = (x, y) => [...out.pixels.subarray((y * 2 + x) * 4, (y * 2 + x) * 4 + 4)]
  assert.deepEqual(px(0, 0), [10, 20, 30, 255])
  assert.deepEqual(px(1, 0), [15, 25, 35, 255]) // Sub
  assert.deepEqual(px(0, 1), [11, 21, 31, 255]) // Up
  assert.deepEqual(px(0, 2), [5, 10, 15, 255]) // Average: half of up
  assert.deepEqual(px(1, 2), [11, 18, 26, 255]) // Average of left (5, 10, 15) and up (17, 27, 37), floored
  assert.deepEqual(px(1, 3), [12, 19, 27, 255]) // Paeth: up (11, 18, 26) plus 1
})

test('a large shot is averaged down to the cell, never up', () => {
  const half = scaleTo(solid(4, 2, [100, 0, 0, 255]), 2)
  assert.equal(half.width, 2); assert.equal(half.height, 1)
  assert.equal(scaleTo(solid(2, 2, [0, 0, 0, 255]), 10).width, 2)
})

test('the sheet has a row per state and a column per variant, transparency over grey', () => {
  const shots = [
    { state: 'b', variant: 'light-1.0x', img: solid(4, 2, [255, 255, 255, 255]) },
    { state: 'b', variant: 'dark-1.0x', img: solid(4, 4, [0, 0, 0, 255]) },
    { state: 'a', variant: 'light-1.0x', img: solid(4, 2, [0, 0, 0, 0]) },
  ]
  const { states, variants, sheet } = layout(shots, 4)
  assert.deepEqual(states, ['b', 'a'])
  assert.deepEqual(variants, ['dark-1.0x', 'light-1.0x'])
  assert.equal(sheet.width, 8 + 2 * (4 + 8))
  assert.equal(sheet.height, 8 + (4 + 8) + (2 + 8))
  const at = (x, y) => [...sheet.pixels.subarray((y * sheet.width + x) * 4, (y * sheet.width + x) * 4 + 4)]
  assert.deepEqual(at(8, 8), [0, 0, 0, 255]) // b, dark
  assert.deepEqual(at(20, 8), [255, 255, 255, 255]) // b, light
  assert.deepEqual(at(20, 20), [0x88, 0x88, 0x88, 255]) // a, light: transparent
})
