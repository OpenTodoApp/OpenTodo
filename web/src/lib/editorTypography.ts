// Smart typography while typing (OpenSpec change notes-writing, design D3): curly
// quotes of the app's language, a typographic apostrophe, an ellipsis and a spaced
// em dash. Input rules only fire on typed text, so a paste or a remote merge is
// never rewritten; none fires in a code block or in inline code, and Backspace
// right after one gives the typed characters back (undoInputRule).
import { InputRule } from 'prosemirror-inputrules'
import { currentLanguage } from './i18n'

/** Opening and closing double quotes, then opening and closing single quotes. */
type Quotes = readonly [string, string, string, string]

const ENGLISH: Quotes = ['“', '”', '‘', '’']
const QUOTES: Record<string, Quotes> = {
  de: ['„', '“', '‚', '‘'],
  cs: ['„', '“', '‚', '‘'],
  pl: ['„', '”', '‚', '’'],
  fr: ['«', '»', '“', '”'],
  es: ['«', '»', '“', '”'],
  ca: ['«', '»', '“', '”'],
  ru: ['«', '»', '„', '“'],
  ar: ['«', '»', '‹', '›'],
  ja: ['「', '」', '『', '』'],
}

/** The quotes of a language; English curly quotes for every other one. */
export function quotesFor(language: string): Quotes {
  return QUOTES[language.toLowerCase().split('-')[0]] ?? ENGLISH
}

// A quote opens at the start of a line or after a space, a bracket, a dash or another quote.
const OPENS = String.raw`(?:^|[\s([{<—–\-“”‘’„‚«»‹›「『])`

/** A rule that puts `pick(quotes)` in place of the typed character. */
function quote(re: RegExp, pick: (q: Quotes) => string, language: () => string): InputRule {
  return new InputRule(re, (state, _match, _start, end) => state.tr.insertText(pick(quotesFor(language())), end, end), { inCodeMark: false })
}

/** The typography rules; `language` is read when a rule fires, so a language change applies at once. */
export function typographyRules(language: () => string = currentLanguage): InputRule[] {
  return [
    // An apostrophe inside or at the end of a word ("don't", "Peter's") is never a quote.
    new InputRule(/[\p{L}\p{N}]'$/u, (state, _m, _s, end) => state.tr.insertText('’', end, end), { inCodeMark: false }),
    quote(new RegExp(`${OPENS}"$`), (q) => q[0], language),
    quote(/"$/, (q) => q[1], language),
    quote(new RegExp(`${OPENS}'$`), (q) => q[2], language),
    quote(/'$/, (q) => q[3], language),
    new InputRule(/\.\.\.$/, (state, _m, start, end) => state.tr.insertText('…', start, end), { inCodeMark: false }),
    // Only two hyphens between spaces: "--force" and "---" stay as typed.
    new InputRule(/\s--\s$/, (state, _m, start, end) => state.tr.insertText('— ', start + 1, end), { inCodeMark: false }),
  ]
}
