import type { Card, Deck, Scope } from '../types'

/** The command the Improve prompt card runs, when the session has it. */
export const FEATURED = 'improve-prompt'

export const SCOPES: readonly { scope: Scope; label: string }[] = [
  { scope: 'skills', label: 'Skills' },
  { scope: 'builtin', label: 'Built-in' },
  { scope: 'all', label: 'All' },
]

export const EMPTY_DECK: Deck = { cards: [], query: '', scope: 'skills', open: [] }

/** The name drawn on a Card: what follows the last `:`, the plugin's prefix left off. */
export function shortName(card: Card): string {
  return card.name.slice(card.name.lastIndexOf(':') + 1)
}

/** Where a Card comes from, to draw beside its name: its plugin, else its name's prefix. */
export function origin(card: Card): string {
  const cut = card.name.lastIndexOf(':')
  const from = card.plugin ?? (cut < 0 ? '' : card.name.slice(0, cut))
  return from === shortName(card) ? '' : from
}

const prefix = (card: Card) => card.name.slice(0, Math.max(0, card.name.lastIndexOf(':'))).toLowerCase()

/** True when two Cards are one skill listed under two names (`x:tdd` and `plugin_x:tdd`). */
function isSame(a: Card, b: Card): boolean {
  if (a.source === 'builtin' || b.source === 'builtin' || shortName(a) !== shortName(b)) return false
  if (a.description && a.description === b.description) return true
  const [pa, pb] = [prefix(a), prefix(b)]
  return pa !== '' && pb !== '' && pa !== pb && (pa.includes(pb) || pb.includes(pa))
}

/** Of two names for one skill, the one to keep: with a description, then the shorter. */
function better(a: Card, b: Card): Card {
  if (Boolean(a.description) !== Boolean(b.description)) return a.description ? a : b
  return b.name.length < a.name.length ? b : a
}

/** `cards` with each skill listed once, in the order first met. */
export function dedupe(cards: readonly Card[]): Card[] {
  const kept: Card[] = []
  for (const card of cards) {
    const at = kept.findIndex(one => isSame(one, card))
    if (at < 0) kept.push(card)
    else kept[at] = better(kept[at]!, card)
  }
  return kept
}

export function inScope(card: Card, scope: Scope): boolean {
  if (scope === 'all') return true
  return scope === 'builtin' ? card.source === 'builtin' : card.source !== 'builtin'
}

/** True when every word of the query is in the Card's name, description or plugin. */
export function matches(card: Card, query: string): boolean {
  const text = `${card.name} ${card.description} ${card.plugin ?? ''}`.toLowerCase()
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every(word => text.includes(word))
}

/** The Cards the Deck shows now: in scope and matching the search. */
export function visible(deck: Deck): Card[] {
  return deck.cards.filter(card => inScope(card, deck.scope) && matches(card, deck.query))
}

/** The Improve prompt card's command, under whatever name the session lists it. */
export function featured(cards: readonly Card[]): Card | undefined {
  return cards.find(card => shortName(card) === FEATURED)
}

/**
 * What a Pick leaves in the prompt box: the command before the Draft, so text
 * already typed becomes its arguments. Only a Draft that is itself a bare
 * command (`/help`, `/x:tdd add`) is replaced: `/etc/hosts has a typo` is text.
 */
export function withCommand(name: string, draft: string): string {
  const rest = draft.trim()
  const isCommand = /^\/[\w:.-]+(\s|$)/.test(rest)
  return rest && !isCommand ? `/${name} ${rest}` : `/${name} `
}

/** `text` on one line, cut with an ellipsis to fit `width` cells. */
export function clip(text: string, width: number): string {
  const line = text.replace(/\s+/g, ' ').trim()
  if (line.length <= width) return line
  return width <= 1 ? '…' : `${line.slice(0, width - 1).trimEnd()}…`
}
