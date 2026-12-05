// The field Paste theme opens when the browser does not let the app read the
// clipboard (OpenSpec change theme-library, design D6): the user's own paste into it
// goes on at once; typed or edited text goes on with Continue. Read on the device.
import { useState } from 'react'
import { t } from '../../lib/i18n'
import { Button, Dialog, DialogFooter, Textarea } from '../../ui'

export function PasteThemeDialog({ onPaste, onCancel }: { onPaste: (text: string) => void; onCancel: () => void }) {
  const [text, setText] = useState('')
  return (
    <Dialog title={t('Paste theme')} onClose={onCancel} size="sm" testId="paste-theme">
      <div className="flex flex-col gap-3">
        <Textarea
          autoFocus
          rows={4}
          value={text}
          aria-label={t('A theme link or a theme file\'s text')}
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData('text/plain')
            if (!pasted.trim()) return
            e.preventDefault()
            onPaste(pasted)
          }}
          data-paste-theme-field
        />
        <DialogFooter>
          <Button variant="secondary" onClick={onCancel}>{t('Cancel')}</Button>
          <Button variant="primary" disabled={!text.trim()} onClick={() => onPaste(text)} data-paste-theme-continue>{t('Continue')}</Button>
        </DialogFooter>
      </div>
    </Dialog>
  )
}
