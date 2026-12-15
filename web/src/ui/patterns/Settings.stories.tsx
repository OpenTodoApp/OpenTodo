import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { Avatar } from '../Avatar'
import { Badge } from '../Card'
import { Select } from '../Field'
import { StatusIndicator } from '../StatusIndicator'
import { Button, IconButton } from '../Button'
import { Icon } from '../Icon'
import { LearnMore as LearnMoreLink } from '../LearnMore'
import { Switch } from '../Switch'
import { ListRow } from './ListRow'
import { SettingRow, SettingsSection } from './SettingsSection'
import { SETTINGS_COPY } from '../../lib/settingsCopy'

// Card and row text comes from the settings copy table, as in the app (settings-copy D2).
// Every section is flat, its rows between hairlines; state is a status dot (precision-settings D3, D4).
const MFA = SETTINGS_COPY.mfa
const TITLES = SETTINGS_COPY.notifications.rows.titles
const WEEK = SETTINGS_COPY['date-time'].rows.weekStart

function Section({ learnMore }: { learnMore?: string }) {
  const [on, setOn] = useState(true)
  return (
    <div className="max-w-reading space-y-8">
      <SettingsSection title={MFA.title} description={MFA.description} learnMore={learnMore}>
        <SettingRow label={MFA.rows.status.label} status={<StatusIndicator tone="success">On · Authenticator app</StatusIndicator>} control={<Button size="sm">Manage</Button>} />
        <SettingRow label={MFA.rows.recovery.label} description={MFA.rows.recovery.description} status="7 of 10 left" control={<Button size="sm">View</Button>} />
        <SettingRow label={TITLES.label} description={TITLES.description} control={<Switch checked={on} onChange={setOn} label={TITLES.label} hideLabel />} />
        <SettingRow label={WEEK.label} control={<Select aria-label={WEEK.label} defaultValue="mon"><option value="mon">Monday</option><option value="sun">Sunday</option></Select>} />
      </SettingsSection>
      <SettingsSection title="Passkeys" level={2}>
        <ListRow leading={<Icon name="key-round" size="md" />} label="MacBook Touch ID" meta="Used yesterday" menu={<IconButton icon="ellipsis" label="Passkey actions" size="sm" />} />
        <ListRow leading={<Avatar id="u-sam" name="Sam Rivera" size="md" />} label="Sam Rivera with a very long display name that has to wrap on a phone screen" meta="sam@example.com"
          badges={<><Badge hue="indigo">Admin</Badge><StatusIndicator tone="warning">Invited</StatusIndicator></>}
          menu={<IconButton icon="ellipsis" label="Member actions" size="sm" />} />
      </SettingsSection>
    </div>
  )
}

/** Rows with an icon before the label and a Learn more at the end of the line (settings-features-section D2). */
function IconRows() {
  const F = SETTINGS_COPY.features.rows
  const [habits, setHabits] = useState(true)
  const [billing, setBilling] = useState(false)
  return (
    <div className="max-w-reading">
      <SettingsSection title="Planning">
        <SettingRow icon="leaf" label={F.habits.label} description={<>{F.habits.description} <LearnMoreLink screen="features/habits" topic={F.habits.label} /></>}
          control={<Switch checked={habits} onChange={setHabits} label={F.habits.label} hideLabel />} />
        <SettingRow icon="wallet" label={F.billing.label} description={F.billing.description}
          control={<Switch checked={billing} onChange={setBilling} label={F.billing.label} hideLabel />} />
      </SettingsSection>
    </div>
  )
}

const meta: Meta<typeof SettingsSection> = { title: 'UI/Patterns/Settings', component: SettingsSection }
export default meta
export const SectionAndRows: StoryObj = { render: () => <Section /> }
/** The card's one line ending with Learn more, which opens the card's guide section beside the page. */
export const LearnMore: StoryObj = { render: () => <Section learnMore={MFA.learnMore} /> }
export const RowsWithIcons: StoryObj = { render: () => <IconRows /> }
