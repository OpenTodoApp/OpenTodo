import type { Meta, StoryObj } from '@storybook/react-vite'
import type { ComponentType } from 'react'
import { expect, userEvent, within } from 'storybook/test'
import { Menu } from './overlay/Menu'
import { Icon } from './Icon'
import { MenuGroup, MenuItem, MenuSeparator } from './MenuItem'

interface DemoProps {
  /** Controlled when given; leave it undefined for a menu that opens from its trigger. */
  open?: boolean
  /** Told the id of the item that was chosen: rename, up, down, pin, start or delete. */
  onSelect?: (id: string) => void
}

function Demo({ open, onSelect }: DemoProps) {
  const pick = (id: string) => () => onSelect?.(id)
  return (
    <div className="flex justify-end">
      <Menu label="View actions" trigger={<Icon name="ellipsis" size="md" />} triggerClassName="ui-btn ui-btn--ghost ui-btn--md ui-btn--icon" kind="menu" open={open} width="sm:w-64">
        <MenuGroup>
          <MenuItem label="Rename" icon="pencil" shortcut="R" onSelect={pick('rename')} />
          <MenuItem label="Move up" icon="arrow-up" disabled description="Already first in the sidebar" onSelect={pick('up')} />
          <MenuItem label="Move down" icon="arrow-down" onSelect={pick('down')} />
        </MenuGroup>
        <MenuSeparator />
        <MenuGroup label="Sidebar">
          <MenuItem label="Pin to sidebar" checked onSelect={pick('pin')} />
          <MenuItem label="Set as start view" checked={false} onSelect={pick('start')} />
        </MenuGroup>
        <MenuSeparator />
        <MenuItem label="Delete view" icon="trash-2" danger shortcut="Del" onSelect={pick('delete')} />
      </Menu>
    </div>
  )
}

const meta: Meta<DemoProps> = { title: 'UI/Menu', component: MenuItem as unknown as ComponentType<DemoProps>, parameters: { layout: 'padded' } }
export default meta

// The unit test (MenuItem.test.tsx) composes this story with `open` left undefined, so the menu
// opens from its trigger and it checks the keys, the announced shortcuts and the pressed colours
// on the same items the workbench shows.
/**
 * The state only a play function reaches: the menu is closed until its trigger is pressed, then
 * the keyboard moves down twice (the disabled item is skipped), so Pin to sidebar shows its focus
 * ring. The visual gate captures it after the play function, so its baseline shows this state.
 */
export const OpenedFromTheTrigger: StoryObj<DemoProps> = {
  name: 'Opened from the trigger',
  render: (args) => <div style={{ minHeight: 420 }}><Demo {...args} /></div>,
  play: async ({ canvasElement }) => {
    await userEvent.click(await within(canvasElement).findByRole('button', { name: 'View actions' }))
    await within(document.body).findByRole('menu')
    await userEvent.keyboard('{ArrowDown}{ArrowDown}')
    await expect(await within(document.body).findByRole('menuitemcheckbox', { name: /Pin to sidebar/ })).toHaveFocus()
  },
}

export const Open: StoryObj<DemoProps> = {
  args: { open: true },
  render: (args) => <div style={{ minHeight: 420 }}><Demo {...args} /></div>,
  play: async () => {
    const menu = await within(document.body).findByRole('menu')
    const items = within(menu)
    await expect(items.getAllByRole('menuitem')).toHaveLength(4)
    await expect(items.getAllByRole('menuitemcheckbox')).toHaveLength(2)
    await expect(items.getByRole('menuitemcheckbox', { name: /Pin to sidebar/ })).toHaveAttribute('aria-checked', 'true')
    await expect(items.getByRole('menuitem', { name: /Move up/ })).toBeDisabled()
  },
}
