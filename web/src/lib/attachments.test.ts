import { beforeEach, describe, expect, it, vi } from 'vitest'

const uploads: string[] = []
const bodies = new Map<string, Blob>()
let answer: (id: string) => { status: number; code?: string; message?: string } = () => ({ status: 204 })
vi.mock('./api', () => {
  class ApiError extends Error {
    constructor(public status: number, public code: string, message: string) {
      super(message)
    }
  }
  return {
    api: {
      uploadAttachment: vi.fn(async (id: string, blob: Blob) => {
        uploads.push(id)
        bodies.set(id, blob)
        return answer(id)
      }),
      me: vi.fn(async () => ({ attachments: { enabled: true, max_file_bytes: 1000, quota_bytes: 0, used_bytes: 0 } })),
      putEncryptionKeys: vi.fn(async (r: unknown) => ({ keys: r })),
    },
    ApiError,
    isNetworkError: (err: unknown) => err instanceof TypeError,
  }
})

import { AttachmentError, cleanName, commitFiles, firstLinkOf, planFiles, queueFiles, queueLink, removeAttachment, restoreAttachment, resumeFileMigration, runFileMigration, runUploader, stateOf } from './attachments'
import { openAttachment } from './attachmentOpen'
import { decryptFile } from './crypto'
import { currentKey, enableEncryption, encryptionSnapshot, forgetMemoryKeys, onEncryptionChange } from './e2ee'
import { db, setMeta, useDatabase } from './db'
import { applyOps, createTask, mutate, resetDeviceId } from './ops'
import { prepareOutgoing } from './e2eeSync'
import { removeLocally } from './trash'
import type { Attachment, Op } from './types'
import { nextMillisecond } from '../test/clock'

let n = 0
beforeEach(async () => {
  useDatabase(`attachments-${Date.now()}-${n++}`)
  resetDeviceId()
  uploads.length = 0
  answer = () => ({ status: 204 })
  await setMeta('userId', 'u1')
  await setMeta('attachmentLimits', { enabled: true, max_file_bytes: 1000, quota_bytes: 0, used_bytes: 0 })
})

const file = (name: string, body = 'hello', type = 'text/plain') => new File([body], name, { type })

/** What the sync loop does before the uploader runs: the outbox went out. */
const syncRound = () => db.outbox.clear()

describe('attachment data layer', () => {
  it('applies remote attachment ops and drops rows and bytes when the task is purged', async () => {
    const op = (field: string, value: unknown): Op => ({ id: `${field}-1`, entity: 'attachment', entityId: 'a1', field, value, ts: 10, device: 'other' })
    await applyOps([op('task_id', 't1'), op('name', 'Q3.pdf'), op('size', 12), op('uploaded_at', 99), op('author_id', 'u2')])
    const row = await db.attachments.get('a1')
    expect(row).toMatchObject({ task_id: 't1', name: 'Q3.pdf', size: 12, uploaded_at: 99, mime: 'application/octet-stream', comment_id: null })
    expect(stateOf(row!, undefined)).toBe('available')
    await db.attachmentBlobs.put({ id: 'a1', blob: new Blob(['x']), name: 'Q3.pdf', size: 1 })
    await removeLocally([{ entity: 'task', entityId: 't1' }], true)
    expect(await db.attachments.get('a1')).toBeUndefined()
    expect(await db.attachmentBlobs.get('a1')).toBeUndefined()
  })

  it('queues files as rows with their digest and keeps the bytes until upload', async () => {
    const task = await createTask({ title: 'Report' })
    const [id] = await queueFiles(task, [file('a/b.txt')])
    const row = await db.attachments.get(id)
    expect(row).toMatchObject({ task_id: task, name: 'a_b.txt', size: 5, mime: 'text/plain', author_id: 'u1', uploaded_at: null })
    expect(row!.sha256).toBe('2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824')
    expect(stateOf(row!, await db.attachmentBlobs.get(id))).toBe('uploading')
  })

  it('uploads three files in creation order after the ops went out, then drops the bytes', async () => {
    const task = await createTask({ title: 'Report' })
    const ids: string[] = []
    for (const name of ['1.txt', '2.txt', '3.txt']) {
      ids.push(...(await queueFiles(task, [file(name)])))
      await nextMillisecond()
    }
    await runUploader()
    expect(uploads).toEqual([])
    await syncRound()
    await runUploader()
    expect(uploads).toEqual(ids)
    expect(await db.attachmentBlobs.count()).toBe(0)
  })

  it('never uploads a file removed before upload and drops its bytes once the removal synced', async () => {
    const task = await createTask({ title: 'Report' })
    const [id] = await queueFiles(task, [file('gone.txt')])
    await removeAttachment(id)
    // An undo before the removal synced still has the bytes.
    expect(await db.attachmentBlobs.get(id)).toBeDefined()
    await syncRound()
    await runUploader()
    expect(uploads).toEqual([])
    expect(await db.attachmentBlobs.get(id)).toBeUndefined()
  })

  it('an undo right after removing keeps the file queued', async () => {
    const task = await createTask({ title: 'Report' })
    const [id] = await queueFiles(task, [file('back.txt')])
    await removeAttachment(id)
    await restoreAttachment(id)
    await syncRound()
    await runUploader()
    expect(uploads).toEqual([id])
  })

  it('drops the bytes of a row the server refused', async () => {
    const task = await createTask({ title: 'Report' })
    const [id] = await queueFiles(task, [file('x.txt')])
    // A refused creation: sync drops the unconfirmed row.
    await db.attachments.delete(id)
    await syncRound()
    await runUploader()
    expect(uploads).toEqual([])
    expect(await db.attachmentBlobs.get(id)).toBeUndefined()
  })

  it('keeps a file over the total waiting with the reason', async () => {
    const task = await createTask({ title: 'Report' })
    const [id] = await queueFiles(task, [file('big.txt')])
    answer = () => ({ status: 403, code: 'quota_exceeded', message: 'this upload would go over your 1 MB of attachments' })
    await syncRound()
    await runUploader()
    const blob = await db.attachmentBlobs.get(id)
    expect(blob?.reason).toContain('go over')
    expect(stateOf((await db.attachments.get(id))!, blob)).toBe('waiting')
  })

  it('waits for the next round when the server has no row yet', async () => {
    const task = await createTask({ title: 'Report' })
    const [a, b] = await queueFiles(task, [file('1.txt'), file('2.txt')])
    answer = () => ({ status: 404 })
    await syncRound()
    await runUploader()
    expect(uploads).toEqual([a])
    answer = () => ({ status: 204 })
    await runUploader()
    expect(uploads).toEqual([a, a, b])
  })

  it('refuses files over the limit before writing anything', async () => {
    const task = await createTask({ title: 'Report' })
    await expect(planFiles(task, [file('huge.bin', 'x'.repeat(2000))])).rejects.toBeInstanceOf(AttachmentError)
    await setMeta('attachmentLimits', { enabled: false, max_file_bytes: 1000, quota_bytes: 0, used_bytes: 0 })
    await expect(planFiles(task, [file('a.txt')])).rejects.toMatchObject({ code: 'disabled' })
    expect(await db.attachments.count()).toBe(0)
  })

  it('writes a comment and its files in one batch', async () => {
    const task = await createTask({ title: 'Report' })
    await syncRound()
    const planned = await planFiles(task, [file('a.txt')], { commentId: 'c1' })
    await commitFiles(planned, [{ entity: 'comment', entityId: 'c1', patch: { task_id: task, author_id: 'u1', body: 'see attached', created_at: 1 } }])
    const ops = await db.outbox.toArray()
    expect(new Set(ops.map((o) => o.entity))).toEqual(new Set(['comment', 'attachment']))
    expect((await db.attachments.get(planned[0].blob.id))?.comment_id).toBe('c1')
  })

  it('adds http(s) links only', async () => {
    const task = await createTask({ title: 'Report' })
    const id = await queueLink(task, 'https://example.com/spec/')
    expect(await db.attachments.get(id)).toMatchObject({ url: 'https://example.com/spec/', name: 'example.com', size: 0 })
    await expect(queueLink(task, 'javascript:alert(1)')).rejects.toMatchObject({ code: 'invalid' })
  })

  it('cleans names', () => {
    expect(cleanName(' ../etc\\passwd ')).toBe('.._etc_passwd')
    expect(cleanName('')).toBe('file')
    expect(cleanName('x'.repeat(300))).toHaveLength(255)
  })

  it('an encrypted account stores and uploads an envelope, and opening decrypts it', async () => {
    await enableEncryption('correct horse battery staple', { iterations: 1000 })
    try {
      const task = await createTask({ title: 'Private' })
      const [id] = await queueFiles(task, [file('secret.txt', 'the plan')])
      const row = (await db.attachments.get(id))!
      const blob = (await db.attachmentBlobs.get(id))!
      const head = new TextDecoder().decode(new Uint8Array(await blob.blob.slice(0, 5).arrayBuffer()))
      expect(head).toBe('OTAT1')
      expect(row.encrypted).toBe(true)
      expect(row.size).toBe(blob.blob.size)
      // The digest describes the envelope, never the plaintext.
      const plainDigest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('the plan')))].map((b) => b.toString(16).padStart(2, '0')).join('')
      expect(row.sha256).not.toBe(plainDigest)
      // Opening from the server: fetch the envelope and decrypt it here.
      const envelope = blob.blob
      await db.attachmentBlobs.delete(id)
      await db.attachments.update(id, { uploaded_at: 5 })
      let opened: Blob | null = null
      vi.stubGlobal('fetch', vi.fn(async () => new Response(envelope)))
      vi.stubGlobal('URL', Object.assign(Object.create(URL), { createObjectURL: (b: Blob) => { opened = b; return 'blob:x' }, revokeObjectURL: () => {} }))
      vi.stubGlobal('document', { createElement: () => ({ click: () => {} }) })
      // No early tab handed back (lib/attachmentOpen.ts): the decrypted file opens by the anchor.
      vi.stubGlobal('window', { open: () => null })
      await openAttachment((await db.attachments.get(id))!)
      expect(await opened!.text()).toBe('the plan')
      expect(opened!.type).toBe('text/plain')
    } finally {
      vi.unstubAllGlobals()
      forgetMemoryKeys()
    }
  })
})

// personal-stays-sealed D1: a project the device held as personal keeps its files encrypted.
describe('files of a project the device keeps sealed', () => {
  it('encrypts a file of a held project, and not of a shared one', async () => {
    await enableEncryption('correct horse battery staple', { iterations: 1000 })
    try {
      await mutate('project', 'home', { name: 'Home', position: 1, created_at: 1, deleted_at: null })
      const mine = await createTask({ title: 'Boiler', project_id: 'home' })
      // Uploading the project it created holds it as personal.
      await prepareOutgoing(await db.outbox.toArray())
      await db.memberships.bulkPut([
        { projectId: 'home', role: 'editor', ownerId: 'other', members: [] },
        { projectId: 'team', role: 'editor', ownerId: 'other', members: [] },
      ])
      const [a] = await queueFiles(mine, [file('plan.txt', 'the plan')])
      expect((await db.attachments.get(a))!.encrypted).toBe(true)
      // The bytes the uploader sends are the encrypted envelope.
      await syncRound()
      await runUploader()
      const sent = new Uint8Array(await bodies.get(a)!.arrayBuffer())
      expect(new TextDecoder().decode(sent.slice(0, 5))).toBe('OTAT1')
      expect(new TextDecoder().decode(sent)).not.toContain('the plan')
      await mutate('project', 'team', { name: 'Team', position: 2, created_at: 1, deleted_at: null })
      const theirs = await createTask({ title: 'Agenda', project_id: 'team' })
      const [b] = await queueFiles(theirs, [file('agenda.txt', 'the agenda')])
      expect((await db.attachments.get(b))!.encrypted).toBe(false)
    } finally {
      forgetMemoryKeys()
    }
  })
})

// attachment-client-hardening D3: a link attachment's address, decrypted on the
// device, never passed the server's URL check; only http(s) opens.
describe('opening a link attachment', () => {
  it('opens http(s) and nothing else', async () => {
    const opened: string[] = []
    vi.stubGlobal('window', { open: (u: string) => { opened.push(u) } })
    try {
      const link = (url: string) => ({ id: 'l', url } as unknown as Parameters<typeof openAttachment>[0])
      await openAttachment(link('https://example.com/a'))
      await openAttachment(link('javascript:alert(1)'))
      await openAttachment(link('data:text/html,x'))
      expect(opened).toEqual(['https://example.com/a'])
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe('file phase of the encryption migration', () => {
  /** Plaintext files already on the server (no local bytes), served by a mocked content route. */
  async function serverFiles(task: string, names: string[]) {
    const served = new Map<string, Blob>()
    for (const [i, name] of names.entries()) {
      const [id] = await queueFiles(task, [file(name, `body of ${name}`)])
      served.set(id, (await db.attachmentBlobs.get(id))!.blob)
      await db.attachmentBlobs.delete(id)
      await db.attachments.update(id, { uploaded_at: 10 + i })
    }
    return served
  }
  function route(served: Map<string, Blob>, failFor = new Set<string>()) {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const id = decodeURIComponent(url.split('/')[4])
      if (failFor.has(id)) throw new TypeError('network error')
      const b = served.get(id)
      return b ? new Response(b) : new Response('', { status: 404 })
    }))
  }

  it('enabling re-uploads each file encrypted as a new attachment and removes the plaintext one', async () => {
    const task = await createTask({ title: 'Inbox task' })
    const served = await serverFiles(task, ['a.txt', 'b.txt'])
    await enableEncryption('correct horse battery staple', { iterations: 1000 })
    route(served)
    const seen: string[] = []
    const off = onEncryptionChange(() => { const m = encryptionSnapshot().migration; if (m?.files) seen.push(`${m.done} of ${m.total}`) })
    try {
      await runFileMigration('encrypt')
      const rows = await db.attachments.toArray()
      const old = rows.filter((r) => served.has(r.id))
      const fresh = rows.filter((r) => !served.has(r.id)).sort((x, y) => (x.name < y.name ? -1 : 1))
      expect(old.every((r) => r.deleted_at)).toBe(true)
      expect(fresh.map((r) => [r.name, r.encrypted, r.deleted_at])).toEqual([['a.txt', true, null], ['b.txt', true, null]])
      const key = (await currentKey())!
      const env = (await db.attachmentBlobs.get(fresh[0].id))!.blob
      expect(await (await decryptFile(key, fresh[0].id, env)).text()).toBe('body of a.txt')
      expect(seen).toContain('2 of 2')
    } finally {
      off()
      vi.unstubAllGlobals()
      forgetMemoryKeys()
    }
  })

  it('stops when the network goes and resumes where it stopped', async () => {
    const task = await createTask({ title: 'Inbox task' })
    const served = await serverFiles(task, ['1.txt', '2.txt'])
    await enableEncryption('correct horse battery staple', { iterations: 1000 })
    const [, second] = [...served.keys()]
    route(served, new Set([second]))
    try {
      await expect(runFileMigration('encrypt')).rejects.toThrow()
      // The first file moved; the second keeps its old form.
      expect((await db.attachments.get(second))!.deleted_at).toBeNull()
      expect((await db.attachments.toArray()).filter((r) => r.encrypted && !r.deleted_at)).toHaveLength(1)
      route(served)
      await resumeFileMigration()
      expect((await db.attachments.get(second))!.deleted_at).not.toBeNull()
      expect((await db.attachments.toArray()).filter((r) => r.encrypted && !r.deleted_at).map((r) => r.name).sort()).toEqual(['1.txt', '2.txt'])
    } finally {
      vi.unstubAllGlobals()
      forgetMemoryKeys()
    }
  })

  it('disabling re-uploads encrypted files decrypted', async () => {
    await enableEncryption('correct horse battery staple', { iterations: 1000 })
    try {
      const task = await createTask({ title: 'Inbox task' })
      const [id] = await queueFiles(task, [file('secret.txt', 'the plan')])
      await db.attachments.update(id, { uploaded_at: 3 })
      await runFileMigration('decrypt')
      const fresh = (await db.attachments.toArray()).find((r) => r.id !== id)!
      expect(fresh.encrypted).toBe(false)
      expect(await (await db.attachmentBlobs.get(fresh.id))!.blob.text()).toBe('the plan')
      expect((await db.attachments.get(id))!.deleted_at).not.toBeNull()
    } finally {
      forgetMemoryKeys()
    }
  })
})


// A task's link in its row (row-link D1).
describe('firstLinkOf', () => {
  const link = (over: Partial<Attachment>): Attachment => ({
    id: 'a', task_id: 't', comment_id: null, author_id: 'u', name: 'example.org', mime: 'text/uri-list', size: 0, sha256: '',
    url: 'https://example.org/', encrypted: false, created_at: 1, uploaded_at: null, deleted_at: null, ...over,
  } as Attachment)

  it('keeps the earliest openable link of each task, never a comment\'s, a note\'s or a file', () => {
    const m = firstLinkOf([
      link({ id: 'late', created_at: 5, url: 'https://late.example/' }),
      link({ id: 'first', created_at: 2, url: 'https://first.example/', name: 'First' }),
      link({ id: 'gone', created_at: 1, url: 'https://gone.example/', deleted_at: 3 }),
      link({ id: 'comment', created_at: 0, url: 'https://comment.example/', comment_id: 'c' }),
      link({ id: 'file', created_at: 0, url: null, mime: 'image/png' }),
      link({ id: 'note', task_id: '', note_id: 'n', url: 'https://note.example/' } as Partial<Attachment>),
      // A decrypted value never passed the server's check: only http(s) shows.
      link({ id: 'js', task_id: 'u', created_at: 0, url: 'javascript:alert(1)' }),
    ])
    expect([...m]).toEqual([['t', { url: 'https://first.example/', name: 'First' }]])
  })

  it('counts a link to another app, which the row\'s chip opens for the viewer\'s list only (attachment-app-links)', () => {
    const m = firstLinkOf([link({ id: 'app', url: 'obsidian://open?vault=V&file=Note', name: 'Obsidian' })])
    expect(m.get('t')).toEqual({ url: 'obsidian://open?vault=V&file=Note', name: 'Obsidian' })
  })
})

describe('parseAttachmentLink (attachment-app-links)', () => {
  it('takes http(s) by its host and a link to another app as written, named after its scheme', async () => {
    const { parseAttachmentLink } = await import('./attachments')
    expect(parseAttachmentLink(' https://example.org/a ')).toEqual({ href: 'https://example.org/a', name: 'example.org' })
    expect(parseAttachmentLink('obsidian://open?vault=V&file=My%20Note')).toEqual({ href: 'obsidian://open?vault=V&file=My%20Note', name: 'Obsidian' })
    expect(parseAttachmentLink('Zotero://select/items/ABC')).toEqual({ href: 'Zotero://select/items/ABC', name: 'Zotero' })
    for (const no of ['javascript:alert(1)', 'data:text/html,x', 'file:///etc/passwd', 'example.org', 'zotero://select/\u202eA', 'https://']) {
      expect(parseAttachmentLink(no), no).toBeNull()
    }
  })
})

describe('isInlineType', () => {
  it('shows one plain media type and never a list a browser reads as HTML', async () => {
    const { isInlineType } = await import('./attachments')
    for (const ok of ['video/mp4', 'audio/mpeg', 'video/x-matroska', 'image/png', 'application/pdf', 'text/plain']) {
      expect(isInlineType(ok), ok).toBe(true)
    }
    for (const no of ['video/x,text/html', 'audio/mpeg,text/html', 'video/x text/html', 'text/html', 'image/svg+xml', 'video/']) {
      expect(isInlineType(no), no).toBe(false)
    }
  })
})
