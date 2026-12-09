import { describe, expect, it } from 'vitest'
import { ruleFromText } from './repeatPhrase'

const at = (languages: string[]) => ({ languages, today: '2026-11-18' })

describe('ruleFromText (repeat-field-language)', () => {
  it('reads the stored grammar in every language, in its canonical form', () => {
    for (const languages of [['en'], ['nl'], ['de', 'fr'], ['ja']]) {
      expect(ruleFromText('every friday', at(languages))).toBe('every friday')
      expect(ruleFromText('Every first weekday', at(languages))).toBe('every 1st weekday')
      expect(ruleFromText('  every week on tue  ', at(languages))).toBe('every tuesday')
    }
  })

  it('reads the phrases quick add reads in the active languages', () => {
    const cases: [string, string, string][] = [
      ['nl', 'elke vrijdag', 'every friday'],
      ['nl', 'elke 3 dagen na voltooiing', 'every 3 days after completion'],
      ['de', 'jeden Montag', 'every monday'],
      ['de', 'jeden zweiten Dienstag im Monat', 'every 2nd tuesday'],
      ['fr', 'tous les 3 jours après achèvement', 'every 3 days after completion'],
      ['it', 'ogni lunedì e giovedì', 'every monday, thursday'],
      ['es', 'cada 2 semanas', 'every 2 weeks'],
      ['pt', 'toda sexta-feira', 'every friday'],
      ['pl', 'co tydzień', 'every week'],
      ['tr', 'her gün', 'every day'],
      ['en', 'daily', 'every day'],
      ['en', 'every other week', 'every 2 weeks'],
    ]
    for (const [language, text, rule] of cases) expect(ruleFromText(text, at([language])), `${language}: ${text}`).toBe(rule)
  })

  it('reads an end date and a count', () => {
    expect(ruleFromText('jede Woche bis 31.12.2026', at(['de']))).toBe('every week until 2026-12-31')
    expect(ruleFromText('elke week 10 keer', at(['nl']))).toBe('every week for 10 times')
  })

  it('takes only a text that is a rule and nothing else', () => {
    expect(ruleFromText('', at(['nl']))).toBeNull()
    expect(ruleFromText('elke blursdag', at(['nl']))).toBeNull()
    expect(ruleFromText('Filter vervangen elke vrijdag', at(['nl']))).toBeNull()
    expect(ruleFromText('elke vrijdag filter', at(['nl']))).toBeNull()
    // A start date belongs to the due date, not to the rule.
    expect(ruleFromText('every day from monday', at(['en']))).toBeNull()
    // A language that is not active is not read.
    expect(ruleFromText('elke vrijdag', at(['de']))).toBeNull()
    // A phrase the grammar cannot express stays text.
    expect(ruleFromText('every 2 mondays', at(['en']))).toBeNull()
  })

  it('reads day-of-month recurrence phrases across all bundled languages', () => {
    const cases: [string, string, string][] = [
      // English
      ['en', 'every 15th', 'every 15th'],
      ['en', 'every 15th of the month', 'every 15th'],
      ['en', 'every month on the 15th', 'every 15th'],
      ['en', 'monthly on the 15th', 'every 15th'],
      ['en', 'on the 15th of every month', 'every 15th'],
      ['en', 'the 15th of every month', 'every 15th'],
      ['en', '15th of every month', 'every 15th'],
      // German
      ['de', 'jeden 15.', 'every 15th'],
      ['de', 'jeden 15. im Monat', 'every 15th'],
      ['de', 'jeden Monat am 15.', 'every 15th'],
      ['de', 'monatlich am 15.', 'every 15th'],
      ['de', 'am 15. jeden Monats', 'every 15th'],
      // French
      ['fr', 'chaque 15', 'every 15th'],
      ['fr', 'tous les 15', 'every 15th'],
      ['fr', 'tous les 15 du mois', 'every 15th'],
      ['fr', 'chaque 1er', 'every 1st'],
      ['fr', 'chaque mois le 15', 'every 15th'],
      ['fr', 'mensuellement le 15', 'every 15th'],
      ['fr', 'le 15 de chaque mois', 'every 15th'],
      ['fr', 'le 1er de chaque mois', 'every 1st'],
      // Italian
      ['it', 'ogni 15', 'every 15th'],
      ['it', 'ogni 15 del mese', 'every 15th'],
      ['it', 'ogni giorno 15', 'every 15th'],
      ['it', 'ogni mese il 15', 'every 15th'],
      ['it', 'mensilmente il 15', 'every 15th'],
      ['it', 'il 15 di ogni mese', 'every 15th'],
      // Spanish
      ['es', 'cada 15', 'every 15th'],
      ['es', 'cada día 15', 'every 15th'],
      ['es', 'todos los 15 del mes', 'every 15th'],
      ['es', 'cada mes el 15', 'every 15th'],
      ['es', 'cada mes el día 15', 'every 15th'],
      ['es', 'mensualmente el 15', 'every 15th'],
      ['es', 'el 15 de cada mes', 'every 15th'],
      // Portuguese
      ['pt', 'todo 15', 'every 15th'],
      ['pt', 'todo dia 15', 'every 15th'],
      ['pt', 'todo dia 15 do mês', 'every 15th'],
      ['pt', 'todo mês no dia 15', 'every 15th'],
      ['pt', 'mensalmente dia 15', 'every 15th'],
      ['pt', 'dia 15 de cada mês', 'every 15th'],
      ['pt', 'no dia 15 de cada mês', 'every 15th'],
      // Dutch
      ['nl', 'elke 15e', 'every 15th'],
      ['nl', 'elke 15de', 'every 15th'],
      ['nl', 'elke 1ste', 'every 1st'],
      ['nl', 'elke 15e van de maand', 'every 15th'],
      ['nl', 'elke maand op de 15e', 'every 15th'],
      ['nl', 'maandelijks op de 15e', 'every 15th'],
      ['nl', 'op de 15e van elke maand', 'every 15th'],
      ['nl', 'de 15e van elke maand', 'every 15th'],
      // Turkish
      ['tr', "her ayın 15'i", 'every 15th'],
      ['tr', "her ayın 15'inde", 'every 15th'],
      ['tr', "her ayın 3'ünde", 'every 3rd'],
      ['tr', "her ayın 6'sında", 'every 6th'],
      ['tr', "her ay 15'inde", 'every 15th'],
      ['tr', "aylık 15'inde", 'every 15th'],
      // Polish
      ['pl', 'co 15.', 'every 15th'],
      ['pl', 'co miesiąc 15.', 'every 15th'],
      ['pl', 'comiesięcznie 15.', 'every 15th'],
      ['pl', '15. każdego miesiąca', 'every 15th'],
      // Russian
      ['ru', 'каждого 15-го', 'every 15th'],
      ['ru', 'каждое 15-е число', 'every 15th'],
      ['ru', 'каждого 15-го числа', 'every 15th'],
      ['ru', 'каждый месяц 15-го', 'every 15th'],
      ['ru', 'ежемесячно 15 числа', 'every 15th'],
      ['ru', '15-го числа каждого месяца', 'every 15th'],
      ['ru', '15 числа каждого месяца', 'every 15th'],
      // Latvian
      ['lv', 'katra mēneša 15.', 'every 15th'],
      ['lv', 'katra mēneša 15. datumā', 'every 15th'],
      ['lv', 'katru mēnesi 15. datumā', 'every 15th'],
      ['lv', 'ikmēnesi 15. datumā', 'every 15th'],
      ['lv', '15. katru mēnesi', 'every 15th'],
      ['lv', '15. datumā katru mēnesi', 'every 15th'],
    ]
    for (const [language, text, rule] of cases) expect(ruleFromText(text, at([language])), `${language}: ${text}`).toBe(rule)
  })

  it('rejects non-recurring and out-of-range day-of-month forms', () => {
    expect(ruleFromText('every 15', at(['en']))).toBeNull()
    expect(ruleFromText('on the 15th of the month', at(['en']))).toBeNull()
    expect(ruleFromText('chaque 0', at(['fr']))).toBeNull()
    expect(ruleFromText('chaque 32', at(['fr']))).toBeNull()
    expect(ruleFromText('every month on the 32nd', at(['en']))).toBeNull()
    expect(ruleFromText('tous les 2 lundis', at(['fr']))).toBeNull()
    expect(ruleFromText('cada 2 lunes', at(['es']))).toBeNull()
    expect(ruleFromText('ogni 2 lunedì', at(['it']))).toBeNull()
    expect(ruleFromText('cada 2 segundas-feiras', at(['pt']))).toBeNull()
  })
})
