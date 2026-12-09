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
import { ConfirmDialog } from './ConfirmDialog'
import { ListRow } from './ListRow'
import { Notice } from './Notice'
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
    <div className="max-w-[45rem] space-y-8">
      <SettingsSection title={MFA.title} description={MFA.description} learnMore={learnMore}>
        <SettingRow label={MFA.rows.status.label} status={<StatusIndicator tone="ok">On · Authenticator app</StatusIndicator>} control={<Button size="sm">Manage</Button>} />
        <SettingRow label={MFA.rows.recovery.label} description={MFA.rows.recovery.description} status="7 of 10 left" control={<Button size="sm">View</Button>} />
        <SettingRow label={TITLES.label} description={TITLES.description} control={<Switch checked={on} onChange={setOn} label={TITLES.label} hideLabel />} />
        <SettingRow label={WEEK.label} control={<Select aria-label={WEEK.label} defaultValue="mon"><option value="mon">Monday</option><option value="sun">Sunday</option></Select>} />
      </SettingsSection>
      <SettingsSection title="Passkeys" level={2}>
        <ListRow leading={<Icon name="key-round" size="md" />} label="MacBook Touch ID" meta="Used yesterday" menu={<IconButton icon="ellipsis" label="Passkey actions" size="sm" />} />
        <ListRow leading={<Avatar id="u-sam" name="Sam Rivera" size="md" />} label="Sam Rivera with a very long display name that has to wrap on a phone screen" meta="sam@example.com"
          badges={<><Badge hue="indigo">Admin</Badge><StatusIndicator tone="warn">Invited</StatusIndicator></>}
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
    <div className="max-w-[45rem]">
      <SettingsSection title="Planning">
        <SettingRow icon="leaf" label={F.habits.label} description={<>{F.habits.description} <LearnMoreLink screen="features/habits" topic={F.habits.label} /></>}
          control={<Switch checked={habits} onChange={setHabits} label={F.habits.label} hideLabel />} />
        <SettingRow icon="wallet" label={F.billing.label} description={F.billing.description}
          control={<Switch checked={billing} onChange={setBilling} label={F.billing.label} hideLabel />} />
      </SettingsSection>
    </div>
  )
}

function Confirm() {
  const [open, setOpen] = useState(true)
  return (
    <>
      <Button variant="danger" icon="trash-2" onClick={() => setOpen(true)}>Delete label</Button>
      {open && <ConfirmDialog title="Delete “errands”?" consequence="3 open tasks lose this label. You can't undo this." confirmLabel="Delete label" onConfirm={() => {}} onCancel={() => setOpen(false)} />}
    </>
  )
}

const meta: Meta = { title: 'UI/Patterns/Settings' }
export default meta
export const SectionAndRows: StoryObj = { render: () => <Section /> }
/** The card's one line ending with Learn more, which opens the card's guide section beside the page. */
export const LearnMore: StoryObj = { render: () => <Section learnMore={MFA.learnMore} /> }
export const RowsWithIcons: StoryObj = { render: () => <IconRows /> }
export const ConfirmDanger: StoryObj = { render: () => <Confirm /> }
export const Notices: StoryObj = {
  render: () => (
    <div className="max-w-xl space-y-2">
      <Notice>You are offline. These settings need a connection to your server.</Notice>
      <Notice tone="success">Password changed. Your other sessions were signed out.</Notice>
      <Notice tone="warning">Only 2 recovery codes left. Generate a new set and store it safely.</Notice>
      <Notice tone="danger">Your current password is not correct.</Notice>
    </div>
  ),
}
/**
 * A notice with actions (issue 731): beside the text while the text keeps a readable
 * measure, under it in a narrow card such as the start guide's, never squeezing the text.
 */
export const NoticeWithActions: StoryObj = {
  render: () => {
    const notice = (
      <Notice action={<span className="flex flex-wrap gap-2"><Button size="sm" variant="primary">Open on the Loop home</Button><Button size="sm" variant="ghost">Keep my start view</Button></span>}>
        Open on the Loop home on this device? It shows what needs your attention today. Your other devices keep their own start view.
      </Notice>
    )
    return (
      <div className="space-y-4">
        <div className="max-w-2xl">{notice}</div>
        <div className="max-w-sm">{notice}</div>
      </div>
    )
  },
}
