// Device sign-in (OpenSpec change device-sign-in): the requests behind the
// confirmation a person answers for a device that shows a code. Only the lazily
// loaded consent screen imports this module.
import { request } from './api'

/** The name of device sign-in: /device hands its requests to the consent host with it. */
export const DEVICE_CLIENT_ID = 'opentodo-device'

export type DeviceScope = 'read' | 'full'

/** The waiting device a user code belongs to, and what it asks for. */
export interface DeviceRequest {
  code: string
  /** The name the device gave itself, cleaned by the server; '' without one. */
  device: string
  scope: DeviceScope
  /** The requested workspaces that are the person's: empty when none is, absent when the device named none. */
  workspaces?: { id: string; name: string }[]
}

/** What the person gives the device: never more than it asked for. */
export interface DeviceApproval {
  scope: DeviceScope
  /** Absent for every workspace. */
  workspaces?: string[]
}

/** The code a device's link carries, '' when the address has none. */
export function deviceCode(query: string): string {
  return (new URLSearchParams(query).get('code') ?? '').trim().slice(0, 64)
}

/** Looks up a scanned or typed code; 404 when no sign-in is waiting for it. */
export const lookupDevice = (code: string) => request<DeviceRequest>('POST', '/api/v1/me/device-sign-in/lookup', { code })

/** Approves the device. The server wants a recently confirmed session: the API client asks for the password and repeats the request. */
export const approveDevice = (code: string, approval: DeviceApproval) => request<void>('POST', '/api/v1/me/device-sign-in', { code, ...approval })

/** Refuses the device. */
export const cancelDevice = (code: string) => request<void>('POST', '/api/v1/me/device-sign-in/cancel', { code })

const CHOICE_KEY = 'opentodo:device-choice'
/** As long as a device's code works. */
const CHOICE_TTL_MS = 10 * 60_000

/** Keeps what the person chose while they confirm it is them, which can leave the page for a provider. */
export function keepChoice(code: string, approval: DeviceApproval, now = Date.now()): void {
  try {
    sessionStorage.setItem(CHOICE_KEY, JSON.stringify({ at: now, code, ...approval }))
  } catch {
    // Without storage the person chooses again.
  }
}

/** Forgets the kept choice. */
export function dropChoice(): void {
  try {
    sessionStorage.removeItem(CHOICE_KEY)
  } catch {
    // Nothing was kept without storage.
  }
}

function readChoice(): { at?: unknown; code?: unknown; scope?: unknown; workspaces?: unknown } | null {
  try {
    return JSON.parse(sessionStorage.getItem(CHOICE_KEY) ?? 'null') as ReturnType<typeof readChoice>
  } catch {
    // Unreadable is as good as nothing kept.
    return null
  }
}

/** What a confirmation starts with: all the device asks for, less what the person had already taken away. Reads a kept choice once. */
export function startingChoice(found: DeviceRequest, now = Date.now()): DeviceApproval {
  const asked = found.workspaces?.map((w) => w.id)
  const kept = readChoice()
  dropChoice()
  if (kept?.code !== found.code || typeof kept.at !== 'number' || now - kept.at > CHOICE_TTL_MS) return { scope: found.scope, workspaces: asked }
  const only = Array.isArray(kept.workspaces) ? kept.workspaces.filter((id): id is string => typeof id === 'string') : null
  return {
    scope: kept.scope === 'read' ? 'read' : found.scope,
    workspaces: only && asked ? asked.filter((id) => only.includes(id)) : only ?? asked,
  }
}

/** The chosen workspaces without those the person is no longer in; unchanged while their workspaces are not loaded. */
export function stillMine(only: string[] | null, workspaces: { id: string }[]): string[] | null {
  if (!only || workspaces.length === 0) return only
  return only.filter((id) => workspaces.some((w) => w.id === id))
}
