// Settings → AI → AI apps → Instructions for AI apps (OpenSpec change
// mcp-custom-instructions): the person's conventions, sent to every AI app when it
// connects. Server-side account state like the switches beside it: online only.
import { Field, Notice, SettingsSection, Textarea, useDraft } from '../ui'
import { publishAiAccess } from '../lib/aiAccess'
import { api } from '../lib/api'
import { describeAssistantsError } from '../lib/assistants'
import { t } from '../lib/i18n'
import { cardCopy, noticeCopy } from '../lib/settingsCopy'
import { useAction } from '../lib/useAction'
import { SettingsSaveBar } from './SettingsSaveBar'

/** The server's bound (agenttools.MaxInstructions), in characters. */
export const MAX_INSTRUCTIONS = 1000

export function AiInstructions({ saved, connected, encrypted }: { saved: string; connected: boolean; encrypted: boolean }) {
  const form = useDraft({ text: saved })
  const { busy, error, run } = useAction({ describe: describeAssistantsError })
  const over = [...form.draft.text.trim()].length - MAX_INSTRUCTIONS
  const save = () => {
    void run(async () => {
      const access = await api.setAgentInstructions(form.draft.text)
      // The server trims the text: show what it kept.
      form.set({ text: access.instructions ?? '' })
      publishAiAccess({ access })
    })
  }
  return (
    <SettingsSection {...cardCopy('ai-instructions')} testId="ai-instructions">
      <div className="space-y-3 py-4">
        <Field label={t('Instructions for AI apps')} hideLabel
          error={over > 0 ? t('{n, plural, one {# character too long} other {# characters too long}}', { n: over }) : undefined}>
          <Textarea rows={5} value={form.draft.text} disabled={!connected} onChange={(e) => form.set({ text: e.target.value })}
            placeholder={t('For example: start task titles with a verb, and use only labels that already exist.')} data-ai-instructions />
        </Field>
        {encrypted && <Notice>{noticeCopy('ai-instructions', 'encrypted')}</Notice>}
        <SettingsSaveBar dirty={form.dirty} invalid={over > 0} busy={busy} error={error}
          disabledReason={connected ? undefined : noticeCopy('assistants', 'offline')} onDiscard={form.reset} onSave={save} />
      </div>
    </SettingsSection>
  )
}
