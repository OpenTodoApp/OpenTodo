import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { Button, Checkbox, Dialog, RadioGroup, SettingRow, SettingsSection, Switch } from '../ui'
import { SETTINGS_COPY } from '../lib/settingsCopy'

// Live examples for Guide → Patterns (OpenSpec change design-guide D2), drawn with the
// shared primitives. no-visual: the primitives have baselines of their own.
const F = SETTINGS_COPY.features.rows

function Controls() {
  const [habits, setHabits] = useState(true)
  const [week, setWeek] = useState<'mon' | 'sun'>('mon')
  const [copy, setCopy] = useState({ notes: true, subtasks: false })
  return (
    <div className="max-w-reading space-y-8">
      <SettingsSection title="Applies at once: Switch" level={3}>
        <SettingRow label={F.habits.label} description={F.habits.description}
          control={<Switch checked={habits} onChange={setHabits} label={F.habits.label} hideLabel />} />
      </SettingsSection>
      <SettingsSection title="One of a few: RadioGroup" level={3}>
        <SettingRow label="Week starts on" stack
          control={<RadioGroup label="Week starts on" hideLabel variant="list" value={week} onChange={setWeek}
            options={[{ value: 'mon', label: 'Monday' }, { value: 'sun', label: 'Sunday' }]} />} />
      </SettingsSection>
      <section>
        {/* The same heading and edge as the settings sections above, so the three line up. */}
        <h3 className="px-0.5 text-body font-medium text-default">Saved with the form: Checkbox</h3>
        <Card padding="none" className="mt-3 flex flex-col items-start gap-3 p-4">
          <Checkbox label="Copy notes" checked={copy.notes} onChange={(e) => setCopy({ ...copy, notes: e.target.checked })} />
          <Checkbox label="Copy subtasks" checked={copy.subtasks} onChange={(e) => setCopy({ ...copy, subtasks: e.target.checked })} />
          <Button size="sm" variant="primary">Duplicate</Button>
        </Card>
      </section>
    </div>
  )
}

function Sheet() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button onClick={() => setOpen(true)}>Edit labels</Button>
      {open && (
        <Dialog title="Labels" placement="sheet" onClose={() => setOpen(false)} footer={<Button onClick={() => setOpen(false)}>Close</Button>}>
          <ul className="space-y-1 text-body">
            <li>errands</li>
            <li>home</li>
            <li>waiting</li>
          </ul>
        </Dialog>
      )}
    </>
  )
}

const meta: Meta = { title: 'Guide/Pattern examples', tags: ['no-visual', '!autodocs'] }
export default meta
export const ControlsForASetting: StoryObj = { render: () => <Controls /> }
export const CloseNotDone: StoryObj = { render: () => <Sheet /> }
