// Safari's Smart App Banner on a task's page (ios-app-banner): the service worker
// answers navigations from the cached page, so it adds the tag the server adds
// (internal/web/appbanner.go) to the pages it serves itself, naming its own origin.
// Both read paths and escape ids alike (the shared appBanner.vectors.json).

const APP_STORE_ID = '6832200428'

/** The task id of `/task/<id>`, decoded, or null: a trailing slash, an id holding a `/` (an escaped %2F too) or a deeper path gets no banner. */
export function taskPageId(pathname: string): string | null {
  const m = /^\/task\/([^/]+)$/.exec(pathname)
  if (!m) return null
  try {
    const id = decodeURIComponent(m[1])
    return id.includes('/') ? null : id
  } catch {
    return null
  }
}

/** The id escaped to unreserved characters only (A-Z a-z 0-9 - . _ ~), as Go's AppBannerArgument escapes it. */
const escapeId = (id: string) => encodeURIComponent(id).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)

const taskAddress = (origin: string, id: string, complete: boolean) => `${origin}/task/${escapeId(id)}${complete ? '?complete' : ''}`

/** A tap targets the official Android package. The install fallback learns nothing about the task. */
export function androidTaskIntent(page: URL, complete: boolean): string | null {
  const id = taskPageId(page.pathname)
  if (!id || page.username || page.password || !['https:', 'http:'].includes(page.protocol)) return null
  if (id === '.' || id === '..' || /[\\%\uFFFD]|\p{Cc}/u.test(id) || new TextEncoder().encode(id).length > 64) return null
  const argument = encodeURIComponent(taskAddress(page.origin, id, complete))
  const store = encodeURIComponent('https://play.google.com/store/apps/details?id=app.opentodo')
  return `intent://open?url=${argument}#Intent;scheme=opentodo;package=app.opentodo;S.browser_fallback_url=${store};end`
}

/**
 * The page with the banner right after `<head>`, opening the app at `origin`'s task `id`;
 * `complete`, for a page opened with `?complete`, hands that word alone to the app as well.
 */
export function withAppBanner(page: string, origin: string, id: string, complete = false): string {
  const i = page.indexOf('<head>')
  if (i < 0) return page
  const meta = `<meta name="apple-itunes-app" content="app-id=${APP_STORE_ID}, app-argument=${taskAddress(origin, id, complete)}">`
  const at = i + '<head>'.length
  return page.slice(0, at) + meta + page.slice(at)
}
