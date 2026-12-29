import { IconButton, useCopy } from '../ui'
import { t } from '../lib/i18n'

/** A value to type or paste elsewhere, with a button that copies it. */
export function CopyValue({ value, label }: { value: string; label: string }) {
  const { copy, copied } = useCopy()
  return (
    <span className="flex min-w-0 items-center gap-2">
      <code className="min-w-0 break-all rounded-chip bg-sunken px-1.5 py-0.5 font-mono text-meta text-default">{value}</code>
      <IconButton icon={copied ? 'check' : 'copy'} label={t('Copy {label}', { label })} size="sm"
        onClick={() => void copy(value)} />
    </span>
  )
}
