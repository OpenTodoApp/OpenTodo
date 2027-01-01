// Loaded with the native publishers. A browser tab need not load the widget
// size checks or the notification handoff to display its first task list.
import { has, shell, type ShellPermission, type ShellReminder, type ShellReminderWithdrawal, type ShellWidgetData } from './shell'
import { widgetJson } from './widgetPayload'

/** Hands the next reminders to the shell; null when the shell cannot schedule. */
export async function scheduleReminders(list: ShellReminder[]): Promise<ShellPermission | null> {
  const s = shell()
  if (!s || !has('reminders') || !s.scheduleReminders) return null
  const out = await s.scheduleReminders(JSON.stringify(list))
  return out === 'denied' || out === 'exact-denied' ? out : 'granted'
}

/**
 * Hands the shell the reminders of recently completed tasks (ios-withdraw-reminders D1);
 * false when the shell does not list `withdraw-reminders`.
 */
export function withdrawReminders(list: ShellReminderWithdrawal[]): boolean {
  const s = shell()
  if (!s || !has('withdraw-reminders') || !s.withdrawReminders) return false
  s.withdrawReminders(JSON.stringify(list))
  return true
}

/** Publishes the widgets' Today list; false when the shell has no widgets. */
export function publishWidget(data: ShellWidgetData): boolean {
  const s = shell()
  if (!s || !has('widgets') || !s.publishWidget) return false
  s.publishWidget(widgetJson(data))
  return true
}
