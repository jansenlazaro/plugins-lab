/** One skill or slash command the person can run, as the Deck lists it. */
export type Card = {
  /** What the person runs it by, without the slash. */
  name: string
  description: string
  source: 'builtin' | 'plugin' | 'user' | 'mcp'
  /** The plugin that added it, when one did and the engine knows which. */
  plugin?: string
}

/** Which Cards the Deck shows: everything but built-ins, built-ins only, or all. */
export type Scope = 'skills' | 'builtin' | 'all'

export type Deck = {
  /** The Cards as last read, in the order the typeahead lists them. */
  cards: Card[]
  /** The search field as typed. */
  query: string
  scope: Scope
  /** The ids of the Sections the person has opened. */
  open: string[]
}

/** The Popup the Chip opens: the Deck's Sections floating over the transcript, worked by the pointer. */
export type Popup = {
  isOpen: boolean
  /** The id of the one Section that is open, or null. */
  section: string | null
  /** Which page of the open Section's Cards shows, from 0. */
  page: number
}

declare module 'claude-code' {
  interface PluginState {
    'plugin-deck': { deck: Shaped<Deck>; popup: Shaped<Popup> }
  }
}
