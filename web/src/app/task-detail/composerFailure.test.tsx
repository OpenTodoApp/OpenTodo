// @vitest-environment happy-dom
// A comment that fails to send: the composer stops waiting, keeps the text and says why.
import { act } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { render, waitFor } from '../../ui/test-utils'
import { bulkToast, hideBulkToast } from '../bulk/toastStore'
import { Composer } from './Composer'

afterEach(() => hideBulkToast())

describe('comment composer', () => {
  it('a rejected send re-enables Send, keeps the text and shows the error', async () => {
    let calls = 0
    const onSubmit = () => { calls++; return Promise.reject(new Error('The change could not be saved.')) }
    const r = await render(<Composer id="c" rich={false} members={[]} me="me" initial="Hello" submitLabel="Comment" label="Write a comment" onSubmit={onSubmit} />)
    const send = () => document.querySelector('[data-composer-send]') as HTMLButtonElement
    await waitFor(() => !!send() && !send().disabled, 'the Send button')
    await act(async () => { send().click() })
    await waitFor(() => bulkToast()?.label === 'The change could not be saved.', 'the error toast')
    expect(send().disabled).toBe(false)
    expect(send().hasAttribute('aria-busy')).toBe(false)
    expect((document.querySelector('textarea') as HTMLTextAreaElement).value).toBe('Hello')
    await act(async () => { send().click() })
    await waitFor(() => calls === 2, 'a second try')
    await r.unmount()
  })
})
