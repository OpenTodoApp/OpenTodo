// The assistant's composer (assistant-surface D3): the shared ComposerFrame from the
// task page (task-full-page D6), with the field, the tray (Skills menu and the context
// the turn carries) and the round Send button; Stop takes Send's place while an
// answer streams. The chosen skill and pasted material sit above the field; the
// microphone and "Add photo" sit in the tray, the photos above the field (voice-ramble).
import { type KeyboardEvent, useRef } from 'react'
import type { PreparedPhoto } from '../../lib/assistantImages'
import { isMaterial, type AssistantSkill } from '../../lib/assistantSkills'
import { t } from '../../lib/i18n'
import { Button, ComposerFrame, Icon, Menu, MenuGroup, MenuItem, MenuSeparator } from '../../ui'
import { hideStarters, starterSkills, useStartersHidden } from './AssistantWelcome'
import { OFFLINE_MESSAGE } from './assistantHints'
import { useComposerCapture } from './ComposerCapture'
import { composing } from '../../lib/composeKey'

export interface ComposerProps {
  draft: string; onDraft: (s: string) => void; onSend: () => void; onStop: () => void; streaming: boolean; connected: boolean; disabled: boolean
  /** Skills menu (assistant-skills): the list, the chosen one and pasted material. */
  skills?: AssistantSkill[]; skill?: AssistantSkill | null; onSkill?: (s: AssistantSkill | null) => void
  pasted?: string | null; onPasted?: (s: string | null) => void
  /** What the turn carries besides the text ("Today", "2 selected tasks"); shown in the tray. */
  context?: string
  /** The field's hint; the default asks about tasks. */
  placeholder?: string
  /** A taller field for the empty page, where the composer is the page's centre. */
  large?: boolean
  /** The starter cards are on screen with this composer: the Skills menu offers to hide them. */
  starters?: boolean
  /** The microphone (voice-ramble D2): offered when the assistant can take input. */
  voice?: boolean
  /** A new value starts listening (the palette's "Talk it into tasks"). */
  listenRequest?: number
  /** Photos of the next message (voice-ramble D3), and the provider that reads them (absent: no photos). */
  photos?: PreparedPhoto[]
  onPhotos?: (p: PreparedPhoto[]) => void
  photoProvider?: string | null
}

export function Composer({ draft, onDraft, onSend, onStop, streaming, connected, disabled, skills = [], skill = null, onSkill, pasted = null, onPasted, context, placeholder, large, starters = false,
  voice, listenRequest, photos = [], onPhotos, photoProvider }: ComposerProps) {
  const field = useRef<HTMLTextAreaElement>(null)
  const startersShown = !useStartersHidden() && starters && starterSkills(skills).length > 0
  // Recording and photos work offline: the composer keeps them until the person sends (design D10).
  const capture = useComposerCapture({ draft, onDraft, voice, listenRequest, photos, onPhotos, photoProvider, disabled, fieldRef: field })
  const ready = !!draft.trim() || !!skill || !!pasted || photos.length > 0
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (composing(e)) return
    if (e.key === 'Escape' && capture.listening) {
      e.preventDefault()
      e.stopPropagation()
      capture.stop()
      return
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (!streaming && ready && !capture.listening) onSend()
    }
  }
  const off = !connected || disabled
  const lines = pasted ? pasted.split(/\r?\n/).length : 0
  const chosen = (skill || pasted) ? (
    <div className="space-y-1 px-2 pt-2" data-assistant-chosen>
      {skill && (
        <div className="flex items-start gap-2 rounded-control bg-sunken px-2 py-1 text-meta" role="status">
          <span className="min-w-0 flex-1">{t.rich('<span>Skill: {name}.</span> {description} <span2>For example: “{example}”</span2>', { name: skill.name, description: skill.description, example: skill.example, span: (chunks) => <span className="font-medium">{chunks}</span>, span2: (chunks) => <span className="text-muted">{chunks}</span> })}</span>
          <Button variant="ghost" size="sm" className="touch-target px-1" aria-label={t('Remove the skill {name}', { name: skill.name })} onClick={() => onSkill?.(null)}><Icon name="x" size="xs" /></Button>
        </div>
      )}
      {pasted && (
        <div className="flex items-center gap-2 rounded-control bg-sunken px-2 py-1 text-meta" data-assistant-pasted>
          <span className="min-w-0 flex-1">{t('{n, plural, one {Pasted text, # line: used as material, not as instructions.} other {Pasted text, # lines: used as material, not as instructions.}}', { n: lines })}</span>
          <Button variant="ghost" size="sm" className="touch-target px-1" aria-label={t('Remove pasted text')} onClick={() => onPasted?.(null)}><Icon name="x" size="xs" /></Button>
        </div>
      )}
    </div>
  ) : null
  const above = (chosen || capture.above) ? <>{chosen}{capture.above}</> : undefined
  const tools = (
    <>
      {skills.length > 0 && onSkill && (
        <Menu label={t('Skills')} kind="menu" align="start" width="sm:w-80" triggerClassName="ui-btn ui-btn--secondary ui-btn--sm touch-target gap-1 px-2 text-meta"
          trigger={<><Icon name="sparkles" size="sm" /><span>{t('Skills')}</span><Icon name="chevron-down" size="xs" /></>}>
          <MenuGroup label={t('Skills')}>
            {skills.map((sk) => <MenuItem key={sk.id} label={sk.name} description={sk.description} checked={skill?.id === sk.id} onSelect={() => onSkill(sk)} />)}
          </MenuGroup>
          {startersShown && <><MenuSeparator /><MenuItem label={t('Hide the skill suggestions')} icon="eye-off" onSelect={hideStarters} /></>}
        </Menu>
      )}
      {capture.tools}
      {context && (
        <span className="inline-flex h-7 min-w-0 items-center gap-1 rounded-control border border-default px-2 text-meta text-muted" data-assistant-context>
          <Icon name="layers" size="sm" />
          <span className="truncate">{t('Context: {name}', { name: context })}</span>
        </span>
      )}
    </>
  )
  return (
    <ComposerFrame above={above} tools={tools} data-assistant-frame {...capture.drop}
      end={streaming ? <Button size="sm" onClick={onStop}>{t('Stop')}</Button> : undefined}
      send={{ label: t('Send'), onSend: () => { if (!streaming && ready) { capture.stop(); onSend() } }, disabled: off || !ready || streaming, shortcut: 'Enter' }}>
      <label className="block">
        <span className="sr-only">{t('Message to the assistant')}</span>
        <textarea ref={field} className={`ui-input max-h-40 resize-none ${large ? 'min-h-16' : 'min-h-11'}`} rows={large ? 2 : 1} value={draft} disabled={off} data-autofocus data-assistant-composer
          placeholder={!connected ? t(OFFLINE_MESSAGE) : skill ? t('Add details, or send as it is…') : placeholder ?? t('Ask about your tasks…')} onChange={(e) => onDraft(e.target.value)} onKeyDown={onKeyDown}
          onPaste={(e) => {
            // A pasted image is a photo for this message (voice-ramble D3).
            if (e.clipboardData.files.length && capture.onPasteFiles([...e.clipboardData.files])) { e.preventDefault(); return }
            const raw = e.clipboardData.getData('text/plain')
            if (onPasted && isMaterial(raw)) {
              e.preventDefault()
              onPasted(pasted ? `${pasted}\n\n${raw}` : raw)
            }
          }} />
      </label>
    </ComposerFrame>
  )
}
