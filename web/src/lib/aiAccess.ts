// What AI may do (OpenSpec change ai-settings-clarity, ai-settings "What AI may do"):
// the server's endpoint switch, the owner's change switch and the viewer's own switch,
// read once and shared by every place that shows the answer, so a change made in one
// shows in all of them at once.
import { useSyncExternalStore } from 'react'
import { resettable } from './moduleState'
import { api } from './api'
import { cacheAccess, cacheStatus, loadCachedAccess, loadCachedStatus, type AgentAccess, type McpStatus } from './assistants'

export interface AiAccessState { status: McpStatus | null; access: AgentAccess | null }

/** The answer: nothing, read your tasks, or read and change them. */
export type AiAccessAnswer = 'none' | 'read' | 'change'
/** The first switch that is off: the owner's endpoint, the owner's changes, or the viewer's own. */
export type AiAccessMissing = 'endpoint' | 'owner-writes' | 'mine' | null

let state: AiAccessState = { status: null, access: null }
const listeners = new Set<() => void>()

/** Publishes what a read or a switch returned to every place that shows it. */
export function publishAiAccess(patch: Partial<AiAccessState>): void {
  state = { ...state, ...patch }
  if (patch.status) void cacheStatus(patch.status)
  if (patch.access) void cacheAccess(patch.access)
  for (const l of listeners) l()
}

export function useAiAccess(): AiAccessState {
  return useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l) } }, () => state, () => state)
}

/** Fills the shared state: what this device kept, then the server's answer when it can be reached. */
export async function loadAiAccess(online: boolean): Promise<void> {
  if (!state.status || !state.access) {
    const [status, access] = await Promise.all([loadCachedStatus(), loadCachedAccess()])
    if (!state.status && status) state = { ...state, status }
    if (!state.access && access) state = { ...state, access }
    for (const l of listeners) l()
  }
  if (!online) return
  const [status, access] = await Promise.all([api.getMcpSettings(), api.getAgentAccess()])
  publishAiAccess({ status, access })
}

/** The answer and the first switch that keeps it from "read and change". */
export function aiAccess(s: AiAccessState): { answer: AiAccessAnswer; missing: AiAccessMissing } {
  if (!s.status?.enabled) return { answer: 'none', missing: 'endpoint' }
  if (!s.status.writes_enabled) return { answer: 'read', missing: 'owner-writes' }
  if (!s.access?.allow_writes) return { answer: 'read', missing: 'mine' }
  return { answer: 'change', missing: null }
}

/** Forget the shared state (sign-out, tests). */
export function resetAiAccess(): void {
  state = { status: null, access: null }
  for (const l of listeners) l()
}
resettable('aiAccess', resetAiAccess)
