// Saving a file the app made on the device (shell-repairs D1): the recovery key,
// recovery codes, an export of tracked time, a theme, a decrypted attachment.
// In a browser it is an anchor with `download`, as before. A web view ignores that,
// so in a shell that lists `files` the bytes go over the bridge in chunks and the
// shell opens the phone's save dialog. Every save in the app goes through here,
// imported where the user asks for the file, so it stays out of the first load.
import { resettable } from './moduleState'
import { has, shell } from './shell'
import type { ShellFileChunk } from '../generated/bridge'

/** `saved`: written (in a browser: handed to the browser). `cancelled`: the user closed the dialog. */
export type SaveResult = 'saved' | 'cancelled' | 'failed'

/** Bytes per bridge call, before base64. */
export const SAVE_CHUNK = 256 * 1024

/** One call of the bridge's `saveFile` (a chunk of the file `id`, in order; `last` ends it) comes from the bridge contract. */
export type { ShellFileChunk }

/** Dispatched on `window` when a save fails, `detail` the file's name: the app shows a notice (main.tsx). */
export const SAVE_FAILED_EVENT = 'opentodo:save-failed'

let seq = 0
resettable('saveFile', () => { seq = 0 })

function base64(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

/** The bridge calls for a file, in order (an empty file is one empty last chunk). */
export function fileChunks(bytes: Uint8Array, id: string, name: string, type: string, size = SAVE_CHUNK): ShellFileChunk[] {
  const out: ShellFileChunk[] = []
  for (let at = 0; at === 0 || at < bytes.length; at += size) {
    out.push({ id, name, type, data: base64(bytes.subarray(at, at + size)), last: at + size >= bytes.length })
  }
  return out
}

async function throughShell(blob: Blob, name: string): Promise<SaveResult> {
  const s = shell()
  if (!s?.saveFile) return 'failed'
  const id = `${Date.now().toString(36)}-${++seq}`
  const chunks = fileChunks(new Uint8Array(await blob.arrayBuffer()), id, name, blob.type)
  for (const c of chunks) {
    const answer = await s.saveFile(JSON.stringify(c))
    if (c.last) return answer === 'saved' || answer === 'cancelled' ? answer : 'failed'
    if (answer !== 'more') return 'failed'
  }
  return 'failed'
}

function throughAnchor(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/**
 * Save a file the user's server serves at `href` (same origin) as `name`, without holding
 * it in memory: an anchor with `download`, which a browser downloads and a shell turns into
 * its save dialog (iOS: WebKit's download; Android: the download listener).
 */
export function saveFromServer(href: string, name: string): void {
  const a = document.createElement('a')
  a.href = href
  a.download = name
  a.click()
}

/** Save `blob` as a file called `name`. Never throws; a failure dispatches `SAVE_FAILED_EVENT`. */
export async function saveFile(blob: Blob, name: string): Promise<SaveResult> {
  let result: SaveResult = 'saved'
  try {
    if (has('files')) result = await throughShell(blob, name)
    else throughAnchor(blob, name)
  } catch {
    result = 'failed'
  }
  if (result === 'failed') window.dispatchEvent(new CustomEvent(SAVE_FAILED_EVENT, { detail: name }))
  return result
}
