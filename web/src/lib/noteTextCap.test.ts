// A note's projection fits the server's value cap in UTF-8 bytes
// (note-text-byte-cap): non-Latin text is measured as the server measures it,
// and no device publishes a pair the server would refuse, so a note over the
// cap never makes devices send a refused op round after round.
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import { DocTooLargeError, fitsTextValue, MAX_TEXT_VALUE, textValueBytes } from './docfields'
import { applyOps, createTask, getDeviceId, mutate, resetDeviceId } from './ops'
import { activeBody, decodeDoc, encodeDoc, newDoc, projectDoc, toModel, updateBody, type RNode } from './richtext'
import { forgetRejected } from './sharing'
import type { Op, Rejection, Task } from './types'

/** Refuses a `description` over MaxValueBytes as `invalid`, as internal/sync Validate does, and sends back its value. */
class Server {
  log: (Op & { seq: number })[] = []
  refused = 0
  sync(device: string, cursor: number, ops: Op[]) {
    const rejected: Rejection[] = []
    const restore: Op[] = []
    for (const op of ops) {
      if (op.field === 'description' && new TextEncoder().encode(JSON.stringify(op.value)).length > MAX_TEXT_VALUE) {
        rejected.push({ id: op.id, reason: 'invalid' })
        const current = this.log.filter((o) => o.entity === op.entity && o.entityId === op.entityId && o.field === op.field).at(-1)
        if (current) restore.push(current)
        this.refused++
        continue
      }
      if (!this.log.some((o) => o.id === op.id)) this.log.push({ ...op, seq: this.log.length + 1 })
    }
    return { ops: [...restore, ...this.log.filter((o) => o.seq > cursor && o.device !== device)], cursor: this.log.length, rejected }
  }
  push(op: Omit<Op, 'id'>) {
    this.log.push({ ...op, id: crypto.randomUUID(), seq: this.log.length + 1 })
  }
}

interface Device { name: string; cursor: number }
let run = 0
let server: Server
const device = (name: string): Device => ({ name: `textcap-${name}-${run}`, cursor: 0 })

async function on<T>(dev: Device, fn: () => Promise<T>): Promise<T> {
  useDatabase(dev.name)
  resetDeviceId()
  await getDeviceId()
  return fn()
}

/** One exchange as lib/sync.ts does it: send the outbox, end refused ops, apply what comes back. */
async function sync(dev: Device): Promise<number> {
  return on(dev, async () => {
    const out = await db.outbox.orderBy('local').toArray()
    const sent = out.map(({ local: _l, ...op }) => op)
    const res = server.sync(await getDeviceId(), dev.cursor, sent)
    await db.outbox.bulkDelete(out.map((o) => o.local as number))
    await forgetRejected(sent, res.rejected)
    await applyOps(res.ops)
    dev.cursor = res.cursor
    return out.length
  })
}

/** Exchanges until no device has anything to send; throws when they never settle. */
async function settle(list: Device[]): Promise<void> {
  for (let round = 1; round <= 12; round++) {
    let sent = 0
    for (const d of list) sent += await sync(d)
    for (const d of list) sent += await on(d, () => db.outbox.count())
    if (sent === 0) return
  }
  throw new Error('devices did not settle')
}

const para = (text: string): RNode => ({ type: 'paragraph', attrs: {}, runs: [{ text, marks: {} }] })
const docOf = (...texts: string[]) => {
  const doc = newDoc()
  doc.transact(() => updateBody(activeBody(doc), texts.map(para)))
  return encodeDoc(doc)
}
const read = (dev: Device, id: string) => on(dev, async () => (await db.tasks.get(id)) as Task)

/** Adds a paragraph at the end of the note, as the editor would. */
async function addParagraph(dev: Device, id: string, text: string): Promise<void> {
  await on(dev, async () => {
    const doc = decodeDoc(((await db.tasks.get(id)) as Task).notes_doc ?? '') ?? newDoc()
    const body = activeBody(doc)
    doc.transact(() => updateBody(body, [...toModel(body), para(text)]))
    await mutate('task', id, { notes_doc: encodeDoc(doc) })
  })
}

// 30,000 Cyrillic letters: 60 KB in UTF-8, fewer than 64 K UTF-16 code units.
const CYRILLIC = 'я'.repeat(30_000)
const MORE = 'ж'.repeat(5_000)

describe('note text cap in UTF-8 bytes', () => {
  beforeEach(() => {
    run++
    server = new Server()
  })

  it('measures a value as the server does', () => {
    expect(JSON.stringify(CYRILLIC + MORE).length).toBeLessThan(MAX_TEXT_VALUE)
    expect(textValueBytes(CYRILLIC + MORE)).toBe(2 * 35_000 + 2)
    expect(fitsTextValue(CYRILLIC)).toBe(true)
    expect(fitsTextValue(CYRILLIC + MORE)).toBe(false)
  })

  it('refuses a local edit whose non-Latin projection is over the cap, and writes nothing', async () => {
    const a = device('edit')
    const id = await on(a, () => createTask({ title: 'Diary' }))
    await on(a, () => mutate('task', id, { notes_doc: docOf(CYRILLIC) }))
    const before = await on(a, () => db.outbox.count())
    await expect(on(a, () => mutate('task', id, { notes_doc: docOf(CYRILLIC, MORE) }))).rejects.toBeInstanceOf(DocTooLargeError)
    expect(await on(a, () => db.outbox.count())).toBe(before)
    expect((await read(a, id)).description).toBe(CYRILLIC)
  })

  it('leaves an append that would push the projection over the cap pending, without a refused round', async () => {
    const a = device('a')
    const b = device('b')
    const id = await on(a, () => createTask({ title: 'Diary' }))
    await on(a, () => mutate('task', id, { notes_doc: docOf(CYRILLIC) }))
    await settle([a, b])
    // A plain-text writer (MCP append_to_note) adds more non-Latin text.
    server.push({ entity: 'task', entityId: id, field: 'appends.x1', value: MORE, ts: Date.now() + 10_000, device: 'server' })
    await settle([a, b])
    expect(server.refused).toBe(0)
    for (const dev of [a, b]) {
      const t = await read(dev, id)
      expect(t.description).toBe(CYRILLIC)
      expect(t.appends?.x1).toBe(MORE)
    }
  })

  it('syncs the document of two offline edits whose merge is over the cap', async () => {
    const a = device('a')
    const b = device('b')
    const base = 'я'.repeat(25_000)
    const fromA = 'ж'.repeat(4_000)
    const fromB = 'ю'.repeat(4_000)
    const id = await on(a, () => createTask({ title: 'Diary' }))
    await on(a, () => mutate('task', id, { notes_doc: docOf(base) }))
    await settle([a, b])
    // Each edit fits alone (58 KB); together they come to about 66 KB.
    await addParagraph(a, id, fromA)
    await addParagraph(b, id, fromB)
    await settle([a, b])
    expect(server.refused).toBe(0)
    for (const dev of [a, b]) {
      const text = projectDoc((await read(dev, id)).notes_doc ?? '')
      expect(text).toContain(fromA)
      expect(text).toContain(fromB)
      expect(text).toContain(base)
    }
  })

  it('stops the loop for a note the server already holds over the cap', async () => {
    // What an earlier build left: an accepted document whose projection the
    // server refused, beside the last projection it accepted.
    const id = 'diary-1'
    const now = Date.now()
    server.push({ entity: 'task', entityId: id, field: 'title', value: 'Diary', ts: now - 2000, device: 'old' })
    server.push({ entity: 'task', entityId: id, field: 'description', value: CYRILLIC, ts: now - 1000, device: 'old' })
    server.push({ entity: 'task', entityId: id, field: 'notes_doc', value: docOf(CYRILLIC, MORE), ts: now, device: 'old' })
    const a = device('a')
    const b = device('b')
    await settle([a, b])
    expect(server.refused).toBe(0)
    // No text is lost: the document keeps all of it.
    const t = await read(a, id)
    expect(projectDoc(t.notes_doc ?? '')).toBe(`${CYRILLIC}\n\n${MORE}`)
    expect(t.description).toBe(CYRILLIC)
  })
})
