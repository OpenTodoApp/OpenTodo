// In-app notifications on the client (OpenSpec `task-assignment`). They are
// server-side account data, not ops: the sync loop refreshes the local cache after
// an exchange that brought changes, the UI reads the cache (so it shows offline),
// and "read" is applied locally first and confirmed with the server when online.
import { api } from './api'
import { db } from './db'

/**
 * Send pending reads, then replace the cache with the server's list. A local read
 * the server has not confirmed yet stays read. Errors are swallowed: notifications
 * never affect the sync state (an older server answers 404 here).
 */
export async function refreshNotifications(): Promise<void> {
  try {
    await flushReads()
    const res = await api.listNotifications()
    const pending = new Map((await db.notifications.filter((n) => !!n.readPending).toArray()).map((n) => [n.id, n]))
    const rows = res.notifications.map((n) => {
      const local = pending.get(n.id)
      return local && n.readAt === null ? { ...n, readAt: local.readAt, readPending: true } : n
    })
    await db.transaction('rw', db.notifications, async () => {
      await db.notifications.clear()
      if (rows.length) await db.notifications.bulkPut(rows)
    })
  } catch {
    // Offline, signed out or an older server: keep the cache as it is.
  }
}

/** Confirm locally read notifications with the server; failures stay pending. */
async function flushReads(): Promise<void> {
  const pending = await db.notifications.filter((n) => !!n.readPending).toArray()
  for (const n of pending) {
    try {
      await api.readNotification(n.id)
      await db.notifications.update(n.id, { readPending: false })
    } catch (err) {
      // 404: the notification is gone (swept or not ours); forget the pending flag.
      if ((err as { status?: number }).status === 404) await db.notifications.update(n.id, { readPending: false })
    }
  }
}

/** Mark every unread notification about `taskId` read (opening the task). Works offline. */
export async function markTaskNotificationsRead(taskId: string, now = Date.now()): Promise<number> {
  const unread = await db.notifications.filter((n) => n.readAt === null && n.payload?.taskId === taskId).toArray()
  if (unread.length === 0) return 0
  await db.notifications.bulkPut(unread.map((n) => ({ ...n, readAt: now, readPending: true })))
  void flushReads().catch(() => undefined)
  return unread.length
}

/**
 * Mark every unread notification read (the bell's Mark all as read, GitHub issue
 * #2470), except membership invitations, which wait for an answer
 * (member-add-consent). Works offline; the server confirms each one as reads do.
 */
export async function markAllNotificationsRead(now = Date.now()): Promise<number> {
  const unread = await db.notifications.filter((n) => n.readAt === null && n.kind !== 'member_invitation').toArray()
  if (unread.length === 0) return 0
  await db.notifications.bulkPut(unread.map((n) => ({ ...n, readAt: now, readPending: true })))
  void flushReads().catch(() => undefined)
  return unread.length
}

/** Mark one notification read (an answered invitation, member-add-consent). Works offline. */
export async function markNotificationRead(id: string, now = Date.now()): Promise<void> {
  const n = await db.notifications.get(id)
  if (!n || n.readAt !== null) return
  await db.notifications.put({ ...n, readAt: now, readPending: true })
  void flushReads().catch(() => undefined)
}

/**
 * Answer a membership invitation (member-add-consent) and mark its notification
 * read. An invitation that is gone (404) or can no longer be accepted (410) is
 * marked read too before the error is passed on. The caller then asks for a
 * sync, which brings the project or workspace after an acceptance.
 */
export async function answerInvitation(invitationId: string, accept: boolean, notificationId?: string): Promise<void> {
  const read = async () => {
    const ids = notificationId ? [notificationId]
      : (await db.notifications.filter((n) => n.kind === 'member_invitation' && 'invitationId' in n.payload && n.payload.invitationId === invitationId).toArray()).map((n) => n.id)
    for (const id of ids) await markNotificationRead(id)
  }
  try {
    await (accept ? api.acceptMemberInvitation(invitationId) : api.declineMemberInvitation(invitationId))
  } catch (err) {
    const status = (err as { status?: number }).status
    if (status === 404 || status === 410) await read()
    throw err
  }
  await read()
}

