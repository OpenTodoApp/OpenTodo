// The signed-in OpenTodo apps and devices (OpenSpec changes app-sign-in and
// device-sign-in, account-access "App sessions alongside other sessions"), listed
// with the sessions in Settings → Account. Signing one out refuses its next request.
import { Icon, ListRow, Menu, MenuItem } from '../ui'
import { listAppSessions, revokeAppSession, type AppSession } from '../lib/appSessions'
import { relativeTime } from '../lib/dates'
import { formatList, t } from '../lib/i18n'
import { useLoaded } from '../lib/useLoaded'
import { useWorkspaceChoices } from './WorkspaceChoice'

/** "OpenTodo app · iPhone", or "OpenTodo app" when the app sent no device name. */
export function appSessionLabel(device: string): string {
  return device ? t('OpenTodo app · {device}', { device }) : t('OpenTodo app')
}

/** What a device may do and where, "Can see everything in Home"; '' for the app, which acts as the person. */
export function deviceAccess(a: AppSession, workspaces: { id: string; name: string }[]): string {
  if (a.kind !== 'device') return ''
  const full = a.scope === 'full'
  if (!a.workspaces) return full ? t('Can see and change everything') : t('Can see everything')
  // The names are not loaded yet.
  if (workspaces.length === 0) return ''
  const names = workspaces.filter((w) => a.workspaces!.includes(w.id)).map((w) => w.name)
  // The person may have left or deleted every workspace the device was given.
  if (names.length === 0) return t('Can see nothing any more')
  return full ? t('Can see and change everything in {workspaces}', { workspaces: formatList(names) }) : t('Can see everything in {workspaces}', { workspaces: formatList(names) })
}

/** The rows of the signed-in apps and devices; nothing while there are none. */
export function AppSessions({ load = listAppSessions, revoke = revokeAppSession, now = Date.now() }: {
  load?: () => Promise<AppSession[]>
  revoke?: (id: string) => Promise<void>
  now?: number
}) {
  const workspaces = useWorkspaceChoices()
  const { data: apps, setData: setApps } = useLoaded(() => load(), [load], { initial: [] })
  const signOut = async (id: string) => {
    try {
      await revoke(id)
      setApps((list) => list.filter((a) => a.id !== id))
    } catch {
      // The row stays: it is still signed in.
    }
  }
  if (apps.length === 0) return null
  return (
    <div className="-mx-3" data-testid="app-sessions">
      {apps.map((a) => {
        const label = a.kind === 'device' ? a.device || t('Unnamed device') : appSessionLabel(a.device)
        const used = t('Used {relativeTime}', { relativeTime: relativeTime(a.lastUsedAt, now) })
        return (
          <ListRow key={a.id} leading={<Icon name={a.kind === 'device' ? 'monitor' : 'key-round'} size="md" />} label={label}
            meta={[a.kind === 'device' && a.device ? t('Named by the device') : '', deviceAccess(a, workspaces), used].filter(Boolean).join(' · ')}
            menu={(
              <Menu label={t('Actions for {browserName}', { browserName: label })} trigger={<Icon name="ellipsis" />} kind="menu"
                triggerClassName="ui-btn ui-btn--ghost ui-btn--sm ui-btn--icon">
                <MenuItem label={t('Sign out')} icon="log-out" danger onSelect={() => void signOut(a.id)} />
              </Menu>
            )} />
        )
      })}
    </div>
  )
}
