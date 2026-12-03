import { expect, test } from 'claude-code/testing'

import type { Card, Deck } from '../types'
import { clip, dedupe, featured, matches, origin, shortName, visible, withCommand } from '../hooks/deck'
import { CLOSED, NOTE_ROWS, after, asAct, popupRows } from '../hooks/popup'
import { sectionOf, sectioned } from '../hooks/sections'

const skill = (name: string, description = '', plugin?: string): Card => ({
  name,
  description,
  source: plugin ? 'plugin' : 'user',
  ...(plugin ? { plugin } : {}),
})

const CARDS: Card[] = [
  { name: 'help', description: 'Show help', source: 'builtin' },
  skill('pocock:tdd', 'Test-driven development', 'pocock'),
  skill('improve-prompt', 'Get a better prompt', 'improve-prompt'),
  skill('notes', 'My own notes skill'),
]
const deck = (over: Partial<Deck> = {}): Deck => ({ cards: CARDS, query: '', scope: 'skills', open: [], ...over })
const names = (cards: Card[]) => cards.map(card => card.name)
const section = (card: Card) => sectionOf(card).id

test('the Skills scope leaves built-ins out, and Built-in shows only them', async () => {
  expect(names(visible(deck()))).toEqual(['pocock:tdd', 'improve-prompt', 'notes'])
  expect(names(visible(deck({ scope: 'builtin' })))).toEqual(['help'])
  expect(visible(deck({ scope: 'all' })).length).toBe(4)
})

test('a search matches every word, in the name, description or plugin', async () => {
  expect(names(visible(deck({ query: 'TEST driven' })))).toEqual(['pocock:tdd'])
  expect(names(visible(deck({ query: 'pocock' })))).toEqual(['pocock:tdd'])
  expect(matches(CARDS[3]!, 'notes prompt')).toBe(false)
})

test('a Card joins the Section its plugin or its name points to', async () => {
  expect(section(skill('use-railway'))).toBe('infra')
  // Where it comes from wins over a word of its name.
  expect(section(skill('cloudflare:web-perf', '', 'cloudflare'))).toBe('infra')
  expect(section(skill('plugin_cloudflare_cloudflare:agents-sdk'))).toBe('infra')
  expect(section(skill('apple-design'))).toBe('design')
  expect(section(skill('find-animation-opportunities'))).toBe('design')
  expect(section(skill('mattpocock-skills:tdd', '', 'mattpocock-skills'))).toBe('code')
  expect(section(skill('code-review'))).toBe('code')
  expect(section(skill('playwright-cli'))).toBe('browser')
  expect(section(skill('claude-in-chrome'))).toBe('browser')
  expect(section(skill('docx'))).toBe('docs')
  expect(section(skill('claude_ai_Zapier:build-workflows'))).toBe('automation')
  expect(section(skill('find-skills'))).toBe('setup')
  expect(section(skill('mattpocock-skills:grilling', '', 'mattpocock-skills'))).toBe('prompting')
})

test('a name is read by whole words, so a part of a word claims nothing', async () => {
  // "prompts" is not "prompt": this is about permissions, not prompting.
  expect(section(skill('fewer-permission-prompts'))).toBe('setup')
  expect(section(skill('prune'))).toBe('other')
})

test('a Card no name claims is placed by its description, else in Everything else', async () => {
  expect(section(skill('shipit', 'Deploy the app to production'))).toBe('infra')
  expect(section(skill('mystery', 'Does a thing'))).toBe('other')
  expect(section({ name: 'deploy', description: 'x', source: 'builtin' })).toBe('builtin')
})

test('Sections come in the Deck’s order, and an empty one is left out', async () => {
  const filled = sectioned([CARDS[0]!, skill('zzz'), skill('use-railway'), skill('tdd')])
  expect(filled.map(one => one.section.id)).toEqual(['code', 'infra', 'other', 'builtin'])
})

test('a skill listed under two names is shown once', async () => {
  const twice = [
    skill('plugin_cloudflare_cloudflare:wrangler'),
    skill('cloudflare:wrangler', 'Run Wrangler', 'cloudflare'),
    skill('other:wrangler', 'Something else entirely', 'other'),
    skill('a:same', 'One text'),
    skill('b:same', 'One text'),
  ]
  expect(names(dedupe(twice))).toEqual(['cloudflare:wrangler', 'other:wrangler', 'a:same'])
})

test('the Improve prompt card is found under a plugin prefix too', async () => {
  expect(featured(CARDS)?.name).toBe('improve-prompt')
  expect(featured([skill('lab:improve-prompt')])?.name).toBe('lab:improve-prompt')
  expect(featured([CARDS[0]!])).toBe(undefined)
})

test('a Pick goes before the Draft, and replaces a Draft that is a command', async () => {
  expect(withCommand('tdd', '')).toBe('/tdd ')
  expect(withCommand('improve-prompt', ' add dark mode ')).toBe('/improve-prompt add dark mode')
  expect(withCommand('tdd', '/help')).toBe('/tdd ')
  expect(withCommand('tdd', '/x:old some args')).toBe('/tdd ')
  // A path is text the person typed, not a command: it is kept.
  expect(withCommand('improve-prompt', '/etc/hosts has a typo')).toBe('/improve-prompt /etc/hosts has a typo')
})

test('a Card shows its short name and where it is from, and long text is cut', async () => {
  expect(shortName(CARDS[1]!)).toBe('tdd')
  expect(origin(CARDS[1]!)).toBe('pocock')
  expect(origin(CARDS[2]!)).toBe('')
  expect(origin(skill('zap:run'))).toBe('zap')
  expect(clip('one  two\nthree', 20)).toBe('one two three')
  expect(clip('abcdefghij', 5)).toBe('abcd…')
})

const text = (row: { parts: { t: string }[] }) => row.parts.map(part => part.t).join('')

test('the Popup lists Improve prompt, then each Section, and only the open one’s Cards', async () => {
  const closed = popupRows(deck(), { ...CLOSED, isOpen: true }, 50, 30).map(text)
  expect(closed[0]).toMatch(/^✦ PLUGIN DECK +✕ close$/)
  expect(closed[2]).toMatch(/^✦ Improve prompt +▶ Run$/)
  expect(closed.slice(4)).toEqual(['▸ Code & review 1', '▸ Claude Code setup 1'])
  // Built-ins stay out of the Popup, and every row fits the width.
  expect(closed.every(line => line.length <= 50 && !line.includes('help'))).toBe(true)

  const open = popupRows(deck(), { isOpen: true, section: 'code', page: 0 }, 50, 30)
  expect(open.map(text).slice(4)).toEqual(['▾ Code & review 1', '  /tdd  pocock', '▸ Claude Code setup 1'])
  expect(open[5]?.act).toEqual({ pick: 'pocock:tdd' })
  expect(open[5]?.note).toBe('Test-driven development')
})

test('a Section with more Cards than fit is shown a page at a time, within the rows allowed', async () => {
  const many = Array.from({ length: 30 }, (_, i) => skill(`tdd-${i}`, `Number ${i}`))
  const big = deck({ cards: many })
  for (const page of [0, 1, 2, 9]) {
    const rows = popupRows(big, { isOpen: true, section: 'code', page }, 50, 16)
    expect(rows.length + 1 + NOTE_ROWS <= 16).toBe(true)
  }
  const first = popupRows(big, { isOpen: true, section: 'code', page: 0 }, 50, 16)
  const nav = first[first.length - 1]!
  expect(text(nav)).toMatch(/◂ back +1 of 4 +more ▸/)
  // On the first page only "more" is a target.
  expect(nav.parts.filter(part => part.act).map(part => part.act)).toEqual([{ page: 1 }])
  const last = popupRows(big, { isOpen: true, section: 'code', page: 9 }, 50, 16)
  expect(text(last[last.length - 1]!)).toMatch(/4 of 4/)
  expect(text(last[last.length - 2]!)).toBe('  /tdd-29')
})

test('an Act is read from what the surface posted, and anything else is none', async () => {
  expect(asAct({ pick: 'tdd' })).toEqual({ pick: 'tdd' })
  expect(asAct({ page: 2 })).toEqual({ page: 2 })
  expect(asAct({ page: -1 })).toBe(undefined)
  expect(asAct({ pick: 3 })).toBe(undefined)
  expect(asAct('close')).toBe(undefined)
  const open = { isOpen: true, section: null, page: 0 }
  expect(after(open, { open: 'code' })).toEqual({ isOpen: true, section: 'code', page: 0 })
  expect(after({ ...open, section: 'code', page: 2 }, { open: 'code' }).section).toBe(null)
  expect(after(open, { close: true })).toEqual(CLOSED)
  expect(after(open, { pick: 'tdd' })).toEqual(CLOSED)
})
