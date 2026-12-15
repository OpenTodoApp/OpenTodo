import type { Meta, StoryObj } from '@storybook/react-vite'
import { FormPageScreen, type PublicForm } from './FormPageScreen'

// A request form as a visitor sees it (OpenSpec change desk-forms, "Publishing a form").
// The page talks only to the form API, answered here by a stub.
const form: PublicForm = {
  name: 'Hardware problem',
  fields: [
    { key: 'subject', label: 'Subject', required: true, kind: 'text' },
    { key: 'details', label: 'Details', help: 'What happened, and since when', kind: 'textarea' },
    { key: 'device', label: 'Device', kind: 'choice', options: ['Printer', 'Laptop', 'Phone'] },
  ],
  attachments: true, files: { maxFiles: 3, maxFileBytes: 10 << 20, types: ['.pdf', '.png', '.jpg'] }, confirmEmail: false, honeypot: 'website', stamp: '1.x',
}

function stub(answer: { status: number; body: unknown }) {
  return () => {
    window.fetch = (async () => new Response(JSON.stringify(answer.body), { status: answer.status, headers: { 'content-type': 'application/json' } })) as typeof fetch
    return () => {}
  }
}

const meta: Meta<typeof FormPageScreen> = {
  title: 'Screens/Request form',
  component: FormPageScreen,
  args: { path: '/f/otf_abcdefghijklmnopqrstuv', search: '', hash: '' },
  parameters: { layout: 'fullscreen' },
}
export default meta
type Story = StoryObj<typeof FormPageScreen>

export const Form: Story = { beforeEach: stub({ status: 200, body: form }) }
export const Embedded: Story = { args: { search: '?embed=1' }, beforeEach: stub({ status: 200, body: form }) }
export const NoLongerAvailable: Story = { beforeEach: stub({ status: 404, body: { error: { code: 'form_invalid', message: 'gone' } } }) }
export const Confirm: Story = { args: { path: '/f/confirm', hash: '#secret' } }
