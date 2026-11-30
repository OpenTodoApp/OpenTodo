import { Dialog, Skeleton } from '../../ui'
import { EnglishGuideNote } from './EnglishGuideNote'
import { useEffect, useState } from 'react'
import { loadHelp, type HelpBundle } from '../../lib/help'
import { navigate } from '../router'
import { HelpContent } from './HelpContent'
import { t } from '../../lib/i18n'

/**
 * Contextual help (OpenSpec change `user-documentation`, design D5): the guide
 * section for a screen in a panel at the right edge, a full-screen sheet on phones.
 * It opens over whatever is on screen (a dialog, a half-filled form) and leaves it
 * mounted, so closing the panel returns to it exactly as it was.
 */
export function HelpPanel({ screen, trigger, onClose }: { screen: string; trigger: HTMLElement | null; onClose: () => void }) {
  const [bundle, setBundle] = useState<HelpBundle | null>(null)
  const [failed, setFailed] = useState(false)
  const [at, setAt] = useState<{ slug: string; anchor?: string } | null>(null)
  useEffect(() => {
    loadHelp().then(({ bundle: b }) => {
      setBundle(b)
      const target = b.screens[screen]
      setAt(target ? { slug: target.page, anchor: target.anchor || undefined } : { slug: b.pages[0]?.slug ?? '' })
    }, () => setFailed(true))
  }, [screen])
  const page = bundle && at ? bundle.pages.find((p) => p.slug === at.slug) : undefined

  return (
    <Dialog placement="side" size="lg" title={page ? page.title : t('Help')} label={page ? t('Help: {title}', { title: page.title }) : t('Help')} onClose={onClose} trigger={trigger}
      className="pb-[max(1.5rem,var(--safe-bottom))]" data-help-panel actions={page && (
        <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm touch-target mx-1 px-2 text-meta" onClick={() => { onClose(); navigate({ view: 'help', page: page.slug }) }}>
          {t('Open in Help')}
        </button>
      )}>
      {failed && <p className="text-body text-muted">{t('Help could not be loaded. Reload the app and try again.')}</p>}
      {!failed && !page && <Skeleton shape="line" count={6} label={t('Loading the guide')} />}
      {page && <EnglishGuideNote />}
      {page && <div lang="en"><HelpContent page={page} anchor={at?.anchor} onOpen={(slug, anchor) => setAt({ slug, anchor })} /></div>}
    </Dialog>
  )
}
