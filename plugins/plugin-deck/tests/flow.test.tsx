import { expect, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { CommandInfo, On } from 'claude-code'

const PANE = {
  plugin: 'plugin-deck',
  component: 'Pane',
  requestId: 'plugin-deck',
  props: {
    title: 'Plugin deck',
    isFocused: true,
    bodyColumns: 56,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

const CHIP = {
  plugin: 'plugin-deck',
  component: 'BesidePrompt',
  requestId: 'beside',
  props: { maxColumns: 20, floatRows: 40, floatColumns: 120, isWorking: false, view: {} },
} as const

const COMMANDS: CommandInfo[] = [
  { name: 'help', description: 'Show help', source: 'builtin' },
  { name: 'pocock:tdd', description: 'Test-driven development', source: 'plugin', plugin: 'pocock' },
  { name: 'use-railway', description: 'Operate Railway infrastructure', source: 'user' },
  { name: 'improve-prompt', description: 'Get a better prompt', source: 'plugin', plugin: 'improve-prompt' },
]

/** Stands in for the engine and records what the mod asked of it. */
function engine(on: On, commands: CommandInfo[] = COMMANDS, isPlaced = true) {
  const seen = { draft: '', filled: [] as string[], ran: [] as string[], opened: 0, closed: 0, isShown: false, origins: [] as string[], toasts: [] as string[] }
  on('command.register', () => ({ value: { command: 'plugin-deck' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.list', () => ({ value: commands }))
  on('ui.panes', () => ({
    value: seen.isShown
      ? [{ id: 'plugin-deck', title: 'Plugin deck', isShown: true, isFocused: true, isPlaced: true }]
      : [],
  }))
  on('ui.open', () => {
    seen.opened++
    seen.isShown = isPlaced
    return { value: isPlaced ? { isPlaced } : { isPlaced, reason: 'unasked below 144 columns (124 now)' } }
  })
  on('ui.close', (_, e) => {
    seen.origins.push(e.origin.kind)
    seen.closed++
    seen.isShown = false
    return { value: undefined }
  })
  on('ui.toast', (_, e) => {
    seen.toasts.push(String(e.text))
    return { value: undefined }
  })
  on('prompt.read', () => ({ value: { text: seen.draft, cursor: seen.draft.length } }))
  on('prompt.fill', (_, e) => {
    seen.filled.push(e.text)
    return { isFilled: true, text: e.text, cursor: e.text.length }
  })
  on('command.run', (_, e) => {
    seen.ran.push(e.command)
    return {}
  })
  return seen
}

function deck($: Engine, args = '') {
  return $.command.run({
    command: 'plugin-deck',
    args,
    origin: { kind: 'composer' },
    presentation: { isFullscreen: true, columns: 160 },
  })
}

async function opened($: Engine, on: On, commands?: CommandInfo[]) {
  const seen = engine(on, commands)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await deck($)
  return seen
}

test('the deck opens on its Sections, closed, with the Improve prompt card on top', async ($, on) => {
  const seen = await opened($, on)
  expect(seen.opened).toBe(1)

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect(await ui.find({ type: 'Text', text: /IMPROVE PROMPT/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /FEATURED/ })).toBeFalsy()
    expect(await ui.find({ type: 'Button', key: 'toggle-code' })).toBeTruthy()
    expect(await ui.find({ type: 'Button', key: 'toggle-infra' })).toBeTruthy()
    // A closed Section names its Cards on one dim line, and lists none.
    expect(await ui.find({ type: 'Text', text: /^use-railway$/ })).toBeTruthy()
    expect(await ui.find({ type: 'Button', key: 'pick-use-railway' })).toBeFalsy()
    // Improve prompt stands on its card, so no Section lists it; built-ins wait under their scope.
    expect(await ui.find({ type: 'Button', key: 'toggle-prompting' })).toBeFalsy()
    expect(await ui.find({ type: 'Button', key: 'toggle-builtin' })).toBeFalsy()
    await ui.unmount()
  }
})

test('opening a Section lists its Cards, and a Pick fills the prompt box and closes the pane', async ($, on) => {
  const seen = await opened($, on)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'toggle-infra' })
  expect(await ui.find({ type: 'Button', key: 'pick-pocock:tdd' })).toBeFalsy()
  await ui.press({ key: 'pick-use-railway' })
  expect(seen.filled).toEqual(['/use-railway '])
  expect(seen.closed).toBe(1)
  await ui.unmount()
})

test('Open all opens every Section, and Close all closes them again', async ($, on) => {
  await opened($, on)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'all-open' })
  expect(await ui.find({ type: 'Button', key: 'pick-pocock:tdd' })).toBeTruthy()
  expect(await ui.find({ type: 'Button', key: 'pick-use-railway' })).toBeTruthy()
  await ui.press({ key: 'all-open' })
  expect(await ui.find({ type: 'Button', key: 'pick-pocock:tdd' })).toBeFalsy()
  await ui.unmount()
})

test('Run on the Improve prompt card puts the command before the Draft, and runs nothing', async ($, on) => {
  const seen = await opened($, on)
  seen.draft = 'add dark mode'
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  // The card has a button, not a field of its own.
  expect(await ui.find({ type: 'Input', key: 'seed' })).toBeFalsy()
  await ui.press({ key: 'run-featured' })
  expect(seen.filled).toEqual(['/improve-prompt add dark mode'])
  expect(seen.ran.filter(command => command !== 'plugin-deck')).toEqual([])
  expect(seen.closed).toBe(1)
  await ui.unmount()
})

test('searching opens the Sections it finds something in, and Enter takes the first match', async ($, on) => {
  const seen = await opened($, on)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.input({ key: 'search', text: 'prompt', kind: 'change' })
  expect(await ui.find({ type: 'Button', key: 'pick-improve-prompt' })).toBeTruthy()
  expect(await ui.find({ type: 'Button', key: 'pick-pocock:tdd' })).toBeFalsy()
  expect(await ui.find({ type: 'Text', text: /IMPROVE PROMPT/ })).toBeFalsy()
  await ui.input({ key: 'search', text: 'prompt' })
  expect(seen.filled).toEqual(['/improve-prompt '])
  await ui.unmount()
})

test('Enter in the empty search field picks nothing', async ($, on) => {
  const seen = await opened($, on)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.input({ key: 'search', text: '' })
  await ui.input({ key: 'search', text: '   ' })
  expect(seen.filled).toEqual([])
  expect(seen.closed).toBe(0)
  await ui.unmount()
})

test('the Built-in scope shows built-ins, open, with no Improve prompt card', async ($, on) => {
  await opened($, on)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'scope-builtin' })
  expect(await ui.find({ type: 'Button', key: 'pick-help' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /IMPROVE PROMPT/ })).toBeFalsy()
  await ui.unmount()
})

test('/plugin-deck closes a deck that is showing, and /plugin-deck <search> starts searched', async ($, on) => {
  const seen = await opened($, on)
  await deck($)
  expect(seen.closed).toBe(1)
  await deck($, 'tdd')
  expect(seen.opened).toBe(2)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await ui.find({ type: 'Button', key: 'pick-pocock:tdd' })).toBeTruthy()
  await ui.unmount()
  // Opened again with no search, the last one is gone.
  await deck($)
  await deck($)
  const again = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await again.find({ type: 'Button', key: 'toggle-infra' })).toBeTruthy()
  await again.unmount()
})

test('without improve-prompt there is no card on top', async ($, on) => {
  await opened($, on, COMMANDS.slice(0, 3))
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /IMPROVE PROMPT/ })).toBeFalsy()
  expect(await ui.find({ type: 'Button', key: 'toggle-code' })).toBeTruthy()
  await ui.unmount()
})

const click = (x: number, y: number, target: string) => ({ type: 'down', x, y, button: 'left', in: target }) as const
test('a click on the chip opens the popup, with no pane and nothing in the prompt box', async ($, on) => {
  const seen = engine(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...CHIP, surface })
    expect((await ui.find({ type: 'Text', in: 'chip' }))?.text).toBe('✦ /plugin-deck')
    expect(await ui.find({ type: 'Client', key: 'menu' })).toBeFalsy()
    await ui.pointer(click(2, 0, 'chip'))
    expect(await ui.find({ type: 'Client', key: 'menu' })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /PLUGIN DECK/, in: 'menu' })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /Improve prompt/, in: 'menu' })).toBeTruthy()
    // Letting go, or moving over the chip, is no second press.
    await ui.pointer({ type: 'up', x: 2, y: 0, button: 'left', in: 'chip' })
    expect(await ui.find({ type: 'Client', key: 'menu' })).toBeTruthy()
    // A second press closes it.
    await ui.pointer(click(2, 0, 'chip'))
    expect(await ui.find({ type: 'Client', key: 'menu' })).toBeFalsy()
    await ui.unmount()
  }
  expect(seen.opened).toBe(0)
  expect(seen.filled).toEqual([])
})

test('in the popup a click opens a Section, and a click on a skill picks it and closes the popup', async ($, on) => {
  const seen = engine(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({ ...CHIP, surface: 'terminal' })
  await ui.pointer(click(2, 0, 'chip'))
  // Rows: 0 the title, 2 Improve prompt, 4 Code & review, 5 Infrastructure & deploy.
  await ui.pointer(click(6, 5, 'menu'))
  expect(await ui.find({ type: 'Text', text: /\/use-railway/, in: 'menu' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /\/tdd/, in: 'menu' })).toBeFalsy()
  // Opening another Section closes the first: one is open at a time.
  await ui.pointer(click(6, 4, 'menu'))
  expect(await ui.find({ type: 'Text', text: /\/tdd/, in: 'menu' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /\/use-railway/, in: 'menu' })).toBeFalsy()
  await ui.pointer(click(6, 5, 'menu'))
  expect(seen.filled).toEqual(['/pocock:tdd '])
  expect(await ui.find({ type: 'Client', key: 'menu' })).toBeFalsy()
  await ui.unmount()
})

test('in the popup Improve prompt goes before the Draft, and close only closes', async ($, on) => {
  const seen = engine(on)
  seen.draft = 'add dark mode'
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({ ...CHIP, surface: 'terminal' })
  await ui.pointer(click(2, 0, 'chip'))
  // The close mark is the last part of the title row.
  await ui.pointer(click(53, 0, 'menu'))
  expect(await ui.find({ type: 'Client', key: 'menu' })).toBeFalsy()
  expect(seen.filled).toEqual([])
  await ui.pointer(click(2, 0, 'chip'))
  // A click on the title itself does nothing.
  await ui.pointer(click(3, 0, 'menu'))
  expect(await ui.find({ type: 'Client', key: 'menu' })).toBeTruthy()
  await ui.pointer(click(10, 2, 'menu'))
  expect(seen.filled).toEqual(['/improve-prompt add dark mode'])
  expect(seen.ran).toEqual([])
  await ui.unmount()
})

test('the row under the pointer shows its note, and /plugin-deck takes the popup’s place', async ($, on) => {
  const seen = engine(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({ ...CHIP, surface: 'terminal' })
  await ui.pointer(click(2, 0, 'chip'))
  expect(await ui.find({ type: 'Text', text: /Operate Railway infrastructure/, in: 'menu' })).toBeFalsy()
  await ui.pointer(click(6, 5, 'menu'))
  await ui.pointer({ type: 'move', x: 6, y: 6, in: 'menu' })
  expect(await ui.find({ type: 'Text', text: /Operate Railway infrastructure/, in: 'menu' })).toBeTruthy()
  await deck($)
  expect(seen.opened).toBe(1)
  expect(await ui.find({ type: 'Client', key: 'menu' })).toBeFalsy()
  await ui.unmount()
})

// The terminal lets a float reach 8 rows by 40 columns at most, however large it is.
const TERMINAL_ROOM = { floatRows: 8, floatColumns: 40 }

test('where the popup has no room, as on every terminal, a click on the chip opens the pane, and a second closes it', async ($, on) => {
  const seen = engine(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({ ...CHIP, props: { ...CHIP.props, ...TERMINAL_ROOM }, surface: 'terminal' })
  await ui.pointer(click(2, 0, 'chip'))
  expect(seen.opened).toBe(1)
  expect(await ui.find({ type: 'Client', key: 'menu' })).toBeFalsy()
  expect(await ui.find({ type: 'Text', text: /No room/ })).toBeFalsy()
  expect(seen.toasts).toEqual([])
  expect(seen.filled).toEqual([])
  await ui.pointer(click(2, 0, 'chip'))
  expect(seen.closed).toBe(1)
  expect(seen.opened).toBe(1)
  await ui.unmount()
})

test('a pane the engine holds back from the chip is a toast that says to type /plugin-deck', async ($, on) => {
  const seen = engine(on, COMMANDS, false)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({ ...CHIP, props: { ...CHIP.props, ...TERMINAL_ROOM }, surface: 'terminal' })
  await ui.pointer(click(2, 0, 'chip'))
  expect(seen.opened).toBe(1)
  expect(seen.toasts).toHaveLength(1)
  expect(seen.toasts[0]).toMatch(/couldn't open: unasked below 144 columns \(124 now\)\. Type \/plugin-deck to open it\./)
  await ui.unmount()
})

test('a surface that reports no room over the transcript still gets the popup', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({ ...CHIP, props: { ...CHIP.props, floatRows: 0, floatColumns: 0 }, surface: 'terminal' })
  await ui.pointer(click(2, 0, 'chip'))
  expect(await ui.find({ type: 'Client', key: 'menu' })).toBeTruthy()
  await ui.unmount()
})

test('the chip gives way where it has no room', async ($, on) => {
  engine(on)
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  for (const [surface, props] of [
    ['desktop', { maxColumns: 3 }],
    ['terminal', { floatColumns: 3 }],
  ] as const) {
    const ui = await $.ui.mount({ ...CHIP, props: { ...CHIP.props, ...props }, surface })
    expect((await ui.find({ type: 'Text' }))?.text).toBe('engine')
    await ui.unmount()
  }
})

// The bug: on the terminal a cell takes its columns from the prompt's rules,
// which then stopped short of the right edge.
test('on the terminal the chip takes no columns from the prompt: its cell is 0 wide and the chip floats', async ($, on) => {
  engine(on)
  const ui = await $.ui.mount({ ...CHIP, props: { ...CHIP.props, maxColumns: 0 }, surface: 'terminal' })
  expect(await ui.find({ type: 'Box', props: { width: 0, height: 0 } })).toBeTruthy()
  expect(await ui.find({ type: 'Box', props: { position: 'absolute', anchor: 'above' } })).toBeTruthy()
  expect((await ui.find({ type: 'Text', in: 'chip' }))?.text).toBe('✦ /plugin-deck')
  await ui.unmount()
})
