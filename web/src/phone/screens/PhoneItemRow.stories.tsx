import type { Meta, StoryObj } from '@storybook/react-vite'
import { Icon } from '../../ui'
import { PhoneFrame } from '../stories/frame'
import { PhoneItemRow } from './PhoneItemRow'

// A list item that is not a task, as the phone's row (rows-one-system D6): the Trash's
// deleted task, note and project, each with its mark and its menu button.
const meta: Meta = { title: 'Phone/Screens/Item row' }
export default meta

const menu = <button type="button" aria-label="Actions" className="flex h-11 w-11 items-center justify-center rounded-full text-muted"><Icon name="ellipsis" size="sm" /></button>

export const Trash: StoryObj = {
  name: 'Trash items',
  render: () => (
    <PhoneFrame height={260}>
      <div data-phone-list className="px-4 pt-3">
        <ul data-phone-rows>
          <PhoneItemRow id="t" title="Old shopping list" line="Inbox · deleted 14 Oct, 12:00 · 30 days left" mark={<Icon name="list-checks" size="sm" />} end={menu} selected={false} />
          <PhoneItemRow id="n" title="Packing list for the trip to Lisbon in the spring" line="Note · Travel · deleted 13 Oct, 09:10 · 29 days left" mark={<Icon name="notebook-pen" size="sm" />} end={menu} selected={false} />
          <PhoneItemRow id="p" title="Garden" line="Project · deleted 12 Oct, 18:30 · 28 days left" mark={<Icon name="folder" size="sm" />} end={menu} selected={false} />
        </ul>
      </div>
    </PhoneFrame>
  ),
}
