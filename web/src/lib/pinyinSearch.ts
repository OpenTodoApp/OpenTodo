// Pinyin search keywords for people and other names: full pinyin and initials,
// plus the original text, so typing 叶, ye, yxq or the email finds a user.
import { pinyin } from 'pinyin-pro'

export function pinyinKeywords(text: string): string {
  if (!text.trim()) return ''
  const full = pinyin(text, { toneType: 'none', type: 'array' }).join('')
  const initials = pinyin(text, { pattern: 'first', toneType: 'none', type: 'array' }).join('')
  return [full, initials].filter(Boolean).join(' ')
}
