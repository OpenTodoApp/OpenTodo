// Reads what Monica exports as JSON (OpenSpec change people-monica, design D1, D2), on the
// device: Monica 4 ("version": "1.0-…") and the one after it ("2.0-…"), which say the same
// things in two shapes. Nothing in the file is trusted, as in peopleFile.ts, whose people
// this gives. What Monica keeps as a history stays behind and only says when you last met.
import { firstOccurrence, nextCalendar } from './recurrence'
import { nameId } from './ids'
import { t } from './i18n'
import { MAX_CIRCLE_NAME } from './circleActions'
import { MAX_DETAILS, MAX_WAY_VALUE } from './personActions'
import { loanTitle, personKey } from './persons'
import { cut, days, isRaw, line, list, NAME_MAX, saidOf, text, TITLE_MAX, type FilePerson, type OpenItem, type PeopleFile, type Raw } from './peopleFile'
import { readDay, readDied } from './touch'
import type { PersonDate, PersonDetail, PersonWay } from './types'
import { HUES } from '../ui/tokens/palette'

const sub = (v: unknown, key: string): Raw => (isRaw(v) && isRaw(v[key]) ? v[key] : {})
/** The day of a date or a moment as Monica writes them. */
const dayOf = (v: unknown): string | null => { const d = text(v).slice(0, 10); return readDay(d)?.year ? d : null }
/** A key as words: "close_friend" is "Close friend". */
const worded = (key: string): string => { const s = key.replace(/[_-]+/g, ' ').trim(); return s.charAt(0).toUpperCase() + s.slice(1) }
const words = (...all: unknown[]) => all.map(line).filter(Boolean).join(', ')
const isLink = (s: string) => /^https?:\/\/\S+$/i.test(s)

/** The ties Monica has a word for that is not the same word here. */
const TIES: Readonly<Record<string, string>> = {
  date: 'partner', lover: 'partner', fiance: 'partner', ex_husband: 'ex', uncle: 'auntuncle', nephew: 'niecenephew',
  godfather: 'godparent', godson: 'godchild', bestfriend: 'friend', boss: 'manager', subordinate: 'report', protege: 'mentee',
}
/** The newer Monica names both sides at once; this is the second one's. */
const SECOND: Readonly<Record<string, string>> = { parent_child: 'child', grandparent_grandchild: 'grandchild', aunt_uncle_niece_nephew: 'niecenephew' }
const ROMANTIC: ReadonlySet<string> = new Set(['partner', 'spouse', 'fiance'])

/** What is gathered about one person before it is put where it belongs. */
class Draft {
  ways: PersonWay[] = []
  about: string[] = []
  remember: string[] = []
  gifts: string[] = []
  dates: PersonDate[] = []
  details: PersonDetail[] = []
  open: OpenItem[] = []
  circles = new Set<string>()
  ties: { other: string; kind: string }[] = []
  met: string[] = []
  heard: string | null = null
  place = ''
  died = ''
  constructor(readonly name: string, readonly today: string) {}

  say(label: string, value: string) {
    if (!label || !value) return
    if ([...value].length > MAX_WAY_VALUE || this.details.length >= MAX_DETAILS) this.remember.push(`${label}: ${value}`)
    else this.details.push({ label, value })
  }
  way(kind: PersonWay['kind'], label: string, value: string) { if (value) this.ways.push({ kind, label, value }) }
  address(label: string, a: Raw) {
    const city = line(a.city)
    this.way('address', label, words([line(a.street), line(a.extended)].filter(Boolean).join(' '), [line(a.postal_code), city].filter(Boolean).join(' '), a.province ?? a.region, a.country))
    this.place ||= city || line(a.country)
  }
  last(at: string | null) { if (at && at <= this.today && (!this.heard || at > this.heard)) this.heard = at }
  born(at: string | null, noYear: boolean, about: boolean) {
    if (!at) return
    if (about) this.remember.push(t('Born around {year}', { year: at.slice(0, 4) }))
    else this.dates.push({ kind: 'birthday', label: '', date: noYear ? `-${at.slice(4)}` : at })
  }
  /** A reminder: a day of the year is a date of theirs, another rhythm a task that repeats, and what is over stays behind. */
  remind(title: string, note: string, at: string | null, unit: string, every: number) {
    if (!at || !title) return
    const n = Math.min(Math.max(1, every || 1), 99)
    if (unit === 'year' && n === 1) {
      if (!this.dates.some((d) => d.kind === 'birthday' && d.date.slice(-5) === at.slice(-5))) this.dates.push({ kind: 'other', label: title, date: at })
      return
    }
    const rule = unit === 'once' ? '' : n === 1 ? `every ${unit}` : `every ${n} ${unit}s`
    const day = rule && at < this.today ? nextCalendar(rule, at, this.today) : rule ? firstOccurrence(rule, at) : at
    if (day >= this.today) this.open.push({ role: 'about', title: cut(title, TITLE_MAX), day, task: '', ...(rule && { rule }), ...(note && { note }) })
  }
  loan(role: 'lent' | 'borrowed', what: string) {
    if (what) this.open.push({ role, title: cut(loanTitle(role, what, this.name), TITLE_MAX), day: null, task: '' })
  }
}

interface Kept { id: string; draft: Draft; nickname: string; pinned: boolean; archived: boolean; every: number; quiet: string | null }

/** The people of the drafts, their circles and what did not fit. */
function finish(kept: readonly Kept[], more: boolean): PeopleFile {
  const circles = new Map<string, { name: string; every: number; color: string }>()
  const people = kept.map(({ id, draft: d, nickname, pinned, archived, every, quiet }): FilePerson => {
    if (d.met.length) d.say(t('How you met'), d.met.join(', '))
    const mine = new Set<string>()
    for (const said of d.circles) {
      const name = cut(line(said), MAX_CIRCLE_NAME)
      if (!name) continue
      if (!circles.has(personKey(name))) circles.set(personKey(name), { name, every: 0, color: HUES[circles.size % HUES.length].hex })
      mine.add(circles.get(personKey(name))!.name)
    }
    return {
      id, name: cut(d.name, NAME_MAX), nickname: cut(nickname, NAME_MAX), ways: d.ways, dates: d.dates, died_on: d.died, heard_on: d.heard, lives_in: d.place, timezone: '',
      ...saidOf(d.about, d.remember, d.gifts), details: d.details, pinned, archived, private: false, quiet_until: quiet && quiet > d.today ? quiet : null,
      circles: [...mine], every, ties: d.ties, open: d.open,
    }
  })
  return { people, circles, more, from: 'monica' }
}

const deathOf = (at: string | null, yearOnly: boolean, noYear: boolean): string => {
  const said = !at || noYear ? 'yes' : yearOnly ? at.slice(0, 4) : at
  return readDied(said) ? said : 'yes'
}

/** Monica 4: an account holds lists by type, and so does each contact. */
function readFour(file: Raw, me: string, today: string): PeopleFile {
  const lists = (of: Raw): ReadonlyMap<string, unknown[]> => {
    const out = new Map<string, unknown[]>()
    for (const s of list(of.data)) out.set(line(s.type), [...(out.get(line(s.type)) ?? []), ...(Array.isArray(s.values) ? s.values : [])])
    return out
  }
  const props = (v: unknown): Raw => sub(v, 'properties')
  const account = sub(file, 'account')
  const all = lists(account)
  const instance = sub(account, 'instance')
  const named = (key: string) => new Map(list(instance[key]).map((x) => [line(x.uuid), props(x)]))
  const [genders, kinds] = [named('genders'), named('contact_field_types')]
  const met = new Map(list(all.get('activity')).map((a) => [line(a.uuid), dayOf(props(a).happened_at)]))
  const self = new Set(list(all.get('user')).map((u) => line(props(u).me_contact)))
  const nameOf = (p: Raw) => [p.first_name, p.middle_name, p.last_name].map(line).filter(Boolean).join(' ')
  const rows = list(all.get('contact')).filter((c) => line(c.uuid) && nameOf(props(c)) && !self.has(line(c.uuid)))
  const names = new Map(rows.map((c) => [line(c.uuid), nameOf(props(c))]))
  const ids = new Map(rows.map((c) => [line(c.uuid), nameId('people-import', `${me}:monica:${line(c.uuid)}`)]))
  let more = ['photo', 'document', 'activity'].some((k) => all.has(k)) || list(sub(account, 'properties').journal_entries).length > 0

  const drafts = new Map(rows.map((c): [string, Kept] => {
    const p = props(c), has = lists(c), of = (key: string) => list(has.get(key))
    const d = new Draft(names.get(line(c.uuid))!, today)
    more ||= ['call', 'conversation', 'life_event'].some((k) => has.has(k))
    d.about.push(words(p.job, p.company), text(p.description))
    for (const x of of('contact_field')) {
      const kind = kinds.get(line(props(x).type)) ?? {}, value = line(props(x).data)
      if (kind.type === 'email') d.way('email', '', value.replace(/^mailto:/i, ''))
      else if (kind.type === 'phone') d.way('phone', '', value.replace(/^tel:/i, ''))
      else if (isLink(value)) d.way('link', line(kind.name), value)
      else d.say(line(kind.name) || t('Username'), value)
    }
    for (const x of of('address')) d.address(line(props(x).name), props(x))
    const born = sub(p, 'birthdate'), died = sub(p, 'deceased_date'), first = sub(p, 'first_met_date')
    d.born(dayOf(born.date), born.is_year_unknown === true, born.is_age_based === true)
    if (p.is_dead === true) d.died = deathOf(dayOf(died.date), died.is_age_based === true, died.is_year_unknown === true)
    const firstDay = dayOf(first.date)
    d.met.push(...[first.is_year_unknown === true ? '' : first.is_age_based === true ? firstDay?.slice(0, 4) : firstDay, names.get(line(p.first_met_through))].filter((s): s is string => !!s))
    d.say(t('Gender'), line(genders.get(line(p.gender))?.name))
    d.say(t('Food'), text(p.food_preferences))
    for (const x of of('pet')) d.say(t('Pet'), words(props(x).name, props(x).category))
    if (Array.isArray(p.tags)) for (const tag of p.tags) d.circles.add(line(tag))
    for (const x of of('note')) d.remember.push(text(props(x).body))
    for (const x of of('gift')) {
      const g = props(x), what = [words(g.name, g.amount), line(g.comment), line(g.url)].filter(Boolean).join(' ')
      if (!what) continue
      if (g.status === 'received') d.remember.push(t('Gift from them: {what}', { what }))
      else if (g.status === 'offered') d.remember.push(t('Gift given: {what}', { what }))
      else d.gifts.push(what)
    }
    for (const x of of('debt')) {
      const m = props(x)
      // Money kept without a currency is a number alone.
      if (m.status !== 'complete') d.loan(m.in_debt === true ? 'borrowed' : 'lent', [line(typeof m.amount === 'number' ? String(m.amount) : m.amount), line(sub(m, 'currency').iso)].filter(Boolean).join(' '))
    }
    for (const x of of('task')) {
      const k = props(x), title = cut(line(k.title), TITLE_MAX), note = text(k.description)
      if (title && k.completed !== true) d.open.push({ role: 'about', title, day: null, task: '', ...(note && { note }) })
    }
    // The one for the day they died stands among the others and by itself.
    const over = new Set([line(sub(p, 'deceased_reminder').uuid)])
    for (const x of of('reminder')) {
      const r = props(x), unit = line(r.frequency_type)
      if (r.inactive !== true && !over.has(line(x.uuid))) d.remind(line(r.title), text(r.description), dayOf(r.initial_date), ['week', 'month', 'year'].includes(unit) ? unit : 'once', Number(r.frequency_number))
    }
    d.last(dayOf(p.last_talked_to))
    for (const x of of('call')) d.last(dayOf(props(x).called_at))
    for (const x of of('conversation')) d.last(dayOf(x.happened_at) ?? dayOf(props(x).happened_at))
    for (const uuid of has.get('activity') ?? []) d.last(met.get(line(uuid)) ?? null)
    return [line(c.uuid), { id: ids.get(line(c.uuid))!, draft: d, nickname: line(p.nickname), pinned: p.is_starred === true, archived: p.is_active === false, every: days(p.stay_in_touch_frequency), quiet: dayOf(p.stay_in_touch_trigger_date) }]
  }))
  // "A, child, B": B is a child of A's.
  for (const r of list(all.get('relationship'))) {
    const { type, contact_is, of_contact } = props(r), other = ids.get(line(of_contact)), name = line(type)
    if (!other || !name) continue
    const kind = Object.hasOwn(TIES, name) ? TIES[name] : /^(inlovewith|lovedby)$/.test(name) ? t('Love interest') : name.includes('_') ? worded(name) : name
    drafts.get(line(contact_is))?.draft.ties.push({ other, kind })
  }
  return finish([...drafts.values()], more)
}

/** The fields of the newer Monica that have a place of their own here; every other one is a detail. */
const OWN = new Set(['birthday', 'email', 'phone', 'website', 'professional_profile', 'online_profile_link', 'online_profile_label', 'address', 'work_address', 'category', 'description', 'job_role', 'organisation',
  'note', 'gift_idea', 'gift_idea_link', 'gift_idea_note', 'topics_to_discuss', 'met_on', 'met_where', 'met_context', 'introduced_by', 'file', 'image', 'caption'])

/** Monica after 4: vaults, whose contacts hold values of fields the user can change. */
function readNext(account: Raw, me: string, today: string): PeopleFile {
  const fields = new Map<string, { label: string; type: string }>()
  const learn = (v: unknown) => {
    if (Array.isArray(v)) return v.forEach(learn)
    if (!isRaw(v)) return
    if (line(v.key) && line(v.type) && line(v.label)) fields.set(line(v.key), { label: line(v.label), type: line(v.type) })
    Object.values(v).forEach(learn)
  }
  // A structure is only as deep as its pages, sections, fields and theirs.
  for (const s of list(account.structures)) learn(sub(sub(s, 'document'), 'template'))
  const labelOf = (key: string) => fields.get(key)?.label ?? worded(key)
  const own = new Map(list(account.relationship_types).map((r) => [line(r.uuid), r]))
  const nameOf = (c: Raw) => {
    const all = list(c.name_representations), n = all.find((x) => x.is_display === true) ?? all[0] ?? {}
    return line(n.formatted_name) || [n.given_name, n.additional_name, n.family_name].map(line).filter(Boolean).join(' ') || line(c.nickname)
  }
  const kept: Kept[] = []
  let more = false
  for (const vault of list(account.vaults)) {
    const rows = list(vault.contacts).filter((c) => line(c.uuid) && nameOf(c) && c.is_me !== true)
    const names = new Map(rows.map((c) => [line(c.uuid), nameOf(c)]))
    const drafts = new Map(rows.map((c): [string, Kept] => {
      const d = new Draft(nameOf(c), today), died = sub(c, 'deceased_on')
      const values = list(c.values)
      const said = (key: string) => values.filter((v) => v.field === key)
      const one = (key: string) => text(said(key)[0]?.value)
      const label = (v: Raw) => line(v.label_wording) || (line(v.label) ? worded(line(v.label)) : '')
      const beside = (v: Raw, key: string) => text(values.find((x) => x.field === key && x.row === v.row && x.parent_field === v.parent_field)?.value)
      d.about.push(words(one('job_role'), one('organisation')), one('description'))
      d.say(t('Name at birth'), line(c.maiden_name))
      for (const v of said('birthday')) d.born(dayOf(v.value), v.year_is_unknown === true, v.month_is_unknown === true)
      if (c.is_deceased === true) {
        const [y, m, day] = ['year', 'month', 'day'].map((k) => Number(died[k]) || 0), two = (n: number) => String(n).padStart(2, '0')
        d.died = deathOf(y ? `${String(y).padStart(4, '0')}-${two(m || 1)}-${two(day || 1)}` : null, !m || !day, !y)
      }
      for (const v of said('email')) d.way('email', label(v), line(v.value))
      for (const v of said('phone')) d.way('phone', label(v), line(v.value))
      for (const v of [...said('website'), ...said('professional_profile')]) d.way('link', '', line(v.value))
      for (const v of said('online_profile_link')) d.way('link', line(beside(v, 'online_profile_label')), line(v.value))
      for (const v of [...said('address'), ...said('work_address')]) if (isRaw(v.value)) d.address(label(v), v.value)
      for (const v of said('category')) if (Array.isArray(v.list_items)) for (const x of v.list_items) d.circles.add(worded(line(x)))
      for (const v of said('note')) d.remember.push(text(v.value))
      for (const v of said('gift_idea')) d.gifts.push([line(v.value), line(beside(v, 'gift_idea_note')), line(beside(v, 'gift_idea_link'))].filter(Boolean).join(' '))
      for (const v of said('topics_to_discuss')) for (const title of text(v.value).split('\n').map(line)) if (title) d.open.push({ role: 'talk', title: cut(title, TITLE_MAX), day: null, task: '' })
      d.met.push(...[dayOf(one('met_on')), line(one('met_where')), line(one('met_context')), names.get(line(said('introduced_by')[0]?.related_contact))].filter((s): s is string => !!s))
      more ||= !!c.avatar_file || values.some((v) => !!v.file)
      const rest = new Map<string, { label: string; values: string[] }>()
      for (const v of values) {
        const key = line(v.field)
        if (!key || OWN.has(key)) continue
        const type = fields.get(key)?.type
        if (type === 'recurring_date' && dayOf(v.value) && v.month_is_unknown !== true) { d.dates.push({ kind: 'other', label: labelOf(key), date: v.year_is_unknown === true ? `-${dayOf(v.value)!.slice(4)}` : dayOf(v.value)! }); continue }
        const value = Array.isArray(v.list_items) && v.list_items.length ? v.list_items.map((x) => worded(line(x))).join(', ')
          : typeof v.value === 'boolean' ? (v.value ? t('Yes') : t('No')) : typeof v.value === 'number' ? String(v.value) : text(v.value) || (names.get(line(v.related_contact)) ?? '')
        if (!value) continue
        const parent = line(v.parent_field), at = parent ? `${parent}:${Number(v.row)}` : key
        const row = rest.get(at) ?? { label: labelOf(parent || key), values: [] }
        row.values.push(value)
        rest.set(at, row)
      }
      for (const { label: l, values: all } of rest.values()) d.say(l, all.join(', '))
      return [line(c.uuid), { id: nameId('people-import', `${me}:monica:${line(c.uuid)}`), draft: d, nickname: line(c.nickname) === d.name ? '' : line(c.nickname), pinned: c.is_favourite === true, archived: c.is_archived === true, every: 0, quiet: null }]
    }))
    for (const g of list(vault.groups)) for (const m of list(g.members)) if (!line(m.left_on) && !line(g.ended_on)) drafts.get(line(m.contact))?.draft.circles.add(line(g.name))
    for (const r of list(vault.relationships)) {
      const other = drafts.get(line(r.other_contact))?.id, name = line(r.type), type = own.get(name)
      if (!other || !name) continue
      // A word of the user's own reads the same from both sides, so it names both.
      const kind = type ? (type.is_symmetric === true ? line(type.name) : [...new Set([line(type.role_a), line(type.role_b)])].filter(Boolean).join(' / '))
        : r.status === 'ended' && ROMANTIC.has(name) ? 'ex' : Object.hasOwn(SECOND, name) ? SECOND[name] : Object.hasOwn(TIES, name) ? TIES[name] : name
      drafts.get(line(r.contact))?.draft.ties.push({ other, kind })
    }
    for (const e of list(vault.life_events)) if (e.user_was_there === true && Array.isArray(e.participants)) for (const who of e.participants) drafts.get(line(who))?.draft.last(dayOf(e.happened_on))
    for (const r of list(vault.reminders)) {
      const unit = ({ weekly: 'week', monthly: 'month', yearly: 'year' } as Record<string, string>)[line(r.cadence)] ?? 'once'
      if (r.source === 'manual' && r.is_active !== false) drafts.get(line(r.record))?.draft.remind(line(r.name), '', dayOf(r.starts_on), unit, Number(r.frequency_interval))
    }
    more ||= list(vault.life_events).length > 0 || list(vault.files).length > 0
    kept.push(...drafts.values())
  }
  return finish(kept, more)
}

/** The people of an export of Monica, or null when it is something else. `me` is the account here. */
export function readMonica(file: Raw, me: string, today: string): PeopleFile | null {
  const account = sub(file, 'account')
  if (!text(file.version) || !text(file.app_version)) return null
  if (Array.isArray(account.vaults)) return readNext(account, me, today)
  return Array.isArray(account.data) ? readFour(file, me, today) : null
}
