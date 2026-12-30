import type { Meta, StoryObj } from '@storybook/react-vite'
import { IphonePushView } from './IphonePushCard'

// Settings → Notifications → Delivery channels → iPhone app (OpenSpec change ios-push-relay, task 4.2).

const noop = () => {}
const off = { enabled: false, url: 'https://push.open-todo.app', urlFixedBy: null }

const meta: Meta = { title: 'Settings/Notifications/iPhone app' }
export default meta
export const Off: StoryObj = { render: () => <IphonePushView setting={off} connected busy={false} error={null} onToggle={noop} /> }
export const On: StoryObj = { render: () => <IphonePushView setting={{ ...off, enabled: true }} connected busy={false} error={null} onToggle={noop} /> }
