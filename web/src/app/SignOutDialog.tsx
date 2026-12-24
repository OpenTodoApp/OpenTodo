import { useEffect, useState } from 'react'
import { ConfirmDialog } from '../ui'
import { t } from '../lib/i18n'
import { readCaptures } from '../lib/shell'

/**
 * "Sign out of this device?" (web-app "Settings"; quiet-sidebar D5): the same
 * confirmation from Settings → Account and from the account menu in the sidebar.
 * It says when lines from Siri still wait, because signing out deletes them (apple-shortcuts D1).
 */
export function SignOutDialog({ onConfirm, onCancel }: { onConfirm: () => void; onCancel: () => void }) {
  const [waiting, setWaiting] = useState(0)
  useEffect(() => {
    let open = true
    void readCaptures().then((list) => { if (open) setWaiting(list.length) })
    return () => { open = false }
  }, [])
  const consequence = t('Unsynced changes are uploaded first when you are online, then the local copy of your tasks is cleared from this device. Your data stays on your server.')
  return (
    <ConfirmDialog title={t('Sign out of this device?')} confirmLabel={t('Sign out')}
      consequence={waiting ? `${t('{n, plural, one {# task from Siri has not been added yet and will be deleted.} other {# tasks from Siri have not been added yet and will be deleted.}}', { n: waiting })} ${consequence}` : consequence}
      onConfirm={onConfirm} onCancel={onCancel} />
  )
}
