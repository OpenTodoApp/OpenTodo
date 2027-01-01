import type { Meta, StoryObj } from '@storybook/react-vite'
import type { DayCell, DayState } from '../../lib/habits'
import { completeTask, createTask, mutate, updateTask } from '../../lib/ops'
import { setHabitsOn } from '../../lib/habitPrefs'
import { addDaysISO } from '../../lib/dates'
import { checkIn, setDayNote, setPastDay } from '../../lib/habitActions'
import { occurrenceId } from '../../lib/ids'
import { useEffect } from 'react'
import ReviewHabits from '../review/ReviewHabits'
import { offerNote } from './checkInNoteStore'
import { DayNoteDialog } from './DayNoteDialog'
import { TODAY, withClock, withSeed } from '../stories/fixtures'
import { TaskListView } from '../TaskListView'
import { useLiveTasks } from '../../lib/liveTasks'
import { db } from '../../lib/db'
import { HabitFormDialog } from './HabitForm'
import { HabitPage } from './HabitPage'
import HabitsScreen from './HabitsScreen'
import { Thread } from './Thread'
import { TargetBar } from './TargetBar'
import { tallyId } from '../../lib/habitAmounts'

// Habits (OpenSpec changes habits-home and habits-polish) on the frozen Wednesday 14
// October 2026: the Habits screen by part of the day with a graduated habit, its empty
// state with the starters, Today's habits line, a habit's page, the habit form, and
// the thread in every state; with habit-notes the "How did it go?" line, a page with
// the habit's note and its Check-ins, a day's note asking for the state, and Habits
// in the weekly review (the visual baselines
// render each in every built-in theme, light and dark, and at 360 px).
const meta: Meta = { title: 'Screens/Habits' }
export default meta

async function habit(title: string, rule: string, due: string, extra: Record<string, unknown> = {}): Promise<string> {
  const id = await createTask({ title, due: { date: due }, recurrence: rule })
  await updateTask(id, { habit: true, ...extra })
  return id
}

async function seedHabits(): Promise<void> {
  await mutate('user_prefs', 'me', { habits: 'on' })
  const run = await habit('Run', 'every mon, wed, fri', '2026-10-05', { day_part: 'morning', habit_anchor: 'After coffee', habit_tiny: 'Shoes on, out the door' })
  for (const d of ['2026-10-05', '2026-10-07', '2026-10-09', '2026-10-12']) await completeTask(run, { today: d })
  const read = await habit('Read', 'every day', '2026-10-01', { evening: true, habit_anchor: 'After dinner', habit_tiny: 'One page' })
  for (let d = 1; d <= 13; d++) {
    const day = `2026-10-${String(d).padStart(2, '0')}`
    if (d === 9 || d === 10) continue
    await completeTask(read, { today: day })
  }
  await setPastDay(read, '2026-10-11', 'tiny', 1, TODAY)
  const water = await habit('Drink water', 'every day', '2026-10-12', { habit_tiny: 'One glass' })
  await completeTask(water, { today: '2026-10-12' })
  await completeTask(water, { today: '2026-10-13' })
  await checkIn(water, true, { today: TODAY })
  await habit('Stretch', 'every weekday', '2026-10-14', { day_part: 'afternoon' })
  // A long title stays on one line (habits-polish D2); a weekly habit due later still has its button.
  await habit('Practise the Bach cello suite in G major, first movement', 'every day', '2026-10-14', { habit_color: '#8b5cf6' })
  await habit('Call home', 'every sun', '2026-10-18')
  await habit('Floss', 'every day', '2026-09-01', { habit_graduated_at: 1 })
}

/** The screen: Morning, Afternoon, This Evening, Any time, and the folded Graduated group. */
export const Screen: StoryObj = {
  ...withSeed(seedHabits),
  render: () => <div className="-m-4 bg-canvas"><HabitsScreen /></div>,
}

/** No habit yet: three starters, no illustration. */
export const Empty: StoryObj = {
  ...withSeed(async () => { await setHabitsOn(true) }),
  render: () => <div className="-m-4 bg-canvas"><HabitsScreen /></div>,
}

/** Today with Habits on: one-line pills above the tasks, each as wide as its title, wrapping; a habit kept today filled and tinted, the tiny version half filled, an amount by its share (today-habits-pills). */
export const TodayStrip: StoryObj = {
  ...withSeed(async () => {
    await seedHabits()
    const gym = await habit('Lift at the gym after work', 'every day', TODAY, { habit_target: 4, habit_period: 'week', day_part: 'afternoon' })
    await setPastDay(gym, '2026-10-12', 'done', 1, TODAY)
    const glasses = await habit('Glasses of water', 'every day', TODAY, { habit_amount: 8, habit_unit: 'glasses', day_part: 'morning' })
    for (let i = 0; i < 3; i++) await checkIn(glasses, false, { today: TODAY })
    await createTask({ title: 'Send the invoice', due: { date: TODAY } })
  }),
  render: () => <div className="-m-4 bg-canvas"><TaskListView route={{ view: 'today' }} /></div>,
}

const week = (states: DayState[]): DayCell[] => states.map((state, i) => ({ date: addDaysISO(TODAY, i - 6), state, today: i === 6 }))

/** Every state of the thread: done and joined, tiny, a dotted skip, a miss, two misses (thin), and today's ring and filled mark. */
export const ThreadStates: StoryObj = {
  decorators: [withClock],
  render: () => (
    <div className="space-y-3" data-hue="teal">
      <Thread days={week(['done', 'done', 'skipped', 'missed', 'done', 'tiny', 'pending'])} today={TODAY} label="A week with a skip and a miss" />
      <Thread days={week(['done', 'missed', 'missed', 'done', 'blank', 'done', 'done'])} today={TODAY} label="Two misses, then back on track" />
      <Thread days={week(['blank', 'done', 'blank', 'done', 'blank', 'missed', 'pending'])} today={TODAY} label="Three days a week" />
    </div>
  ),
}

/** The new shapes (habit-targets D5): a target bar with earlier weeks met and not met, and days filled by their share of an amount. */
export const TargetsAndAmounts: StoryObj = {
  decorators: [withClock],
  render: () => (
    <div className="space-y-3" data-hue="teal">
      <TargetBar thread={{ period: 'week', target: 3, count: 2, past: [false, true, true] }} />
      <TargetBar thread={{ period: 'month', target: 10, count: 7, past: [true] }} />
      <Thread days={week(['done', 'partial', 'done', 'partial', 'blank', 'done', 'partial']).map((d, i) => ({ ...d, ...(d.state === 'partial' ? { amount: [0, 2, 0, 6, 0, 0, 5][i] } : {}) }))}
        today={TODAY} goal={8} unit="glasses" label="Water, 8 glasses a day" />
    </div>
  ),
}

/** Gym three times a week and Water with eight glasses on the Habits screen (habit-targets). */
async function seedTargets(): Promise<void> {
  await mutate('user_prefs', 'me', { habits: 'on' })
  const gym = await habit('Gym', 'every day', TODAY, { habit_target: 3, habit_period: 'week', day_part: 'morning' })
  for (const d of ['2026-09-29', '2026-10-05', '2026-10-07', '2026-10-09', '2026-10-12']) await setPastDay(gym, d, 'done', 1, TODAY)
  const water = await habit('Water', 'every day', TODAY, { habit_amount: 8, habit_unit: 'glasses' })
  for (const [date, count] of [['2026-10-12', 8], ['2026-10-13', 5], [TODAY, 3]] as const) {
    await mutate('habit_tally', tallyId(water, date, 'story'), { series_id: water, date, device: 'story', count, created_at: 1, deleted_at: null })
  }
  await setPastDay(water, '2026-10-12', 'done', 1, TODAY)
}

export const ScreenWithTargets: StoryObj = {
  ...withSeed(seedTargets),
  render: () => <div className="-m-4 bg-canvas"><HabitsScreen /></div>,
}

/** Read's own page (habits-polish D3): facts, the tiny version, its numbers, Check in and the month history. */
export const Page: StoryObj = {
  ...withSeed(seedHabits),
  render: () => <div className="-m-4 bg-canvas"><ByTitle title="Read" render={(id) => <HabitPage id={id} />} /></div>,
}

/** A habit kept for months (habits-complete D7, D8): the month in its colour and its year as a heatmap. */
export const PageWithYear: StoryObj = {
  ...withSeed(async () => {
    await mutate('user_prefs', 'me', { habits: 'on' })
    const start = addDaysISO(TODAY, -150)
    const read = await habit('Read', 'every day', start, { evening: true, habit_anchor: 'After dinner', habit_tiny: 'One page' })
    await completeTask(read, { today: start })
    await updateTask(read, { due: { date: TODAY } })
    for (let i = 149; i >= 1; i--) {
      const n = (i * 7919) % 10
      if (n < 7) await setPastDay(read, addDaysISO(TODAY, -i), n === 0 ? 'tiny' : 'done', 1, TODAY)
      else if (n === 7) await setPastDay(read, addDaysISO(TODAY, -i), 'skipped', 1, TODAY)
    }
  }),
  render: () => <div className="-m-4 bg-canvas"><ByTitle title="Read" render={(id) => <HabitPage id={id} />} /></div>,
}

/** Edit habit (habits-polish D4): the lean form with Colour and the "?" after Tiny version and After. */
export const Form: StoryObj = {
  ...withSeed(seedHabits),
  render: () => <ByTitle title="Read" render={(id, task) => <HabitFormDialog req={{ taskId: id }} task={task} />} />,
}

/** Stretch every 2 days after the last time (habit-gap), kept on the 2nd, the 4th and early on the 7th, due on the 9th and not kept since. */
async function seedGap(): Promise<void> {
  await mutate('user_prefs', 'me', { habits: 'on' })
  const id = await habit('Stretch', 'every 2 days after completion', '2026-10-02', { day_part: 'morning' })
  for (const d of ['2026-10-02', '2026-10-04', '2026-10-07']) await checkIn(id, false, { today: d })
}

/** A habit every few days (habit-gap): the days in between rest, the 9th missed, today due. */
export const EveryFewDaysPage: StoryObj = {
  ...withSeed(seedGap),
  render: () => <div className="-m-4 bg-canvas"><ByTitle title="Stretch" render={(id) => <HabitPage id={id} />} /></div>,
}

/** The form of a habit every few days (habit-gap D4): Every few days with its days. */
export const EveryFewDaysForm: StoryObj = {
  ...withSeed(seedGap),
  render: () => <ByTitle title="Stretch" render={(id, task) => <HabitFormDialog req={{ taskId: id }} task={task} />} />,
}

function ByTitle({ title, render }: { title: string; render: (id: string, task: NonNullable<ReturnType<typeof useLiveTasks>>[number]) => React.ReactNode }) {
  const task = useLiveTasks()?.find((x) => x.title === title && !x.series_id)
  return task ? <>{render(task.id, task)}</> : null
}

/** Notes on Run (habit-notes): the habit's own note and three check-in notes, one of them a week back. */
async function seedNotes(): Promise<void> {
  await seedHabits()
  const run = (await db.tasks.filter((x) => x.title === 'Run' && !x.series_id).first())!.id
  await updateTask(run, { description: 'Training for the 10k in March. Easy pace, no watch.' })
  await setDayNote(occurrenceId(run, '2026-10-12'), '5k, knee a bit sore')
  await setDayNote(occurrenceId(run, '2026-10-09'), 'Rain the whole way. **Still went.**')
  await setDayNote(occurrenceId(run, '2026-10-05'), 'First run in a month')
}

/** After a check-in (habit-notes D2): one quiet "How did it go?" line under the row. */
export const CheckInLine: StoryObj = {
  ...withSeed(seedHabits),
  render: () => <div className="-m-4 bg-canvas"><Offer title="Drink water" /><HabitsScreen /></div>,
}

/** Run's page with its own note first, note marks in the grid and Check-ins newest first (habit-notes D3). */
export const PageWithCheckIns: StoryObj = {
  ...withSeed(seedNotes),
  render: () => <div className="-m-4 bg-canvas"><ByTitle title="Run" render={(id) => <HabitPage id={id} />} /></div>,
}

/** Note on a missed day (habit-notes D2): the day's state is asked for first. */
export const DayNoteState: StoryObj = {
  ...withSeed(seedHabits),
  render: () => <ByTitle title="Read" render={(id) => <DayNoteDialog seriesId={id} date="2026-10-10" onClose={() => {}} />} />,
}

/** Look back in the weekly review (habit-notes D6): each habit's week, its measure and the week's notes. */
export const WeeklyReviewHabits: StoryObj = {
  ...withSeed(seedNotes),
  render: () => <div className="max-w-xl"><ReviewHabits today={TODAY} weekStart={1} /></div>,
}

function Offer({ title }: { title: string }) {
  const id = useLiveTasks()?.find((x) => x.title === title && !x.series_id)?.id
  useEffect(() => { if (id) offerNote(id, occurrenceId(id, TODAY)) }, [id])
  return null
}
