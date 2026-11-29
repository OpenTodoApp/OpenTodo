import { openHelp } from '../../lib/helpRequest'
import { t } from '../../lib/i18n'

/**
 * A small "Help" button that opens the guide section for `screen` in a side panel
 * (a sheet on phones) over the current screen, which stays as it is. The screen
 * ids are listed in the `screens` front matter of the pages in docs/; the docs
 * check fails when a link names one no page has.
 */
export function HelpLink({ screen, topic, className = '' }: { screen: string; topic?: string; className?: string }) {
  return (
    <button type="button" data-help-screen={screen}
      className={`ui-btn ui-btn--ghost ui-btn--sm touch-target shrink-0 px-1.5 py-0.5 text-meta font-normal text-muted hover:text-default ${className}`}
      aria-label={topic ? t('Help: {topic}', { topic }) : t('Help')} aria-haspopup="dialog"
      onClick={(e) => openHelp(screen, e.currentTarget)}>
      {t.rich('<span>?</span>Help', { span: (chunks) => <span aria-hidden="true" className="me-1 inline-flex h-4 w-4 items-center justify-center rounded-full border border-current text-hint leading-none">{chunks}</span> })}
    </button>
  )
}
