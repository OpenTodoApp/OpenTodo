// The layout check's screens and overlay openers (scripts/e2e-layout.mjs), shared
// with the interface audit tour (OpenSpec change ux-audit-three-widths D2): the
// inventory (scripts/ux-audit/screens.json) names screens and overlays from here by
// their `name` and OVERLAYS key, and its test reads both lists from this file.
import { TINY_PNG } from './seed.mjs'
import { settled } from './measure.mjs'
import { chooseProjectLayout, setListColumns } from '../lib/harness.mjs'

// Whether an overlay closes: waits for it to leave instead of a fixed pause, so a
// loaded runner (four browsers at once in CI) does not report a slow re-render as
// an overlay that stays open.
export const closes = (overlay) => overlay.waitFor({ state: 'hidden', timeout: 2000 }).then(() => true, () => false)

// Opens a screen in a new document. A goto to the address the page already has, apart
// from its #fragment, only moves to the fragment in the same document: nothing loads
// again. So the retry of a screen with a fragment (/projects#archived) after a load
// that hung waited on the same stuck page and failed every time, while every other
// screen's retry loaded it again. Such a page leaves for about:blank first.
export async function openScreen(p, url) {
  const doc = (u) => u.split('#')[0]
  if (url.includes('#') && doc(p.url()) === doc(url)) await p.goto('about:blank')
  // A navigation the page itself was still making (Back out of the phone task page, the
  // app's own redirect) aborts this one: net::ERR_ABORTED, seen three times in one day on
  // the capture after the task panel at 360 px. That is two navigations racing, not a
  // screen that does not open, so the page is left to settle and the navigation made again.
  for (let attempt = 0; ; attempt++) {
    try { await p.goto(url); return } catch (err) {
      if (attempt >= 2 || !/ERR_ABORTED|interrupted by another navigation/.test(String(err?.message))) throw err
      await p.waitForLoadState('load').catch(() => {})
      await p.waitForTimeout(500)
    }
  }
}

// `overlays` names openers from OVERLAYS below; each runs on the screen it is listed for.
// Settings pages checked for crowded controls (themes-layout-template): no two controls
// overlap and none touches a row divider. The theme rows and Branding's server themes.
const CROWDED = new Set(['appearance', 'server/branding'])
// On desktop a section URL opens its first visible sub-page, so its heading is that page's title (settings-navigation).
const FIRST_PAGE = {
  account: 'Profile', features: 'All features', notifications: 'Reminders',
  capture: 'Quick add', integrations: 'Calendars', people: 'Users and invitations', server: 'Backups',
}
const sectionTitle = (id, title) => (FIRST_PAGE[id] ? new RegExp(`^(${title}|${FIRST_PAGE[id]})$`) : title)

export function screens(ids, base) {
  const row = (title) => (p) => p.locator('[data-task-id]').filter({ hasText: title }).first().waitFor()
  const heading = (name) => (p) => p.getByRole('heading', { name, level: 1 }).first().waitFor()
  return [
    { name: 'sign-in', path: '/', anon: true, ready: (p) => p.getByRole('button', { name: 'Sign in', exact: true }).waitFor() },
    // Project invite link (project-invite-links): a visitor's choice, and the creator, who is a member already.
    { name: 'project-invite', path: `/invite/p/${ids.projectInvite}`, anon: true, ready: (p) => p.getByRole('button', { name: /sign in to join/ }).waitFor() },
    { name: 'public-list', path: `/public/${ids.publicLink}`, anon: true, ready: (p) => p.locator('[data-public-task]').first().waitFor() },
    { name: 'task-page', path: `/t/${ids.pageSecret}/paint-the-fence`, anon: true, ready: (p) => p.locator('[data-page-send]').waitFor() },
    { name: 'project-invite-member', path: `/invite/p/${ids.projectInvite}`, ready: heading(/already a member/) },
    { name: 'inbox', path: '/inbox', ready: row('Undated inbox task'), overlays: ['notifications', 'command-palette', 'help', 'spotlight', 'sidebar', 'sidebar-view-menu', 'task-detail', 'label-picker', 'bulk-actions-menu', 'bulk-review', 'bulk-toast', 'reminder-toast', 'assistant', 'assistant-review', 'template-dialog', 'template-detail'] },
    { name: 'today', path: '/today', ready: row('Renew passport'), overlays: ['quick-add'] },
    // A repeating task's page: the scope toggle's options are not cut (truncated-labels).
    ...(ids.repeating ? [{ name: 'task-repeating', path: `/task/${ids.repeating}`, ready: (p) => p.locator('[data-scope-control]').waitFor() }] : []),
    // A subtask two parents deep in a long-named project: its path never paints over itself, and on a
    // phone shows only the nearest parent (GitHub issue 1050), so the screen waits for that crumb.
    ...(ids.deep ? [{ name: 'task-deep-path', path: `/task/${ids.deep}`, ready: (p) => p.locator('[data-breadcrumb] [data-crumb="parent"], [data-phone-screen="task"] [data-part="parent"]').first().waitFor() }] : []),
    // Display mode (display-mode 3.4, 5.1): no shell, large type; high contrast and the largest size included.
    { name: 'display-today', path: '/display/today', ready: (p) => p.locator('[data-screen="display"] [data-display-row]').first().waitFor() },
    { name: 'display-today-high-xl', path: '/display/today?contrast=high&size=xl', ready: (p) => p.locator('[data-screen="display"] [data-display-row]').first().waitFor() },
    { name: 'display-upcoming', path: '/display/upcoming?eink=1', ready: (p) => p.locator('[data-screen="display"] [data-display-columns]').waitFor() },
    { name: 'display-project', path: `/display/project/${ids.home}?size=xl`, ready: (p) => p.locator('[data-screen="display"] [data-display-row]').first().waitFor() },
    { name: 'display-view', path: `/display/view/${ids.view}?contrast=high`, ready: (p) => p.locator('[data-screen="display"] h1').waitFor() },
    { name: 'public-display', path: `/public/${ids.publicLink}?display=1&eink=1`, anon: true, ready: (p) => p.locator('[data-screen="public/display"] [data-display-row]').first().waitFor() },
    { name: 'triage', path: '/triage', ready: (p) => p.locator('[data-triage-card]').waitFor(), overlays: ['schedule-sheet'] },
    { name: 'upcoming', path: '/upcoming', ready: heading('Upcoming') },
    { name: 'assigned', path: '/assigned', ready: row('Pick paint colours') },
    { name: 'day', path: '/day', gridRoom: true, ready: (p) => p.locator('[data-now-line], main').first().waitFor() },
    { name: 'week', path: '/week', gridRoom: true, ready: (p) => p.locator('main').first().waitFor() },
    { name: 'month', path: '/month', ready: (p) => p.locator('[data-month-grid]').waitFor() },
    // September, a long month name in several languages, at the tablet width (the check's own date is in November).
    ...(ids.date ? [{ name: 'month-september', path: `/month/${ids.date.slice(0, 4)}-09-30`, widths: [768], ready: (p) => p.locator('[data-month-grid]').waitFor() }] : []),
    // The Plan (planner-view 4.2): seven columns per row from 640 px, the agenda below it.
    { name: 'plan', path: '/plan', ready: (p) => p.locator('[data-plan-grid], [data-plan-agenda]').first().waitFor() },
    // The Quarter (quarter-view-and-plan-spans): three compact month grids with density marks and one keyboard grid.
    { name: 'quarter', path: '/quarter', ready: (p) => p.locator('[data-quarter-grid]').waitFor() },
    // The Statistics dashboard (stats-dashboard 5.1): tiles and panels; the heatmap and
    // the dot grid scroll sideways inside their figures, never the page.
    { name: 'stats', path: '/stats', ready: (p) => p.locator('[data-testid="stats-panels"]').waitFor() },
    { name: 'completed', path: '/completed', ready: row('Submit expense report') },
    { name: 'filter', path: '/views/new', ready: (p) => p.getByLabel('Filter query').waitFor() },
    { name: 'ask', path: '/ask', ready: heading('Assistant') },
    // Notes (notes-overview 4.8): the search field and the filters row, behind one Filters button on a phone.
    { name: 'notes', path: '/notes', ready: heading('Notes') },
    // A standalone note's page (phone-rest): a long title, a long address and a code block that scrolls inside itself.
    ...(ids.note ? [{ name: 'note', path: `/notes/${ids.note}`, ready: (p) => p.locator('[data-note-page], [data-note-form]').first().waitFor() }] : []), // its own page on a phone, docked beside the list on a wide screen
    // The method lists, the reviews, Habits and Focus (phone-rest): the screens the check did not open.
    // Anytime's next actions (fewer-destinations D1), once the Next view.
    { name: 'next', path: '/anytime/first', ready: heading('Anytime') },
    { name: 'waiting', path: '/waiting', ready: heading('Waiting') },
    { name: 'review', path: '/review', ready: (p) => p.locator('[data-review-step]').waitFor() },
    { name: 'review-close', path: '/review/close', ready: (p) => p.locator('[data-close-step]').waitFor() },
    ...(ids.habit ? [
      { name: 'habits', path: '/habits', ready: (p) => p.locator('[data-habit-row]').first().waitFor() },
      { name: 'habit', path: `/habits/${ids.habit}`, ready: (p) => p.locator('[data-habit-page]').waitFor() },
      { name: 'partner', path: `/habits/with/${ids.partner}`, ready: (p) => p.locator('[data-cheer-bar]').waitFor() },
      { name: 'cheering', path: `/habits/with/${ids.cheering}`, ready: (p) => p.locator('[data-cheer-bar]').waitFor() },
    ] : []),
    { name: 'focus', path: '/focus', ready: (p) => p.locator('[data-focus]').first().waitFor() },
    { name: 'trash', path: '/trash', ready: (p) => p.getByText('Old shopping list').first().waitFor(), overlays: ['trash-row-menu', 'trash-page-menu'] },
    { name: 'updates', path: '/updates', ready: heading('Updates') },
    // The old address still opens Updates (ux-overhaul vocabulary).
    { name: 'activity-redirect', path: '/activity', ready: heading('Updates') },
    { name: 'project', path: `/project/${ids.home}`, ready: row('Pick paint colours'), overlays: ['project-menu', 'project-appearance', 'project-move-picker', 'section-menu', 'share', 'share-invite-link', 'mention-picker', 'assignee-picker', 'help-panel', 'project-picker', 'parent-picker', 'section-picker', 'when-popover', 'inline-editor', 'zone-control', 'location-editor', 'task-history', 'blocked-by-picker', 'duplicate-project', 'save-template'] },
    { name: 'board', path: `/project/${ids.home}`, ready: row('Pick paint colours'), layout: 'Board' },
    { name: 'timeline', path: `/project/${ids.home}`, ready: row('Pick paint colours'), layout: 'Timeline' },
    // A project's Calendar layout (calendar-clarity 4.4): the calendar's phone rules inside the project page.
    // Ready on the project page in whatever layout this device left it, since the layout is chosen next.
    { name: 'project-calendar', path: `/project/${ids.home}`, ready: (p) => p.locator('[data-page-project], [data-project-calendar]').first().waitFor(), layout: 'Calendar' },
    // Custom fields (custom-fields): five columns at 768 px; below it the layout is not offered.
    { name: 'columns', path: `/project/${ids.work}`, widths: [768, 1280], overlays: ['fields-dialog'], ready: async (p) => {
      await row('Plan the team offsite')(p)
      await setListColumns(p, true)
      await p.getByRole('table', { name: 'Tasks and fields' }).waitFor()
    } },
    { name: 'saved-view', path: `/views/${ids.view}`, ready: heading(/Deep work/), overlays: ['view-header-menu'] },
    { name: 'dashboard', path: `/views/${ids.dashboard}`, ready: heading(/Weekly review/) },
    { name: 'label', path: `/label/${ids.label}`, ready: row('Renew passport') },
    { name: 'labels', path: '/labels', ready: heading('Labels'), overlays: ['label-menu', 'label-appearance', 'label-merge-picker', 'confirm-dialog', 'new-label'] },
    { name: 'views', path: '/views', ready: heading('Views'), overlays: ['view-menu', 'rename-view', 'new-dashboard'] },
    // All projects (sidebar-favourites D6): the tree, the find field, and the archived projects opened from Settings → Data.
    { name: 'projects', path: '/projects', ready: heading('Projects') },
    // Routines (routines-editor) and the editor page (routines-editor-page): one column on a phone with the actions in a bar at the bottom.
    { name: 'routines', path: '/routines', ready: heading('Routines') },
    // A word's list opens next to it, never a centred modal (routines-dynamic-data D13).
    // The trigger's kinds and the step catalogue: next to what was pressed, never a dialog (routines-editor-no-modals).
    { name: 'routine-page', path: `/routines/${ids.routine}`, ready: (p) => p.locator('[data-step-card]').first().waitFor(), overlays: ['routine-word-list', 'routine-trigger-list', 'routine-add-step'] },
    { name: 'routine-new', path: '/routines/new', ready: (p) => p.locator('[data-routine-editor] [data-when-card]').waitFor() },
    { name: 'locations', path: '/locations', ready: heading('Locations'), overlays: ['new-location'] },
    { name: 'projects-archived', path: '/projects#archived', ready: (p) => p.getByText('No archived projects').first().waitFor() },
    // Settings (settings-navigation): the overview and every section, each overlay on
    // the section that holds its control (the owner sees all of them).
    // From 1024 px /settings opens the first section (settings-navigation), so the page title reads Account there.
    { name: 'settings', path: '/settings', ready: (p) => p.getByRole('heading', { name: /^(Settings|Account)$/, level: 1 }).first().waitFor(), overlays: ['notifications'] },
    // A section with sub-pages opens as their overview (settings-subpages); each sub-page is its own screen.
    ...[
      ['account', 'Account'], ['appearance', 'Appearance'],
      ['general', 'Tasks'], ['features', 'Features'], ['account/language', 'Language and region'], ['notifications', 'Notifications'], ['capture', 'Capture'],
      ['ai', 'AI'], ['integrations', 'Integrations'], ['data', 'Data'],
      ['people', 'People'], ['server', 'Server'],
      ['account/profile', /^(Profile|Account)$/, START_GUIDE_OVERLAYS], ['account/security', 'Security'], ['appearance/layout', 'Layout'], ['features/focus', 'Focus timer'],
      ['capture/voice', 'Voice capture', ['voice-consent']],
      ['integrations/webhooks', 'Webhooks'], ['integrations/tokens', 'API tokens'], ['ai/apps', 'AI apps'], ['ai/agents', 'Agent accounts'], ['ai/assistant', 'Assistant'],
      ['people/users', 'Users and invitations', ['delete-user']], ['server/backups', 'Backups'], ['server/audit', 'Audit log'], ['server/branding', 'Branding'],
    ].map(([id, title, overlays]) => ({ name: `settings-${id.replace('/', '-')}`, path: `/settings/${id}`, ready: heading(sectionTitle(id, title)), ...(overlays ? { overlays } : {}), ...(CROWDED.has(id) ? { crowded: true } : {}) })),
    // A legacy address opens the page that holds its content (settings-navigation "Legacy settings addresses").
    { name: 'settings-legacy', path: '/settings/security', ready: heading('Security') },
    { name: 'import', path: '/settings/import', ready: heading(/Import/) },
    // The capture screen with shared files (attachments D9): the service worker's
    // hand-over store is filled in the page, then /share?inbox=<id> opens. Chromium
    // only: WebKit's throwaway contexts are private sessions, which cannot store
    // Blobs in IndexedDB (and Safari has no share target to receive files anyway).
    { name: 'share-files', path: '/inbox', engines: ['chromium'], ready: async (p) => {
      await p.locator('[data-task-id]').first().waitFor()
      const id = await p.evaluate(async (png) => {
        const db = await new Promise((resolve, reject) => {
          const r = indexedDB.open('opentodo-share', 1)
          r.onupgradeneeded = () => r.result.createObjectStore('inbox', { keyPath: 'id' })
          r.onsuccess = () => resolve(r.result)
          r.onerror = () => reject(r.error)
        })
        const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0))
        const entry = { id: crypto.randomUUID(), createdAt: Date.now(), title: 'Receipt from the hardware store', text: '', url: '', files: [
          { name: 'IMG_20261015_143012_receipt_with_a_long_camera_name.png', type: 'image/png', blob: new Blob([bytes], { type: 'image/png' }) },
          { name: 'warranty.pdf', type: 'application/pdf', blob: new Blob(['%PDF-1.4'], { type: 'application/pdf' }) },
        ] }
        await new Promise((resolve, reject) => {
          const tx = db.transaction('inbox', 'readwrite')
          tx.objectStore('inbox').put(entry)
          tx.oncomplete = resolve
          tx.onerror = () => reject(tx.error)
        })
        return entry.id
      }, TINY_PNG)
      await p.goto(`${base}/share?inbox=${id}`)
      await p.locator('[data-shared-file]').first().waitFor()
    } },
    // In-app Help (user-documentation): also checked offline.
    { name: 'help', path: '/help', ready: heading('Help'), offline: '/help/keyboard' },
    { name: 'help-guide', path: '/help/sections-and-boards', ready: heading('Sections and boards') },
  ]
}

// An opener returns { overlay, trigger?, kind } or null when it does not apply here.
// kind: 'dialog' (close button + Escape + tap outside unless destructive), 'popover'
// (Escape + tap outside, close button on phones), 'panel' (detail panel / drawer:
// close button + Escape), 'toast' (inside the viewport only).
export const overlayLoc = (p) => p.locator('[data-overlay]').last()
// The project's Share and layout choice: page controls from 768 px, project menu items on a phone (phone-v2 D1).
async function openShare(p) {
  const button = p.locator('[data-project-share]')
  if (await button.isVisible().catch(() => false)) { await button.click(); return button }
  const menu = p.getByRole('button', { name: 'Project menu' }).first()
  await menu.click()
  await p.getByRole('menuitem', { name: /^(Share project|Members)/ }).click()
  return menu
}
export const chooseLayout = chooseProjectLayout
/** Opens the sidebar where it is a drawer: below 768 px from the page's menu, on a touch tablet from the rail's (calm-mobile). */
async function openSidebar(p) {
  const burger = p.getByRole('button', { name: 'Open menu' }).filter({ visible: true }).first()
  if (await burger.count()) { await burger.click(); await p.waitForTimeout(350) }
}
// Serialises assistant turns across parallel viewports (see 'assistant-review').
let assistantTurnLock = Promise.resolve()

async function tickTwo(p) {
  // A touch phone ticks by touch, as a person does: a key press would mark a hardware
  // keyboard and show the keycaps a phone never draws (touch-keyboard-hints).
  // Only the phone layout (its bar is drawn below 768 px) has this path; a tablet width or a
  // landscape phone keeps the desktop header and ticks from the keyboard, as before.
  const phoneBar = p.locator('[data-phone-header] button[aria-haspopup]').last()
  if (await p.evaluate(() => matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches) && await phoneBar.isVisible()) {
    await phoneBar.tap()
    await p.getByRole('menuitem', { name: 'Select tasks' }).tap()
    const ticks = p.locator('[data-phone-tick]')
    await ticks.first().waitFor()
    await ticks.nth(0).tap()
    await ticks.nth(1).tap()
    await p.locator('[data-selection-bar]').waitFor()
    return
  }
  await p.locator('main').click({ position: { x: 5, y: 5 } }).catch(() => {})
  await p.keyboard.press('j')
  await p.keyboard.press('x')
  await p.keyboard.press('Shift+ArrowDown')
  await p.locator('[data-selection-bar]').waitFor()
}

/**
 * Opens a task panel property's editor (task-panel-facets): its part on a facet line
 * or a fact row when shown, else Add › `label` (task-facts-set-only on the task page). Returns the editor's popover and, when the part was
 * there, the part as its trigger.
 */
async function openProperty(p, field, label) {
  const panel = p.locator('[data-detail-for]')
  await panel.waitFor()
  // The lines settle after the panel's live queries (sections, parent) resolve.
  await panel.locator('[data-facets], [data-facts]').first().waitFor()
  const part = panel.locator(`[data-part="${field}"]`).first()
  const shown = await part.waitFor({ state: 'visible', timeout: 2000 }).then(() => true, () => false)
  // With the keyboard: on a wide touch screen the reminder toast can sit over the panel's
  // last line (Project, at 1280 px), which a click would wait on for good.
  const press = async (l) => { await l.scrollIntoViewIfNeeded(); await l.focus(); await l.press('Enter') }
  if (shown) {
    await press(part)
  } else {
    const add = panel.getByRole('button', { name: /^(Add a property|Add details)$/ })
    await press(add)
    await p.getByRole('menuitem', { name: label }).click()
  }
  const editor = p.locator('[data-overlay]').filter({ has: p.locator('[data-facet-editor]') }).last()
  await editor.waitFor()
  // The check opens it again the same way (`reopen`), not with a click on the trigger.
  return { editor, trigger: shown ? part : undefined, reopen: shown ? () => press(part) : undefined }
}

// The full-page setup (full-page-setup; it replaced the start guide), reopened from
// Settings → Account → Profile → How you work: each of its steps, and the way-of-working
// step with each mode chosen. Its cards and offers must fit the page (`fit`), in every
// language: the openers use data attributes only, so the German and French legs check
// them too (ANY_LANG_OVERLAYS).
export const START_GUIDE_OVERLAYS = ['setup', 'setup-lists', 'setup-companion', 'setup-first', 'setup-preset', 'setup-features', 'setup-done']
export const ANY_LANG_OVERLAYS = new Set(START_GUIDE_OVERLAYS)
const SETUP_STEPS = ['welcome', 'work', 'preset', 'features', 'done']
async function openSetup(p, { mode, step = mode ? 'work' : 'welcome' } = {}) {
  // From the keyboard: on a phone the seeded reminder toast can cover the button.
  const trigger = p.locator('[data-start-guide-again]')
  await trigger.focus()
  await p.keyboard.press('Enter')
  const overlay = p.locator('[data-setup]')
  await overlay.waitFor({ state: 'visible', timeout: 5000 })
  await settled(overlay)
  // Continue writes only the way of working (the mode as it is) and, past Turn on what
  // you need, the switches as they are: the seeded account stays as it was.
  for (const s of SETUP_STEPS.slice(0, SETUP_STEPS.indexOf(step))) {
    await p.locator(`[data-setup="${s}"]`).waitFor({ timeout: 5000 })
    await overlay.locator('[data-setup-next]').click()
  }
  await p.locator(`[data-setup="${step}"]`).waitFor({ timeout: 5000 })
  if (mode) {
    await overlay.locator(`[data-method-mode="${mode}"]`).click()
    if (mode !== 'lists') await overlay.locator('[data-offer]').first().waitFor({ timeout: 5000 })
  }
  // The check closes the setup with Escape: focus stays in its panel, never on the seeded
  // reminder toast, whose Escape would dismiss the reminder for every other combination.
  await overlay.focus()
  // A full page of its own, not an overlay-module panel; reopened from Settings it shows
  // over the page, with no trigger to return focus to.
  return { overlay, kind: 'panel', fit: true }
}

export const OVERLAYS = {
  async setup(p) { return openSetup(p) },
  async 'setup-lists'(p) { return openSetup(p, { mode: 'lists' }) },
  async 'setup-companion'(p) { return openSetup(p, { mode: 'companion' }) },
  async 'setup-first'(p) { return openSetup(p, { mode: 'first' }) },
  async 'setup-preset'(p) { return openSetup(p, { step: 'preset' }) },
  async 'setup-features'(p) { return openSetup(p, { step: 'features' }) },
  async 'setup-done'(p) { return openSetup(p, { step: 'done' }) },
  async notifications(p) {
    // The bell lives in the sidebar footer (app-shell "No desktop top bar"): a drawer below 768 px and on a touch tablet.
    await openSidebar(p)
    const trigger = p.locator('[data-notifications]')
    await trigger.click()
    return { overlay: p.getByRole('dialog', { name: 'Notifications' }), trigger, kind: 'popover' }
  },
  // Search and commands (search-and-command-palette 1.3), from the header button, or from 768 px
  // with a fine pointer the sidebar's Search field that takes its place (calm-precise-desktop D2).
  async 'command-palette'(p) {
    await openSidebar(p)
    const trigger = p.locator('[data-palette-button]:visible, [data-palette-field]:visible').first()
    await trigger.click()
    const overlay = p.getByRole('dialog', { name: 'Search and commands' })
    await overlay.getByRole('option').first().waitFor()
    return { overlay, trigger, kind: 'dialog' }
  },
  async spotlight(p) {
    // The sequence spotlight (shortcut-spotlight): `g` and a pause, from the list with nothing focused.
    await p.locator('main').click({ position: { x: 5, y: 5 } }).catch(() => {})
    await p.keyboard.press('g')
    const overlay = p.locator('[data-spotlight]')
    await overlay.waitFor({ state: 'visible', timeout: 3000 })
    return { overlay, kind: 'popover' }
  },
  async help(p) {
    await openSidebar(p)
    // Keyboard shortcuts is in the account menu at the bottom of the sidebar (quiet-sidebar D5).
    const trigger = p.locator('[data-account-menu]')
    const reopen = async () => { await trigger.click(); await p.getByRole('menuitem', { name: 'Keyboard shortcuts' }).click() }
    await reopen()
    return { overlay: p.getByRole('dialog', { name: 'Keyboard shortcuts' }), trigger, kind: 'dialog', reopen }
  },
  // Quick add as the phone's bottom sheet, with recognised tokens tinted behind the text (GitHub issue 1051).
  async 'quick-add'(p) {
    const trigger = p.locator('[data-add-button]').filter({ visible: true }).first()
    if (!(await trigger.count())) return null
    await trigger.click()
    // A sheet below 640 px, a dialog from there (the add button shows below 768 px).
    const overlay = p.locator('[data-overlay]').filter({ has: p.locator('[data-quick-add-tints]') }).last()
    await overlay.locator('textarea').first().fill('Call Ana tomorrow p1')
    await overlay.locator('[data-quick-add-tints] mark').first().waitFor()
    // No trigger: the add button leaves with the tab bar while the sheet is open.
    return { overlay, kind: 'sheet' }
  },
  async sidebar(p, ctx) {
    if (ctx.width >= 768) return null
    await openSidebar(p)
    // The whole tree open (ux-feedback-2 D6): five levels under Work with guide lines at the capped indentation.
    const aside = p.locator('aside[data-sidebar]')
    await aside.getByRole('button', { name: 'Add or fold projects' }).click()
    await p.getByRole('menuitem', { name: 'Expand all' }).click()
    await aside.locator('[data-guide-line]').first().waitFor()
    return { overlay: aside, kind: 'drawer' }
  },
  // The first card's "Of" word on the routine page (the project whose note it reads): a compact list
  // anchored to the word (a sheet on phones). Opened from the keyboard: the seeded reminder toast can
  // cover a word lower on the page, and pressing Escape with focus on the toast would dismiss it for
  // every other combination.
  async 'routine-word-list'(p) {
    const trigger = p.locator('[data-step-card]').first().locator('[data-word="Of"]')
    const reopen = async () => { await trigger.focus(); await p.keyboard.press('Enter') }
    await reopen()
    await p.locator('[data-word-choices] [role="option"]').first().waitFor()
    // The panel holding the list (not the reminder toast, which shows on every screen).
    return { overlay: p.locator('[data-overlay]').filter({ has: p.locator('[data-word-choices]') }).last(), trigger, reopen, kind: 'popover' }
  },
  // The When card's trigger word (routines-editor-no-modals): the trigger's kinds in the word
  // pickers' list, from 640 px anchored under the word at its start edge, inside the content
  // column (never over the sidebar); a bottom sheet on phones.
  async 'routine-trigger-list'(p, ctx) {
    const trigger = p.locator('[data-when-card] [data-word="When"]')
    const reopen = async () => { await trigger.focus(); await p.keyboard.press('Enter') }
    await reopen()
    await p.locator('[data-word-choices] [role="option"]').first().waitFor()
    const overlay = p.locator('[data-overlay]').filter({ has: p.locator('[data-word-choices]') }).last()
    if (ctx.width >= 640) {
      await p.waitForTimeout(250)
      const word = await trigger.boundingBox()
      const list = await overlay.boundingBox()
      const main = await p.locator('main').first().boundingBox()
      if (word && list && Math.abs(list.x - word.x) > 12) throw new Error(`the trigger list is not at the word's start edge (list ${Math.round(list.x)}, word ${Math.round(word.x)})`)
      // Under the word, or above it where the window leaves no room below (a phone held sideways, 390 px tall).
      if (word && list && list.y < word.y + word.height - 2 && list.y + list.height > word.y + 2) throw new Error('the trigger list is neither under the word nor above it')
      if (main && list && list.x < main.x) throw new Error(`the trigger list sticks out of the content column (list ${Math.round(list.x)}, main ${Math.round(main.x)})`)
    }
    return { overlay, trigger, reopen, kind: 'popover' }
  },
  // "+ Add step" (routines-editor-no-modals): the step catalogue expands in place under the
  // button, in the column, with its search focused; Escape collapses it. Opened from the keyboard,
  // as the word list is: the seeded reminder toast can cover the button at the page's foot, and a
  // tap or Escape that reached the toast would dismiss it for every other combination.
  async 'routine-add-step'(p) {
    const trigger = p.locator('[data-add-step]')
    await trigger.focus()
    await p.keyboard.press('Enter')
    const overlay = p.locator('[data-add-step-panel]')
    await overlay.locator('[role="option"]').first().waitFor()
    if (await p.locator('[data-overlay="dialog"], [role="dialog"]').count()) throw new Error('Add step opened a dialog')
    return { overlay, trigger, kind: 'combobox' }
  },
  async 'sidebar-view-menu'(p) {
    await openSidebar(p)
    // From the keyboard: on touch the row's menu button is not painted until it has keyboard focus (touch-sidebar-names).
    const trigger = p.locator('aside[data-sidebar]').getByRole('button', { name: /^Menu for view/ }).first()
    const reopen = () => trigger.press('Enter')
    await reopen()
    return { overlay: overlayLoc(p), trigger, reopen, kind: 'popover', after: async () => p.keyboard.press('Escape') }
  },
  async 'task-detail'(p) {
    // Enter on the row's open control: from 768 px with a fine pointer a click on the
    // title edits it in place instead (inline-task-editing), so the audit tour's 1280 px
    // pass opens the panel the keyboard way, as every width does here.
    await p.locator('[data-task-id]').filter({ hasText: /Renew passport|Undated inbox task/ }).first().locator('[data-row-open]').press('Enter')
    // The task opens as its page (task-full-page), which scrolls like any page: its head
    // (checkbox and title; the notes follow the facts below 1024 px) is checked in place,
    // not as an overlay that must fit.
    // From 1280 px with a fine pointer it opens docked beside the list (the side panel).
    return { overlay: p.locator('[data-task-page] [data-task-content], aside[data-detail-variant="panel"]').first(), kind: 'inline' }
  },
  // Process the Inbox's scheduling sheet (inbox-means-unplaced): a bottom sheet on phones.
  async 'schedule-sheet'(p) {
    await p.locator('[data-triage-card]').focus()
    await p.keyboard.press('s')
    return { overlay: p.getByRole('dialog', { name: 'Schedule' }), kind: 'dialog' }
  },
  async 'label-picker'(p) {
    await p.locator('[data-task-id]').filter({ hasText: /Renew passport|Undated inbox task/ }).first().locator('[data-row-open]').press('Enter')
    // The task's page (or, docked from 1280 px, its panel) opens; Esc returns to the list with it selected (task-full-page).
    const docked = p.locator('aside[data-detail-variant="panel"]')
    await p.locator('[data-detail-for]').first().waitFor()
    // Docked beside the list (1280 px), the panel takes L for its own task; a page returns to the list first.
    if (!(await docked.count())) {
      await p.keyboard.press('Escape')
      await p.locator('[data-task-id][aria-current]').first().waitFor()
    }
    await p.keyboard.press('L')
    return { overlay: p.getByRole('dialog', { name: 'Labels for task' }), kind: 'dialog' }
  },
  // Bulk actions (bulk-edit 6.2): two rows ticked from the keyboard.
  async 'bulk-actions-menu'(p) {
    await tickTwo(p)
    const trigger = p.getByRole('button', { name: /^Actions for 2 tasks/ })
    await trigger.click()
    return { overlay: overlayLoc(p), trigger, kind: 'popover' }
  },
  async 'bulk-review'(p) {
    await tickTwo(p)
    await p.getByRole('button', { name: /^Actions for 2 tasks/ }).click()
    await p.getByRole('menuitem', { name: 'Move to project' }).click()
    await p.locator('[data-picker-step] [role="option"]').filter({ hasNotText: 'Inbox' }).first().click()
    const overlay = p.getByRole('dialog', { name: /^Move 2 tasks to/ })
    await overlay.locator('[data-assistant-apply]').waitFor()
    return { overlay, kind: 'dialog' }
  },
  async 'bulk-toast'(p) {
    await tickTwo(p)
    // Priority 4 is the seeded default: the toast shows without changing the data.
    await p.keyboard.press('4')
    const overlay = p.locator('[data-bulk-toast]')
    await overlay.waitFor()
    return { overlay, kind: 'toast' }
  },
  async 'reminder-toast'(p) {
    const toast = p.getByRole('alertdialog', { name: /Reminder/ }).first()
    await toast.waitFor({ timeout: 60000 })
    return { overlay: toast, kind: 'toast' }
  },
  async 'project-menu'(p) {
    const trigger = p.getByRole('button', { name: 'Project menu' }).first()
    await trigger.click()
    return { overlay: overlayLoc(p), trigger, kind: 'popover' }
  },
  // Project templates: the project menu's dialogs and the sidebar's From a template.
  ...Object.fromEntries([['duplicate-project', 'Duplicate…'], ['save-template', 'Save as template…']].map(([name, item]) => [name, async (p) => {
    await p.getByRole('button', { name: 'Project menu' }).first().click()
    await p.getByRole('menuitem', { name: item }).click()
    return { overlay: p.locator(`[data-testid="${name}"]`), kind: 'dialog' }
  }])),
  // Custom fields (custom-fields): the project menu's Fields… dialog.
  async 'fields-dialog'(p) {
    await p.getByRole('button', { name: 'Project menu' }).first().click()
    await p.getByRole('menuitem', { name: 'Fields…' }).click()
    return { overlay: p.locator('[data-testid="fields-dialog"]'), kind: 'dialog' }
  },
  async 'template-dialog'(p) {
    await openSidebar(p)
    await p.locator('aside[data-sidebar]').getByRole('button', { name: 'Add or fold projects' }).click()
    await p.getByRole('menuitem', { name: 'From a template…' }).click()
    return { overlay: p.locator('[data-testid="template-dialog"]'), kind: 'dialog' }
  },
  // The library's detail (template-library): description, steps, the preview, start day and Create.
  // Escape steps back to the library first, then closes.
  async 'template-detail'(p) {
    await openSidebar(p)
    await p.locator('aside[data-sidebar]').getByRole('button', { name: 'Add or fold projects' }).click()
    await p.getByRole('menuitem', { name: 'From a template…' }).click()
    await p.locator('[data-template-card="moving-house"]').click()
    await p.locator('[data-template-detail]').waitFor()
    return { overlay: p.locator('[data-testid="template-dialog"]'), kind: 'dialog', escapes: 2 }
  },
  async 'section-menu'(p) {
    const trigger = p.getByRole('button', { name: 'Section menu for Planning' })
    await trigger.click()
    return { overlay: overlayLoc(p), trigger, kind: 'popover' }
  },
  async share(p) {
    const trigger = await openShare(p)
    return { overlay: p.getByRole('dialog', { name: /^Share/ }), trigger, kind: 'dialog', reopen: () => openShare(p) }
  },
  // The share dialog with the "Invite with a link" form open (project-invite-links).
  async 'share-invite-link'(p) {
    const trigger = await openShare(p)
    const dialog = p.getByRole('dialog', { name: /^Share/ })
    await settled(dialog)
    await dialog.getByRole('button', { name: 'Create a link…' }).click()
    await dialog.getByRole('button', { name: 'Create link' }).waitFor()
    return { overlay: dialog, trigger, kind: 'dialog', reopen: () => openShare(p) }
  },
  // Blocked by (task-dependencies, ux-overhaul chips): the chip when set, else Add › Blocked by.
  async 'blocked-by-picker'(p) {
    await p.locator('[data-task-id]').filter({ hasText: 'Pick paint colours' }).first().locator('[data-row-open]').press('Enter')
    const { editor, trigger, reopen } = await openProperty(p, 'blocked-by', 'Blocked by')
    await editor.getByRole('combobox').first().waitFor()
    return { overlay: editor, trigger, reopen, kind: 'popover' }
  },
  async 'mention-picker'(p) {
    await p.locator('[data-task-id]').filter({ hasText: 'Get three quotes' }).first().locator('[data-row-open]').press('Enter')
    // The timeline ends at the composer whatever its filter (task-panel-timeline).
    await p.locator('[data-detail-for] [data-timeline]').evaluate((el) => el.scrollIntoView({ block: 'start' }))
    // The composer rests as one line until clicked (task-panel-facets D4).
    const resting = p.locator('[data-detail-for] [data-composer-resting]')
    // Focus, not click: the reminder toast can cover the bottom of the panel on a phone.
    if (await resting.count()) await resting.focus()
    const box = p.locator('[data-detail-for]').getByLabel('Write a comment')
    // The composer sits at the end of the Comments tab, where the reminder toast can
    // cover it on a phone; focus it as a keyboard user would.
    await box.focus()
    await box.pressSequentially('@B')
    // The member list reads the project's members first; on a busy CI runner that took
    // more than the generic 5 s (PR 756). Wait longer here, and type the mention again
    // once if the composer took the keys before it was ready.
    const list = p.getByRole('listbox', { name: 'Mention a member' })
    const shown = await list.waitFor({ state: 'visible', timeout: 15000 }).then(() => true, () => false)
    if (!shown) { await box.fill(''); await box.pressSequentially('@B'); await list.waitFor({ state: 'visible', timeout: 15000 }) }
    return { overlay: list, kind: 'combobox', after: async () => { await box.fill(''); await p.keyboard.press('Escape'); await p.keyboard.press('Escape') } }
  },
  // Task panel (task-panel-facets): a property's picker opens in a popover anchored to its
  // part; a property without a value has no part yet and is reached through Add.
  ...Object.fromEntries([['project', 'Project'], ['parent', 'Parent task'], ['section', 'Section']].map(([field, label]) => [`${field}-picker`, async (p) => {
    await p.locator('[data-task-id]').filter({ hasText: 'Get three quotes' }).first().locator('[data-row-open]').press('Enter')
    const { editor, trigger, reopen } = await openProperty(p, field, label)
    await editor.getByRole('combobox').first().waitFor()
    return { overlay: editor, trigger, reopen, kind: 'popover' }
  }])),
  // Title editing from the selected row's title or the shared row menu on touch.
  async 'inline-editor'(p, ctx) {
    const task = p.locator('[data-task-id]').filter({ hasText: 'Pick paint colours' }).first()
    if (ctx.width >= 768 && await p.evaluate(() => matchMedia('(pointer: fine)').matches)) {
      const title = task.locator('[data-row-title]')
      if (await task.getAttribute('aria-current') !== 'true') await title.click()
      await title.click()
    } else {
      await task.locator('[data-row-title]').click({ button: 'right' })
      await p.locator('[role="menuitem"][data-action="edit-title"]').click()
    }
    const editor = p.locator('[data-inline-editor]').first()
    await editor.waitFor()
    return { overlay: editor, kind: 'inline', after: async () => p.keyboard.press('Escape') }
  },
  // The When popover, one segment at a time (task-panel-facets D3).
  async 'when-popover'(p) {
    await p.locator('[data-task-id]').filter({ hasText: 'Get three quotes' }).first().locator('[data-row-open]').press('Enter')
    const { editor, trigger, reopen } = await openProperty(p, 'due', 'Do on')
    return { overlay: editor, trigger, reopen, kind: 'popover' }
  },
  // A task's location editor (task-locations "Setting a location"): search, coordinates,
  // "Use my location" and the saved locations; no map until "Pick on the map".
  async 'location-editor'(p) {
    await p.locator('[data-task-id]').filter({ hasText: 'Get three quotes' }).first().locator('[data-row-open]').press('Enter')
    const { editor, trigger, reopen } = await openProperty(p, 'location', 'Location')
    await editor.locator('[data-location-editor]').waitFor()
    return { overlay: editor, trigger, reopen, kind: 'popover' }
  },
  // The Locations page's new-location form (task-locations "Locations page").
  async 'new-location'(p) {
    const trigger = p.locator('[data-places-page]').getByRole('button', { name: 'New location' }).first()
    await trigger.click()
    const form = p.locator('[data-new-place]')
    await form.waitFor()
    return { overlay: form, kind: 'inline', after: async () => { await form.getByRole('button', { name: 'Cancel' }).click() } }
  },
  async 'zone-control'(p) {
    await p.locator('[data-task-id]').filter({ hasText: 'Get three quotes' }).first().locator('[data-row-open]').press('Enter')
    // The zone lives inside the Do on segment of the When popover (task-panel-facets D3).
    await openProperty(p, 'due', 'Do on')
    // The line's Change (named by its word, described by the zone, accessibility-aa) or the chip.
    const trigger = p.locator('[data-facet-editor]').locator('[data-zone-line] button[aria-haspopup="dialog"]').or(p.locator('[data-facet-editor]').getByRole('button', { name: /^Time zone:/ })).first()
    await trigger.scrollIntoViewIfNeeded()
    await trigger.click()
    return { overlay: p.getByRole('dialog', { name: 'Time zone' }), trigger, kind: 'popover' }
  },
  async 'task-history'(p) {
    await p.locator('[data-task-id]').filter({ hasText: 'Get three quotes' }).first().locator('[data-row-open]').press('Enter')
    // Version history is a dialog from the task's menu (task-panel-timeline D4).
    const panel = p.locator('[data-detail-for]')
    await panel.getByRole('button', { name: 'Task actions' }).click()
    await p.getByRole('menuitem', { name: 'Version history' }).click()
    const dialog = p.locator('[data-task-dialog="history"]')
    const versions = dialog.getByRole('list', { name: 'Versions' })
    await versions.waitFor({ timeout: 10000 })
    const close = async () => p.keyboard.press('Escape')
    const first = versions.getByRole('button', { expanded: false }).first()
    // A task with only its creation has one line and nothing to expand (task-facts-set-only).
    if (await first.count() === 0) {
      const created = versions.locator('[data-version-created]').first()
      await created.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      return { overlay: created, kind: 'inline', after: close }
    }
    await first.focus()
    await p.keyboard.press('Enter')
    // The first change of the expanded version (values and its Restore action) is the
    // part to check; a whole version can be taller than a phone screen.
    const change = dialog.locator('[aria-label^="Changes:"] > li').first()
    await change.waitFor()
    await change.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    return { overlay: change, kind: 'inline', after: close }
  },
  async 'assignee-picker'(p) {
    await p.locator('[data-task-id]').filter({ hasText: 'Pick paint colours' }).first().locator('[data-row-open]').press('Enter')
    // The task's page (or, docked from 1280 px, its panel) opens; Esc returns to the list with it selected (task-full-page).
    await p.locator('[data-detail-for]').first().waitFor()
    await p.keyboard.press('Escape')
    await p.locator('[data-task-id][aria-current]').first().waitFor()
    await p.keyboard.press('A')
    return { overlay: p.getByRole('dialog', { name: 'Assign task' }), kind: 'dialog' }
  },
  async 'view-header-menu'(p) {
    const trigger = p.locator('main').getByRole('button', { name: /^Menu for view/ }).first()
    if (!(await trigger.isVisible())) return null
    await trigger.click()
    return { overlay: overlayLoc(p), trigger, kind: 'popover' }
  },
  // rows-one-system D6: Restore and Delete permanently are the row menu's items; Empty Trash is the page menu's.
  async 'trash-row-menu'(p) {
    const trigger = p.locator('main [data-trash-id]').first().getByRole('button', { name: /^Actions for / })
    await trigger.click()
    return { overlay: overlayLoc(p), trigger, kind: 'popover' }
  },
  async 'trash-page-menu'(p) {
    const trigger = p.getByRole('button', { name: 'More actions' }).first()
    if (!(await trigger.isVisible())) return null
    await trigger.click()
    return { overlay: overlayLoc(p), trigger, kind: 'popover' }
  },
  async 'label-menu'(p) {
    const trigger = p.locator('main').getByRole('button', { name: 'Menu for label errand' })
    await trigger.click()
    return { overlay: overlayLoc(p), trigger, kind: 'popover' }
  },
  // labels-and-menus, menus-one-order: the Appearance step, the merge picker step and a destructive confirmation.
  async 'label-appearance'(p) {
    const trigger = p.locator('main').getByRole('button', { name: 'Menu for label errand' })
    await trigger.click()
    await overlayLoc(p).getByRole('menuitem', { name: 'Appearance…' }).click()
    await p.locator('[data-appearance-step]').waitFor()
    return { overlay: overlayLoc(p), trigger, kind: 'popover', escapes: 2 }
  },
  async 'project-appearance'(p) {
    const trigger = p.getByRole('button', { name: 'Project menu' }).first()
    await trigger.click()
    await overlayLoc(p).getByRole('menuitem', { name: 'Appearance…' }).click()
    await p.locator('[data-appearance-step]').waitFor()
    return { overlay: overlayLoc(p), trigger, kind: 'popover', escapes: 2 }
  },
  async 'label-merge-picker'(p) {
    const trigger = p.locator('main').getByRole('button', { name: 'Menu for label errand' })
    await trigger.click()
    await overlayLoc(p).getByRole('menuitem', { name: 'Merge into…' }).click()
    await p.locator('[data-picker-step]').waitFor()
    // The first Escape goes back to the items, the second closes (spec: picker steps).
    return { overlay: overlayLoc(p), trigger, kind: 'popover', escapes: 2 }
  },
  async 'confirm-dialog'(p) {
    await p.locator('main').getByRole('button', { name: 'Menu for label errand' }).click()
    await overlayLoc(p).getByRole('menuitem', { name: 'Delete label…' }).click()
    return { overlay: p.getByRole('alertdialog', { name: /Delete label/ }), kind: 'dialog', after: async () => p.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click() }
  },
  async 'project-move-picker'(p) {
    await p.locator('main').click({ position: { x: 5, y: 5 } }).catch(() => {})
    await p.keyboard.press('m')
    await p.locator('[data-picker-step]').waitFor()
    return { overlay: overlayLoc(p), kind: 'popover', escapes: 2 }
  },
  async 'new-label'(p) {
    await p.locator('main').getByRole('button', { name: 'New label' }).first().click()
    return { overlay: p.locator('main form').first(), kind: 'inline', after: async () => p.keyboard.press('Escape') }
  },
  async 'view-menu'(p) {
    const trigger = p.locator('main').getByRole('button', { name: /^Menu for view/ }).first()
    await trigger.click()
    return { overlay: overlayLoc(p), trigger, kind: 'popover' }
  },
  async 'rename-view'(p) {
    // A saved view's menu: a built-in view's has no Rename (fewer-destinations).
    await p.locator('main li:not([data-builtin-view])').getByRole('button', { name: /^Menu for view/ }).first().click()
    await overlayLoc(p).getByRole('menuitem', { name: 'Rename' }).click()
    return { overlay: p.getByRole('dialog', { name: 'Rename view' }), kind: 'dialog' }
  },
  async 'new-dashboard'(p) {
    // On a phone New dashboard is an item of the page's menu (header-diet): reopening goes through the menu too.
    const button = p.getByRole('button', { name: 'New dashboard' })
    const overlay = p.getByRole('dialog', { name: 'New dashboard' })
    if (await button.isVisible().catch(() => false)) { await button.click(); return { overlay, trigger: button, kind: 'dialog' } }
    const trigger = p.getByRole('button', { name: 'More actions' }).first()
    const reopen = async () => {
      await trigger.click()
      const item = p.getByRole('menuitem', { name: 'New dashboard' })
      await item.waitFor()
      await p.waitForTimeout(400) // the sheet slides in
      await item.click()
    }
    await reopen()
    return { overlay, trigger, kind: 'dialog', reopen }
  },
  async 'voice-consent'(p) {
    const box = p.getByRole('switch', { name: /Dictate tasks into quick add/ })
    if (!(await box.count()) || await box.isDisabled()) return null
    if (await box.isChecked()) return null
    await box.scrollIntoViewIfNeeded()
    await box.click()
    const d = p.getByRole('dialog', { name: 'Turn on voice capture?' })
    await p.waitForTimeout(300)
    if (!(await d.isVisible())) return null
    return { overlay: d, kind: 'dialog' }
  },
  // The confirmation of a device sign-in (device-sign-in D7): a device asks for a code, and
  // the link it would show as a QR code opens here. With 'device-code' the link has no code.
  async 'device-sign-in'(p) {
    const res = await p.request.post(new URL('/api/v1/device/sign-in', p.url()).href, { data: { device: 'Kitchen', scope: 'full' } })
    if (!res.ok()) return null
    await p.goto(new URL(`/device?code=${(await res.json()).user_code}`, p.url()).href)
    return { overlay: p.getByTestId('device-sign-in'), kind: 'dialog' }
  },
  async 'device-code'(p) {
    await p.goto(new URL('/device', p.url()).href)
    return { overlay: p.getByTestId('device-code-entry'), kind: 'dialog' }
  },
  // Contextual help over the share dialog (user-documentation 4.2): the panel opens on
  // top, and closing it leaves the dialog with the typed email in place.
  async 'help-panel'(p) {
    await openShare(p)
    const dialog = p.getByRole('dialog', { name: /^Share/ })
    await dialog.waitFor()
    const email = dialog.getByRole('textbox').first()
    await email.fill('chen@example.com')
    const trigger = dialog.locator('[data-help-screen="share-dialog"]')
    await trigger.click()
    const overlay = p.locator('[data-help-panel]')
    return {
      overlay, trigger, kind: 'dialog',
      after: async () => {
        if (await overlay.isVisible()) await p.keyboard.press('Escape')
        if (!(await dialog.isVisible())) throw new Error('closing help also closed the share dialog')
        const v = await email.inputValue()
        if (v !== 'chen@example.com') throw new Error(`the typed email was lost when help opened (now "${v}")`)
        await p.keyboard.press('Escape')
      },
    }
  },
  // In-app assistant (in-app-assistant): the panel from the header button, and
  // a proposal to review after a scripted answer.
  async assistant(p) {
    await openSidebar(p)
    const trigger = p.locator('[data-assistant-launcher]')
    await trigger.click()
    return { overlay: p.locator('[data-assistant-panel]'), trigger, kind: 'dialog' }
  },
  // Viewports run in parallel as the same user and the server allows one turn
  // per user at a time (409 turn_in_progress), so turns take a shared lock
  // until the answer has finished streaming.
  async 'assistant-review'(p) {
    let release
    const prev = assistantTurnLock
    assistantTurnLock = new Promise((r) => { release = r })
    await prev
    try {
      await p.keyboard.press('Shift+I')
      const panel = p.locator('[data-assistant-panel]')
      await panel.waitFor()
      await panel.locator('[data-assistant-composer]').fill('Move everything overdue to Friday')
      await p.keyboard.press('Enter')
      await panel.locator('[data-assistant-review]').waitFor({ timeout: 20000 })
      await panel.locator('[aria-busy="true"]').waitFor({ state: 'detached', timeout: 10000 }).catch(() => {})
      return { overlay: panel, kind: 'dialog', after: async () => { if (await panel.isVisible()) await p.keyboard.press('Escape') } }
    } finally {
      release()
    }
  },
  async 'delete-user'(p) {
    const del = p.getByRole('button', { name: 'Delete', exact: true }).first()
    if (!(await del.count())) return null
    await del.scrollIntoViewIfNeeded()
    await del.click()
    return { overlay: p.getByRole('dialog', { name: /^Delete bob@example.com/ }), kind: 'dialog', destructive: true }
  },
}

