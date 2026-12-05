// Entry of the task page document (/t/<secret>, OpenSpec task-pages design D8, and a
// note page's /n/<secret>, note-public-links), also
// served for a routine email's stop link (/routine-emails/<secret>,
// routines-shared-email D5): no app shell, no local database, no service worker. The language follows the guest's
// browser and is not stored, so the page leaves nothing behind but the typed name.
// A request form's page (/f/<token> and /f/confirm, desk-forms D4) is its own chunk.
import { StrictMode, Suspense } from 'react'
import { lazy } from '../lib/lazy'
import { createRoot } from 'react-dom/client'
import '../index.css'
import { setDateLocale } from '../lib/dates'
import { directionOf } from '../lib/direction'
import { applyCatalog, fetchCatalog } from '../lib/i18n/catalog'
import { intlLocale, resolveLanguage } from '../lib/i18n/locale'
import { secretFromPath } from '../lib/taskPageApi'
import { RoutineEmailStopScreen } from './RoutineEmailStopScreen'
import { TaskPageScreen } from './TaskPageScreen'

// A note page (/n/<secret>, note-public-links D1): its own chunk.
const NotePageScreen = lazy(() => import('./NotePageScreen').then((m) => ({ default: m.NotePageScreen })))
// A request form (/f/<token>, /f/confirm#<secret>, desk-forms task 3.5): its own chunk.
const FormPageScreen = lazy(() => import('./FormPageScreen').then((m) => ({ default: m.FormPageScreen })))

async function boot(): Promise<void> {
  try {
    const code = resolveLanguage('system')
    const locale = intlLocale('system')
    if (code !== 'en') applyCatalog(code, locale, await fetchCatalog(code))
    setDateLocale(locale)
    document.documentElement.lang = code
    document.documentElement.dir = directionOf(code)
  } catch {
    // English, the source text, when the catalog cannot be loaded.
  }
}

const stop = /^\/routine-emails\/([^/]+)/.exec(window.location.pathname)?.[1]
const note = window.location.pathname.startsWith('/n/')
const form = window.location.pathname.startsWith('/f/')
// Embedded on a website the form allows: the site's own background shows through.
if (form && new URLSearchParams(window.location.search).get('embed') === '1') {
  document.documentElement.style.background = 'transparent'
  document.body.style.background = 'transparent'
}

void boot().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      {stop
        ? <RoutineEmailStopScreen token={stop} />
        : form
        ? <Suspense fallback={null}><FormPageScreen path={window.location.pathname} search={window.location.search} hash={window.location.hash} /></Suspense>
        : note
        ? <Suspense fallback={null}><NotePageScreen secret={secretFromPath(window.location.pathname)} fragment={window.location.hash} /></Suspense>
        : <TaskPageScreen secret={secretFromPath(window.location.pathname)} fragment={window.location.hash} />}
    </StrictMode>,
  )
})
