// The OAuth authorize return (OpenSpec change mcp-oauth, design D5): a client sends
// the browser to /oauth/authorize, the OpenTodo app to /app/sign-in (app-sign-in)
// and a device's link to /device (device-sign-in), which need a session and
// therefore send a signed-out browser here with the address to come back to. Read
// once, before the router touches the URL, and followed only when it is one of these
// three addresses of this server — anything else is dropped. A sign-in through an
// identity provider leaves the page and comes back without the parameter, so the
// address is also kept in this tab for ten minutes, and followed once. Confirming a
// device can leave the page the same way (device-sign-in D7).
import { useEffect, useState } from 'react'
import { readJSON, removeItem, writeJSON } from '../lib/deviceStorage'
import { consentPending } from './OAuthConsentHost'

const DEVICE_PATH = '/device'
const PATHS = ['/oauth/authorize', '/app/sign-in', DEVICE_PATH]
const KEY = 'opentodo.oauthReturn'
/** As long as a provider flow may take (oidc.FlowTTL). */
const TTL_MS = 10 * 60_000

/** `address` when it is one of the three on this server, else null. */
function ownAddress(address: string): URL | null {
  try {
    const url = new URL(address, window.location.origin)
    return url.origin === window.location.origin && PATHS.includes(url.pathname) ? url : null
  } catch {
    return null
  }
}

/** Keeps an address of this server in the tab, for the way back from a provider; any other is ignored. */
export function keepReturn(address: string): void {
  if (ownAddress(address)) writeJSON(KEY, { address, at: Date.now() }, 'session')
}

/** Forgets the kept address: it was followed, or is not needed any more. */
export function dropReturn(): void {
  removeItem(KEY, 'session')
}

/** The kept address, unless it is older than a provider flow may take. */
export function keptReturn(): string | null {
  const kept = readJSON<{ address?: unknown; at?: unknown } | null>(KEY, null, undefined, 'session')
  return typeof kept?.address === 'string' && typeof kept.at === 'number' && Date.now() - kept.at <= TTL_MS ? kept.address : null
}

/** The address in `?oauth=`, kept for the way back from a provider, else the kept one. */
function addressToReturnTo(): string | null {
  const query = new URLSearchParams(window.location.search)
  const given = query.get('oauth')
  if (given !== null) {
    keepReturn(given)
    return given
  }
  const kept = keptReturn()
  // A confirmation is already waiting: an older kept address must not replace it. And a
  // provider that did not confirm the person who approves a device comes back to a
  // settings page that says why.
  const unconfirmed = query.has('error') && window.location.pathname !== '/' && kept !== null && ownAddress(kept)?.pathname === DEVICE_PATH
  if (consentPending() || unconfirmed) {
    dropReturn()
    return null
  }
  return kept
}

/** After sign-in, returns the browser to `/oauth/authorize`, `/app/sign-in` or `/device` when it was sent here from there. */
export function useOauthAuthorizeReturn(ready: boolean): void {
  const [next] = useState(addressToReturnTo)
  useEffect(() => {
    if (!ready || !next) return
    dropReturn()
    const here = new URL(window.location.href)
    here.searchParams.delete('oauth')
    window.history.replaceState({}, '', here.pathname + here.search + here.hash)
    const url = ownAddress(next)
    if (url) window.location.assign(url.toString())
  }, [ready, next])
}
