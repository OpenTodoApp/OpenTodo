// What Settings → About shows of the version 2 channel (bridge-contract task 3.6): whether it
// is open, the shell's contract version, and the messages dropped by reason. Kept apart from
// the channel itself, which carries the contract's validator and loads only in a shell.
import { createStore } from './store'

export interface ChannelState {
  open: boolean
  /** The contract version the shell reported. */
  schema: number | null
  dropped: Readonly<Record<string, number>>
}

const state = createStore<ChannelState>('shellChannelState', { open: false, schema: null, dropped: {} })

export const useChannelState = state.use
export const setChannelState = state.set
export const channelState = state.get
