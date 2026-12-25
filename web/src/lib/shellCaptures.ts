// Lines added with Siri or a Shortcut (OpenSpec change apple-shortcuts, D1–D3): the iOS
// shell keeps each one in a queue, and the web app makes it a task here, with the capture's
// id as the task's id, then acknowledges it. A run stopped in between finds that task and
// only acknowledges, so a line becomes exactly one task. Loaded only where the shell lists
// `capture` (main.tsx).
import { db, getMeta } from './db'
import { currentKey, isEnabled, onEncryptionChange } from './e2ee'
import { preferredLanguages } from './i18n'
import { lineInput } from './lineInput'
import { resettable } from './moduleState'
import { loadQuickAddSettings, resolveLanguages } from './nlp'
import { createTask } from './ops'
import { ackCaptures, readCaptures, type ShellCapture } from './shell'
import { currentUserId } from './sharing'
import { FIRST_COPY_META, onSyncStatus, syncSnapshot } from './sync'
import { preferredPlacement } from './userPrefs'
import { normalizeSpokenLine } from './voice/spoken'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Whether a task can be written now: someone is signed in, an encrypted account is unlocked
 * (its title is encrypted before it leaves), and the account's first copy is here, so the
 * line finds its projects, labels and settings.
 */
async function canFile(): Promise<boolean> {
  if (!(await currentUserId())) return false
  if ((await isEnabled()) && !(await currentKey())) return false
  const firstCopy = await getMeta<boolean | null>(FIRST_COPY_META, null)
  return firstCopy === false || (firstCopy === null && (await getMeta<number>('cursor', 0)) > 0)
}

async function file(capture: ShellCapture): Promise<void> {
  if (await db.tasks.get(capture.id)) return
  const projects = await db.projects.filter((p) => !p.deleted_at && !p.archived).toArray()
  const labels = await db.labels.filter((l) => !l.deleted_at).toArray()
  const said = capture.text.replace(/\s+/g, ' ').trim()
  const line = normalizeSpokenLine(said, resolveLanguages(loadQuickAddSettings(), preferredLanguages()), { projects, labels })
  // "Tomorrow" is the day after it was said, also when the phone files it later.
  const input = await lineInput(line, { at: capture.createdAt })
  await createTask({ project_id: null, ...input, placement: await preferredPlacement() }, new Date(capture.createdAt), capture.id)
}

let filing: Promise<void> | null = null
let again = false
resettable('shellCaptures', () => { filing = null; again = false })

/** Files every waiting capture; a call while one runs reads the queue once more after it. */
export function fileCaptures(): Promise<void> {
  if (filing) {
    again = true
    return filing
  }
  filing = (async () => {
    do {
      again = false
      if (!(await canFile())) return
      for (const capture of await readCaptures()) {
        // An entry that is no capture of the shell's is dropped; one that fails stays for the next time.
        if (UUID.test(capture.id) && capture.text.trim()) {
          try { await file(capture) } catch { continue }
        }
        ackCaptures([capture.id])
      }
    } while (again)
  })().finally(() => { filing = null })
  return filing
}

/** Files the queue at the start, when the app is shown, after each sync and once an encrypted account is unlocked (D3). */
export function startCaptures(): () => void {
  const run = () => void fileCaptures().catch(() => undefined)
  const onVisible = () => { if (document.visibilityState === 'visible') run() }
  document.addEventListener('visibilitychange', onVisible)
  let synced = syncSnapshot().lastSyncedAt
  const offSync = onSyncStatus(() => {
    const at = syncSnapshot().lastSyncedAt
    if (at === synced) return
    synced = at
    run()
  })
  const offEncryption = onEncryptionChange(run)
  run()
  return () => { document.removeEventListener('visibilitychange', onVisible); offSync(); offEncryption() }
}
