// The maintainer's own words to a supporter (OpenSpec change supporting-member, design D7).
// They are not interface text, so they are not in the catalogues: English is the original,
// and another language is here only once the maintainer approved it.
import { currentLanguage } from '../../lib/i18n'

/** The maintainer's page on Reddit; the letter names Reddit once it is set. */
export const REDDIT_URL: string = ''

interface Words {
  lang: string
  dear: (name: string) => string
  body: string[]
  card: { front: string; back: string[] }
}

const EN: Words = {
  lang: 'en',
  dear: (name) => (name ? `Dear ${name},` : 'Hello,'),
  body: [
    'Thank you. I really appreciate your generosity.',
    'You could have used all of this for free, and you decided to support it anyway.',
    'OpenTodo is close to my heart, and it makes me very happy to know that it can be useful to someone else.',
    'OpenTodo is free and open source, and it always will be. Every feature is always available to everyone.',
    "So here is a stamp with your year on it. It does nothing at all, except say that you helped. It's yours for good.",
    `If you run into a bug, a difficulty or a doubt, or you simply have feedback for OpenTodo, I'm always here. You can find me by email${REDDIT_URL ? ', on Discord and on Reddit' : ' and on Discord'}.`,
  ],
  card: { front: 'Greetings from your to-do list', back: ['thank you.', '', 'You could have used', 'OpenTodo for free, and', 'you helped anyway.'] },
}
const IT: Words = {
  lang: 'it',
  dear: (name) => (name ? `Ciao ${name},` : 'Ciao,'),
  body: [
    'Grazie. Apprezzo molto la tua generosità.',
    'Potevi usare tutto questo gratuitamente, e hai deciso lo stesso di sostenerlo.',
    'OpenTodo mi sta a cuore, e mi rende molto felice sapere che può essere utile a qualcun altro.',
    'OpenTodo è e sarà sempre gratuito e open source. Tutte le funzionalità sono sempre disponibili per tutti.',
    'Ecco quindi un francobollo con il tuo anno. Non fa assolutamente nulla, tranne dire che hai aiutato. È tuo per sempre.',
    `Se incontri un bug, una difficoltà o un dubbio, o hai semplicemente un feedback per OpenTodo, sono sempre a disposizione. Mi trovi per email${REDDIT_URL ? ', su Discord e su Reddit' : ' e su Discord'}.`,
  ],
  card: { front: 'Saluti dalla tua lista', back: ['grazie.', '', 'Potevi usare OpenTodo', 'gratis, e hai aiutato', 'lo stesso.'] },
}

export const letterWords = (): Words => (currentLanguage() === 'it' ? IT : EN)

/** How the letter calls a person: the first word of their name. */
export const firstName = (name: string): string => name.trim().split(/\s+/)[0]
