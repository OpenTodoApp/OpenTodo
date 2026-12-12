// A recording in progress, kept on the device second by second (OpenSpec change
// voice-notes-capture, D3): when the tab is closed, the app crashes or the phone
// kills it, the next recording sheet offers to save what was recorded. The draft
// is on this device only, in a small IndexedDB database of its own, and is cleared
// on Done and Discard. Without IndexedDB nothing is kept and nothing fails.

const DB = 'opentodo-voice-draft'
const STORE = 'chunks'

interface Row { data: ArrayBuffer; type: string; ms: number; at: number }

export interface VoiceDraft {
  blob: Blob
  /** Recorded time, as of the last piece kept. */
  ms: number
  /** When the recording started (epoch ms). */
  at: number
}

function idb(): IDBFactory | undefined {
  return (globalThis as { indexedDB?: IDBFactory }).indexedDB
}

function open(): Promise<IDBDatabase | null> {
  const f = idb()
  if (!f) return Promise.resolve(null)
  return new Promise((resolve) => {
    const req = f.open(DB, 1)
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE, { autoIncrement: true }) }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => resolve(null)
    req.onblocked = () => resolve(null)
  })
}

function run<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | null> {
  return open().then((db) => new Promise<T | null>((resolve) => {
    if (!db) return resolve(null)
    try {
      const tx = db.transaction(STORE, mode)
      const req = work(tx.objectStore(STORE))
      tx.oncomplete = () => { db.close(); resolve(req ? req.result : null) }
      tx.onerror = tx.onabort = () => { db.close(); resolve(null) }
    } catch {
      db.close()
      resolve(null)
    }
  }))
}

/** Keeps one piece of the recording in progress. */
export async function keepPiece(piece: Blob, type: string, ms: number, at: number): Promise<void> {
  const data = await piece.arrayBuffer()
  await run('readwrite', (s) => { s.add({ data, type, ms, at } satisfies Row) })
}

/** The interrupted recording, or null. */
export async function readDraft(): Promise<VoiceDraft | null> {
  const rows = (await run<Row[]>('readonly', (s) => s.getAll() as IDBRequest<Row[]>)) ?? []
  if (rows.length === 0) return null
  const last = rows[rows.length - 1]
  const type = (rows[0].type || 'audio/webm').split(';')[0]
  return { blob: new Blob(rows.map((r) => r.data), { type }), ms: last.ms, at: rows[0].at }
}

/** Drops the draft (after Done, Discard, or saving or dropping a recovered one). */
export async function clearDraft(): Promise<void> {
  await run('readwrite', (s) => { s.clear() })
}
