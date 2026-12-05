// The task's Billing group (OpenSpec change billable-tasks, design D2, D4, D5): the
// Billable switch and, while the task is billable, the Billing text with Add
// snippets and suggestions while typing. Loaded lazily by BillingSlot only for
// people with Billing on, so nobody else downloads it.
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import {
  appendSnippets, billingHistory, currentLine, isBillable, MAX_BILLING_TEXT, replaceLine, setBillingText,
  setTaskBillable, snippetsOf, suggest,
} from '../../lib/billing'
import { composing } from '../../lib/composeKey'
import { t } from '../../lib/i18n'
import { useProjectsOfEveryWorkspace, useUserPrefsRow } from '../../lib/localData'
import type { Task } from '../../lib/types'
import { Button, ComboboxPanel, Icon, Popover, Switch, Textarea } from '../../ui'
import { act } from '../actionError'

export function BillingGroup({ task, readOnly }: { task: Task; readOnly: boolean }) {
  const project = useProjectsOfEveryWorkspace().find((p) => p.id === task.project_id)
  const byProject = project?.billable === true
  const billable = isBillable(task, project)
  const id = useId()
  return (
    <section aria-label={t('Billing')} data-billing-group className="space-y-1.5">
      <h3 className="flex items-center gap-2 text-meta font-semibold text-muted">
        <Icon name="wallet" className="text-faint" />{t('Billing')}
      </h3>
      <div data-billable-switch>
        <Switch id={`${id}-billable`} label={t('Billable')} checked={billable} disabled={readOnly || byProject}
          description={byProject ? t('Every task of {project} is billable.', { project: project.name }) : undefined}
          onChange={(on) => act(setTaskBillable(task.id, on))} />
      </div>
      {billable && <BillingText task={task} readOnly={readOnly} />}
    </section>
  )
}

function BillingText({ task, readOnly }: { task: Task; readOnly: boolean }) {
  const id = useId()
  const listId = `${id}-suggestions`
  const stored = task.billing_text ?? ''
  const snippets = snippetsOf(useUserPrefsRow())
  const [draft, setDraft] = useState(stored)
  const [caret, setCaret] = useState(0)
  const [history, setHistory] = useState<string[]>([])
  const [active, setActive] = useState(0)
  const [closed, setClosed] = useState(false)
  const [focused, setFocused] = useState(false)
  const editing = useRef(false)
  const field = useRef<HTMLTextAreaElement>(null)
  // A new text from outside (another device) replaces the draft unless it is being edited.
  useEffect(() => { if (!editing.current) setDraft(stored) }, [stored])

  const options = focused && !closed && !readOnly ? suggest(currentLine(draft, caret).text, snippets, history) : []
  const open = options.length > 0
  const at = Math.min(active, Math.max(0, options.length - 1))

  const commit = (text: string) => {
    editing.current = false
    if (text !== stored) act(setBillingText(task.id, text))
  }
  const onFocus = () => {
    editing.current = true
    setFocused(true)
    setClosed(false)
    // Lines of other billing texts the device holds, read once per visit of the field (D5).
    void billingHistory(task.id).then(setHistory)
  }
  const take = (line: string) => {
    const next = replaceLine(draft, caret, line)
    setDraft(next.text)
    setCaret(next.caret)
    setActive(0)
    setClosed(true)
    requestAnimationFrame(() => field.current?.setSelectionRange(next.caret, next.caret))
  }
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (composing(e)) return
    if (open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault()
      setActive((at + (e.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length)
    } else if (open && (e.key === 'Enter' || e.key === 'Tab') && !e.shiftKey) {
      e.preventDefault()
      take(options[at])
    } else if (e.key === 'Escape') {
      e.stopPropagation()
      if (open) setClosed(true)
      else { editing.current = false; setDraft(stored); field.current?.blur() }
    }
  }
  const rows = Math.min(12, Math.max(3, draft.split('\n').length + 1))
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-meta text-muted">{t('Billing text')}</label>
      <Textarea ref={field} id={id} data-billing-text value={draft} rows={rows} readOnly={readOnly} maxLength={MAX_BILLING_TEXT}
        role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={listId}
        aria-activedescendant={open ? `${listId}-${at}` : undefined}
        placeholder={readOnly ? '' : t('Empty')} className="w-full"
        onFocus={onFocus}
        onChange={(e) => { editing.current = true; setDraft(e.target.value); setCaret(e.target.selectionStart); setClosed(false); setActive(0) }}
        onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
        onBlur={() => { setFocused(false); commit(draft) }} onKeyDown={onKeyDown} />
      <ul id={listId} role="listbox" aria-label={t('Suggestions')} hidden={!open} data-billing-suggestions
        className="rounded-control border border-default bg-surface p-1 shadow-1">
        {options.map((line, i) => (
          <li key={line} id={`${listId}-${i}`} role="option" aria-selected={i === at}
            className={`cursor-pointer truncate rounded-control px-2 py-1 text-body ${i === at ? 'bg-selected text-strong' : 'text-default'}`}
            // Keep focus in the field: the click inserts without a blur, which would write early.
            onMouseDown={(e) => e.preventDefault()} onClick={() => take(line)}>{line}</li>
        ))}
      </ul>
      {!readOnly && snippets.length > 0 && (
        <AddSnippets snippets={snippets} onAdd={(chosen) => {
          const next = appendSnippets(editing.current ? draft : stored, chosen, snippets)
          setDraft(next)
          commit(next)
        }} />
      )}
    </div>
  )
}

/** Add snippets (D4): several snippets chosen at once, appended in the snippet list's order. */
function AddSnippets({ snippets, onAdd }: { snippets: string[]; onAdd: (chosen: string[]) => void }) {
  const [open, setOpen] = useState(false)
  const [chosen, setChosen] = useState<string[]>([])
  const anchor = useRef<HTMLButtonElement>(null)
  const close = () => {
    setOpen(false)
    setChosen([])
    anchor.current?.focus()
  }
  const toggle = (s: string) => setChosen((c) => (c.includes(s) ? c.filter((x) => x !== s) : [...c, s]))
  return (
    <>
      <Button ref={anchor} variant="ghost" size="sm" icon="plus" aria-haspopup="dialog" aria-expanded={open}
        onClick={() => setOpen(true)} data-add-snippets>{t('Add snippets')}</Button>
      <Popover open={open} onClose={close} anchor={anchor} label={t('Add snippets')} align="start" width="sm:w-80" className="space-y-2 p-2">
        <ComboboxPanel<string> label={t('Add snippets')} placeholder={t('Find a snippet…')} source={snippets} multiple
          getKey={(s) => s} getLabel={(s) => s} selected={chosen} emptyText={t('No snippet matches.')}
          onPick={toggle} onClose={close} />
        <div className="flex justify-end">
          <Button size="sm" disabled={chosen.length === 0} data-add-snippets-confirm
            onClick={() => { onAdd(chosen); close() }}>{t('Add')}</Button>
        </div>
      </Popover>
    </>
  )
}
