import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState, type ReactNode } from 'react'
import { Icon, type IconName } from '../ui'

// Design proposal for OpenSpec change settings-regroup (docs/design-system.md "Proposing a
// design"), from user feedback on r/OpenTodoApp: "Restructure settings menu/structure and
// where things are located". The section list as a phone shows it (from 1024 px it is the
// navigation pane, the same groups and order). Now: today's 15 sections for an owner.
// A: fewer sections, each setting where its feature is. B: A's sections, the six most used
// first and the rest behind "More settings". Both put the server's sections apart at the end.
// Drawn with the shared primitives and fixture data; deleted when the change is archived.

type Section = { id: string; label: string; icon: IconName; line: string }
type Group = { label: string; sections: Section[] }

const s = (id: string, label: string, icon: IconName, line: string): Section => ({ id, label, icon, line })

const NOW: Group[] = [
  { label: 'You', sections: [
    s('account', 'Account', 'user-check', 'Profile, security, invitations, sessions and encryption'),
    s('workspaces', 'Workspaces', 'layers', 'Workspaces, their members, groups and invite links'),
    s('appearance', 'Appearance', 'palette', 'Light or dark, colour theme, density, the sidebar and how tasks open'),
  ] },
  { label: 'App', sections: [
    s('general', 'General', 'settings', 'Start view, briefing, keyboard, focus timer, priorities, notes and maps'),
    s('features', 'Features', 'sliders-horizontal', 'Habits, Goals, Time sectors, Billing and other optional features'),
    s('language', 'Language and region', 'languages', 'Language, date and time formats, the first day of the week'),
    s('notifications', 'Notifications', 'bell', 'Default reminders, push notifications, delivery channels, weekly digest'),
    s('capture', 'Capture', 'send', 'Quick add, voice, the bookmarklet and extension, and email to task'),
    s('about', 'About', 'heart', 'Version, documentation, website, feedback and support'),
  ] },
  { label: 'Connections', sections: [
    s('ai', 'AI', 'sparkles', 'The assistant, AI apps, agent accounts, routines'),
    s('integrations', 'Integrations', 'link', 'Calendars, issues, webhooks, links to other apps, API tokens'),
  ] },
  { label: 'Data', sections: [s('data', 'Data', 'download', 'Export, import, sync status and archived projects')] },
  { label: 'Server', sections: [
    s('people', 'People', 'users', 'Users and invitations, access policies, single sign-on'),
    s('server', 'Server', 'upload', 'Backups, attachments, outgoing email, branding, defaults, audit log'),
  ] },
]

// A: 9 sections for everyone, About in the footer line, the server's two in one entry.
const A_SECTIONS = {
  account: s('account', 'Account', 'user-check', 'Profile, security, language and region, invitations'),
  appearance: s('appearance', 'Appearance', 'palette', 'Light or dark, colour theme, density and the sidebar'),
  tasks: s('tasks', 'Tasks', 'list-checks', 'Start view, briefing, priorities, completing tasks, keyboard'),
  features: s('features', 'Features', 'sliders-horizontal', 'Turn features on, each with its own settings: Focus timer, Notes, Maps, Habits'),
  notifications: s('notifications', 'Notifications', 'bell', 'Reminders, push on this device, delivery channels, weekly digest'),
  capture: s('capture', 'Capture', 'send', 'Quick add, voice, the browser and email to task'),
  workspaces: s('workspaces', 'Workspaces', 'layers', 'Members, groups and invite links'),
  connections: s('connections', 'AI and integrations', 'link', 'The assistant, calendars, issues, webhooks, API tokens'),
  data: s('data', 'Data', 'download', 'Export, import, sync status and archived projects'),
}
const ADMIN = s('admin', 'Server administration', 'shield-check', 'People, sign-in, backups, email, branding, audit log')

const A: Group[] = [
  { label: 'You', sections: [A_SECTIONS.account, A_SECTIONS.appearance] },
  { label: 'How you work', sections: [A_SECTIONS.tasks, A_SECTIONS.features, A_SECTIONS.notifications, A_SECTIONS.capture] },
  { label: 'Together and connected', sections: [A_SECTIONS.workspaces, A_SECTIONS.connections, A_SECTIONS.data] },
]

function Row({ section }: { section: Section }) {
  return (
    <li>
      <a href="#" onClick={(e) => e.preventDefault()}
        className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-sunken focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus dark:hover:bg-raised">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-accent-soft text-on-accent-soft"><Icon name={section.icon} size="md" /></span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium text-strong">{section.label}</span>
          <span className="block text-meta text-muted">{section.line}</span>
        </span>
        <span className="text-faint"><Icon name="chevron-right" /></span>
      </a>
    </li>
  )
}

function List({ label, sections }: { label?: string; sections: Section[] }) {
  return (
    <section aria-label={label}>
      {label && <h2 className="mb-2 px-1 text-hint font-semibold uppercase tracking-wide text-faint">{label}</h2>}
      <ul className="divide-y divide-(--ot-border) overflow-hidden rounded-card border border-default bg-surface shadow-1">{/* surface-lint-allow: the section list, as in SettingsView */}
        {sections.map((x) => <Row key={x.id} section={x} />)}
      </ul>
    </section>
  )
}

function Search() {
  return (
    <div className="flex min-h-11 items-center gap-2 rounded-control border border-default bg-surface px-3 text-muted">
      <Icon name="search" /><span className="text-body">Search settings</span>
    </div>
  )
}

function Footer({ about }: { about?: boolean }) {
  return (
    <p className="px-1 text-meta text-faint">
      OpenTodo 1.23 · free software{about && <> · <a href="#" onClick={(e) => e.preventDefault()} className="text-muted underline">About and support</a></>}
    </p>
  )
}

function Page({ children }: { children: ReactNode }) {
  return <div className="mx-auto max-w-[36rem] space-y-6 bg-canvas p-4 text-body">{children}</div>
}

function Now() {
  return <Page><Search />{NOW.map((g) => <List key={g.label} label={g.label} sections={g.sections} />)}<Footer /></Page>
}

function FewerSections() {
  return (
    <Page>
      <Search />
      {A.map((g) => <List key={g.label} label={g.label} sections={g.sections} />)}
      {/* Owner only, set apart: everything that applies to everyone on this server. */}
      <List label="This server" sections={[ADMIN]} />
      <Footer about />
    </Page>
  )
}

function ShortList({ open = false }: { open?: boolean }) {
  const [more, setMore] = useState(open)
  const first = [A_SECTIONS.account, A_SECTIONS.appearance, A_SECTIONS.tasks, A_SECTIONS.features, A_SECTIONS.notifications, A_SECTIONS.data]
  const rest = [A_SECTIONS.capture, A_SECTIONS.workspaces, A_SECTIONS.connections]
  return (
    <Page>
      <Search />
      <List sections={first} />
      <div>
        <button type="button" aria-expanded={more} onClick={() => setMore(!more)}
          className="flex min-h-11 w-full items-center gap-2 rounded-control px-1 text-body font-medium text-muted hover:text-strong focus-visible:outline-2 focus-visible:outline-focus">
          <Icon name={more ? 'chevron-down' : 'chevron-right'} />More settings<span className="text-faint">{rest.length}</span>
        </button>
        {more && <div className="mt-2"><List sections={rest} /></div>}
      </div>
      <List label="This server" sections={[ADMIN]} />
      <Footer about />
    </Page>
  )
}

const meta: Meta = { title: 'Proposals/settings-regroup', tags: ['no-visual', '!autodocs'] }
export default meta
export const Today: StoryObj = { name: 'Now: 15 sections', render: () => <Now /> }
export const AFewerSections: StoryObj = { name: 'A: Fewer sections', render: () => <FewerSections /> }
export const BShortList: StoryObj = { name: 'B: Short list, then More', render: () => <ShortList /> }
export const BShortListOpen: StoryObj = { name: 'B: More settings open', render: () => <ShortList open /> }

