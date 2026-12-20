// The centred dialog a task opens in with "Open tasks: In a dialog" (OpenSpec change
// task-dialog): the page stays behind a scrim, the docked task's detail fills a large
// card, and Escape, a click on the scrim or the detail's Close closes it. Loaded the
// first time a task opens in it; the overlay module keeps focus inside and the page inert.
import { type ReactNode, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { t } from '../../lib/i18n'
import { clearExits, isolate, playExit, trapTab, useOverlay, useOverlayRoot } from '../../ui'

export default function TaskDialog({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const root = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  useOverlay({ panel, onClose, blocking: true })
  // The exit (web-app "Overlay motion") plays on a copy once this unmounts, as a Dialog's does.
  useLayoutEffect(() => {
    clearExits()
    const el = root.current
    return () => playExit(el, { closing: '.dialog-card', className: 'overlay-scrim-exit' })
  }, [])
  const tree = (
    <div ref={root} className="fixed inset-0 z-overlay flex items-center justify-center bg-scrim p-8" data-overlay-root {...isolate}
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
      onKeyDown={(e) => { if (panel.current) trapTab(e, panel.current); e.stopPropagation() }}>
      <div ref={panel} role="dialog" aria-modal="true" aria-label={t('Task details')} tabIndex={-1} data-overlay="dialog" data-task-dialog
        className="dialog-card flex h-full max-h-[56rem] w-full max-w-4xl flex-col overflow-hidden surface-overlay outline-none">
        {children}
      </div>
    </div>
  )
  const overlayRoot = useOverlayRoot()
  return overlayRoot ? createPortal(tree, overlayRoot) : tree
}
