// A project's line under its title on a phone (ux-fixes-phone, audit M12): progress, the
// members' count and the states that limit what can be done, as plain words. The web header
// and the native list's subtitle (native-lists-polish D3) read the same line.
import { t } from '../lib/i18n'

export function projectLine(p: { percent: number | null; members?: number; viewer: boolean; maintenance: boolean; isPublic?: boolean }): string {
  return [
    p.percent === null ? '' : t('{n}% done', { n: p.percent }),
    // The count by name; the person's own role matters only as Read-only (phone-ease D7).
    p.members === undefined ? '' : t('{n, plural, one {# member} other {# members}}', { n: p.members }),
    p.viewer ? t('Read-only') : '',
    p.maintenance ? t('In maintenance') : '',
    p.isPublic ? t('Public') : '',
  ].filter(Boolean).join(' · ')
}
