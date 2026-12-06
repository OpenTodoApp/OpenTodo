// Sharing a request form (OpenSpec change desk-forms, design D4): the owner and admins
// create its public link, shown once with the embed snippet and a QR code drawn on
// the device; later the dialog shows that a link is live, with "Copy a new link" and
// Revoke. The sites allowed to embed the form are the form's `origins`, an op.
import { Suspense, useEffect, useState } from 'react'
import { createFormLink, embedSnippet, formLink, originOf, revokeFormLink, updateForm, type FormLink } from '../../lib/desk'
import { formatInstant } from '../../lib/dates'
import { messageOf } from '../../lib/errorText'
import { t } from '../../lib/i18n'
import { lazy } from '../../lib/lazy'
import type { Form } from '../../lib/types'
import { Button, Dialog, DialogFooter, ErrorText, Field, Input, Notice, Skeleton, Textarea, useCopy } from '../../ui'

// The QR encoder loads with the first link shown (design D4: about 11 KB gzip, never on the first load).
const QrCode = lazy(() => import('../QrCode').then((m) => ({ default: m.QrCode })))

export default function FormShareDialog({ form, onClose }: { form: Form; onClose: () => void }) {
  // undefined while asked; null without a live link.
  const [live, setLive] = useState<FormLink | null | undefined>(undefined)
  const [link, setLink] = useState<string | null>(null)
  const [error, setError] = useState('')
  const { copy, copied } = useCopy()
  useEffect(() => {
    formLink(form.id).then(setLive, (err: unknown) => { setLive(null); setError(messageOf(err)) })
  }, [form.id])

  const create = async () => {
    setError('')
    try {
      const made = await createFormLink(form.id)
      setLink(made.link)
      setLive(made)
    } catch (err) {
      setError(messageOf(err))
    }
  }
  const revoke = async () => {
    setError('')
    try {
      await revokeFormLink(form.id)
      setLink(null)
      setLive(null)
    } catch (err) {
      setError(messageOf(err))
    }
  }

  return (
    <Dialog title={t('Share “{name}”', { name: form.name || t('Untitled form') })} onClose={onClose} size="md" testId="form-share-dialog">
      <div className="space-y-4">
        {live === undefined ? <Skeleton shape="row" count={2} /> : link ? <Created link={link} name={form.name} copy={copy} copied={copied} /> : live ? (
          <p className="text-meta text-muted" data-form-link-live>
            {t('Link created {time}', { time: formatInstant(live.createdAt, 'datetime') })}
            {live.lastUsedAt ? ` · ${t('last used {time}', { time: formatInstant(live.lastUsedAt, 'datetime') })}` : ''}
          </p>
        ) : <Notice>{t('Anyone with the link can send a request, without an account.')}</Notice>}
        <Origins form={form} />
        {error && <ErrorText>{error}</ErrorText>}
        <DialogFooter>
          {live && <Button variant="danger" onClick={revoke} data-form-revoke>{t('Revoke')}</Button>}
          {!link && <Button variant="primary" icon="link" onClick={create} disabled={live === undefined} data-form-link-create>{live ? t('Copy a new link') : t('Create link')}</Button>}
          {link && <Button variant="primary" onClick={onClose}>{t('Done')}</Button>}
        </DialogFooter>
      </div>
    </Dialog>
  )
}

/** The link just created: shown once, with the embed snippet and the QR code. */
function Created({ link, name, copy, copied }: { link: string; name: string; copy: (text: string) => Promise<boolean>; copied: boolean }) {
  const snippet = embedSnippet(link, name)
  return (
    <div className="space-y-4" data-form-link>
      <Field label={t('Link')} description={t('Copy it now: it will not be shown again.')}>
        <div className="flex gap-2">
          <Input readOnly value={link} onFocus={(e) => e.currentTarget.select()} data-form-link-value />
          <Button icon="copy" onClick={() => void copy(link)}>{t('Copy')}</Button>
        </div>
      </Field>
      <Field label={t('Embed')}>
        <div className="space-y-2">
          <Textarea readOnly rows={3} value={snippet} onFocus={(e) => e.currentTarget.select()} className="font-mono text-meta" data-form-embed />
          <Button size="sm" icon="code" onClick={() => void copy(snippet)}>{t('Copy code')}</Button>
        </div>
      </Field>
      <div className="flex justify-center" data-form-qr>
        <Suspense fallback={<div className="h-48 w-48 rounded-control bg-sunken" />}><QrCode text={link} label={t('QR code of the form’s link')} /></Suspense>
      </div>
      {copied && <p role="status" className="text-meta text-muted">{t('Copied')}</p>}
    </div>
  )
}

/** The sites that may embed the form, one per line; written when the field is left. */
function Origins({ form }: { form: Form }) {
  const stored = (form.origins ?? []).join('\n')
  const [text, setText] = useState(stored)
  const [error, setError] = useState('')
  useEffect(() => setText(stored), [stored])
  const save = async () => {
    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean)
    const origins = lines.map(originOf)
    const bad = lines.find((_, i) => origins[i] === null)
    if (bad) { setError(t('“{text}” is not a website address such as https://example.com', { text: bad })); return }
    setError('')
    const next = [...new Set(origins as string[])]
    if (next.join('\n') !== stored) await updateForm(form.id, { origins: next })
  }
  return (
    <Field label={t('Sites that may embed it')} error={error || undefined}>
      <Textarea rows={2} value={text} placeholder="https://example.com" onChange={(e) => setText(e.target.value)} onBlur={() => void save()} spellCheck={false} data-form-origins />
    </Field>
  )
}
