// Work done a few milliseconds at a time in the page's idle moments, so a key pressed or a
// frame due meanwhile waits at most a slice: the command bar's warm-up (list-rendering-at-scale
// D6) and an open note's Nearby (issue #2326).

const idle = (fn: (deadline?: IdleDeadline) => void): (() => void) => {
  if (typeof requestIdleCallback === 'function') {
    const h = requestIdleCallback(fn)
    return () => cancelIdleCallback(h)
  }
  const h = setTimeout(fn, 50)
  return () => clearTimeout(h)
}

/**
 * Runs `step` in idle moments, slices of at most `sliceMs` at a time, until it returns false;
 * then `done`. `step` may do several units of work while `spent()` is false. Returns the cancel.
 */
export function inIdleSlices(step: (spent: () => boolean) => boolean, done: () => void, sliceMs = 4): () => void {
  let cancel = () => {}
  let stopped = false
  const run = (deadline?: IdleDeadline) => {
    const end = performance.now() + sliceMs
    const spent = () => performance.now() >= end || (!!deadline && deadline.timeRemaining() <= 1)
    let more = true
    while (more && !stopped && !spent()) more = step(spent)
    if (stopped) return
    if (more) cancel = idle(run)
    else done()
  }
  cancel = idle(run)
  return () => { stopped = true; cancel() }
}
