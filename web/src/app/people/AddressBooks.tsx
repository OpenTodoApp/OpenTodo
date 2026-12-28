// Contacts from an address book (OpenSpec change people-address-book, design D5): a
// calendar account already connected, or an address with an app password. The server
// reads it once and keeps nothing; who is saved is chosen in ImportPeople.
import { useEffect, useState } from 'react'
import { api, type AddressBook } from '../../lib/api'
import { t } from '../../lib/i18n'
import { useOnline } from '../../lib/online'
import type { PersonInput } from '../../lib/personActions'
import type { CalendarConnection } from '../../lib/types'
import { Button, DialogFooter, ErrorText, Field, Input } from '../../ui'
import { actionErrorMessage } from '../actionError'

/** The accounts that can be read, null while the server's owner has calendar sync off. */
export function useAddressBooks(): CalendarConnection[] | null {
  const online = useOnline()
  const [accounts, setAccounts] = useState<CalendarConnection[] | null>(null)
  useEffect(() => {
    let live = true
    const load = async () => {
      const on = online && (await api.calendarSyncSwitch.get()).enabled
      const list = on ? (await api.listCalendarConnections()).connections.filter((c) => c.provider === 'caldav') : null
      if (live) setAccounts(list)
    }
    // Without an answer the file is what is offered.
    load().catch(() => { if (live) setAccounts(null) })
    return () => { live = false }
  }, [online])
  return accounts
}

export function useReadContacts(onFound: (people: PersonInput[]) => void) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const read = async (from: AddressBook) => {
    setBusy(true)
    setError('')
    try {
      const { contacts } = await api.readContacts(from)
      if (contacts.length) onFound(contacts)
      else setError(t('This address book is empty.'))
    } catch (err) {
      setError(actionErrorMessage(err))
    } finally { setBusy(false) }
  }
  return { busy, error, read }
}

/** The address, username and app password of an account not connected here. */
export function AddressBookForm({ onFound, onBack }: { onFound: (people: PersonInput[]) => void; onBack: () => void }) {
  const [draft, setDraft] = useState({ server_url: '', username: '', password: '' })
  const { busy, error, read } = useReadContacts(onFound)
  const input = (key: keyof typeof draft) => ({ required: true, value: draft[key], onChange: (e: { target: { value: string } }) => setDraft({ ...draft, [key]: e.target.value }) })
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void read(draft) }} data-address-book-form>
      <Field label={t('Server')}>
        <Input aria-label={t('Server')} autoComplete="url" placeholder="contacts.icloud.com" {...input('server_url')} data-autofocus />
      </Field>
      <Field label={t('Username')}><Input aria-label={t('Username')} autoComplete="username" {...input('username')} /></Field>
      <Field label={t('App password')} description={t('Create an app-specific password at your provider. It is used once and not stored.')}>
        <Input aria-label={t('App password')} type="password" autoComplete="new-password" {...input('password')} />
      </Field>
      {error && <ErrorText>{error}</ErrorText>}
      <DialogFooter>
        <Button variant="ghost" size="sm" onClick={onBack}>{t('Back')}</Button>
        <Button variant="primary" size="sm" type="submit" busy={busy}>{t('Find contacts')}</Button>
      </DialogFooter>
    </form>
  )
}
