import type { Meta, StoryObj } from '@storybook/react-vite'
import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { createProject, createTask, setTaskCompleted } from '../lib/ops'
import { saveShowCompleted } from '../lib/sections'
import { defaultListDisplay, DISPLAY_KINDS, type ListDisplay } from '../lib/listDisplay'
import { HiddenNote } from '../app/task-list/ListChrome'
import { ListGroupHeader } from '../ui'
import { Shell } from '../app/Shell'
import { navigate } from '../app/router'
import { DisplayOptionsBody } from '../app/views/DisplayOptionsBody'
import { HEX, seedInbox, storyUser, withSeed } from '../app/stories/fixtures'

// Completed tasks in every list. A: every list ends with a folded Completed group, without
// a switch to find first. B: hidden until asked, every list ends with "n completed · Show".
// Both share one row, Completed tasks, in every list's Display options.
const meta: Meta = { title: 'Proposals/completed-everywhere', tags: ['no-visual', '!autodocs'] }
export default meta

async function seedGroceries(shown: boolean) {
  const id = await createProject({ name: 'Groceries', color: HEX.green })
  for (const title of ['Tomatoes', 'Bread', 'Olive oil']) await createTask({ title, project_id: id })
  for (const title of ['Milk', 'Butter', 'Eggs', 'Coffee', 'Bananas', 'Pasta']) await setTaskCompleted(await createTask({ title, project_id: id }), true)
  if (shown) await saveShowCompleted(id, true)
  navigate({ view: 'project', id })
}

async function seedInboxPage() {
  await seedInbox()
  navigate({ view: 'inbox' })
}

const Page = () => <div className="-m-4 h-[50rem] overflow-hidden bg-canvas"><Shell user={storyUser} onLogout={() => {}} /></div>

/** Draws `children` after the list's last group, where the Inbox has nothing today. */
function AtTheEnd({ children }: { children: ReactNode }) {
  const [host, setHost] = useState<HTMLElement | null>(null)
  useEffect(() => {
    const find = () => {
      const rows = document.querySelectorAll('[data-task-id]')
      const section = rows[rows.length - 1]?.closest('section, [data-group]')
      if (!section || document.querySelector('[data-proposal-end]')) return
      const el = document.createElement('div')
      el.dataset.proposalEnd = ''
      section.after(el)
      setHost(el)
    }
    find()
    const timer = setInterval(find, 100)
    return () => clearInterval(timer)
  }, [])
  return <>{!host && <span data-story-pending />}{host && createPortal(children, host)}</>
}

/** Opens the project's real Completed group, folded by default. */
function Open() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const timer = setInterval(() => {
      const button = document.querySelector<HTMLButtonElement>('[data-completed-group] [data-group-toggle]')
      if (!button) return
      if (button.getAttribute('aria-expanded') === 'false') button.click()
      else { setOpen(true); clearInterval(timer) }
    }, 150)
    return () => clearInterval(timer)
  }, [])
  return open ? null : <span data-story-pending />
}

export const AGroceries: StoryObj = { name: 'A: Groceries', ...withSeed(() => seedGroceries(true)), render: () => <Page /> }
export const AGroceriesOpen: StoryObj = { name: 'A: Groceries, open', ...withSeed(() => seedGroceries(true)), render: () => <><Page /><Open /></> }
export const AInbox: StoryObj = {
  name: 'A: Inbox',
  ...withSeed(seedInboxPage),
  render: () => <><Page /><AtTheEnd><ListGroupHeader bar={window.innerWidth >= 768} title="Completed" count={12} collapsed onToggle={() => {}} /></AtTheEnd></>,
}
export const BGroceries: StoryObj = { name: 'B: Groceries', ...withSeed(() => seedGroceries(false)), render: () => <Page /> }
export const BInbox: StoryObj = {
  name: 'B: Inbox',
  ...withSeed(seedInboxPage),
  render: () => <><Page /><AtTheEnd><HiddenNote count={12} onShow={() => {}} /></AtTheEnd></>,
}

function Panel() {
  const [value, setValue] = useState<ListDisplay>({ ...defaultListDisplay('inbox'), showCompleted: true })
  const k = DISPLAY_KINDS.inbox
  return (
    <div className="w-[22rem] rounded-card border border-strong bg-pop">
      <DisplayOptionsBody<ListDisplay> value={value} onChange={(patch) => setValue({ ...value, ...patch })} groupOptions={k.groups} sortOptions={k.sorts} />
    </div>
  )
}
export const DisplayOptions: StoryObj = { name: 'Both: Display options', render: () => <Panel /> }
