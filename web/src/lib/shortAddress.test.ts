// A web address in a row's title reads short (inbox-row-polish D3).
import { describe, expect, it } from 'vitest'
import { shortAddresses, shortenAddress } from './shortAddress'

describe('shortenAddress', () => {
  it('the host alone, without www.', () => {
    expect(shortenAddress('https://www.example.org')).toBe('example.org')
    expect(shortenAddress('https://example.org/')).toBe('example.org')
  })

  it('one segment: host/segment', () => {
    expect(shortenAddress('https://example.com/pricing')).toBe('example.com/pricing')
  })

  it('a long last segment is cut at 24 characters with "…"', () => {
    expect(shortenAddress('https://example.com/a/very/long/path/that/does/not/fit/segmentsegmentsegmentsegment'))
      .toBe('example.com/…/segmentsegmentsegmentseg…')
  })

  it('query and fragment are left out', () => {
    expect(shortenAddress('https://example.com/docs/guide?ref=x#part')).toBe('example.com/…/guide')
    expect(shortenAddress('https://example.com?ref=x')).toBe('example.com')
  })

  it('http, a port and credentials', () => {
    expect(shortenAddress('http://user:pw@example.com:8080/a/b')).toBe('example.com:8080/…/b')
  })

  it('an internationalised host reads as typed, a percent-encoded segment decoded', () => {
    expect(shortenAddress('https://bücher.example/kataloge/l%C3%A4nder')).toBe('bücher.example/…/länder')
  })
})

describe('shortAddresses', () => {
  it('the scenario: a long address in a title', () => {
    expect(shortAddresses('Read https://example.com/a/very/long/path/that/does/not/fit/segmentsegmentsegmentsegment?ref=x'))
      .toEqual({ text: 'Read example.com/…/segmentsegmentsegmentseg…', shortened: true })
  })

  it('two addresses in one title', () => {
    expect(shortAddresses('Compare https://a.example/x/y and https://www.b.example').text).toBe('Compare a.example/…/y and b.example')
  })

  it('an address followed by punctuation keeps the punctuation', () => {
    expect(shortAddresses('See https://example.com/a/b.').text).toBe('See example.com/…/b.')
    expect(shortAddresses('(https://example.com/a/b)').text).toBe('(example.com/…/b)')
  })

  it('a title with no address returns itself', () => {
    expect(shortAddresses('Water the plants')).toEqual({ text: 'Water the plants', shortened: false })
    expect(shortAddresses('example.com is not an address')).toEqual({ text: 'example.com is not an address', shortened: false })
  })
})
