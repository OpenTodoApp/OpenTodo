// The OAuth authorize return (OpenSpec change mcp-oauth, design D5): a client sends
// the browser to /oauth/authorize, or the OpenTodo app to /app/sign-in
// (app-sign-in), which need a session and therefore send a
// signed-out browser here with the address to come back to. Read once, before the
// router touches the URL, and followed only when it is one of these two addresses
// of this server — anything else is dropped. A sign-in through an identity provider
// leaves the page and comes back without the parameter, so the address is also kept
// in this tab for ten minutes, and followed once.
import { useEffect, useState } from 'react'
import { readJSON, removeItem, writeJSON } from '../lib/deviceStorage'
import { consentPending } from './OAuthConsentHost'

const KEY = 'opentodo.oauthReturn'
/** As long as a provider flow may take (oidc.FlowTTL). */
const TTL_MS = 10 * 60_000

/** `address` when it is one of the two on this server, else null. */
function ownAddress(address: string): URL | null {
  try {
    const url = new URL(address, window.location.origin)
    return url.origin === window.location.origin && (url.pathname === '/oauth/authorize' || url.pathname === '/app/sign-in') ? url : null
  } catch {
    return null
  }
}

/** The address in `?oauth=`, kept for the way back from a provider, else the kept one. */
function addressToReturnTo(): string | null {
  const given = new URLSearchParams(window.location.search).get('oauth')
  if (given !== null) {
    if (ownAddress(given)) writeJSON(KEY, { address: given, at: Date.now() }, 'session')
    return given
  }
  // A confirmation is already waiting: an older kept address must not replace it.
  if (consentPending()) {
    removeItem(KEY, 'session')
    return null
  }
  const kept = readJSON<{ address?: unknown; at?: unknown } | null>(KEY, null, undefined, 'session')
  return typeof kept?.address === 'string' && typeof kept.at === 'number' && Date.now() - kept.at <= TTL_MS ? kept.address : null
}

/** After sign-in, returns the browser to `/oauth/authorize` or `/app/sign-in` when it was sent here from there. */
export function useOauthAuthorizeReturn(ready: boolean): void {
  const [next] = useState(addressToReturnTo)
  useEffect(() => {
    if (!ready || !next) return
    removeItem(KEY, 'session')
    const here = new URL(window.location.href)
    here.searchParams.delete('oauth')
    window.history.replaceState({}, '', here.pathname + here.search + here.hash)
    const url = ownAddress(next)
    if (url) window.location.assign(url.toString())
  }, [ready, next])
}
