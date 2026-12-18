import type { Meta, StoryObj } from '@storybook/react-vite'
import { Button, SettingRow, SettingsSection } from '../ui'

const meta: Meta = { title: 'Proposals/android-quick-add-presets', tags: ['no-visual', '!autodocs'] }
export default meta

const fields = [['Workspace', 'Work'], ['Project', 'Backend'], ['Labels', '@urgent'], ['Priority', 'P1'], ['Due date', 'Today']] as const
function Preset({ compact }: { compact: boolean }) {
  return (
    <div className="max-w-sm">
      <SettingsSection title="Quick add preset">
        {fields.map(([name, value]) => (
          <SettingRow key={name} label={name} control={<Button variant={compact ? 'ghost' : 'secondary'}>{value}</Button>} />
        ))}
      </SettingsSection>
    </div>
  )
}
export const Rows: StoryObj = { name: 'A: Rows', render: () => <Preset compact /> }
export const Buttons: StoryObj = { name: 'B: Buttons', render: () => <Preset compact={false} /> }
