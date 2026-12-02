// A long note keeps syncing and saving (note-followups): on an encrypted account
// the projection must fit the plaintext cap, a received merge never throws out
// of applyOps, and shortening a note still over the cap is saved.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import { DocTooLargeError } from './docfields'
import { publishEncryption } from './e2ee'
import { applyOps, createTask, getDeviceId, mutate, resetDeviceId } from './ops'
import { activeBody, decodeDoc, encodeDoc, newDoc, projectDoc, toModel, updateBody, type RNode } from './richtext'
import type { Op, Task } from './types'

const para = (text: string): RNode => ({ type: 'paragraph', attrs: {}, runs: [{ text, marks: {} }] })

/** The stored document of task `id` with its paragraphs replaced by `texts`, as the editor would write it. */
async function edited(id: string, texts: string[]): Promise<string> {
  const doc = decodeDoc(((await db.tasks.get(id)) as Task).notes_doc ?? '') ?? newDoc()
  doc.transact(() => updateBody(activeBody(doc), texts.map(para)))
  return encodeDoc(doc)
}

/** The stored document of task `id` with a paragraph added at the end. */
async function added(id: string, text: string): Promise<string> {
  const doc = decodeDoc(((await db.tasks.get(id)) as Task).notes_doc ?? '') ?? newDoc()
  const body = activeBody(doc)
  doc.transact(() => updateBody(body, [...toModel(body), para(text)]))
  return encodeDoc(doc)
}

const docOf = (...texts: string[]) => {
  const doc = newDoc()
  doc.transact(() => updateBody(activeBody(doc), texts.map(para)))
  return encodeDoc(doc)
}

let run = 0
let seq = 0
const op = (entityId: string, field: string, value: unknown, ts: number): Op => ({ id: `long-${run}-${++seq}`, entity: 'task', entityId, field, value, ts, device: 'other' })
const queued = async (id: string) => (await db.outbox.toArray()).filter((o) => o.entityId === id).map((o) => o.field)

describe('long notes (note-followups)', () => {
  beforeEach(async () => {
    run++
    useDatabase(`long-note-${run}`)
    resetDeviceId()
    await getDeviceId()
  })
  afterEach(() => publishEncryption({ enabled: false }))

  it('on an encrypted account, a merge whose projection is over the plaintext cap syncs its document alone', async () => {
    const id = await createTask({ title: 'Journal' })
    await mutate('task', id, { notes_doc: docOf('a'.repeat(30_000)) })
    const base = (await db.tasks.get(id)) as Task
    // Another device adds 12,000 bytes to the same base while this one adds
    // 12,000 more: each fits the 48,000-byte plaintext cap, the merge does not.
    const remote = await added(id, 'b'.repeat(12_000))
    await mutate('task', id, { notes_doc: await added(id, 'c'.repeat(12_000)) })
    await db.outbox.clear()
    publishEncryption({ enabled: true })
    const ts = (base._clock?.notes_doc?.ts ?? 0) + 60_000
    await expect(applyOps([op(id, 'notes_doc', remote, ts), op(id, 'description', projectDoc(remote), ts)])).resolves.toBeUndefined()
    // The merged document travels, its projection (about 54,000 bytes) does not.
    expect(await queued(id)).toEqual(['notes_doc'])
    const text = projectDoc((await db.tasks.get(id))?.notes_doc ?? '')
    expect(text).toContain('b'.repeat(12_000))
    expect(text).toContain('c'.repeat(12_000))
  })

  it('on an encrypted account, a received document over the plaintext cap is applied without a republish', async () => {
    const id = await createTask({ title: 'Journal' })
    await mutate('task', id, { notes_doc: docOf('a'.repeat(30_000)) })
    const remote = await added(id, 'b'.repeat(25_000))
    await db.outbox.clear()
    publishEncryption({ enabled: true })
    await expect(applyOps([op(id, 'notes_doc', remote, Date.now() + 60_000)])).resolves.toBeUndefined()
    expect(await queued(id)).toEqual([])
    expect((await db.tasks.get(id))?.notes_doc).toBe(remote)
  })

  it('a merge too large to publish never throws out of applyOps', async () => {
    const id = 'merge-too-large'
    const base = docOf('a'.repeat(100_000))
    const withB = decodeDoc(base)!
    const withC = decodeDoc(base)!
    for (const [doc, text] of [[withB, 'b'], [withC, 'c']] as const) {
      const body = activeBody(doc)
      doc.transact(() => updateBody(body, [...toModel(body), para(text.repeat(50_000))]))
    }
    const now = Date.now()
    await applyOps([op(id, 'title', 'Book', now - 2000), op(id, 'notes_doc', encodeDoc(withB), now - 1000)])
    // Each document fits 256 KB; their union does not, so it cannot be published.
    await expect(applyOps([op(id, 'notes_doc', encodeDoc(withC), now)])).resolves.toBeUndefined()
    expect(await queued(id)).toEqual([])
    expect((await db.tasks.get(id))?.notes_doc).toBe(encodeDoc(withC))
  })

  it('saves shortening a note that is still over the cap, and refuses making it longer', async () => {
    // A note the server holds over the cap: its document is ahead of the last
    // projection it accepted.
    const id = 'diary-short'
    const long = 'я'.repeat(30_000)
    const more = 'ж'.repeat(5_000)
    const now = Date.now()
    await applyOps([op(id, 'title', 'Diary', now - 2000), op(id, 'description', long, now - 1000), op(id, 'notes_doc', docOf(long, more), now)])
    await db.outbox.clear()
    // Deleting 2,000 letters leaves it over the cap: saved as the document alone.
    await mutate('task', id, { notes_doc: await edited(id, [long, 'ж'.repeat(3_000)]) })
    expect(await queued(id)).toEqual(['notes_doc'])
    expect(projectDoc((await db.tasks.get(id))?.notes_doc ?? '')).toBe(`${long}\n\n${'ж'.repeat(3_000)}`)
    // Typing more is refused and writes nothing.
    await expect(mutate('task', id, { notes_doc: await added(id, 'ю'.repeat(10)) })).rejects.toBeInstanceOf(DocTooLargeError)
    expect(await queued(id)).toEqual(['notes_doc'])
    // Once it fits again, the pair travels.
    await mutate('task', id, { notes_doc: await edited(id, [long]) })
    expect(await queued(id)).toEqual(['notes_doc', 'description'])
    expect((await db.tasks.get(id))?.description).toBe(long)
  })
})
