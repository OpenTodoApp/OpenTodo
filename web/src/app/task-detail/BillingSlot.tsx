// Where the task page and the docked panel put the Billing group (OpenSpec change
// billable-tasks, design D3, D4): nothing while the person's Billing switch is off;
// the group itself loads on first use, so the first load is unchanged.
import { Suspense } from 'react'
import { billingOn } from '../../lib/billing'
import { lazy } from '../../lib/lazy'
import { useUserPrefsRow } from '../../lib/localData'
import type { Task } from '../../lib/types'

const BillingGroup = lazy(() => import('./BillingGroup').then((m) => ({ default: m.BillingGroup })))

export function BillingSlot({ task, readOnly }: { task: Task; readOnly: boolean }) {
  if (!billingOn(useUserPrefsRow())) return null
  return <Suspense fallback={null}><BillingGroup task={task} readOnly={readOnly} /></Suspense>
}
