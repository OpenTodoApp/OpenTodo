import type { Meta, StoryObj } from '@storybook/react-vite'
import { useEffect, useMemo, useState } from 'react'
import type { DurationFilter } from '../../lib/filters'
import type { QueryFilter } from '../calendar/queryFilter'
import { HEX, label, TODAY } from '../stories/fixtures'
import { PendingUntil } from '../stories/pendingUntil'
import { ListFilter } from './ListFilter'

// A list's Filter menu (OpenSpec change quick-filters): the quick filters on one line
// each, Custom… (the query in the same panel) and Edit quick filters… (show, hide and
// order them). Each story opens the menu, then the step it shows.
type Opens = 'items' | 'active' | 'custom' | 'edit'
const SETTLED: Record<Opens, string> = {
  items: '[data-action="edit"]', active: '[data-action="clear"]', custom: '[data-query-filter-form]', edit: '[data-quick-filters-edit]',
}

function Demo({ opens }: { opens: Opens }) {
  const [duration, setDuration] = useState<DurationFilter | null>(opens === 'active' ? 'quick' : null)
  const [query, setQuery] = useState(opens === 'active' || opens === 'custom' ? '@errand' : '')
  const labels = useMemo(() => [label('l1', 'errand', HEX.orange), label('l2', 'call', HEX.blue), label('l3', 'deep work', HEX.violet)], [])
  const filter = useMemo<QueryFilter>(() => ({ query, test: null, ctx: { today: TODAY, labels, projects: [] }, setQuery, loading: false }), [query, labels])
  useEffect(() => {
    let frame = 0
    const step = opens === 'custom' ? 'custom' : opens === 'edit' ? 'edit' : null
    const look = () => {
      if (!document.querySelector('[data-overlay]')) document.querySelector<HTMLElement>('[data-filter-menu]')?.click()
      else if (step && !document.querySelector('[data-menu-step]')) document.querySelector<HTMLElement>(`[data-action="${step}"]`)?.click()
      if (!document.querySelector(SETTLED[opens])) frame = requestAnimationFrame(look)
    }
    frame = requestAnimationFrame(look)
    return () => cancelAnimationFrame(frame)
  }, [opens])
  return (
    <div className="flex justify-end" style={{ minHeight: 420 }}>
      <ListFilter duration={duration} onDuration={setDuration} query={filter} />
      <PendingUntil selector={SETTLED[opens]} />
    </div>
  )
}

const meta: Meta<{ opens: Opens }> = {
  title: 'Screens/List filter',
  parameters: { layout: 'padded' },
  render: (args) => <Demo key={args.opens} {...args} />,
  args: { opens: 'items' },
}
export default meta
type Story = StoryObj<{ opens: Opens }>

/** The quick filters on one line each, then Custom… and Edit quick filters…. */
export const Items: Story = {}

/** Quick wins and a query on: their chips beside the button, Clear filter last. */
export const Active: Story = { args: { opens: 'active' } }

/** Custom…: the query field, the label checkboxes, in the same panel. */
export const Custom: Story = { args: { opens: 'custom' } }

/** Edit quick filters…: a checkbox and a move handle per quick filter. */
export const Edit: Story = { args: { opens: 'edit' } }
