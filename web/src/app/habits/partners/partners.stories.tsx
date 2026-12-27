import type { Meta, StoryObj } from '@storybook/react-vite'
import { setMeta } from '../../../lib/db'
import { setPastDay } from '../../../lib/habitActions'
import { createTask, mutate, updateTask } from '../../../lib/ops'
import { HEX, seeded, TODAY, withSeed } from '../../stories/fixtures'
import HabitsScreen from '../HabitsScreen'
import { cheer, partner, sharedHabit } from '../../stories/habitPartners'
import { InviteDialog } from './HabitPartnersRow'
import { PartnerPage } from './PartnerPage'

// Habit partners (OpenSpec change habit-partners) on the frozen Wednesday 14 October
// 2026: the Habits screen with an invitation, habits done together as two rings (apart
// and joined) and one to cheer for; a partner's page, together and cheering; the invitation.
const meta: Meta = { title: 'Screens/Habit partners' }
export default meta

async function seed(): Promise<void> {
  await mutate('user_prefs', 'me', { habits: 'on' })
  const habit = async (title: string, color: string, kept: string[]) => {
    const id = await createTask({ title, due: { date: '2026-10-08' }, recurrence: 'every day' })
    await updateTask(id, { habit: true, habit_color: color })
    for (const d of kept) await setPastDay(id, d, 'done', 1, TODAY)
    await updateTask(id, { due: { date: TODAY } })
    return id
  }
  const run = await habit('Run', HEX.blue, ['2026-10-08', '2026-10-09', '2026-10-11', '2026-10-12', '2026-10-13'])
  const read = await habit('Read', HEX.violet, ['2026-10-08', '2026-10-10', '2026-10-12'])
  seeded.run = run
  await setMeta('habitPartners', [
    partner({ id: 'p-invite', status: 'received', person: { id: 'u-ana', name: 'Ana' }, invited: { title: 'Stretch', rule: 'every day', color: HEX.orange } }),
    partner({ id: 'p-run', habit_id: run, habit: sharedHabit('Run', HEX.blue, TODAY, 'x.xxxxo'), days_together: 24, cheers: [
      cheer({ id: 'c3', kind: 'sealed', open: false, opens_in: 3 }),
      cheer({ id: 'c2', mine: true, text: 'See you out there tomorrow!', thanked: true }),
      cheer({ id: 'c1', text: 'Rain and you still went. Hero' }),
    ] }),
    partner({ id: 'p-read', person: { id: 'u-ben', name: 'Ben' }, habit_id: read, habit: sharedHabit('Read', HEX.violet, TODAY, 'xxx.xtx'), days_together: 9 }),
    partner({ id: 'p-guitar', mode: 'watch', person: { id: 'u-luca', name: 'Luca' }, habit: sharedHabit('Guitar', HEX.green, TODAY, '.xx.xxo'), cheers: [cheer({ id: 'c4', kind: 'wave', mine: true })] }),
  ])
}

/** An invitation, two habits done together, one to cheer for. */
export const Screen: StoryObj = { ...withSeed(seed), render: () => <div className="-m-4 bg-canvas"><HabitsScreen /></div> }
/** A habit done together: the rings, the days together, a closed note and messages. */
export const Together: StoryObj = { ...withSeed(seed), render: () => <div className="-m-4 bg-canvas"><PartnerPage id="p-run" /></div> }
/** A habit someone else does. */
export const Cheering: StoryObj = { ...withSeed(seed), render: () => <div className="-m-4 bg-canvas"><PartnerPage id="p-guitar" /></div> }
/** Inviting: an address and who does the habit. */
export const Invite: StoryObj = {
  ...withSeed(seed),
  render: () => <InviteDialog task={{ id: 'run', title: 'Run' } as never} onClose={() => undefined} />,
}
