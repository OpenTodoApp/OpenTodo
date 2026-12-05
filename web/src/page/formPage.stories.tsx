import type { Meta, StoryObj } from '@storybook/react-vite'
import type { PublicForm } from '../lib/formPageApi'
import { FormPageScreen, SentView } from './FormPageScreen'

// A request form's public page (OpenSpec desk-forms, task 3.5) as a visitor sees it.
// The page talks only to its own API, answered here by a stub so each state renders as is.
const form: PublicForm = {
  name: 'Hardware problem',
  fields: [
    { key: 'subject', label: 'What is wrong?', required: true, kind: 'text' },
    { key: 'device', label: 'Device', help: 'The number on the sticker, such as PR-204.', kind: 'text' },
    { key: 'details', label: 'Details', kind: 'textarea' },
    { key: 'urgency', label: 'Urgency', kind: 'priority' },
  ],
  attachments: true,
  files: { maxFiles: 3, maxFileBytes: 10 << 20, types: ['.jpg', '.pdf', '.png'] },
  confirmEmail: false,
  honeypot: 'website',
  stamp: '1700000000000.abc',
}

function stub(answer: { status: number; body: unknown }) {
  return () => {
    window.fetch = (async () => new Response(JSON.stringify(answer.body), { status: answer.status, headers: { 'content-type': 'application/json' } })) as typeof fetch
    return () => {}
  }
}

const meta: Meta<typeof FormPageScreen> = {
  title: 'Screens/Request form page',
  component: FormPageScreen,
  args: { path: '/f/fl_token', search: '', hash: '' },
  parameters: { layout: 'fullscreen' },
}
export default meta
type Story = StoryObj<typeof FormPageScreen>

export const Form: Story = { beforeEach: stub({ status: 200, body: form }) }
export const Embedded: Story = { args: { search: '?embed=1' }, beforeEach: stub({ status: 200, body: form }) }
export const NoLongerAvailable: Story = { beforeEach: stub({ status: 404, body: { error: { code: 'form_invalid', message: 'gone' } } }) }
export const Confirm: Story = { args: { path: '/f/confirm', hash: '#otq_secret' } }
export const SentWithLink: Story = {
  render: () => (
    <main className="mx-auto max-w-xl bg-canvas px-4 py-8">
      <SentView embed={false} sent={{ confirmation: 'Thanks, we got your request.', redirectUrl: '', pageLink: 'https://todo.example/t/abcdefghijklmnopqrstuv/request', emailed: false, confirmEmail: false }} />
    </main>
  ),
}
export const CheckYourEmail: Story = {
  render: () => (
    <main className="mx-auto max-w-xl bg-canvas px-4 py-8">
      <SentView embed={false} email="mara@example.ch" sent={{ confirmation: '', redirectUrl: '', pageLink: '', emailed: true, confirmEmail: true }} />
    </main>
  ),
}
