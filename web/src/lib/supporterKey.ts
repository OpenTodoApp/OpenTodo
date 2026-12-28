// A supporter's key on its way in (OpenSpec change supporting-member, design D5): from
// this server's address (`#supporter=…`) or pasted in Settings. It waits, in this tab
// only, until the person opens or closes its envelope: signing in may come between.
import { readString, writeString } from './deviceStorage'
import { createStore } from './store'
import { fragmentParam } from './theme/fragment'

const KEY = 'opentodo.supporterKey'
const store = createStore<string | null>('supporterKey', null)

/** Before the first render: takes a key out of the address, or the one a sign-in left waiting. */
export function captureSupporterKey(loc: Pick<Location, 'hash' | 'pathname' | 'search'> = location): void {
  const given = fragmentParam(loc.hash, 'supporter')
  if (given !== null) history.replaceState(history.state, '', loc.pathname + loc.search)
  setSupporterKey(given ? decoded(given) : readString(KEY, 'session'))
}

const decoded = (s: string): string => {
  try { return decodeURIComponent(s) } catch { return s }
}

export function setSupporterKey(key: string | null): void {
  writeString(KEY, key, 'session')
  store.set(key || null)
}

export const useSupporterKey = store.use
