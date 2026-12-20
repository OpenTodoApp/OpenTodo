import type { Meta, StoryObj } from '@storybook/react-vite'
import { SessionPanel } from './AccountSettings'
import { ConnectAppDialog, ConnectAppRow } from './ConnectApp'

// "Connect an app" (OpenSpec change companion-setup, design D2): the row in Settings → Sessions, and its sheet.
const address = 'http://192.168.1.10:8080'
const noop = () => {}

const meta: Meta = { title: 'Settings/Connect an app' }
export default meta
export const Row: StoryObj = { render: () => <SessionPanel onLogout={noop}><ConnectAppRow address={address} /></SessionPanel> }
export const Sheet: StoryObj = { render: () => <ConnectAppDialog address={address} onClose={noop} /> }
