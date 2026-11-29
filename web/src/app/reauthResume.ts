// Resuming an action after "Confirm with SSO" (OpenSpec `mfa`, sso-reauth-resume).
// The provider flow leaves the page, so the refused request cannot be repeated
// by the code that sent it. While a page runs a resumable action, choosing the
// provider remembers the action's name and its inputs for this tab; the server
// sends the browser back to the same Settings page with ?reauthenticated=1, and
// the page takes them once and runs the action again. The repeated request
// passes only because the session is fresh: nothing here stands in for that.
// Inputs are what the person chose (a name, a scope), never a password, code or
// other secret, which a page must not pass to `resumable`.
import { useEffect } from 'react'
import { takeQueryParam } from './sso'

const KEY = 'opentodo:reauth-resume'
/** As long as a provider flow may take (oidc.FlowTTL). */
const TTL_MS = 10 * 60_000
/** The Settings pages the server returns to (settingsReturnPath in internal/httpapi/oidc.go). */
const SETTINGS_PAGE = /^\/settings(\/[a-z0-9][a-z0-9-]{0,39}){1,2}$/

export type ResumeInput = Record<string, string | string[] | null>
interface Pending { action: string; input: ResumeInput }
interface Saved extends Pending { page: string; at: number }

let pending: Pending | null = null

/** Runs `fn` as the named action; "Confirm with SSO" meanwhile remembers it with `input`. */
export async function resumable<T>(action: string, input: ResumeInput, fn: () => Promise<T>): Promise<T> {
  const mine = { action, input }
  pending = mine
  try {
    return await fn()
  } finally {
    if (pending === mine) pending = null
  }
}

/** The page a provider re-authentication should return to, when the server accepts it. */
export function returnPage(path = typeof location === 'undefined' ? '' : location.pathname): string | null {
  return SETTINGS_PAGE.test(path) ? path : null
}

/** Called as the person chooses the provider: remembers the running action, or forgets an older one. */
export function rememberForResume(): void {
  const page = returnPage()
  try {
    if (pending && page) sessionStorage.setItem(KEY, JSON.stringify({ ...pending, page, at: Date.now() } satisfies Saved))
    else sessionStorage.removeItem(KEY)
  } catch {
    // Without storage the person lands on the same page and repeats the action.
  }
}

/**
 * The inputs of the named action when the provider has just re-authenticated
 * the session on the page that started it; each remembered action is taken once.
 */
export function takeResume(action: string): ResumeInput | null {
  let saved: Saved | null
  try {
    saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Saved | null
    if (saved?.action !== action) return null
    sessionStorage.removeItem(KEY)
  } catch {
    return null
  }
  const back = takeQueryParam('reauthenticated') !== null
  return back && saved.page === location.pathname && Date.now() - saved.at <= TTL_MS ? saved.input : null
}

/** Runs `run` once on mount with the inputs of the named action, when it is to resume. */
export function useResume(action: string, run: (input: ResumeInput) => void): void {
  useEffect(() => {
    const input = takeResume(action)
    if (input) run(input)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount only: the action resumes once, on the page it came back to
  }, [action])
}
