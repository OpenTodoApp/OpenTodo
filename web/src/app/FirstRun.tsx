// The first run (OpenSpec changes ux-overhaul, first-run, moments-and-onboarding D5 and
// full-page-setup): the first time an account opens the Inbox, the setup (Setup.tsx)
// fills the page: Welcome, How do you work?, What is it for?, Turn on what you need and
// It's all set. Every way of leaving finishes it: an ordinary preference op
// (`first_run`, and `welcome`, whose note the setup's last step replaces) that syncs to
// the account's other devices, so it never returns on its own. It waits for this
// device's first sync and never opens on the demo.
// Settings → You → How you work reopens it (lib/startGuide.ts); a reopened setup writes
// nothing until a step writes, and leaving it only closes it. The sidebar's "Start
// guide" entry opens "Your first day", the first-day checklist (FirstDay.tsx), in a sheet.
import { Dialog } from '../ui'
import { useRef } from 'react'
import { useDemo } from '../lib/demo'
import { useHasTask, useUserPrefsRow } from '../lib/localData'
import { useSampleOfferTaken } from '../lib/sampleTasks'
import { closeStartGuide, useStartGuideRequest } from '../lib/startGuide'
import { useSyncStatus } from '../lib/sync'
import { firstRunDone, setFirstRunDone, setWelcomeSeen } from '../lib/userPrefs'
import { t } from '../lib/i18n'
import { FirstDayView } from './FirstDay'
import { navigate, useRoute } from './router'
import { Setup } from './Setup'
import { act } from './actionError'

/**
 * Whether the setup belongs on screen on its own: a fresh account (no row, or not
 * marked done) with nothing in it yet, after this device's first sync (so a seeded
 * sandbox or a second device never shows it before the account's rows arrive), never
 * on the demo.
 */
export function useFirstRun(): boolean {
  const row = useUserPrefsRow()
  // Only "is there any task" matters: the scan stops at the first live task instead of
  // counting the whole table on every write (large-list-performance).
  const hasTask = useHasTask()
  const demo = useDemo()
  const synced = useSyncStatus().lastSyncedAt !== null
  // Once shown, the setup stays (a task synced meanwhile does not take it away) until it is marked done.
  const shown = useRef(false)
  if (demo || !synced || row === undefined || hasTask === undefined) return false
  if (firstRunDone(row)) { shown.current = false; return false }
  if (!hasTask) shown.current = true
  return shown.current
}

/** Whether the last step offers the sample tasks: once per account, while the setup is unfinished. */
function useSampleOffer(): boolean {
  const row = useUserPrefsRow()
  const taken = useSampleOfferTaken()
  return row !== undefined && taken === false && !firstRunDone(row)
}

/** Finishing the setup that opened on its own: it, and the welcome note it replaces, never return. */
function finish(): void {
  act(Promise.all([setFirstRunDone(), setWelcomeSeen()]).then(() => undefined))
}

/**
 * The first run's host, mounted by the Shell. The setup opens on its own on the Inbox
 * (useFirstRun) or when Settings asks for it again; "Your first day" when the sidebar does.
 */
export function FirstRunGuide() {
  const auto = useFirstRun()
  const route = useRoute()
  const requested = useStartGuideRequest()
  const demo = useDemo()
  // Never on a demo instance, not even when asked for.
  if (demo) return null
  if (requested === 'first-day') return <FirstDaySheet onClose={closeStartGuide} />
  if (requested === 'start') return <SetupHost fresh={false} onClose={closeStartGuide} />
  if (auto && route.view === 'inbox') return <SetupHost fresh onClose={finish} />
  return null
}

/**
 * The setup with its sample offer. The offer reads the whole task table, again after
 * each write, so it is asked only while the setup is on screen: in the always-mounted
 * host it made a new device's first sync of 10,000 tasks three times slower (#3099).
 */
function SetupHost({ fresh, onClose }: { fresh: boolean; onClose: () => void }) {
  const offer = useSampleOffer()
  return <Setup fresh={fresh} sampleOffer={offer} onClose={onClose} />
}

/** "Your first day" in a sheet over the current screen (moments-and-onboarding D5). Exported for the stories. */
export function FirstDaySheet({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title={t('Your first day')} onClose={onClose} placement="sheet" size="md" testId="start-guide">
      <section aria-label={t('Your first day')} data-first-run data-first-run-step="first-day">
        <FirstDayView onAddTask={() => { navigate({ view: 'inbox' }); onClose() }} onClose={onClose} />
      </section>
    </Dialog>
  )
}
