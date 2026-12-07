import { createContext, useContext } from 'react'

/**
 * Where overlays (Dialog, Popover, Tooltip) portal to. Null, the default, is the document body.
 * The workbench's side-by-side frames provide their own element, so an overlay opened from a
 * frame takes that frame's theme (design-workbench-hardening, D2). The app never provides one.
 */
export const OverlayRootContext = createContext<HTMLElement | null>(null)

/** The element overlays portal into: the provided root, else the document body; null on the server. */
export function useOverlayRoot(): HTMLElement | null {
  const root = useContext(OverlayRootContext)
  return root ?? (typeof document === 'undefined' ? null : document.body)
}
