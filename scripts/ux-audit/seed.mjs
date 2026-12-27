// The seeded account every screen tour uses (OpenSpec change ux-audit-three-widths
// D2): two users, projects with sections and a deep tree, labels, tasks in every
// state, comments, attachments, saved views, a dashboard, settings and the scripted
// assistant. Written through the REST API against a FRESH data directory, by the
// layout check (scripts/e2e-layout.mjs) and the audit tour (scripts/ux-audit/tour.mjs).
import { startFakeLLM } from '../fake-llm.mjs'
import { launch } from '../lib/harness.mjs'
import { allFeaturesOn } from '../lib/features.mjs'

export const PASSWORD = 'correct horse battery staple'

// A 2×2 grey PNG for image attachments and shared files.
export const TINY_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGOYs3g9EDFAKAA1yge5YXhuBgAAAABJRU5ErkJggg=='
export const LONG_URL = 'https://example.com/a/very/long/path/that/does/not/fit/on/a/phone/screen/' + 'segment'.repeat(6) + '?ref=layout-check'

// A subscribed calendar's events around `now` (calendar-events-all-views): the answer
// the layout check gives for GET /api/v1/calendar-feeds/events, since a real feed needs
// an outbound fetch. A timed meeting, a long-named one, a free one, a crowded day for
// the Month's "+N more" and a two-day all-day event, in Day, Week, Plan, Month and Year.
export function calendarEvents(now) {
  const day = (n) => new Date(now + n * 86400e3).toISOString().slice(0, 10)
  const ev = (id, summary, start, end, extra = {}) => ({ id, subscriptionId: 'layout-cal', uid: id, summary, location: '', start, end, allDay: !start.time, free: false, ...extra })
  return {
    subscriptions: [{ id: 'layout-cal', name: 'Work calendar', color: '#2563eb', enabled: true, lastSuccessAt: now }],
    events: [
      ev('layout-sync', 'Team sync', { date: day(0), time: '11:00' }, { date: day(0), time: '11:30' }, { location: 'Room 4' }),
      ev('layout-long', 'Quarterly planning review with the whole department and guests', { date: day(1), time: '09:00' }, { date: day(1), time: '10:30' }),
      ev('layout-free', 'Focus time', { date: day(1), time: '13:00' }, { date: day(1), time: '15:00' }, { free: true }),
      ...[8, 10, 12, 15].map((h, i) => ev(`layout-busy-${i}`, `Meeting ${i + 1}`, { date: day(3), time: `${String(h).padStart(2, '0')}:00` }, { date: day(3), time: `${String(h).padStart(2, '0')}:45` })),
      ev('layout-offsite', 'Offsite', { date: day(5) }, { date: day(7) }),
      ev('layout-later', 'Dentist', { date: day(40), time: '08:30' }, { date: day(40), time: '09:00' }),
    ],
  }
}
// `now` is the moment the account is seeded around (Unix ms; the layout check passes
// its fixed clock): today's tasks, the due reminder, the overdue and completed tasks.
export async function seed({ base, pw, lang = '', now = Date.now() }) {
  const browser = await launch(pw)
  const ctx = await browser.newContext()
  const call = (c) => async (method, path, body) => {
    const r = await c.request.fetch(base + path, { method, headers: { Origin: base, 'Content-Type': 'application/json' }, data: body === undefined ? undefined : JSON.stringify(body) })
    const text = await r.text()
    if (!r.ok()) throw new Error(`${method} ${path} → ${r.status()} ${text}`)
    return text ? JSON.parse(text) : null
  }
  const A = call(ctx)
  await A('POST', '/api/v1/auth/register', { email: 'ada@example.com', name: 'Ada Lovelace', password: PASSWORD })
  const { link } = await A('POST', '/api/v1/invitations', { email: 'bob@example.com' })
  const bctx = await browser.newContext()
  const B = call(bctx)
  const { user: bob } = await B('POST', '/api/v1/auth/register', { email: 'bob@example.com', name: 'Bob Okafor', password: PASSWORD, invitation: link.split('/invite/')[1] })
  await allFeaturesOn(A)
  await allFeaturesOn(B)
  const me = (await A('GET', '/api/v1/me')).user

  const L = {}
  for (const [name, color] of [['errand', '#f59e0b'], ['waiting', '#64748b'], ['deep-work', '#8b5cf6']]) L[name] = (await A('POST', '/api/v1/labels', { name, color })).id
  const home = await A('POST', '/api/v1/projects', { name: 'Home renovation with a rather long project name', color: '#f59e0b' })
  const work = await A('POST', '/api/v1/projects', { name: 'Work', color: '#38bdf8' })
  // Four levels under Work (ux-feedback-2 D6): the sidebar's guide lines and capped indentation at 360 px.
  let nested = work.id
  for (const name of ['Clients', 'Acme Corporation international', 'Q4 launch campaign', 'Press kit']) nested = (await A('POST', '/api/v1/projects', { name, parent_id: nested })).id
  await A('POST', `/api/v1/projects/${home.id}/members`, { email: 'bob@example.com', role: 'editor' })
  // Bob shares nothing with Ada yet, so the add is an invitation he accepts (member-add-consent).
  for (const inv of (await B('GET', '/api/v1/me/member-invitations')).invitations) await B('POST', `/api/v1/me/member-invitations/${inv.id}/accept`, {})
  // A pending project invite link (project-invite-links): its acceptance screen is
  // checked signed out and signed in, and the share dialog lists it.
  const { link: projectLink } = await A('POST', `/api/v1/projects/${home.id}/invites`, { role: 'editor', email: 'dora@example.com' })
  const { link: publicLink } = await A('POST', `/api/v1/projects/${home.id}/public-links`, { rights: 'tick', name: 'Family chat' })
  // A task page with a long title, a checklist and a guest's reply (task-pages).
  const fence = await A('POST', '/api/v1/tasks', { title: 'Paint the fence along the garden path before the neighbours come over', description: `Two coats. See ${LONG_URL}` })
  for (const title of ['Buy primer', 'Sand the boards']) await A('POST', '/api/v1/tasks', { title, parent_id: fence.id })
  const { link: pageLink } = await A('POST', `/api/v1/tasks/${fence.id}/page`, { rights: 'tick', label: 'paint-the-fence' })
  const pageSecret = pageLink.split('/t/')[1].split('/')[0]
  await A('POST', `/api/v1/pages/${pageSecret}/replies`, { name: 'Marco', body: 'Bought the primer.' })
  const sections = {}
  let i = 1
  for (const n of ['Planning', 'In progress', 'Waiting']) sections[n] = (await A('POST', '/api/v1/sections', { name: n, project_id: home.id, position: i++ })).id
  const today = new Date(now).toISOString().slice(0, 10)
  const T = (b) => A('POST', '/api/v1/tasks', b)
  await T({ title: 'Inbox task with a deliberately long title that has to wrap or truncate on a narrow phone screen', priority: 1, due: { date: today }, labels: [L.errand, L.waiting] })
  // Undated and without a project: an Inbox task (inbox-means-unplaced); dated tasks without a project are not.
  await T({ title: 'Undated inbox task with a long title that has to wrap or truncate on a narrow phone screen', labels: [L.errand] })
  await T({ title: 'Renew passport', priority: 2, due: { date: today }, labels: [L.errand], estimate_minutes: 30 })
  // Captured from a page: the Inbox shows its origin at the row's end (rows-one-system D1).
  await T({ title: 'Read ' + LONG_URL, description: 'See ' + LONG_URL, origin: { kind: 'url', url: 'https://example.org/post', title: 'A post' } })
  const quotes = await T({ title: 'Get three quotes for the kitchen', project_id: home.id, section_id: sections['In progress'], due: { date: today, time: '10:00' }, estimate_minutes: 60 })
  await T({ title: 'Pick paint colours', project_id: home.id, section_id: sections.Planning, labels: [L['deep-work']] })
  // Waits for the quotes (task-dependencies): dimmed in the project, in Today's Blocked group.
  await T({ title: 'Book the kitchen fitters', project_id: home.id, section_id: sections.Waiting, due: { date: today }, blocked_by: [quotes.id] })
  await T({ title: 'Call the plumber', project_id: home.id, section_id: sections.Waiting, assignee_id: bob.id })
  await T({ title: 'Plan the team offsite', project_id: work.id, due: { date: today, time: '14:00' }, estimate_minutes: 90 })
  await T({ title: 'Submit expense report', project_id: work.id, completed_at: now - 3600e3 })
  // A slot holding two small tasks (calendar-slots): the block and checklist in Day and Week, the agenda row on a phone.
  // Date-only tasks of today beyond the lane's few (GitHub issue 775): the phone's Day folds its lane.
  for (const title of ['Water the plants', 'Call the dentist about the appointment']) await T({ title, due: { date: today } })
  // A repeating task (truncated-labels): its task page shows the This occurrence / All occurrences toggle.
  const repeating = await T({ title: 'Pay the rent', due: { date: today.slice(0, 8) + '28' }, recurrence: 'every 28th' })
  // A subtask two parents deep in the long-named project (GitHub issue 1050): its task page's path on a phone.
  let deep = await T({ title: 'Kitchen cabinets and the counter top', project_id: home.id })
  for (const title of ['Order the hinges from the shop', 'Measure every door twice']) deep = await T({ title, project_id: home.id, parent_id: deep.id })
  const small = [(await T({ title: 'Reply to the landlord', estimate_minutes: 5 })).id, (await T({ title: 'Pay the electricity bill', estimate_minutes: 10 })).id]
  await A('POST', '/api/v1/slots', { title: 'Admin', date: today, start: '16:00', minutes: 45, task_ids: small, move_tasks: true })
  // Five custom fields on Work (custom-fields): the columns layout at 768 px.
  const F = {}
  for (const [i, [name, type, options]] of [['Cost', 'number'], ['Client', 'choice', 'Acme\nGlobex'], ['Order date', 'date'], ['Quote', 'link'], ['Paid', 'checkbox']].entries()) {
    F[name] = (await A('POST', '/api/v1/fields', { name, type, project_id: work.id, options: options ?? '', position: i + 1 })).id
  }
  const offsite = (await A('GET', '/api/v1/tasks')).tasks.find((t) => t.title === 'Plan the team offsite')
  await A('PATCH', `/api/v1/tasks/${offsite.id}`, { fields: { [F.Cost]: 12500, [F.Client]: 'Acme', [F['Order date']]: today, [F.Quote]: LONG_URL, [F.Paid]: true } })
  // A reminder that is already due: its toast shows on every screen.
  const passport = (await A('GET', '/api/v1/tasks')).tasks.find((t) => t.title === 'Renew passport')
  await A('POST', '/api/v1/reminders', { task_id: passport.id, kind: 'absolute', fire_at: now - 60e3 })
  const trashed = await T({ title: 'Old shopping list' })
  await A('DELETE', `/api/v1/tasks/${trashed.id}`)

  // Notifications for Ada: a mention and an assignment from Bob.
  const bobComment = await B('POST', `/api/v1/tasks/${quotes.id}/comments`, { body: `@Ada can you check ${LONG_URL} before Thursday? It has the supplier's full price list.`, mentions: [me.id] })
  // Attachments (OpenSpec attachments): files and a link on the passport task (the
  // task panel overlay), and a file on Bob's comment (the comments tab).
  const upload = (c) => async (taskId, name, mimeType, body, extra = {}) => {
    const r = await c.request.fetch(`${base}/api/v1/tasks/${taskId}/attachments`, { method: 'POST', headers: { Origin: base }, multipart: { file: { name, mimeType, buffer: Buffer.from(body) }, ...extra } })
    if (!r.ok()) throw new Error(`upload ${name} → ${r.status()} ${await r.text()}`)
  }
  const passportTask = (await A('GET', '/api/v1/tasks')).tasks.find((t) => t.title === 'Renew passport')
  await upload(ctx)(passportTask.id, 'Passport application form with a long file name that has to truncate.pdf', 'application/pdf', '%PDF-1.4 layout check')
  await upload(ctx)(passportTask.id, 'photo.png', 'image/png', Buffer.from(TINY_PNG, 'base64'))
  await A('POST', `/api/v1/tasks/${passportTask.id}/attachments`, { url: LONG_URL, name: 'Appointment booking' })
  await upload(bctx)(quotes.id, 'price-list.pdf', 'application/pdf', '%PDF-1.4 prices', { comment_id: bobComment.id })
  const paint = (await B('GET', '/api/v1/tasks')).tasks.find((t) => t.title === 'Pick paint colours')
  // Ada and Bob both pick the paint (multiple-assignees): the row reads "You +1".
  await B('PATCH', `/api/v1/tasks/${paint.id}`, { assignee_id: me.id, co_assignees: [bob.id] })

  const v1 = await A('POST', '/api/v1/views', { name: 'Deep work and everything else that matters', query: '@deep-work | p1', pinned: true, color: '#8b5cf6', position: 1 })
  const v2 = await A('POST', '/api/v1/views', { name: 'Due today', query: 'due <= today', pinned: false, position: 2 })
  const dash = await A('POST', '/api/v1/views', { name: 'Weekly review', kind: 'dashboard', query: '', pinned: true, panels: [v1.id, v2.id], position: 3 })
  await A('POST', '/api/v1/webhooks', { url: 'https://ha.example.com/api/webhook/opentodo', events: ['task.completed'] }).catch(() => {})
  await A('POST', '/api/v1/tokens', { name: 'laptop CLI' }).catch(() => {})
  // AI assistants with changes allowed, so Settings shows every switch and the
  // agent token shortcut (mcp-write-tools).
  await A('PUT', '/api/v1/settings/mcp', { enabled: true, writes_enabled: true })
  await A('PUT', '/api/v1/me/agent-access', { allow_writes: true })
  await A('POST', '/api/v1/tokens', { name: 'Desk assistant', scope: 'agent' }).catch(() => {})
  // The in-app assistant (in-app-assistant) against the scripted fake provider
  // in scripts/fake-llm.mjs: no real model provider is ever contacted.
  const llm = await startFakeLLM(0)
  // Member keys allowed, so Settings → Integrations shows "Which assistant you use" and
  // the owner's cap switch (assistant-member-provider); Ada stays on the server's.
  await A('PUT', '/api/v1/settings/assistant', { enabled: true, default_provider: 'compatible', allow_private_endpoint: true, allow_member_keys: true,
    providers: { compatible: { enabled: true, model: 'fake-model', base_url: `http://127.0.0.1:${llm.address().port}/v1` } } })
  await A('PUT', '/api/v1/me/assistant', { consent: true, provider: 'compatible' })
  // A routine of three steps (routines-editor-page): the Routines page's row and the editor page.
  // It reads a project's note, chosen in the picker: no task chosen by hand (routines-dynamic-data).
  const groceries = await A('POST', '/api/v1/projects', { name: 'Groceries', description: '- oat milk\n- bread\n- eggs\n- apples\n- rice\n- tea\n- soap' })
  const routine = await A('POST', '/api/v1/rules', { name: 'Groceries every Friday', trigger: { kind: 'schedule', at: '17:00', weekdays: [5] }, steps: [
    { id: 'a', kind: 'note_text', in: { of: { literal: { project: groceries.id } } } },
    { id: 'b', kind: 'split_lines', in: { text: { ref: 'a' } } },
    { id: 'c', kind: 'create_tasks', in: { text: { ref: 'b' }, project: { literal: { project: home.id } } } },
  ] })
  await A('POST', '/api/v1/tasks', { title: 'Water the plants', due: { date: new Date(now - 2 * 86400e3).toISOString().slice(0, 10) } })
  // A habit and a standalone note (phone-rest): the Habits screen and a habit's page, a note's page with a long
  // title, a long address and a code block wider than a phone.
  const habit = await T({ title: 'Read ten pages of a book every evening', due: { date: today }, recurrence: 'every day', habit: true })
  // Habit partners (habit-partners): one done together with Bob, one of Bob's to cheer for, and an invitation to answer.
  const daysAgo = (n) => new Date(now - n * 86400e3).toISOString().slice(0, 10)
  const habitOf = async (call, title, extra, kept) => {
    const h = await call('POST', '/api/v1/tasks', { title, due: { date: daysAgo(6) }, recurrence: 'every day', habit: true, ...extra })
    for (const n of kept) {
      // Today is logged on an occurrence due today: on an overdue habit the API's check-in keeps the overdue day.
      if (n === 0) await call('PATCH', `/api/v1/tasks/${h.id}`, { due: { date: today } })
      await call('POST', `/api/v1/habits/${h.id}/log`, { state: 'done', date: daysAgo(n) })
    }
    return h
  }
  const partnerOf = async (from, to, email, h, mode) => {
    await from('POST', `/api/v1/habits/${h.id}/partners`, { email, mode })
    return (await to('GET', '/api/v1/habit-partners')).partners.find((p) => p.status === 'received').id
  }
  const run = await habitOf(A, 'Run', { habit_color: '#3b82f6' }, [6, 5, 3, 2, 1, 0])
  const partner = await partnerOf(A, B, 'bob@example.com', run, 'together')
  const bobRun = (await B('POST', `/api/v1/habit-partners/${partner}/accept`, {})).partners.find((p) => p.id === partner).habit_id
  // The partner's copy starts on the server's today, not on the seeded day: the check-in takes the server's today too.
  await B('POST', `/api/v1/habits/${bobRun}/log`, { state: 'done' })
  await B('POST', `/api/v1/habit-partners/${partner}/cheers`, { text: 'Rain and you still went. Hero 🌧️' })
  await A('POST', `/api/v1/habit-partners/${partner}/cheers`, { text: 'See you out there tomorrow!' })
  await B('POST', `/api/v1/habit-partners/${partner}/cheers`, { kind: 'sealed', text: 'Dinner is on me', after_days: 3 })
  const guitar = await habitOf(B, 'Practise the guitar', { habit_color: '#22c55e' }, [5, 4, 2, 1])
  const cheering = await partnerOf(B, A, 'ada@example.com', guitar, 'watch')
  await A('POST', `/api/v1/habit-partners/${cheering}/accept`, {})
  await partnerOf(B, A, 'ada@example.com', await habitOf(B, 'Read before bed', { habit_color: '#8b5cf6' }, [1]), 'together')
  const note = await A('POST', '/api/v1/notes', { title: 'Meeting notes from the kitchen planning call with the fitters', description: `## Agenda\n\n- cabinets\n- counter top\n\nSee ${LONG_URL}\n\n\`\`\`\nconst quote = priceOf("cabinets and the counter top, fitted, with the old kitchen taken away")\n\`\`\`\n` })
  if (lang) {
    // The interface language is a synced preference (user_prefs.language); written
    // like any device would, so every screen of the run opens in it.
    await A('POST', '/api/v1/sync', { device: 'layout-check', cursor: 0, ops: [{ id: `lang-${Date.now()}`, entity: 'user_prefs', entityId: 'me', field: 'language', value: lang, ts: Date.now(), device: 'layout-check' }] })
  }
  // The default workspace, for its Activity page (workspace-activity).
  const workspace = (await A('GET', '/api/v1/workspaces')).workspaces.find((w) => w.default).id
  // One session for every browser context: logging in per context trips the rate limit.
  const storageState = await ctx.storageState()
  await browser.close()
  return { storageState, projectInvite: projectLink.split('/invite/p/')[1], publicLink: publicLink.split('/public/')[1], pageSecret, home: home.id, work: work.id, view: v1.id, dashboard: dash.id, label: L.errand, quotes: quotes.id, routine: routine.id, repeating: repeating.id, deep: deep.id, habit: habit.id, partner, cheering, note: note.id, workspace, llm }
}
