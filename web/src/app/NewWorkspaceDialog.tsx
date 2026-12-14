// "New workspace" (OpenSpec change workspaces, task 7.3): name, icon and
// colour; it needs a connection (workspaces are server data) and switches the
// device to the new workspace on success. Opened from the switcher, the
// palette and Settings → Workspaces through requestNewWorkspace().
import { type FormEvent, useState } from 'react'
import { Button, Dialog, DialogFooter, Field, HUES, hueFor } from '../ui'
import { actionErrorMessage } from './actionError'
import { hueName } from '../lib/colourNames'
import { t } from '../lib/i18n'
import { useOnline } from '../lib/online'
import { workspaceApi } from '../lib/workspaceApi'
import { switchTo } from '../lib/workspaces'
import { navigate, type Route } from './router'
import { useWorkspaceFollow } from './workspaceNav'
import { createStore } from '../lib/store'
import { useAction } from '../lib/useAction'

const requested = createStore('newWorkspaceDialog', false)

/** Opens the dialog (rendered once by the shell). */
export function requestNewWorkspace(): void {
  requested.set(true)
}

/** The palette's colours as radio buttons, plus "No colour". */
export function WorkspaceColours({ value, onPick }: { value: string; onPick: (hex: string) => void }) {
  const current = value ? hueFor(value) : null
  return (
    <div role="radiogroup" aria-label={t('Colour')} className="flex flex-wrap gap-1" data-workspace-colours>
      <button type="button" role="radio" aria-checked={current === null} aria-label={t('No colour')}
        className="touch-target inline-flex items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-focus" onClick={() => onPick('')}>
        <span className={`block h-5 w-5 rounded-full border border-dashed border-default ${current === null ? 'ring-2 ring-accent ring-offset-1 ring-offset-surface' : ''}`} />
      </button>
      {HUES.map((h) => (
        <button key={h.name} type="button" role="radio" aria-checked={h.name === current} aria-label={t('Colour {name}', { name: hueName(h.name) })}
          className="touch-target inline-flex items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-focus" onClick={() => onPick(h.hex)}>
          <span data-hue={h.name} className={`block h-5 w-5 rounded-full bg-hue-solid ${h.name === current ? 'ring-2 ring-accent ring-offset-1 ring-offset-surface' : ''}`} />
        </button>
      ))}
    </div>
  )
}

/** The form's fields and buttons, shared by the dialog and the inline form on Settings → Workspaces. */
export function NewWorkspaceFields({ onDone, autoFocus = true }: { onDone: () => void; autoFocus?: boolean }) {
  const online = useOnline()
  const [name, setName] = useState('')
  const [color, setColor] = useState('')
  // Busy until the form closes on success; a failure ends it and shows under the name.
  const { busy, error, setError, run } = useAction({ describe: actionErrorMessage, holdOnSuccess: true })
  function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return setError(t('Please enter a name'))
    void run(async () => {
      const ws = await workspaceApi.create({ name: name.trim(), ...(color ? { color } : {}) })
      await switchTo(ws.id)
      navigate({ view: 'inbox' })
      onDone()
    })
  }
  return (
    <form onSubmit={submit} className="space-y-3" data-new-workspace-form>
      <p className="text-meta text-muted">{t('A workspace has its own projects, labels and views, and its own people. Projects stay private until you share them.')}</p>
      <Field label={t('Name')} error={error ?? undefined}>
        <input className="ui-input" autoFocus={autoFocus} maxLength={60} value={name} disabled={!online} onChange={(e) => { setName(e.target.value); setError(null) }} />
      </Field>
      <Field label={t('Colour')}>
        <WorkspaceColours value={color} onPick={setColor} />
      </Field>
      {!online && <p role="status" className="text-meta text-muted" data-offline-note>{t('Creating a workspace needs a connection to your server.')}</p>}
      <DialogFooter>
        <Button variant="ghost" className="text-body" onClick={onDone}>{t('Cancel')}</Button>
        <Button variant="primary" type="submit" className="text-body" disabled={!online || busy}>{t('Create')}</Button>
      </DialogFooter>
    </form>
  )
}

/** The dialog itself; `onDone` closes it (stories and tests render it directly). */
export function NewWorkspaceForm({ onDone }: { onDone: () => void }) {
  return (
    <Dialog title={t('New workspace')} onClose={onDone} testId="new-workspace">
      <NewWorkspaceFields onDone={onDone} />
    </Dialog>
  )
}

/** Mounted once by the shell; shows the form while requested. */
export function NewWorkspaceDialog() {
  if (!requested.use()) return null
  return <NewWorkspaceForm onDone={() => requested.set(false)} />
}

/** The shell's workspace plumbing in one element: following entities across workspaces and the New workspace dialog. */
export function WorkspaceHost({ route, panelTask }: { route: Route; panelTask: string | null }) {
  useWorkspaceFollow(route, panelTask)
  return <NewWorkspaceDialog />
}
