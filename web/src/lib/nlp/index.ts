// Natural-language quick add (OpenSpec change nlp-quick-add). Pure, offline, no dependencies.
export { parse, rebaseDismissed } from './parse'
export type { Chip, ParseContext } from './parse'
export { describeOffset, resolveReminder } from './reminders'
export type { ReminderPhrase } from './reminders'
export type { Span } from './tokenize'
export type { MemberRef, ProjectRef } from './attributes'
export { BUNDLED_LANGUAGES, VOCABULARY_LANGUAGES } from './vocab'
export {
  formatMinutes, loadQuickAddSettings, onQuickAddSettingsChange, resolveDayMonthOrder, resolveLanguages, saveQuickAddSettings,
} from './settings'
export type { QuickAddSettings } from './settings'
export { chipAtCaret, dismissChip, findLabel, toTaskInput } from './quickadd'
export type { LabelRef, QuickAddInput } from './quickadd'
