// The picture over the ways of Settings → Capture (OpenSpec change fastest-capture, D1):
// where each way is found on the device, drawn with the app's own surfaces. It is
// decoration: the row's name says it all, so the whole picture is hidden from assistive
// technology.
import type { ReactNode } from 'react'
import { Icon } from '../ui'
import type { CaptureWay } from '../lib/captureWays'
import { t } from '../lib/i18n'

function Bar({ w, className = 'bg-selected' }: { w: string; className?: string }) {
  return <span className={`block h-2 rounded-full ${className}`} style={{ width: w }} />
}

function Phone({ children }: { children: ReactNode }) {
  return <div className="mx-auto h-48 w-full max-w-72 overflow-hidden rounded-t-[28px] border border-b-0 border-default bg-canvas px-4 pt-4">{children}</div>
}

const slots = (n: number) => Array.from({ length: n }, (_, i) => i)

function QuickSettings() {
  return (
    <Phone>
      <div className="grid grid-cols-2 gap-2.5">
        {slots(6).map((i) => i === 3
          ? <span key={i} className="flex h-11 min-w-0 items-center gap-2 rounded-full bg-accent px-3.5 text-meta font-medium text-on-accent"><Icon name="plus" size="sm" /><span className="truncate">{t('Add task')}</span></span>
          : <span key={i} className="flex h-11 items-center rounded-full bg-selected px-3.5"><Bar w="60%" className="bg-hover" /></span>)}
      </div>
    </Phone>
  )
}

function ControlCenter() {
  return (
    <Phone>
      <div className="grid grid-cols-4 gap-2.5">
        {slots(8).map((i) => (
          <span key={i} className={`flex aspect-square items-center justify-center rounded-full ${i === 5 ? 'bg-accent text-on-accent' : 'bg-selected'}`}>{i === 5 && <Icon name="plus" />}</span>
        ))}
      </div>
    </Phone>
  )
}

function Shade() {
  return (
    <Phone>
      <div className="rounded-card border border-soft bg-surface p-3">
        <p className="flex items-center gap-2 text-meta font-medium text-strong"><Icon name="circle-check-big" size="sm" className="text-accent" /><Bar w="35%" /></p>
        <div className="mt-2.5 flex h-9 items-center justify-between gap-2 rounded-full bg-selected px-3.5 text-meta text-default"><span className="truncate">{t('Call the dentist Friday')}</span><Icon name="arrow-up" size="sm" className="text-accent" /></div>
      </div>
      <div className="mt-2.5 space-y-2 rounded-card border border-soft bg-surface p-3"><Bar w="45%" /><Bar w="80%" /></div>
    </Phone>
  )
}

function HomeScreen() {
  return (
    <Phone>
      <div className="flex h-14 items-center gap-3 rounded-full border border-soft bg-surface px-4 text-meta text-default">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent"><Icon name="plus" size="sm" /></span><span className="truncate">{t('Add task')}</span>
      </div>
      <div className="mt-4 grid grid-cols-4 gap-4">{slots(8).map((i) => <span key={i} className="aspect-square rounded-card bg-selected" />)}</div>
    </Phone>
  )
}

function LockScreen({ siri }: { siri?: boolean }) {
  return (
    <Phone>
      <p className="mt-2 text-center text-[44px] font-semibold leading-none text-strong">9:41</p>
      {siri
        ? (
          <div className="mt-5 flex flex-col gap-2 text-meta">
            <span className="max-w-full self-end truncate rounded-card bg-accent px-3 py-1.5 text-on-accent">{t('Call the dentist Friday')}</span>
            <span className="flex items-center self-start rounded-card border border-soft bg-surface px-3 py-1.5 text-accent"><Icon name="check" size="sm" /></span>
          </div>
        )
        : (
          <div className="mt-5 flex justify-center gap-3">
            <span className="flex size-14 items-center justify-center rounded-full bg-accent text-on-accent"><Icon name="plus" /></span>
            <span className="size-14 rounded-full bg-selected" /><span className="size-14 rounded-full bg-selected" />
          </div>
        )}
    </Phone>
  )
}

function Desktop({ anyApp }: { anyApp?: boolean }) {
  return (
    <div className="relative mx-auto h-48 w-full max-w-md overflow-hidden rounded-t-card border border-b-0 border-default bg-canvas">
      <div className="flex h-8 items-center gap-1.5 border-b border-soft px-3">
        {slots(3).map((i) => <span key={i} className="size-2 rounded-full bg-selected" />)}
        {!anyApp && <><span className="ms-3 h-4 flex-1 rounded-full bg-selected" /><Icon name="circle-check-big" size="sm" className="text-accent" /></>}
      </div>
      <div className="space-y-3 p-5"><Bar w="55%" /><Bar w="85%" /><Bar w="75%" /><Bar w="40%" /></div>
      <div className={`absolute flex items-center gap-2.5 rounded-card border border-default bg-surface px-3.5 text-meta text-strong shadow-3 ${anyApp ? 'inset-x-10 top-16 h-12' : 'end-3 top-10 h-11 w-60'}`}>
        <Icon name="plus" size="sm" className="text-accent" /><span className="truncate">{t('Call the dentist Friday')}</span>
      </div>
    </div>
  )
}

const PICTURES: Record<CaptureWay, () => ReactNode> = {
  notification: () => <Shade />,
  tile: () => <QuickSettings />,
  widget: () => <HomeScreen />,
  siri: () => <LockScreen siri />,
  control: () => <ControlCenter />,
  lock: () => <LockScreen />,
  extension: () => <Desktop />,
  buddy: () => <Desktop anyApp />,
}

export function CapturePicture({ way }: { way: CaptureWay }) {
  return <div aria-hidden="true" data-picture={way} className="bg-accent-soft px-6 pt-6">{PICTURES[way]()}</div>
}
