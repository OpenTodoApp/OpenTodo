// A new account's default workspace starts with the core only (OpenSpec change
// simple-core, issue #2746). Scripts that show or test the optional features turn
// them all on first, through the same PATCH as Settings → Workspaces → Features.
// `api(method, path, body)` is the script's own signed-in JSON caller.
export const ALL_FEATURES = Object.freeze({
  notes: true, calendar: true, habits: true, 'time-tracking': true, focus: true, routines: true, reviews: true, locations: true, sharing: true,
})

/** Turns every feature on in the caller's default workspace. */
export async function allFeaturesOn(api) {
  const { workspaces } = await api('GET', '/api/v1/workspaces')
  const ws = workspaces.find((w) => w.default)
  if (!ws) throw new Error('no default workspace')
  await api('PATCH', `/api/v1/workspaces/${encodeURIComponent(ws.id)}`, { features: ALL_FEATURES })
}

/** A JSON caller over a Playwright APIRequestContext, for scripts that have none. */
export function caller(request, base) {
  return async (method, path, body) => {
    const r = await request.fetch(base + path, { method, headers: { Origin: base, 'Content-Type': 'application/json' }, data: body === undefined ? undefined : JSON.stringify(body) })
    const text = await r.text()
    if (!r.ok()) throw new Error(`${method} ${path} → ${r.status()} ${text}`)
    return text ? JSON.parse(text) : null
  }
}
