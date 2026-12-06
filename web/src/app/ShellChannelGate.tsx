// Mounts the version 2 channel's host (bridge-contract D4) beside the signed-in app, and
// only in a shell that lists `surfaces` and reports its `schema`: elsewhere it loads nothing.
import { Suspense, type ReactNode } from 'react'
import { lazy } from '../lib/lazy'
import { shell } from '../lib/shell'

const Host = lazy(() => import('./ShellChannelHost'))

/** Whether this page runs in a shell that offers the channel. */
export function channelOffered(): boolean {
  const s = shell()
  return !!s && s.capabilities.includes('surfaces') && typeof s.schema === 'number'
}

export function ShellChannelGate(): ReactNode {
  if (!channelOffered()) return null
  return <Suspense fallback={null}><Host /></Suspense>
}
