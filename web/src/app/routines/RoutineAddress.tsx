import { useEffect, useState } from 'react'
import { Button, ErrorText } from '../../ui'
import { api } from '../../lib/api'
import { ago } from '../../lib/dates'
import { errorText } from '../../lib/errorText'
import { t } from '../../lib/i18n'
import type { RoutineHook } from '../../lib/types'
import { SecretReveal } from '../TokensSection'

/**
 * The address of a routine triggered by `webhook` (routine-webhook-trigger D6),
 * inside the When card's details: made, shown once, replaced or removed, each
 * change confirmed in place because the editor has no dialogs. `ruleId` is the
 * saved routine whose stored trigger is `webhook`; without it the details say
 * to save first, as the server makes an address only for that.
 */
export function RoutineAddress({ ruleId, online }: { ruleId: string | undefined; online: boolean }) {
  const [hook, setHook] = useState<RoutineHook | null | undefined>(undefined)
  const [url, setUrl] = useState('')
  const [confirm, setConfirm] = useState<'' | 'rotate' | 'remove'>('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!ruleId || !online) return
    let live = true
    api.routineHook(ruleId).then((r) => { if (live) setHook(r.hook) }, (err) => { if (live) setError(errorText(err)) })
    return () => { live = false }
  }, [ruleId, online])

  if (!ruleId) return <p className="text-meta text-muted" data-routine-address="unsaved">{t('Save the routine to get its address.')}</p>
  if (!online) return <p className="text-meta text-muted" data-routine-address="offline">{t('Needs a connection')}</p>

  const act = async (fn: () => Promise<void>) => {
    setBusy(true)
    setError('')
    try {
      await fn()
      setConfirm('')
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }
  const make = () => act(async () => { const r = await api.makeRoutineHook(ruleId); setHook(r.hook); setUrl(r.url) })
  const remove = () => act(async () => { await api.removeRoutineHook(ruleId); setHook(null); setUrl('') })

  return (
    <div className="space-y-2" data-routine-address={hook ? 'made' : hook === null ? 'none' : 'loading'}>
      {url && <SecretReveal what={t('address')} secret={url} testId="routine-address-url" />}
      {hook === null && (
        <Button size="sm" icon="link" busy={busy} onClick={() => void make()} data-routine-address-make>{t('Create address')}</Button>
      )}
      {hook && !confirm && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <span className="text-meta text-muted" data-routine-address-status>
            {hook.last_used_at ? t('Made {ago} · last called {used}', { ago: ago(hook.created_at), used: ago(hook.last_used_at) }) : t('Made {ago} · never called', { ago: ago(hook.created_at) })}
          </span>
          <span className="flex gap-1">
            <Button size="sm" variant="ghost" onClick={() => setConfirm('rotate')} data-routine-address-rotate>{t('New address')}</Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirm('remove')} data-routine-address-remove>{t('Remove')}</Button>
          </span>
        </div>
      )}
      {hook && confirm && (
        <div className="space-y-2" role="group" aria-label={confirm === 'rotate' ? t('New address') : t('Remove')} data-routine-address-confirm={confirm}>
          <p className="text-meta text-muted">{confirm === 'rotate' ? t('The current address stops working at once. Apps that call it need the new one.') : t('The address stops working at once.')}</p>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setConfirm('')}>{t('Cancel')}</Button>
            <Button size="sm" variant={confirm === 'remove' ? 'danger' : 'primary'} busy={busy} onClick={() => void (confirm === 'rotate' ? make() : remove())} data-routine-address-confirm-button>
              {confirm === 'rotate' ? t('New address') : t('Remove')}
            </Button>
          </div>
        </div>
      )}
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  )
}
