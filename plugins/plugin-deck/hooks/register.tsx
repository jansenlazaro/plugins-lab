import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Card, Deck, Scope } from '../types'
import { EMPTY_DECK, SCOPES, clip, dedupe, featured, inScope, origin, shortName, visible, withCommand } from './deck'
import { CLOSED, HINT, NOTE_ROWS, after, asAct, popupRows } from './popup'
import { sectioned } from './sections'

const PANE = 'plugin-deck'
const COMMAND = 'plugin-deck'
const CHIP = `✦ /${COMMAND}`

// Change the tag when Deck's fields change: a value an earlier version stored
// is then read as an empty Deck.
const deckState = atom({ plugin: 'plugin-deck', key: 'deck' } as const, EMPTY_DECK, { shape: 'deck-2' })

// The Popup the Chip opens. Its tag changes with Popup's fields, as the Deck's does.
const popupState = atom({ plugin: 'plugin-deck', key: 'popup' } as const, CLOSED, { shape: 'popup-1' })

// The Popup's size, in cells with its border: as wide and as tall as the room
// over the transcript allows, up to these. Below the least the Chip opens the pane.
const POPUP = { columns: 58, rows: 36, leastColumns: 36, leastRows: 14 }

type $ = EngineInterface

/** Whether a press the Chip posted asks for the pane. Posted by the surface, so it is checked. */
const opensPane = (data: unknown): boolean =>
  typeof data === 'object' && data !== null && (data as Record<string, unknown>).opens === 'pane'

const isCount = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0

/** Reads the session's commands into the Deck, and starts the search from `query`. */
async function load($: $, query?: string): Promise<Deck> {
  const cards: Card[] = dedupe(
    (await $.command.list()).map(c => ({
      name: c.name,
      description: c.description,
      source: c.source,
      ...(c.plugin ? { plugin: c.plugin } : {}),
    })),
  )
  return update($, deckState, deck => ({ ...deck, cards, query: query ?? deck.query }))
}

/** A handler's work, with a failure shown as a toast rather than lost. */
function act($: $, work: Promise<unknown>): void {
  work.catch((error: unknown) => {
    $.ui.toast(`plugin-deck: ${error instanceof Error ? error.message : String(error)}`)
  })
}

/**
 * A Pick: puts `/<name> ` in the prompt box, before anything already typed
 * there. Nothing runs until the person presses Enter. False when it could not.
 */
async function pick($: $, name: string): Promise<boolean> {
  const draft = await $.prompt.read()
  const filled = await $.prompt.fill({ text: withCommand(name, draft.text), mode: 'replace' })
  if (!filled.isFilled) $.ui.toast(`Couldn't reach the prompt box. Type /${name} to run it.`)
  return filled.isFilled
}

/** A Pick made in the pane, which then closes. */
async function pickInPane($: $, name: string): Promise<void> {
  if (await pick($, name)) await $.ui.close({ id: PANE })
}

/** Opens the Deck, or closes it when it is showing and no search was asked for. */
async function toggle($: $, query: string): Promise<string | undefined> {
  const open = (await $.ui.panes()).find(pane => pane.id === PANE)
  if (open?.isShown && !query) {
    await $.ui.close({ id: PANE })
    return undefined
  }
  // Each opening starts from the search asked for, or from none. The pane takes the Popup's place.
  await load($, query)
  await update($, popupState, () => CLOSED)
  const opened = await $.ui.open({
    id: PANE,
    title: 'Plugin deck',
    focus: true,
    closeOnEscape: true,
    columns: 58,
    rows: 24,
  })
  return opened.isPlaced ? undefined : `The plugin deck couldn't open: ${opened.reason}`
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: COMMAND,
      description: 'Browse the skills and commands you can run, in a side panel',
      argumentHint: '[search]',
      immediate: true,
    })
    return next(e)
  })

  on('command.run', { command: COMMAND }, async ($, e) => {
    const text = await toggle($, e.args.trim())
    return text ? { text } : {}
  })

  // The Chip beside the prompt, where the layout has room, and the Popup that
  // floats up from it over the transcript while it is open.
  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    // Only these two surfaces raise the site, and only they draw a Client.
    if (e.surface !== 'terminal' && e.surface !== 'desktop') return next(e)
    // The terminal gives a cell's columns up from the prompt's rules and footer,
    // which then stop short of the edge. There the cell is 0 wide and the Chip
    // floats in the corner just above the prompt's top rule, so the rules run
    // the whole width. The desktop's gutter gives nothing up: the Chip is the cell.
    const floats = e.surface === 'terminal'
    const room = floats && isCount(e.props.floatColumns) ? e.props.floatColumns : e.props.maxColumns
    if (room < CHIP.length) return next(e)
    const { Box, Client } = $.ui.resolve(e)

    // The room over the transcript, as the surface reports it. A surface that
    // reports none is taken to have enough. The terminal never has enough: it
    // lets a float reach 8 rows by 40 columns at most, at any size. A floating
    // Chip takes a row of it.
    const free = { columns: e.props.floatColumns, rows: e.props.floatRows }
    const columns = isCount(free.columns) ? Math.min(POPUP.columns, free.columns) : POPUP.columns
    const maxRows = (isCount(free.rows) ? Math.min(POPUP.rows, free.rows - (floats ? 1 : 0)) : POPUP.rows) - 2
    const hasRoom = columns >= POPUP.leastColumns && maxRows + 2 >= POPUP.leastRows

    // Without room for the Popup, a press on the Chip opens the pane instead.
    const chip = (
      <Client
        key="chip"
        module="./chip.ts"
        props={{ label: CHIP, opens: hasRoom ? 'popup' : 'pane' }}
        width={CHIP.length}
        height={1}
      />
    )
    const popup = await read($, popupState)
    const isPopupOpen = popup.isOpen && hasRoom

    // Inside the border and a cell of padding on each side.
    const width = columns - 4
    const rows = isPopupOpen ? popupRows(await read($, deckState), popup, width, maxRows) : []
    const menu = isPopupOpen && (
      <Box key="popup" width={columns} borderStyle="round" borderColor="claude" paddingX={1}>
        <Client
          key="menu"
          module="./menu.ts"
          props={{ width, rows, hint: HINT, noteRows: NOTE_ROWS }}
          width={width}
          height={rows.length + 1 + NOTE_ROWS}
        />
      </Box>
    )

    if (floats) {
      // One float holds the Popup over the Chip, both against the right edge.
      return (
        <Box width={0} height={0}>
          <Box position="absolute" anchor="above" right={0} flexDirection="column" alignItems="flex-end">
            {menu}
            {chip}
          </Box>
        </Box>
      )
    }
    if (!menu) return <Box>{chip}</Box>
    return (
      <Box>
        {chip}
        <Box position="absolute" anchor="above" right={0}>
          {menu}
        </Box>
      </Box>
    )
  }).catch(($, e, next) => next(e))

  // A press on the Chip opens or closes the Popup, or the pane where the Popup
  // has no room, and a press in the Popup is an Act. The engine does not count
  // a pointer in the cell beside the prompt as the person asking, and holds
  // such a pane back on a narrow terminal: the toast then says to type /plugin-deck.
  on('ui.message', async ($, e) => {
    if (e.element === 'chip') {
      if (opensPane(e.data)) {
        const refusal = await toggle($, '')
        if (refusal) $.ui.toast(`${refusal}. Type /${COMMAND} to open it.`)
        return {}
      }
      const isOpen = (await read($, popupState)).isOpen
      if (!isOpen) await load($, '')
      await update($, popupState, () => (isOpen ? CLOSED : { ...CLOSED, isOpen: true }))
      return {}
    }
    const act = e.element === 'menu' ? asAct(e.data) : undefined
    if (!act) return {}
    // A pick that could not reach the prompt box leaves the Popup open, with its toast.
    if ('pick' in act && !(await pick($, act.pick))) return {}
    await update($, popupState, popup => after(popup, act))
    return {}
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const deck = await read($, deckState)
    const { Box, Text, Button, Input } = $.ui.resolve(e)
    const width = Math.max(24, e.props.bodyColumns)
    const isSearching = deck.query.trim() !== ''

    const shown = visible(deck)
    const star = featured(deck.cards)
    // The Improve prompt card stands on top while nothing is searched for,
    // and its command then leaves the Sections beneath.
    const hasStar = star !== undefined && !isSearching && deck.scope !== 'builtin'
    const sections = sectioned(hasStar ? shown.filter(card => card.name !== star.name) : shown)
    const count = (scope: Scope) => deck.cards.filter(card => inScope(card, scope)).length

    // A search opens every Section it finds something in; so does a lone Section.
    const isForcedOpen = isSearching || sections.length === 1
    const isOpen = (id: string) => isForcedOpen || deck.open.includes(id)
    const isAllOpen = sections.every(({ section }) => deck.open.includes(section.id))

    const setScope = (scope: Scope) => void update($, deckState, d => ({ ...d, scope }))
    const setQuery = (query: string) => void update($, deckState, d => ({ ...d, query }))
    const flip = (id: string) =>
      void update($, deckState, d => ({
        ...d,
        open: d.open.includes(id) ? d.open.filter(one => one !== id) : [...d.open, id],
      }))
    const setAllOpen = (isOn: boolean) =>
      void update($, deckState, d => ({ ...d, open: isOn ? sections.map(({ section }) => section.id) : [] }))

    const header = (
      <Box flexDirection="row" justifyContent="space-between">
        <Text bold>
          <Text color="claude">✦</Text> PLUGIN DECK
        </Text>
        {isSearching && <Text dimColor>{shown.length} found</Text>}
      </Box>
    )

    const search = (
      <Input
        key="search"
        label="⌕"
        autoFocus
        placeholder="Search by name or what it does"
        submitLabel="use first match"
        value={deck.query}
        onInput={setQuery}
        onSubmit={() => {
          // Enter with nothing searched picks nothing: no Card is in view to mean.
          const first = isSearching ? sections[0]?.cards[0] : undefined
          if (first) act($, pickInPane($, first.name))
        }}
      />
    )

    const scopes = (
      <Box flexDirection="row" flexWrap="wrap" columnGap={3}>
        {SCOPES.map(({ scope, label }) => {
          const isOn = deck.scope === scope
          return (
            <Button key={`scope-${scope}`} plain dimColor={!isOn} onPress={() => setScope(scope)}>
              {isOn ? <Text color="claude">● </Text> : '○ '}
              {isOn ? <Text bold>{label}</Text> : label} <Text dimColor>{count(scope)}</Text>
            </Button>
          )
        })}
      </Box>
    )

    const starCard = hasStar && (
      <Box flexDirection="column" borderStyle="round" borderColor="claude" paddingX={1}>
        <Text color="claude" bold>
          ✦ IMPROVE PROMPT
        </Text>
        <Text dimColor>{star.description}</Text>
        <Box flexDirection="row" columnGap={2} alignItems="flex-start">
          <Button key="run-featured" variant="primary" label="▶ Run" onPress={() => act($, pickInPane($, star.name))} />
          <Text dimColor>puts /{clip(star.name, width - 20)} in your prompt</Text>
        </Box>
      </Box>
    )

    const cardRow = (card: Card) => {
      const name = clip(shortName(card), width - 4)
      const from = origin(card)
      const hasRoom = from !== '' && name.length + from.length + 6 <= width
      return (
        <Box key={`card-${card.name}`} flexDirection="column" alignItems="flex-start" paddingLeft={2}>
          <Button key={`pick-${card.name}`} plain onPress={() => act($, pickInPane($, card.name))}>
            <Text bold>/{name}</Text>
            {hasRoom ? <Text dimColor>{`  ${from}`}</Text> : ''}
          </Button>
          <Box paddingLeft={2}>
            <Text dimColor maxLines={2}>
              {card.description ? clip(card.description, 2 * (width - 4)) : 'No description.'}
            </Text>
          </Box>
        </Box>
      )
    }

    const list =
      sections.length === 0 ? (
        !hasStar && (
          <Box flexDirection="column" alignItems="flex-start">
            <Text>{isSearching ? `Nothing matches “${clip(deck.query, width - 20)}”.` : 'Nothing here yet.'}</Text>
            {isSearching && <Button key="clear" plain dimColor label="Clear the search" onPress={() => setQuery('')} />}
          </Box>
        )
      ) : (
        <Box flexDirection="column">
          {!isForcedOpen && (
            <Box flexDirection="row" justifyContent="space-between">
              <Text dimColor>{sections.length} SECTIONS</Text>
              <Button
                key="all-open"
                plain
                dimColor
                label={isAllOpen ? '▸ Close all' : '▾ Open all'}
                onPress={() => setAllOpen(!isAllOpen)}
              />
            </Box>
          )}
          {sections.map(({ section, cards }) => {
            const open = isOpen(section.id)
            const title = (
              <Text>
                <Text color="claude">{open ? '▾' : '▸'}</Text> <Text bold>{section.title}</Text>{' '}
                <Text dimColor>{cards.length}</Text>
              </Text>
            )
            return (
              <Box key={`section-${section.id}`} flexDirection="column" alignItems="flex-start">
                {isForcedOpen ? (
                  title
                ) : (
                  <Button key={`toggle-${section.id}`} plain onPress={() => flip(section.id)}>
                    <Text color="claude">{open ? '▾' : '▸'}</Text> <Text bold>{section.title}</Text>{' '}
                    <Text dimColor>{cards.length}</Text>
                  </Button>
                )}
                {open ? (
                  cards.map(cardRow)
                ) : (
                  <Box paddingLeft={2}>
                    <Text dimColor>{clip(cards.map(shortName).join(' · '), width - 2)}</Text>
                  </Box>
                )}
              </Box>
            )
          })}
        </Box>
      )

    return (
      <Box flexDirection="column" gap={1}>
        {header}
        {search}
        {scopes}
        {starCard}
        {list}
        <Box flexDirection="column" alignItems="flex-start">
          <Text dimColor>{'─'.repeat(Math.min(width, 100))}</Text>
          <Text dimColor>click or enter picks · tab or ↑↓ moves · esc closes</Text>
          <Button key="refresh" plain dimColor label="↻ Refresh" onPress={() => act($, load($))} />
        </Box>
      </Box>
    )
  })
}
