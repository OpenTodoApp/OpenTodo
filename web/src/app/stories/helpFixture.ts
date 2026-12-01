// A small, fixed Help catalogue for the Help index stories, so their baselines change
// only when the Help layout does, not with every edit to docs/. It keeps the layout
// cases of the real guide: sections of one and of several guides, a long title and a
// long summary, the common tasks whose guide is in the app and two that open the
// website (caldav, self-hosting/docker). The real guide is covered by help.test.tsx.
import { prepare } from '../../../scripts/docs/search-core.mjs'
import type { HelpBundle, HelpPage } from '../../lib/help'

type Guide = Pick<HelpPage, 'slug' | 'title' | 'summary' | 'section'> & { headings: string[] }

const GUIDES: Guide[] = [
  { slug: 'getting-started', title: 'Getting started', section: 'Get started', summary: 'From the demo or your first sign-in to adding, scheduling and completing your first task, in about five minutes.', headings: ['Open OpenTodo', 'Find your way around'] },
  { slug: 'install-app', title: 'Installing the app', section: 'Get started', summary: 'Put OpenTodo on your home screen or desktop so it opens in its own window and works offline.', headings: ['iPhone and iPad', 'Android'] },
  { slug: 'method/overview', title: 'Open Loops', section: 'Open Loops', summary: 'Five moves, seven principles, the Places a task can live and the rhythms that keep it all trustworthy.', headings: ['The five moves', 'Seven principles'] },
  { slug: 'recurring-and-reminders', title: 'Recurring tasks and reminders', section: 'Guides', summary: 'Make a task repeat every week, month or weekday, skip an occurrence, and get reminded at the right moment.', headings: ['Make a task repeat', 'Rules you can write'] },
  { slug: 'sharing', title: 'Sharing and comments', section: 'Guides', summary: 'Share a project, choose what people can do, assign tasks and talk it through in comments.', headings: ['Share a project', 'Invite with a link'] },
  { slug: 'import-export', title: 'Import and export', section: 'Guides', summary: 'Download everything as one file, and bring tasks in from a spreadsheet or another app.', headings: ['Download everything', 'Import from another app'] },
  { slug: 'app-problems', title: 'Notifications, install and app problems when the app runs offline on a phone', section: 'Guides', summary: 'Reminders that do not arrive, an install button that is missing, a screen that stays blank after an update, a phone that keeps the old version after a reload, and what to send when you report it.', headings: ['Reminders do not arrive', 'The app stays on an old version'] },
  { slug: 'keyboard', title: 'Keyboard shortcuts', section: 'Guides', summary: 'Every shortcut, from quick add to the calendar.', headings: ['The ones to learn first'] },
  { slug: 'quick-add', title: 'Quick add syntax', section: 'Reference', summary: 'Every word quick add understands: dates, times, projects, labels, priorities and estimates.', headings: ['Preview chips', 'Long titles and notes'] },
  { slug: 'accessibility', title: 'Accessibility', section: 'Reference', summary: 'WCAG 2.2 Level AA: what is covered, how it is tested and how to report a barrier.', headings: ['Conformance status'] },
]

const anchor = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

const pages: HelpPage[] = GUIDES.map(({ headings, ...g }, order) => ({
  ...g,
  order,
  toc: headings.map((text) => ({ id: anchor(text), text })),
  html: `<p>${g.summary}</p>` + headings.map((h) => `<h2 id="${anchor(h)}">${h}</h2><p>${h}.</p>`).join(''),
}))

export const HELP_FIXTURE: HelpBundle = {
  version: '1.0.0',
  pages,
  screens: {},
  index: {
    pages: pages.map((p) => ({ t: p.title, u: p.slug })),
    s: pages.flatMap((p, i): HelpBundle['index']['s'] => [[i, '', '', p.summary], ...p.toc.map((h): [number, string, string, string] => [i, h.text, h.id, `${h.text}.`])]),
  },
}

/** The fixture in the shape of `loadHelp()`. */
export const loadHelpFixture = () => Promise.resolve({ bundle: HELP_FIXTURE, entries: prepare(HELP_FIXTURE.index) })
