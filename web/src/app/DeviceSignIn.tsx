// The confirmation of a device sign-in (OpenSpec change device-sign-in, D7). A
// device without a keyboard shows a QR code and a code beside it; /device sends the
// signed-in browser to the consent host (`?oauth_consent=` with the device client's
// id), which shows this. Opening the link approves nothing. The code comes first and
// large, also when the link filled it in: someone else's link arrives filled in too.
// Without a code in the link the dialog asks for one.
import { useEffect, useRef, useState } from 'react'
import { Button, Checkbox, Dialog, DialogFooter, ErrorText, Field, Input, RadioGroup, Skeleton } from '../ui'
import { ApiError } from '../lib/api'
import { approveDevice, cancelDevice, deviceCode, dropChoice, keepChoice, lookupDevice, startingChoice, stillMine, type DeviceRequest, type DeviceScope } from '../lib/deviceSignIn'
import { useEncryption } from '../lib/e2ee'
import { errorText } from '../lib/errorText'
import { useFirstCopyPending } from '../lib/firstCopy'
import { t } from '../lib/i18n'
import { useAction } from '../lib/useAction'
import { dropReturn, keepReturn } from './oauthReturn'
import { useWorkspaceChoices, WorkspaceChoice } from './WorkspaceChoice'

export interface DeviceSignInViewProps {
  request: DeviceRequest
  scope: DeviceScope
  onScope: (scope: DeviceScope) => void
  /** The person's workspaces, for a device that named none. */
  workspaces?: { id: string; name: string }[]
  /** The chosen workspaces, null for every one. */
  only: string[] | null
  onOnly: (only: string[] | null) => void
  /** The account is end-to-end encrypted: the device reads ciphertext. */
  encrypted?: boolean
  /** This device still makes its first copy of the account: the workspaces to choose from are not here yet. */
  copying?: boolean
  /** Nothing is left to answer, and why. */
  over?: string | null
  busy: boolean
  error?: string | null
  onApprove: () => void
  onCancel: () => void
  /** Sends a refusal that failed again. */
  onRetry?: () => void
}

/** What the device may do: a choice for a device that asked to change things, else a sentence. */
function Access({ request, scope, onScope, limited }: { request: DeviceRequest; scope: DeviceScope; onScope: (scope: DeviceScope) => void; limited: boolean }) {
  if (request.scope === 'read') {
    return <p className="text-body text-default">{limited ? t('It can see everything in these workspaces.') : t('It can see everything in your account.')}</p>
  }
  return (
    <RadioGroup label={t('Access')} variant="list" value={scope} onChange={onScope} dataKey="device-scope"
      options={[
        { value: 'full', label: limited ? t('See and change everything in these workspaces') : t('See and change everything in your account and sign out your other apps, devices and API tokens, but not your password or passkeys') },
        { value: 'read', label: limited ? t('Only see everything in these workspaces') : t('Only see everything in your account') },
      ]} />
  )
}

/** The workspaces the device asked for, all chosen at first; the person can only take some away. */
function RequestedWorkspaces({ requested, only, onOnly }: { requested: { id: string; name: string }[]; only: string[]; onOnly: (only: string[]) => void }) {
  return (
    <div role="group" aria-label={t('Workspaces')} className="flex flex-col items-start gap-2">
      <p className="text-body font-medium text-default">{t('Workspaces')}</p>
      {requested.map((w) => (
        <Checkbox key={w.id} label={w.name} checked={only.includes(w.id)} data-device-workspace={w.id}
          onChange={(e) => onOnly(e.target.checked ? [...only, w.id] : only.filter((id) => id !== w.id))} />
      ))}
    </div>
  )
}

/** Pure rendering of the confirmation: the code to compare, the device's own name, what it may do. */
export function DeviceSignInView({ request, scope, onScope, workspaces = [], only, onOnly, encrypted, copying, over, busy, error, onApprove, onCancel, onRetry }: DeviceSignInViewProps) {
  const requested = request.workspaces
  const refused = requested?.length === 0
  const open = !refused && !over
  // The workspaces to choose from come with the first page of the copy.
  const waiting = copying && !requested && workspaces.length === 0
  return (
    <Dialog title={t('Sign in a device')} onClose={onCancel} dismissable={false} size="sm" testId="device-sign-in">
      <div className="space-y-4">
        <div className="rounded-control border border-default bg-sunken px-3 py-4 text-center">
          <p className="font-mono text-display font-semibold tracking-widest text-strong" data-device-code>{request.code}</p>
          {open && <p className="mt-1 text-body text-default">{t('Does the device show this code?')}</p>}
        </div>
        <div>
          <p className="text-body font-semibold break-words text-strong" data-device-name>{request.device || t('Unnamed device')}</p>
          {request.device && <p className="text-meta text-muted">{t('Named by the device')}</p>}
        </div>
        {over && <p role="status" className="text-body text-default">{over}</p>}
        {refused && !over && <p className="text-body text-default">{t('This device asks for a workspace you are not in, so you can’t approve it.')}</p>}
        {open && (
          <fieldset disabled={busy} className="min-w-0 space-y-4">
            <Access request={request} scope={scope} onScope={onScope} limited={only !== null} />
            {requested && only && <RequestedWorkspaces requested={requested} only={only} onOnly={onOnly} />}
            {waiting && <Skeleton shape="line" count={2} />}
            {!requested && (workspaces.length > 1 || only) && <WorkspaceChoice workspaces={workspaces} only={only} onChange={onOnly} />}
            {encrypted && <p className="text-body text-default">{t('The device can’t read the content: your account is end-to-end encrypted.')}</p>}
            <p className="text-body text-muted">{t('Only approve a device you are signing in now and have in front of you.')}</p>
          </fieldset>
        )}
        {error && <ErrorText size="body">{error}</ErrorText>}
      </div>
      <DialogFooter className="mt-4">
        {over && onRetry && <Button variant="ghost" onClick={onRetry} disabled={busy}>{t('Try again')}</Button>}
        {over ? <Button variant="primary" onClick={onCancel}>{t('Close')}</Button> : <Button variant="ghost" onClick={onCancel} disabled={busy}>{t('Cancel')}</Button>}
        {open && <Button variant="primary" onClick={onApprove} disabled={busy || only?.length === 0 || waiting}>{t('Approve')}</Button>}
      </DialogFooter>
    </Dialog>
  )
}

/** The page that asks for the code, for a link without one and after a wrong one. */
export function DeviceCodeView({ value, busy, error, onChange, onSubmit, onCancel }: {
  value: string
  busy: boolean
  error?: string | null
  onChange: (value: string) => void
  onSubmit: () => void
  onCancel: () => void
}) {
  return (
    <Dialog title={t('Sign in a device')} onClose={onCancel} dismissable={false} size="sm" testId="device-code-entry">
      <form onSubmit={(e) => { e.preventDefault(); onSubmit() }}>
        <Field label={t('Code on the device')} error={error ?? undefined}>
          <Input value={value} onChange={(e) => onChange(e.target.value)} autoCapitalize="characters" autoComplete="off" autoCorrect="off"
            spellCheck={false} maxLength={20} data-autofocus />
        </Field>
        <DialogFooter className="mt-4">
          <Button variant="ghost" onClick={onCancel} disabled={busy}>{t('Cancel')}</Button>
          <Button variant="primary" type="submit" disabled={busy || value.trim() === ''}>{t('Continue')}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}

/** The server's answer is not known: it never came, or a proxy answered in its place. */
const isLost = (err: unknown) => !(err instanceof ApiError) || err.status >= 500
const isGone = (err: unknown) => err instanceof ApiError && err.code === 'not_found'

/** The text for a failed step; nothing when the person closed the password prompt, as the device keeps waiting. */
function failure(err: unknown): string | null {
  if (err instanceof ApiError && err.code === 'reauth_required') return null
  // A proxy that answers in the server's place says nothing a person could read.
  return errorText(err, { codes: { not_found: t('No sign-in is waiting for this code. Check it on the device, or start again there.') } }) || t('The server could not be reached.')
}

/** Looks the code up, shows the confirmation and sends the person's answer. */
export function DeviceSignIn({ query, onDone }: { query: string; onDone: () => void }) {
  const linked = deviceCode(query)
  const [typed, setTyped] = useState(linked)
  const [request, setRequest] = useState<DeviceRequest | null>(null)
  const [scope, setScope] = useState<DeviceScope>('read')
  const [chosen, setOnly] = useState<string[] | null>(null)
  const workspaces = useWorkspaceChoices()
  // The person may have left a workspace while a provider confirmed them.
  const only = request?.workspaces ? chosen : stillMine(chosen, workspaces)
  const encrypted = useEncryption().enabled
  const lookup = useAction({ describe: failure })
  const answer = useAction({ describe: failure, holdOnSuccess: true })
  const copying = useFirstCopyPending()
  const [over, setOver] = useState<{ text: string; retry?: boolean } | null>(null)
  // An approval whose answer was lost may have reached the server all the same.
  const lost = useRef(false)
  const maybeSignedIn = () => setOver({ text: t('The device may be signed in already. If you don’t want that, sign it out in your account’s security settings.') })

  const find = (wanted: string) => lookup.run(async () => {
    const found = await lookupDevice(wanted)
    const start = startingChoice(found)
    setScope(start.scope)
    setOnly(start.workspaces ?? null)
    answer.setError(null)
    lost.current = false
    setRequest(found)
  })
  useEffect(() => {
    if (linked) void find(linked)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the link's code is looked up once
  }, [linked])

  const approve = (r: DeviceRequest) => answer.run(async () => {
    // Approving may ask the person to confirm it is them, and doing that with a provider
    // leaves the page: only for that time the tab keeps its way back to this device, and
    // what the person chose. Everything they saw is named, so the device gets that and nothing else.
    const approval = { scope, ...(only ? { workspaces: only } : {}) }
    keepReturn(`/device?code=${encodeURIComponent(r.code)}`)
    keepChoice(r.code, approval)
    try {
      await approveDevice(r.code, approval)
    } catch (err) {
      if (isGone(err) && lost.current) return maybeSignedIn()
      if (isLost(err)) lost.current = true
      if (isGone(err)) {
        setRequest(null)
        lookup.setError(failure(err))
      }
      throw err
    } finally {
      dropReturn()
      dropChoice()
    }
    onDone()
  })
  const cancel = (r: DeviceRequest) => answer.run(async () => {
    try {
      await cancelDevice(r.code)
    } catch (err) {
      // A sign-in that is gone needs no refusal, unless a lost approval ended it.
      if (isGone(err)) return lost.current ? maybeSignedIn() : onDone()
      if (lost.current) maybeSignedIn()
      else setOver({ text: t('The device could not be refused. Nothing is approved, and its code stops working within ten minutes.'), retry: true })
      throw err
    }
    onDone()
  })

  if (request) {
    return <DeviceSignInView request={request} scope={scope} onScope={setScope} workspaces={workspaces} only={only} onOnly={setOnly} encrypted={encrypted}
      copying={copying} over={over?.text} busy={answer.busy} error={answer.error} onApprove={() => void approve(request)} onCancel={over ? onDone : () => void cancel(request)} onRetry={over?.retry ? () => void cancel(request) : undefined} />
  }
  // The link's code is being looked up.
  if (linked && typed === linked && !lookup.error) return null
  return <DeviceCodeView value={typed} busy={lookup.busy} error={lookup.error} onChange={setTyped} onSubmit={() => void find(typed)} onCancel={onDone} />
}
