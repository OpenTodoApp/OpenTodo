// Settings → Capture → Fastest on this device (OpenSpec change fastest-capture): the ways
// to add a task from outside the app that work here, as rows under a picture of the one
// pointed at (D1). Android's quick-add notification keeps its switch, which the shell owns
// (android-quick-add-notification D1); the tile and the widget are added by the system when
// the app can ask (D3); what the system lets no app do shows its steps (D4).
import { useEffect, useId, useState, type ReactNode } from 'react'
import { Button, Icon, Kbd, LinkButton, Notice, SettingsSection, Switch, type IconName } from '../ui'
import { BUDDY_URL, buddyKeys, captureWays, extensionStore, type CaptureWay } from '../lib/captureWays'
import { t } from '../lib/i18n'
import { cardCopy, noticeCopy, rowCopy } from '../lib/settingsCopy'
import { addToPhone, has, type ShellPlace, type ShellQuickAddState } from '../lib/shell'
import { quickAddNotificationState, setQuickAddNotification } from '../lib/shellQuickAdd'
import { useAction } from '../lib/useAction'
import { CapturePicture } from './FastestCapturePicture'

const ICONS: Record<CaptureWay, IconName> = {
  notification: 'bell', tile: 'zap', widget: 'layout-grid', siri: 'mic', control: 'sliders-horizontal', lock: 'lock', extension: 'globe', buddy: 'keyboard',
}

function steps(way: CaptureWay): string[] {
  switch (way) {
    case 'tile': return [t('Swipe down twice from the top of the screen.'), t('Tap the pencil.'), t('Drag Add task up to the other tiles.')]
    case 'widget': return [t('Touch and hold an empty spot on the home screen.'), t('Tap Widgets, then OpenTodo.'), t('Drag Quick add to the home screen.')]
    case 'control': return [t('Swipe down from the top right corner.'), t('Touch and hold an empty spot, then tap Add a Control.'), t('Search for OpenTodo and tap Add task.')]
    case 'lock': return [t('Touch and hold the Lock Screen, then tap Customize.'), t('Tap the space below the clock.'), t('Tap OpenTodo, then Add task.')]
    default: return []
  }
}

function hint(way: CaptureWay): ReactNode {
  switch (way) {
    case 'siri': return t('“Add a task in OpenTodo”')
    case 'control': return t('iOS 18 or later')
    case 'extension': return <Kbd k="Alt+Shift+O" />
    case 'buddy': return <Kbd k={buddyKeys()} />
    default: return null
  }
}

export function FastestCaptureSection() {
  const ways = captureWays()
  const [shown, setShown] = useState<CaptureWay | undefined>(ways[0])
  if (!ways.length) return null
  // Encryption turned on in another tab can take a way away.
  const current = shown && ways.includes(shown) ? shown : ways[0]
  return (
    <SettingsSection {...cardCopy('fastest-capture')} testId="fastest-capture">
      <div className="-mx-4 overflow-hidden rounded-card">
        <CapturePicture way={current} />
        <ul className="divide-y divide-soft border-t border-soft">
          {ways.map((way) => <Way key={way} way={way} shown={way === current} onShow={() => setShown(way)} />)}
        </ul>
      </div>
    </SettingsSection>
  )
}

/** One way: its name shows its picture, its control sets it up and shows the picture too. */
function Way({ way, shown, onShow }: { way: CaptureWay; shown: boolean; onShow: () => void }) {
  const { label } = rowCopy('fastest-capture', way)
  const line = hint(way)
  const row = (control: ReactNode, below?: ReactNode) => (
    <li data-way={way} className={shown ? 'bg-hover' : undefined}>
      <div className="flex min-h-14 items-center gap-3 pe-4">
        <button type="button" aria-pressed={shown} onClick={onShow} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 ps-4 text-start focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus">
          <Icon name={ICONS[way]} className={shown ? 'text-accent' : 'text-muted'} />
          <span className="min-w-0 py-2">
            <span className="block text-body font-medium text-strong">{label}</span>
            {line && <span className="block text-meta text-muted">{line}</span>}
          </span>
        </button>
        {control}
      </div>
      {below}
    </li>
  )
  switch (way) {
    case 'notification': return <NotificationWay label={label} onShow={onShow} row={row} />
    case 'tile': case 'widget':
      return has(way === 'tile' ? 'add-tile' : 'add-widget')
        ? <AddWay place={way} label={label} onShow={onShow} row={row} />
        : <StepsWay way={way} label={label} onShow={onShow} row={row} />
    case 'control': case 'lock': return <StepsWay way={way} label={label} onShow={onShow} row={row} />
    case 'extension': return row(<LinkButton size="sm" external href={extensionStore() ?? undefined} onClick={onShow}>{t('Get the extension')}</LinkButton>)
    case 'buddy': return row(<LinkButton size="sm" external href={BUDDY_URL} onClick={onShow}>{t('Get {name}', { name: 'Buddy' })}</LinkButton>)
    default: return row(null)
  }
}

interface WayProps { label: string; onShow: () => void; row: (control: ReactNode, below?: ReactNode) => ReactNode }

/** The shell keeps the switch; a refused permission leaves it off with one notice. */
function NotificationWay({ label, onShow, row }: WayProps) {
  const [state, setState] = useState<ShellQuickAddState | null>(null)
  const { busy, run } = useAction()
  useEffect(() => {
    // A bridge that does not answer leaves the switch off and usable.
    void quickAddNotificationState().then(setState, () => setState('off'))
  }, [])
  const toggle = (on: boolean) => {
    onShow()
    void run(async () => {
      const next = await setQuickAddNotification(on).catch(() => quickAddNotificationState().catch(() => 'off' as const))
      setState(next ?? 'off')
    })
  }
  return row(
    <Switch checked={state === 'on'} disabled={busy || state == null} onChange={toggle} label={label} hideLabel />,
    state === 'denied' && <div className="px-4 pb-3"><Notice tone="warning">{noticeCopy('fastest-capture', 'denied')}</Notice></div>,
  )
}

/** The system asks; a refusal leaves the button. Nothing remembers an earlier Add: Android cannot be asked. */
function AddWay({ place, label, onShow, row }: WayProps & { place: ShellPlace }) {
  const [added, setAdded] = useState(false)
  const add = async () => {
    onShow()
    setAdded(await addToPhone(place).catch(() => false))
  }
  return row(
    <span role="status">
      {added
        ? <span className="flex min-h-8 items-center gap-1.5 text-meta font-medium text-accent"><Icon name="check" size="sm" />{t('Added')}</span>
        : <Button size="sm" onClick={add} aria-label={t('Add: {name}', { name: label })}>{t('Add')}</Button>}
    </span>,
  )
}

function StepsWay({ way, label, onShow, row }: WayProps & { way: CaptureWay }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return row(
    <Button size="sm" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={t('Show me: {name}', { name: label })} onClick={() => { onShow(); setOpen(!open) }}>{t('Show me')}</Button>,
    open && <ol id={id} className="list-decimal space-y-1 pb-4 pe-4 ps-16 text-meta text-default">{steps(way).map((s) => <li key={s}>{s}</li>)}</ol>,
  )
}
