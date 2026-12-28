// Set on a person's own page: a task that waits on them says how long, not their name
// again (OpenSpec change people, design D6). The desktop and the phone row both read it.
import { createContext } from 'react'

export const WaitingOnThem = createContext(false)
