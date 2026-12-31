// Whether the apps' notifications name the task (OpenSpec change
// encrypted-reminder-titles). The device has two switches for it, never synced,
// and an account has one of them: "Include task titles", on until turned off
// (shell-reminders-on D1), and on an end-to-end encrypted account "Show decrypted
// task titles", off until turned on. The other one never counts, so a choice made
// before the account was encrypted shows nothing.
import { getMeta, setMeta } from './db'
import { isEnabled } from './e2ee'
import { has } from './shell'

/** Shared with web push, which reads it with its own default of off (lib/push.ts). */
const META_INCLUDE = 'push:includeContent'
const META_ENCRYPTED = 'shell:encryptedTitles'

export interface ShellTitles {
  /** The account is end-to-end encrypted: `on` is its own switch. */
  encrypted: boolean
  on: boolean
}

/**
 * "Include task titles" itself, whatever the account: what a push subscription
 * tells the server, which leaves an encrypted account's titles out anyway (D3).
 */
export async function includeTitles(): Promise<boolean> {
  return getMeta<boolean>(META_INCLUDE, true)
}

/** The account's switch. By the stored flag: the snapshot reads "not encrypted" until it is loaded (D1). */
export async function shellTitles(): Promise<ShellTitles> {
  const encrypted = await isEnabled()
  return { encrypted, on: encrypted ? await getMeta<boolean>(META_ENCRYPTED, false) : await includeTitles() }
}

/** Whether a title may be handed to the shell: the one answer for reminders, location reminders and the Focus session. */
export async function shellTitlesEnabled(): Promise<boolean> {
  return (await shellTitles()).on
}

/** Sets the switch of that kind of account; the publishers hand everything over again. */
export async function setShellTitles({ encrypted, on }: ShellTitles): Promise<void> {
  await setMeta(encrypted ? META_ENCRYPTED : META_INCLUDE, on)
  if (encrypted) return
  // A push subscription carries "Include task titles" too (shell-push D6, ios-push-relay D7).
  if (has('push')) void import('./shellPush').then((m) => m.syncShellPush()).catch(() => undefined)
  if (has('apple-push')) void import('./applePush').then((m) => m.syncApplePush()).catch(() => undefined)
}
