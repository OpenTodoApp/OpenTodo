// The ways to add a task from outside the app that work on this device, the fastest first
// (OpenSpec change fastest-capture, D2). Read from the shell and the browser: nothing is
// asked of the network, and nothing is kept.
import { encryptionSnapshot } from './e2ee'
import { has, olderThan, shell } from './shell'

export const CAPTURE_WAYS = ['notification', 'tile', 'widget', 'siri', 'control', 'lock', 'extension', 'buddy'] as const
export type CaptureWay = (typeof CAPTURE_WAYS)[number]

// The extension's listings, the same as in docs/capture.md.
export const CHROME_STORE_URL = 'https://chromewebstore.google.com/detail/opentodo-capture/aohlkamgjanbbmkobfhhemdbliadlned'
export const FIREFOX_STORE_URL = 'https://addons.mozilla.org/firefox/addon/opentodo-capture/'
export const BUDDY_URL = 'https://open-todo.app/get/community/buddy/'

const agent = () => (typeof navigator === 'undefined' ? '' : navigator.userAgent)

/** The extension's store for this browser; null where there is no extension (Safari). */
export function extensionStore(ua = agent()): string | null {
  if (/Firefox\//.test(ua)) return FIREFOX_STORE_URL
  return /Chrom(e|ium)\//.test(ua) ? CHROME_STORE_URL : null
}

/** Buddy's global shortcut on this computer. */
export function buddyKeys(ua = agent()): string {
  return /Mac/.test(ua) ? '⌘⇧Space' : 'Ctrl+Shift+Space'
}

/** A phone or a tablet: an iPad names itself a Mac, but has a touch screen. */
function handheld(ua: string): boolean {
  return /Android|iPhone|iPad|iPod|Mobi/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
}

/** The ways of this device, the fastest first; none where the device has no way of its own. */
export function captureWays(): CaptureWay[] {
  const s = shell()
  if (s?.platform === 'android') {
    const ways: CaptureWay[] = has('quick-add-notification') ? ['notification'] : []
    // The tile came with the app 1.29.0.
    if (!olderThan(s.app, '1.29.0')) ways.push('tile')
    return [...ways, 'widget']
  }
  if (s) return s.platform === 'ios' && has('capture') ? ['siri', 'control', 'lock'] : []
  const ua = agent()
  if (!ua || handheld(ua)) return []
  const ways: CaptureWay[] = extensionStore(ua) ? ['extension'] : []
  // Buddy cannot read an encrypted account, and does not run on ChromeOS.
  if (!encryptionSnapshot().enabled && /Mac|Windows|Linux/.test(ua)) ways.push('buddy')
  return ways
}
