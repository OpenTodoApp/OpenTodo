// The Theme row of Settings → Appearance (theme-engine D14, theme-catalogue D1, D4,
// D6): one list of theme cards for a fixed mode, a Light and a Dark list under
// System. The OpenTodo theme of each side comes first, then the built-in palettes of
// that kind by name, from the catalogue, which loads lazily with this row (never on
// the first load). Under System, choosing one theme of a light and dark family while
// the other side is not of that family offers its counterpart for the other side
// (one more op, only when accepted). Below a list whose chosen theme is a palette,
// About this theme opens its credits (ThemeAbout, lazy). Lazy itself: loaded with
// Settings › Appearance, out of the first load; the data is in themeCatalogue.ts.
import { Suspense, useState, type ReactNode } from 'react'
import { lazy } from '../lib/lazy'
import { BUILTIN_THEMES, customChoice, DEFAULT_THEME, instanceChoice, readThemeChoices, setCustomThemeChoice, setDefaultThemeChoice, setInstanceThemeChoice, setThemeChoice, type ChoiceStatus, type SideChoice, type Side } from '../lib/theme/choice'
import { useInstanceThemes, type InstanceThemes } from '../lib/theme/choice'
import { canAddTheme, customiseDocument, deleteCustomThemeUndoable, duplicateDocument, knownCustom, limitMessage, newDocument, uniqueName, useCustomThemes, type LiveTheme } from '../lib/theme/custom'
import { downloadTheme } from '../lib/theme/files'
import { builtinDocument } from '../lib/theme/load'
import { effectiveSide } from '../lib/appearance'
import { useDeviceColours, withDeviceColours } from '../lib/deviceColours'
import { useUserPrefsRow } from '../lib/localData'
import type { UserPrefs } from '../lib/types'
import { showUndoToast } from './bulk/toastStore'
import { openDraft } from './themes/openEditor'
import { hasPendingThemeLink } from '../lib/theme/pendingLink'
import { CustomThemeMenu, docSwatches, lowContrastBadge, useThemeMeasures, YourThemes, type ThemeCardActions } from './themes/YourThemes'
import { downloadThemeTemplate } from './themes/downloadTemplate'
import type { CatalogueTheme } from '../lib/theme/builtin/index'
import type { ThemeDocument } from '../lib/theme/format'
import { msg, t, translatedMap } from '../lib/i18n'
import { rowCopy } from '../lib/settingsCopy'
import { Badge, Button, Dialog, Icon, IconButton, Menu, MenuItem, SettingRow, ThemeList, type ThemeCardData } from '../ui'
import { act } from './actionError'
import { knownThemes, type CatalogueModule, type ThemeSettingsProps } from './themeCatalogue'

const ThemeAbout = lazy(() => import('./ThemeAbout'))

/** The family and counterpart of a theme; OpenTodo Light and Dark are one family. */
export function familyOf(id: string, c: CatalogueModule | null): { family: string; counterpart?: string } {
  if (id === 'opentodo-light') return { family: 'opentodo', counterpart: 'opentodo-dark' }
  if (id === 'opentodo-dark') return { family: 'opentodo', counterpart: 'opentodo-light' }
  const e = c?.CATALOGUE.find((x) => x.id === id)
  return { family: e?.family ?? id, ...(e?.counterpart ? { counterpart: e.counterpart } : {}) }
}

/** A theme's display name. */
export function themeName(id: string, c: CatalogueModule | null): string {
  if (id === 'opentodo-light') return t('OpenTodo Light')
  if (id === 'opentodo-dark') return t('OpenTodo Dark')
  return c?.CATALOGUE.find((x) => x.id === id)?.name ?? id
}

/** The cards of one side: OpenTodo's theme, then the palettes of that kind by name. */
export function themeCards(side: Side, c: CatalogueModule | null = null): ThemeCardData[] {
  const own = BUILTIN_THEMES.filter((b) => b.kind === side).map((b): ThemeCardData => ({
    id: b.id,
    name: themeName(b.id, null),
    author: t('OpenTodo contributors'),
    // The OpenTodo themes preview through the stylesheet's own tokens, with the user's accent.
    scheme: side,
    swatches: {
      canvas: 'var(--ot-canvas)', surface: 'var(--ot-surface)', text: 'var(--ot-text)', accent: 'var(--ot-accent)',
      hues: ['green', 'blue', 'violet', 'orange'].map((h) => `var(--ot-hue-${h}-solid)`),
    },
  }))
  const palettes = (c?.CATALOGUE ?? []).filter((e) => e.kind === side).sort((a, b) => a.name.localeCompare(b.name, 'en'))
  return [...own, ...palettes.map((e): ThemeCardData => ({ id: e.id, name: e.name, author: e.author, swatches: e.swatches }))]
}

export interface ThemeChoiceProps {
  /** A menu beside each card (theme-editor D3). */
  menuFor?: (card: ThemeCardData) => ReactNode
  /** One list for a fixed mode, Light and Dark under System. */
  lists: { side: Side; value: string; status: ChoiceStatus; cards: readonly ThemeCardData[]; about?: CatalogueTheme }[]
  onChoose: (side: Side, id: string) => void
  /** The counterpart offer under System (theme-catalogue D1): the side it is for and the theme's name. */
  offer?: { side: Side; name: string; onAccept: () => void; onDismiss: () => void }
  /** The address the licence notices are served at (same origin). */
  creditsUrl?: string
}


const SIDE_LABEL = translatedMap<Side>({ light: msg('Light'), dark: msg('Dark') })
const STATUS_NOTE: Partial<Record<ChoiceStatus, () => string>> = {
  newer: () => t('Made with a newer version of OpenTodo'),
  invalid: () => t('Theme is invalid'),
}

/**
 * The Theme row with its data (lazy, Settings › Appearance): the cards of each side
 * (the built-in themes, then the user's own of that kind, theme-editor D3), one op
 * per choice, and under System the counterpart offer after a choice, until it is
 * accepted (one more op) or dismissed; below them, Your themes.
 */
export default function ThemeSettings({ mode, catalogue, author = '' }: ThemeSettingsProps) {
  const known = knownThemes(catalogue)
  const custom = useCustomThemes()
  const list = custom ?? NO_THEMES
  const prefs = useUserPrefsRow()
  const inst = useInstanceThemes()
  const choices = readThemeChoices(withDeviceColours<Partial<UserPrefs>>(prefs ?? {}, useDeviceColours()), known, custom ? knownCustom(list) : null, inst)
  const sides: Side[] = mode === 'system' ? ['light', 'dark'] : [mode]
  const [offerFor, setOfferFor] = useState<{ side: Side; id: string } | null>(null)
  const other = (s: Side): Side => (s === 'light' ? 'dark' : 'light')
  const offered = offerFor && mode === 'system' && familyOf(choices[offerFor.side].id, catalogue).family !== familyOf(offerFor.id, catalogue).family ? offerFor : null
  const { low, resolved } = useThemeMeasures(list)
  const room = canAddTheme(list.length)
  const taken = list.map((x) => x.doc.name)
  const cardActions: ThemeCardActions = {
    onUse: (th, side) => act(setCustomThemeChoice(side, th.id)),
    onDuplicate: (th) => openDraft(duplicateDocument(th.doc, taken)),
    onExport: (doc) => downloadTheme(doc),
    onDelete: (th) => act(deleteCustomThemeUndoable(th.id, prefs).then((r) => { if (r.entry) showUndoToast(r.label, r.entry.id) })),
  }
  const customise = async (id: string) => {
    const doc = await builtinDocument(id)
    if (!doc) return
    const { simplifyDocument } = await import('../lib/theme/compute')
    const copy = customiseDocument(simplifyDocument(doc), author)
    openDraft({ ...copy, name: uniqueName(copy.name, taken) })
  }
  const exportBuiltin = async (id: string) => {
    const doc = await builtinDocument(id)
    if (doc) downloadTheme(doc)
  }
  const customiseInstance = async (doc: ThemeDocument) => {
    const { simplifyDocument } = await import('../lib/theme/compute')
    const copy = customiseDocument(simplifyDocument(doc), author)
    openDraft({ ...copy, name: uniqueName(copy.name, taken) })
  }
  const menuFor = (card: ThemeCardData) => {
    if (card.id === SERVER_DEFAULT) return null
    const own = list.find((x) => customChoice(x.id) === card.id)
    if (own) return <CustomThemeMenu theme={own} actions={cardActions} room={room} />
    const served = inst.themes.find((x) => instanceChoice(x.id) === card.id)
    if (served) {
      // A server theme can be chosen, customised as a copy or exported, never changed here (theme-instance-default D3).
      return (
        <Menu label={t('Actions for {name}', { name: card.name })} trigger={<Icon name="ellipsis" />} kind="menu" triggerClassName="ui-btn ui-btn--ghost ui-btn--sm px-1.5"
          triggerProps={{ 'data-theme-menu': card.id }}>
          <MenuItem icon="palette" label={t('Customise')} disabled={!room} description={room ? undefined : limitMessage()} onSelect={() => act(customiseInstance(served.doc))} data-theme-customise={card.id} />
          <MenuItem icon="download" label={t('Export')} onSelect={() => downloadTheme(served.doc)} />
        </Menu>
      )
    }
    return (
      <Menu label={t('Actions for {name}', { name: card.name })} trigger={<Icon name="ellipsis" />} kind="menu" triggerClassName="ui-btn ui-btn--ghost ui-btn--sm px-1.5"
        triggerProps={{ 'data-theme-menu': card.id }}>
        <MenuItem icon="palette" label={t('Customise')} disabled={!room} description={room ? undefined : limitMessage()} onSelect={() => act(customise(card.id))} data-theme-customise={card.id} />
        <MenuItem icon="download" label={t('Export')} onSelect={() => act(exportBuiltin(card.id))} />
      </Menu>
    )
  }
  const cardsOf = (side: Side): ThemeCardData[] => [
    ...serverCards(side, inst, catalogue),
    ...list.filter((x) => x.doc.kind === side).map((x): ThemeCardData => ({ id: customChoice(x.id), name: x.doc.name, author: x.doc.author, swatches: docSwatches(x.doc, resolved[x.id]), badge: lowContrastBadge(low[x.id]) })),
  ]
  const valueOf = (side: Side) => choiceValue(choices[side], inst.default[side] !== '')
  const onNew = async () => {
    const side = effectiveSide(mode)
    const base = await builtinDocument(DEFAULT_THEME[side])
    if (base) openDraft(newDocument(base, author, uniqueName(t('My theme'), taken)))
  }
  // Download a template (themes-layout-template): made from the theme in use on the side shown now.
  const onTemplate = async () => {
    const side = effectiveSide(mode)
    const c = choices[side]
    const own = c.custom ? list.find((x) => x.id === c.id)?.doc : undefined
    if (own) return downloadThemeTemplate(own, own.name)
    const served = c.instance ? inst.themes.find((x) => x.id === c.id)?.doc : undefined
    const doc = served ?? (c.status === 'theme' && !c.custom && !c.instance ? await builtinDocument(c.id) : null) ?? await builtinDocument(DEFAULT_THEME[side])
    if (!doc) return
    const { simplifyDocument } = await import('../lib/theme/compute')
    const from = served ? doc.name : themeName(doc.id, catalogue)
    await downloadThemeTemplate(customiseDocument(simplifyDocument(doc), author), from)
  }
  // A theme link waiting on this device is handled in Your themes, so the dialog opens for it.
  const [customOpen, setCustomOpen] = useState(() => hasPendingThemeLink())
  return (
    <>
      <ThemeRow
        lists={sides.map((side) => ({
          side, value: valueOf(side), status: choices[side].status, cards: cardsOf(side),
          about: catalogue?.CATALOGUE.find((e) => e.id === choices[side].id && choices[side].status === 'theme' && !choices[side].custom && !choices[side].instance),
        }))}
        menuFor={menuFor}
        onChoose={(side, id) => {
          if (id === valueOf(side)) return
          if (id === SERVER_DEFAULT) { act(setDefaultThemeChoice(side)); setOfferFor(null); return }
          if (id.startsWith('user:')) { act(setCustomThemeChoice(side, id.slice(5))); setOfferFor(null); return }
          if (id.startsWith('instance:')) { act(setInstanceThemeChoice(side, id.slice(9))); setOfferFor(null); return }
          if (!known) return
          act(setThemeChoice(side, id, known, inst))
          const counterpart = familyOf(id, catalogue).counterpart
          setOfferFor(mode === 'system' && counterpart ? { side: other(side), id: counterpart } : null)
        }}
        offer={offered && known ? {
          side: offered.side, name: themeName(offered.id, catalogue),
          onAccept: () => { setOfferFor(null); act(setThemeChoice(offered.side, offered.id, known, inst)) },
          onDismiss: () => setOfferFor(null),
        } : undefined}
        creditsUrl={catalogue?.creditsUrl}
      />
      <SettingRow id="appearance-custom-themes" {...rowCopy('appearance', 'customThemes')}
        status={list.length > 0 ? <Badge hue="slate">{t('{n, plural, one {# custom theme} other {# custom themes}}', { n: list.length })}</Badge> : undefined}
        control={<Button variant="secondary" size="sm" onClick={() => setCustomOpen(true)} data-customize-themes>{t('Customize themes…')}</Button>} />
      {customOpen && (
        <Dialog title={t('Your themes')} onClose={() => setCustomOpen(false)} size="lg">
          <YourThemes themes={list} lowContrast={low} resolved={resolved} actions={cardActions} takenNames={taken} side={effectiveSide(mode)} prefs={prefs} onNew={() => { setCustomOpen(false); act(onNew()) }} onTemplate={() => act(onTemplate())} />
        </Dialog>
      )}
    </>
  )
}

const NO_THEMES: LiveTheme[] = []

/** The card that follows the server's default for a side (theme-instance-default D3). */
export const SERVER_DEFAULT = 'server-default'

/** The card a side's choice selects: Default while it follows the server's default. */
export function choiceValue(c: SideChoice, serverDefault: boolean): string {
  if (serverDefault && (c.stored === '' || c.fromDefault)) return SERVER_DEFAULT
  if (c.custom) return customChoice(c.id)
  if (c.instance) return instanceChoice(c.id)
  return c.id
}

/**
 * The cards of one side before the user's own themes: Default (Server default: name)
 * when the server has a default, OpenTodo's theme and the palettes, then the server's
 * themes, each saying it is from this server; the server's default is marked.
 */
export function serverCards(side: Side, inst: InstanceThemes, c: CatalogueModule | null): ThemeCardData[] {
  const def = /^(builtin|instance):(.+)$/.exec(inst.default[side])
  const isDefault = (source: string, id: string) => !!def && def[1] === source && def[2] === id
  const own = themeCards(side, c).map((card) => (isDefault('builtin', card.id) ? { ...card, origin: t('Server default') } : card))
  const served = inst.themes.filter((x) => x.kind === side).map((x): ThemeCardData => ({
    id: instanceChoice(x.id), name: x.doc.name, author: x.doc.author, swatches: docSwatches(x.doc),
    origin: isDefault('instance', x.id) ? t('From this server · Server default') : t('From this server'),
  }))
  if (!def) return [...own, ...served]
  const shown = def[1] === 'instance' ? served.find((x) => x.id === inst.default[side]) : own.find((x) => x.id === def[2])
  const name = shown?.name ?? def[2]
  const first: ThemeCardData = { id: SERVER_DEFAULT, name: t('Default (Server default: {name})', { name }), author: '', swatches: shown?.swatches ?? own[0].swatches, ...(shown?.scheme ? { scheme: shown.scheme } : {}) }
  return [first, ...own, ...served]
}

/** The Theme row: one list at a time, with a Light / Dark switch under System (settings-calm D3). */
export function ThemeRow({ lists, onChoose, offer, creditsUrl, menuFor }: ThemeChoiceProps) {
  const label = rowCopy('appearance', 'themes').label
  const [about, setAbout] = useState<CatalogueTheme | null>(null)
  const [activeSide, setActiveSide] = useState<Side>('light')
  const visible = lists.length > 1 ? lists.filter((l) => l.side === activeSide) : lists
  const shown = visible.length > 0 ? visible : lists.slice(0, 1)
  return (
    <div className="py-3.5" id="appearance-themes" tabIndex={-1} data-setting-row="appearance-themes">
      {lists.length > 1 && (
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="text-body font-medium text-default">{label}</p>
          <div role="tablist" aria-label={label} className="inline-flex rounded-control border border-input bg-surface p-0.5" data-theme-side-tabs>
            {lists.map((l) => (
              <button key={l.side} type="button" role="tab" aria-selected={activeSide === l.side}
                className={`rounded-control px-3 py-1 text-meta touch-target ${activeSide === l.side ? 'bg-accent text-on-accent' : 'text-default hover:bg-sunken dark:hover:bg-raised'}`}
                onClick={() => setActiveSide(l.side)}>
                {SIDE_LABEL[l.side]}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="flex flex-col gap-3">
        {shown.map((l) => (
          <div key={l.side}>
            <ThemeList data-theme-side={l.side} label={lists.length > 1 ? SIDE_LABEL[l.side] : label}
              themes={l.cards} value={l.value} onChange={(id) => onChoose(l.side, id)} note={STATUS_NOTE[l.status]?.()} menuFor={menuFor} />
            {l.about && (
              <Button variant="ghost" size="sm" className="mt-1" data-theme-about={l.about.id} onClick={() => setAbout(l.about!)}>
                {t('About this theme')}
              </Button>
            )}
          </div>
        ))}
      </div>
      {offer && (
        <div className="mt-2 flex items-center gap-2" data-theme-offer={offer.side} role="group" aria-label={offer.name}>
          <Button variant="secondary" size="sm" onClick={offer.onAccept}>
            {offer.side === 'dark' ? t('Also use {name} at night', { name: offer.name }) : t('Also use {name} by day', { name: offer.name })}
          </Button>
          <IconButton icon="x" size="sm" label={t('Dismiss')} onClick={offer.onDismiss} />
        </div>
      )}
      {about && (
        <Suspense fallback={null}>
          <ThemeAbout theme={about} creditsUrl={creditsUrl} onClose={() => setAbout(null)} />
        </Suspense>
      )}
    </div>
  )
}
