// Actions on the messages of a conversation (OpenSpec change assistant-generative-ui
// D8): Copy on every finished answer, Regenerate on the latest answer and Edit on the
// latest question. Regenerate and Edit follow sending's rules, so they wait while an
// answer streams and offline.
import { t } from '../../lib/i18n'
import { IconButton, useCopy } from '../../ui'

export interface AnswerActionsProps {
  /** The answer as Markdown, blocks written as plain text. */
  text: () => string | Promise<string>
  onRegenerate?: () => void
  enabled: boolean
}

export function AnswerActions({ text, onRegenerate, enabled }: AnswerActionsProps) {
  const { copy, copied, failed } = useCopy({ resetMs: 2000 })
  const said = copied ? t('Copied') : failed ? t('Could not copy') : ''
  return (
    <div className="-ms-1.5 flex items-center gap-0.5" data-assistant-actions>
      <IconButton icon={copied ? 'check' : 'copy'} size="sm" className="touch-target text-muted" onClick={() => void copy(text)}
        label={said || t('Copy answer')} data-assistant-copy />
      {onRegenerate && (
        <IconButton icon="rotate-ccw" size="sm" className="touch-target text-muted" label={t('Regenerate')} disabled={!enabled} onClick={onRegenerate} data-assistant-regenerate />
      )}
      <span className="sr-only" aria-live="polite">{said}</span>
    </div>
  )
}

/** Edit on the latest question: its text goes back to the composer. */
export function QuestionActions({ onEdit, enabled }: { onEdit: () => void; enabled: boolean }) {
  return (
    <div className="flex justify-end" data-assistant-question-actions>
      <IconButton icon="pencil" size="sm" className="touch-target text-muted" label={t('Edit question')} disabled={!enabled} onClick={onEdit} data-assistant-edit />
    </div>
  )
}
