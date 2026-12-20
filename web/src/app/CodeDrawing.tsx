// The drawing of a formula or diagram block (OpenSpec change note-math-diagrams, D2,
// D4): what lib/drawCode returns, or one muted line when the source cannot be drawn.
// A chunk of its own, loaded by CodeBlock and the editor's code block view only when
// a block's language asks for a drawing. The markup comes from KaTeX (no trusted
// commands) or Mermaid (strict security level, sanitised), never from the note itself.
import { useEffect, useRef, useState } from 'react'
import { drawCode, type DrawKind, type Drawn } from '../lib/drawCode'
import { t } from '../lib/i18n'

export default function CodeDrawing({ kind, source, delayMs = 0, onDrawn }: {
  kind: DrawKind
  source: string
  /** Waits this long after the last change before drawing (the editor, while typing). */
  delayMs?: number
  /** Told whether the source could be drawn, so a renderer can show the source on failure. */
  onDrawn?: (ok: boolean) => void
}) {
  const [drawn, setDrawn] = useState<Drawn | null>(null)
  // The latest callback, so a new function on each render does not redraw.
  const told = useRef(onDrawn)
  useEffect(() => { told.current = onDrawn })
  useEffect(() => {
    let live = true
    const timer = setTimeout(() => {
      void drawCode(kind, source).then((d) => {
        if (!live) return
        setDrawn(d)
        told.current?.(d.ok)
      })
    }, delayMs)
    return () => { live = false; clearTimeout(timer) }
  }, [kind, source, delayMs])

  if (!source.trim()) return null
  if (drawn && !drawn.ok) {
    return <p className="md-drawing__failed text-meta text-muted" data-drawing-failed="">{kind === 'math' ? t('Could not draw this formula') : t('Could not draw this diagram')}</p>
  }
  if (!drawn) return <div className="md-drawing" data-drawing={kind} aria-busy="true" />
  return kind === 'math'
    ? <div className="md-drawing" data-drawing="math" dangerouslySetInnerHTML={{ __html: drawn.html }} />
    : <div className="md-drawing" data-drawing="diagram" role="img" aria-label={t('Diagram')} dangerouslySetInnerHTML={{ __html: drawn.html }} />
}
