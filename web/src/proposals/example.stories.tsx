import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { Card, Icon, type IconName, SettingRow, SettingsSection, Switch } from '../ui'
import { SETTINGS_COPY } from '../lib/settingsCopy'

// The template for a design proposal (OpenSpec change design-guide D4; docs/contributing/design-workbench.md
// "Proposing a design"): one story per alternative, drawn with the shared primitives and
// fixture data, tagged no-visual. A real proposal is web/src/proposals/<change>.stories.tsx,
// titled Proposals/<change>, and is deleted when its change is archived.
// This one replays the choice made in features-one-list: A was chosen.
const F = SETTINGS_COPY.features.rows
const FEATURES: { id: keyof typeof F; icon: IconName }[] = [
  { id: 'habits', icon: 'leaf' },
  { id: 'focus', icon: 'timer' },
  { id: 'notes', icon: 'notebook-pen' },
]

function useSwitches() {
  const [on, setOn] = useState<Record<string, boolean>>({ habits: true, focus: false, notes: true })
  return [on, (id: string, value: boolean) => setOn({ ...on, [id]: value })] as const
}

function Rows() {
  const [on, set] = useSwitches()
  return (
    <div className="max-w-reading">
      <SettingsSection title="Notes and habits">
        {FEATURES.map(({ id, icon }) => (
          <SettingRow key={id} icon={icon} label={F[id].label} description={F[id].description}
            control={<Switch checked={on[id]} onChange={(v) => set(id, v)} label={F[id].label} hideLabel />} />
        ))}
      </SettingsSection>
    </div>
  )
}

function Tiles() {
  const [on, set] = useSwitches()
  return (
    <div className="grid max-w-reading gap-3 sm:grid-cols-3">
      {FEATURES.map(({ id, icon }) => (
        <Card key={id}>
          <div className="flex items-center justify-between gap-2">
            <Icon name={icon} size="md" />
            <Switch checked={on[id]} onChange={(v) => set(id, v)} label={F[id].label} hideLabel />
          </div>
          <p className="mt-2 text-body font-semibold text-strong">{F[id].label}</p>
          <p className="text-meta text-muted">{F[id].description}</p>
        </Card>
      ))}
    </div>
  )
}

const meta: Meta = { title: 'Proposals/Example', tags: ['no-visual', '!autodocs'] }
export default meta
export const ARows: StoryObj = { name: 'A: Rows', render: () => <Rows /> }
export const BTiles: StoryObj = { name: 'B: Tiles', render: () => <Tiles /> }
