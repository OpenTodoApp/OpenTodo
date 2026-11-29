// React bindings of the message layer (OpenSpec change app-localization, design D2).
import { useSyncExternalStore } from 'react'
import { languageVersion, onLanguageChange } from './catalog'

/** The active language version, for memo keys that hold translated text. */
export function useLanguageVersion(): number {
  return useSyncExternalStore(onLanguageChange, languageVersion, languageVersion)
}
