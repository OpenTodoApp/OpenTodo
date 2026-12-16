import type { Meta, StoryObj } from '@storybook/react-vite'
import type { Task } from '../../lib/types'
import { PhoneFrame } from '../stories/frame'
import { TodayHabitsRow } from './TodayHabitsRow'

// Today's habits on a phone as one row (calm-mobile, phone-ui "Habits as one row on Today").
const meta: Meta = { title: 'Phone/Components/Habits row' }
export default meta

const DAY = '2026-11-27'
const habit = (id: string, title: string, more: Partial<Task> = {}) =>
  ({ id, title, habit: true, recurrence: 'every day', completed_at: null, due: { date: DAY }, ...more }) as unknown as Task
const habits = [
  habit('a', 'Read twenty pages of the book on the nightstand', { evening: true }),
  habit('b', 'Stretch', { day_part: 'morning' }),
  habit('c', 'Glasses of water', { day_part: 'afternoon' }),
]

export const Row: StoryObj = {
  name: 'Three habits due, none kept',
  render: () => <PhoneFrame height={120}><div className="px-4 pt-4"><TodayHabitsRow tasks={habits} projects={[]} today={DAY} /></div></PhoneFrame>,
}
