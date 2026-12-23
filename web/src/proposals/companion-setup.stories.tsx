import type { Meta, StoryObj } from '@storybook/react-vite'
import { SessionPanel } from '../app/AccountSettings'
import { ConnectAppDialog, ConnectAppRow } from '../app/ConnectApp'

// OpenSpec change companion-setup, design D2: where "Connect an app" lives. The maintainer chose A
// on a clickable prototype (a row in Settings → Sessions opening a sheet with the code); B (a page
// "Connected apps" with the code always shown) and C (OpenTodo Family offered among the Features)
// were not chosen. Deleted when the change is archived.
const address = 'http://192.168.1.10:8080'
const noop = () => {}

const meta: Meta = { title: 'Proposals/companion-setup', tags: ['no-visual', '!autodocs'] }
export default meta
export const ARow: StoryObj = { name: 'A: Row in Sessions', render: () => <SessionPanel onLogout={noop}><ConnectAppRow address={address} /></SessionPanel> }
export const ASheet: StoryObj = { name: 'A: Its sheet', render: () => <ConnectAppDialog address={address} onClose={noop} /> }
