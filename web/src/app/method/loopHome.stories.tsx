import type { Meta, StoryObj } from '@storybook/react-vite'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { db } from '../../lib/db'
import { createLabel } from '../../lib/labels'
import { createProject, createTask, REVIEW_DEFAULTS, setTaskCompleted } from '../../lib/ops'
import { setMethodMode } from '../../lib/method/mode'
import { HEX, seeded, withClock, withSeed } from '../stories/fixtures'
import { LoopHome, LoopSkeleton } from './LoopHome'

// The Loop home (OpenSpec changes loop-home-refresh and loop-guided-dashboard;
// open-loops "Loop home" and "Loop pulse"): the Next step card, the five moves as a
// stepper with the next move lit, the pulse line, and a move open in place, over
// seeded local rows. Light and dark, 375 and 1280 px, through the a11y and visual gates.
const meta: Meta = { title: 'Screens/Loop home' }
export default meta

const at = (daysAgo: number, hour = 10) => new Date(2026, 9, 14 - daysAgo, hour).getTime()

/** A task created `createdAgo` days ago, in a project or the Inbox, done `doneAgo` days ago when given. */
async function seedTask(title: string, createdAgo: number, project: string | null = null, doneAgo: number | null = null, labels: string[] = []) {
  const id = await createTask({ title, project_id: project, labels })
  await db.tasks.update(id, { created_at: at(createdAgo) })
  if (doneAgo !== null) { await setTaskCompleted(id, true); await db.tasks.update(id, { completed_at: at(doneAgo, 16) }) }
  return id
}

async function seedBusy() {
  await setMethodMode('first')
  seeded.home = await createProject({ name: 'Home renovation', color: HEX.orange })
  seeded.work = await createProject({ name: 'Work', color: HEX.blue })
  await createProject({ name: 'Side project', color: HEX.violet })
  seeded.calls = await createLabel({ name: '@calls', color: HEX.teal })
  for (let i = 0; i < 8; i++) await seedTask(['Renew passport', 'Idea for the garden', 'Call back the insurance', 'Read the contract', 'Birthday present for Mara', 'Fix the bike light', 'Ask Ana about the launch date', 'Book the dentist'][i], [6, 5, 4, 3, 2, 1, 0, 0][i])
  const quotes = await seedTask('Get three quotes for the kitchen', 12, seeded.home)
  const reply = await seedTask('Reply to Ana about the launch date', 3, seeded.work, null, [seeded.calls])
  await seedTask('Draft the Q4 plan outline', 2, seeded.work)
  for (let i = 0; i < 9; i++) await seedTask(`Done ${i}`, 13, seeded.work, [13, 12, 12, 10, 9, 9, 6, 3, 1][i])
  for (let i = 0; i < 4; i++) await seedTask(`Finished ${i}`, 5, null, [3, 2, 1, 0][i])
  await db.review.put({ ...REVIEW_DEFAULTS, id: 'me', completed_at: at(9), monthly_at: at(20), focus_date: '2026-10-14', focus: `${quotes},${reply}`, _clock: {} })
  await setTaskCompleted(quotes, true)
}

async function seedClosed() {
  await setMethodMode('first')
  seeded.home = await createProject({ name: 'Home renovation', color: HEX.orange })
  seeded.work = await createProject({ name: 'Work', color: HEX.blue })
  const plan = await seedTask('Draft the Q4 plan outline', 2, seeded.work)
  const plumber = await seedTask('Call the plumber back', 1, seeded.home)
  for (let i = 0; i < 12; i++) await seedTask(`Done ${i}`, 13, i % 2 ? seeded.work : seeded.home, [13, 12, 11, 10, 9, 8, 7, 5, 4, 3, 1, 0][i])
  await db.review.put({ ...REVIEW_DEFAULTS, id: 'me', completed_at: at(2), daily_at: at(0, 8), monthly_at: at(20), focus_date: '2026-10-14', focus: `${plan},${plumber}`, _clock: {} })
}

async function seedPlace() {
  await setMethodMode('first')
  seeded.home = await createProject({ name: 'Home renovation', color: HEX.orange })
  const family = await createProject({ name: 'Family', color: HEX.violet })
  const italian = await createProject({ name: 'Learn Italian', color: HEX.teal })
  await createProject({ name: 'Garden', color: HEX.green })
  for (const title of ['Plan the summer trip', 'Sort the photo albums', 'Book the photographer', 'Call Grandma about Sunday']) await seedTask(title, 40, family)
  const late = await seedTask('Renew the kids’ passports', 30, family)
  await db.tasks.update(late, { due: { date: '2026-10-09' } })
  await seedTask('Choose the tiles', 25, seeded.home, 24)
  const someday1 = await seedTask('Find a conversation partner', 50, italian)
  const someday2 = await seedTask('Read a novel in Italian', 50, italian)
  for (const id of [someday1, someday2]) await db.tasks.update(id, { start: 'someday' })
  await seedTask('Order seeds', 2, null)
  await db.review.put({ ...REVIEW_DEFAULTS, id: 'me', completed_at: at(3), daily_at: at(0, 8), monthly_at: at(10), _clock: {} })
}

/** The open move is a lazy chunk: the visual check waits until its part is on screen. */
function Settled({ part, children }: { part: string; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null)
  const [done, setDone] = useState(false)
  useEffect(() => {
    let stop = false
    const tick = () => {
      if (stop) return
      const ready = root.current?.querySelector(`[data-loop-part="${part}"] ${part === 'clarify' ? '[data-triage-card]' : '*'}`)
      // The triage card takes the focus once its task is on screen: wait for that, then rest without the ring.
      if (ready && (part !== 'clarify' || document.activeElement === ready)) { (document.activeElement as HTMLElement | null)?.blur(); setDone(true); return }
      setTimeout(tick, 50)
    }
    tick()
    return () => { stop = true }
  }, [part])
  return <div ref={root}>{children}{!done && <span data-story-pending />}</div>
}

/** A busy morning: eight in the Inbox, the Next step card names Clarify, Place and Review need the user, the pulse line. */
export const BusyMorning: StoryObj = {
  ...withSeed(seedBusy),
  render: () => <LoopHome />,
}

/** The same morning with Clarify open in place: the triage card on the first Inbox task and how many are left. */
export const ClarifyOpen: StoryObj = {
  ...withSeed(seedBusy),
  render: () => <Settled part="clarify"><LoopHome move="clarify" /></Settled>,
}

/** A closed loop: done marks on Catch, Clarify, Place and Review; the card names Do, and Do is open with today's focus and the next actions. */
export const LoopClosed: StoryObj = {
  ...withSeed(seedClosed),
  render: () => <Settled part="do"><LoopHome move="do" /></Settled>,
}

/** Place open: projects without a next action and a stalled one, each saying why, with its actions and the walk as the card's footer. */
export const PlaceOpen: StoryObj = {
  ...withSeed(seedPlace),
  render: () => <Settled part="place"><LoopHome move="place" /></Settled>,
}

/** The loading state has the final layout's shape, so nothing shifts when the rows arrive. */
export const Loading: StoryObj = {
  decorators: [withClock],
  render: () => <LoopSkeleton />,
}
