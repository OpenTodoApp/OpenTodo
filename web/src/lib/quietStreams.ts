// The page's long-lived streams (the sync wake-ups, the relay) close while the browser
// prints (GitHub issue #2767). Safari, before WebKit 325938@main, holds window.print()
// until every load of the page has finished, and an open EventSource never finishes:
// Print… opened the print sheet only once the stream dropped, for example when the tab
// was left. Each stream registers how it closes and opens again, and checks `quiet()`
// before it connects.

import { resettable } from './moduleState'

type Stream = { close: () => void; open: () => void }

const streams = new Set<Stream>()
let held = 0
// The streams stay registered: sync and relay register theirs when imported.
resettable('quietStreams', () => { held = 0 })

/** Registers a stream; returns the function that removes it. */
export function registerStream(stream: Stream): () => void {
  streams.add(stream)
  return () => { streams.delete(stream) }
}

/** Whether the streams are closed for a print: a stream does not connect meanwhile. */
export function quiet(): boolean {
  return held > 0
}

/** Closes every stream until the returned function is called (once), which opens them again. */
export function holdStreams(): () => void {
  held++
  for (const s of streams) s.close()
  let done = false
  return () => {
    if (done) return
    done = true
    held--
    if (!held) for (const s of streams) s.open()
  }
}
