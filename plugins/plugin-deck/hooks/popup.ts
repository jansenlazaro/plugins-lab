import type { Card, Deck, Popup } from '../types'
import { clip, featured, inScope, origin, shortName } from './deck'
import { sectioned } from './sections'

/** What a click in the Popup asks for. Posted by the surface, so it is checked on arrival. */
export type Act = { close: true } | { open: string } | { page: number } | { pick: string }

/** A run of text on a Popup row. One with an `act` is a click target by itself. */
export type Part = { t: string; s?: 'bold' | 'dim' | 'accent'; act?: Act }

/** One line of the Popup. Its `act` answers a click anywhere on it; its `note` shows while the pointer is on it. */
export type Row = { parts: Part[]; act?: Act; note?: string }

export const CLOSED: Popup = { isOpen: false, section: null, page: 0 }
/** Lines kept under the rows for the note of the row under the pointer. */
export const NOTE_ROWS = 2
export const HINT = 'Click a section to open it, then a skill to put it in your prompt. Type /plugin-deck to search.'

const length = (parts: readonly Part[]) => parts.reduce((n, part) => n + part.t.length, 0)

/** `left` and `right` on one row, pushed to its two ends. */
function spread(left: Part[], right: Part[], width: number): Part[] {
  return [...left, { t: ' '.repeat(Math.max(1, width - length(left) - length(right))) }, ...right]
}

function cardRow(card: Card, width: number): Row {
  const name = clip(shortName(card), width - 4)
  const from = origin(card)
  const hasRoom = from !== '' && name.length + from.length + 6 <= width
  return {
    parts: [{ t: `  /${name}` }, ...(hasRoom ? [{ t: `  ${from}`, s: 'dim' as const }] : [])],
    act: { pick: card.name },
    note: card.description || 'No description.',
  }
}

/**
 * The Popup's rows, at most `maxRows` less the note's: the Improve prompt row,
 * then each Section, the open one followed by its Cards, a page at a time
 * where they do not all fit.
 */
export function popupRows(deck: Deck, popup: Popup, width: number, maxRows: number): Row[] {
  const skills = deck.cards.filter(card => inScope(card, 'skills'))
  const star = featured(skills)
  const sections = sectioned(star ? skills.filter(card => card.name !== star.name) : skills)

  const rows: Row[] = [
    {
      parts: spread(
        [{ t: '✦', s: 'accent' }, { t: ' PLUGIN DECK', s: 'bold' }],
        [{ t: '✕ close', s: 'dim', act: { close: true } }],
        width,
      ),
    },
    { parts: [] },
  ]
  if (star) {
    rows.push(
      {
        parts: spread(
          [{ t: '✦ ', s: 'accent' }, { t: 'Improve prompt', s: 'bold' }],
          [{ t: '▶ Run', s: 'accent' }],
          width,
        ),
        act: { pick: star.name },
        note: `${star.description} Click to put /${star.name} in your prompt.`,
      },
      { parts: [] },
    )
  }
  if (sections.length === 0) rows.push({ parts: [{ t: 'No skills here yet.', s: 'dim' }] })

  // What is left for the open Section's Cards once every fixed row has its line.
  const room = Math.max(4, maxRows - NOTE_ROWS - 1 - rows.length - sections.length)
  for (const { section, cards } of sections) {
    const isOpen = popup.section === section.id
    rows.push({
      parts: [
        { t: isOpen ? '▾ ' : '▸ ', s: 'accent' },
        { t: section.title, s: 'bold' },
        { t: ` ${cards.length}`, s: 'dim' },
      ],
      act: { open: section.id },
      note: cards.map(shortName).join(' · '),
    })
    if (!isOpen) continue
    if (cards.length <= room) {
      rows.push(...cards.map(card => cardRow(card, width)))
      continue
    }
    const size = room - 1
    const pages = Math.ceil(cards.length / size)
    const page = Math.min(Math.max(0, popup.page), pages - 1)
    rows.push(...cards.slice(page * size, (page + 1) * size).map(card => cardRow(card, width)))
    rows.push({
      parts: [
        { t: '  ' },
        page > 0 ? { t: '◂ back', s: 'accent', act: { page: page - 1 } } : { t: '◂ back', s: 'dim' },
        { t: `   ${page + 1} of ${pages}   `, s: 'dim' },
        page < pages - 1 ? { t: 'more ▸', s: 'accent', act: { page: page + 1 } } : { t: 'more ▸', s: 'dim' },
      ],
    })
  }
  return rows
}

/** Reads what the surface posted as an Act, or undefined when it is none. */
export function asAct(data: unknown): Act | undefined {
  if (typeof data !== 'object' || data === null) return undefined
  const d = data as Record<string, unknown>
  if (d.close === true) return { close: true }
  if (typeof d.open === 'string') return { open: d.open }
  if (typeof d.page === 'number' && Number.isInteger(d.page) && d.page >= 0) return { page: d.page }
  if (typeof d.pick === 'string') return { pick: d.pick }
  return undefined
}

/** The Popup after an Act that changes it. A pick is the caller's to carry out. */
export function after(popup: Popup, act: Act): Popup {
  if ('close' in act || 'pick' in act) return CLOSED
  if ('open' in act) return { ...popup, section: popup.section === act.open ? null : act.open, page: 0 }
  return { ...popup, page: act.page }
}
