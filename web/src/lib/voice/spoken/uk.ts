import { ukNumbers } from '../../nlp/vocab/uk'
import type { SpokenTable } from './types'

export const uk: SpokenTable = {
  code: 'uk',
  hashtag: ['хештег', 'гештег'],
  project: ['проєкт', 'проект'],
  label: ['мітка', 'мітку', 'тег'],
  labelAt: [],
  priority: ['пріоритет'],
  numbers: ukNumbers,
  minuteZero: ['нуль'],
  minutes: ['хвилина', 'хвилину', 'хвилини', 'хвилин', 'хв'],
  and: ['і', 'й', 'та'],
  durationBefore: ['тривалістю', 'протягом', 'на'],
  leading: ['нагадай мені', 'додай завдання', 'нове завдання'],
}
