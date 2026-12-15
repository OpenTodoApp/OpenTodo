// "Learn more" (OpenSpec change settings-refresh, settings-navigation "Learn more
// links", design D2): the one element every "Learn more" in the app comes from. It
// opens a guide section in the Help panel beside the page, so it is a button, but it
// reads and points like a link: it is the link button (design-system-consolidation D7). `make
// ui-lint` refuses a "Learn more" text rendered by anything else.
import { openHelp } from '../lib/helpRequest'
import { Button } from './Button'
import { t } from '../lib/i18n'

export interface LearnMoreProps {
  /** The Help screen id it opens. */
  screen: string
  /** What it is about, for the accessible name ("Learn more: Passkeys"); the text alone when absent. */
  topic?: string
  className?: string
  /** Inside a row's line among several (settings-features-section D2): the line's own colour, underlined, so the names lead. */
  quiet?: boolean
  /** Extra data attributes kept for tests and scripts. */
  dataAttrs?: Record<string, string | boolean>
}

export function LearnMore({ screen, topic, className = '', quiet, dataAttrs }: LearnMoreProps) {
  return (
    <Button variant="link" data-help-screen={screen} data-learn-more aria-haspopup="dialog"
      aria-label={topic ? t('Learn more: {topic}', { topic }) : undefined}
      className={`ot-learn-more${quiet ? ' text-muted hover:text-default' : ''}${className ? ` ${className}` : ''}`}
      onClick={(e) => openHelp(screen, e.currentTarget)} {...dataAttrs}>
      {t('Learn more')}
    </Button>
  )
}
