// The owner's welcome note (OpenSpec change welcome-note): the first time the
// owner opens a new server, a dialog thanks them for installing OpenTodo and
// points to the issue tracker, the GitHub star, the Buy Me a Coffee page and GitHub Sponsors.
// It shows once per account: closing it is an ordinary preference op
// (`welcome`) that syncs to the owner's other devices. Members, the demo and
// accounts older than a week or already holding tasks never see it.
// The links are plain links: nothing is loaded from those sites. The note itself
// (WelcomeNote) loads on first use: most opens of the app never show it.
import { Suspense, useRef } from 'react'
import { lazy } from '../lib/lazy'
import { useDemo } from '../lib/demo'
import { useHasTask, useUserPrefsRow } from '../lib/localData'
import { useSyncStatus } from '../lib/sync'
import type { User } from '../lib/types'
import { setWelcomeSeen, welcomeSeen } from '../lib/userPrefs'
import { act } from './actionError'

export const ISSUES_URL = 'https://github.com/OpenTodoApp/OpenTodo/issues'
export const REPO_URL = 'https://github.com/OpenTodoApp/OpenTodo'
export const COFFEE_URL = 'https://buymeacoffee.com/pixari'
export const SPONSORS_URL = 'https://github.com/sponsors/pixari'
/** The OpenTodo Discord server (OpenSpec change discord-community): a plain link, nothing is loaded from Discord. */
export const DISCORD_URL = 'https://discord.gg/mmSsuCRduD'
// The project's account on X (x-account-link): releases and work in progress in short form.
export const X_URL = 'https://x.com/opentodoapp'

/** How long after the owner account was created the note may still appear. */
const WELCOME_WINDOW_MS = 7 * 24 * 60 * 60 * 1000

/**
 * Whether the note belongs on screen: the owner, not on the demo, not seen yet,
 * on a fresh account (created in the last week, no task yet when the app first
 * opened). It waits for this device's first sync, so a device that has not yet
 * received the account's tasks and preferences never shows it by mistake. Once
 * shown it stays until it is closed, even when a task arrives meanwhile.
 */
export function useWelcome(user: Pick<User, 'role' | 'createdAt'>, now = Date.now()): boolean {
  const row = useUserPrefsRow()
  const hasTask = useHasTask()
  const demo = useDemo()
  const synced = useSyncStatus().lastSyncedAt !== null
  const shown = useRef(false)
  const fresh = typeof user.createdAt === 'number' && user.createdAt > 0 && now - user.createdAt < WELCOME_WINDOW_MS
  if (user.role !== 'owner' || demo || !fresh) return false
  if (!synced || row === undefined || hasTask === undefined) return false
  if (welcomeSeen(row)) { shown.current = false; return false }
  if (!hasTask) shown.current = true
  return shown.current
}

const WelcomeNote = lazy(() => import('./WelcomeNote').then((m) => ({ default: m.WelcomeNote })))

/** Shows the note once to the owner of a new server; closing it is remembered on every device. */
export function WelcomeDialog({ user }: { user: User }) {
  const open = useWelcome(user)
  if (!open) return null
  return <Suspense fallback={null}><WelcomeNote onClose={() => act(setWelcomeSeen())} /></Suspense>
}
