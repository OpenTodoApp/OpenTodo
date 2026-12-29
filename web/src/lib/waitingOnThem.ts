// Set on a person's own page: a task that waits on them says how long, not their name
// again (OpenSpec change people, design D6), and the title of something lent or borrowed
// leaves out what follows it (people-loans D2). The desktop and the phone row both read it.
import { createContext } from 'react'

/** On a person's page, how their rows show a title; null anywhere else. */
export const WaitingOnThem = createContext<((title: string) => string) | null>(null)
