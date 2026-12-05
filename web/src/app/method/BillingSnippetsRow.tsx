// Billing snippets in How you work (OpenSpec change billable-tasks, design D6): the
// person's reusable lines, one per line, written when focus leaves, blank lines
// and duplicates dropped. A change from another device replaces the text unless
// it is being edited.
import { useEffect, useRef, useState } from 'react'
import { MAX_SNIPPET_CHARS, MAX_SNIPPETS, parseSnippets, setSnippets } from '../../lib/billing'
import { rowCopy } from '../../lib/settingsCopy'
import { SettingRow, Textarea } from '../../ui'
import { act } from '../actionError'

export function BillingSnippetsRow({ stored }: { stored: string }) {
  const [draft, setDraft] = useState(stored)
  const editing = useRef(false)
  useEffect(() => { if (!editing.current) setDraft(stored) }, [stored])
  const commit = () => {
    editing.current = false
    const next = parseSnippets(draft).join('\n')
    setDraft(next)
    if (next !== stored) act(setSnippets(next))
  }
  return (
    <SettingRow {...rowCopy('how-you-work', 'snippets')} id="billing-snippets" htmlFor="billing-snippets-field" stack
      control={(
        <Textarea id="billing-snippets-field" data-billing-snippets value={draft} rows={Math.min(8, Math.max(3, draft.split('\n').length))}
          maxLength={MAX_SNIPPETS * (MAX_SNIPPET_CHARS + 1)} className="w-full sm:w-80"
          onFocus={() => { editing.current = true }}
          onChange={(e) => { editing.current = true; setDraft(e.target.value) }}
          onBlur={commit} />
      )} />
  )
}
