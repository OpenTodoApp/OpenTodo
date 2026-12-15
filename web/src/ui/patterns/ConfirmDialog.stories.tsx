import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { Button } from '../Button'
import { ConfirmDialog } from './ConfirmDialog'

const meta: Meta<typeof ConfirmDialog> = { title: 'UI/Confirm dialog', component: ConfirmDialog }
export default meta

function Demo({ danger }: { danger: boolean }) {
  const [open, setOpen] = useState(true)
  return (
    <>
      <Button variant={danger ? 'danger' : 'secondary'} onClick={() => setOpen(true)}>{danger ? 'Delete label' : 'Make admin'}</Button>
      {open && (danger
        ? <ConfirmDialog title="Delete “errands”?" consequence="3 open tasks lose this label. You can't undo this." confirmLabel="Delete label" onConfirm={() => {}} onClose={() => setOpen(false)} />
        : <ConfirmDialog danger={false} title="Make Ada an admin?" consequence="Admins can invite people and manage members." confirmLabel="Make admin" onConfirm={() => {}} onClose={() => setOpen(false)} />)}
    </>
  )
}

/** Destructive, the default: an alert dialog, outside taps ignored, focus on Cancel. */
export const Danger: StoryObj = { render: () => <Demo danger /> }
/** Impactful but safe: an ordinary dialog with a primary confirm. */
export const Safe: StoryObj = { render: () => <Demo danger={false} /> }
