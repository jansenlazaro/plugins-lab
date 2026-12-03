import type { Card } from '../types'

/**
 * A Section is one topic of the Deck. A Card joins the first Section that
 * claims it, asked in three passes: by where the Card comes from (`from`), by
 * the words of its name (`names`), then by its description (`about`).
 */
export type Section = {
  id: string
  title: string
  /** Words of the plugin or the name's prefix: `cloudflare` claims `cloudflare:wrangler`. */
  from?: readonly string[]
  /** Whole words of the name, as split at `-`, `_`, `:`, `.` and spaces. */
  names?: readonly string[]
  /** Phrases looked for anywhere in the description, in lower case. */
  about?: readonly string[]
}

export const OTHER: Section = { id: 'other', title: 'Everything else' }
export const BUILTIN: Section = { id: 'builtin', title: 'Built-in commands' }

/** In the order the Deck shows them, which is also the order they claim Cards in. */
export const TOPICS: readonly Section[] = [
  {
    id: 'prompting',
    title: 'Prompts & planning',
    names: ['prompt', 'grill', 'grilling', 'research', 'prototype', 'plan', 'planning', 'brainstorm', 'spec'],
    about: ['better prompt', 'brainstorm', 'research', 'stress-test'],
  },
  {
    id: 'code',
    title: 'Code & review',
    names: [
      'code', 'tdd', 'test', 'tests', 'testing', 'bug', 'bugs', 'debug', 'debugging', 'diagnose', 'diagnosing',
      'review', 'simplify', 'refactor', 'codebase', 'domain', 'pr', 'commit', 'git', 'security', 'crash', 'lint', 'run',
    ],
    about: ['code review', 'refactor', 'test-driven', 'pull request', 'debug', 'unit test', 'bug'],
  },
  {
    id: 'design',
    title: 'Design & UI',
    names: [
      'design', 'ui', 'ux', 'frontend', 'animate', 'animation', 'animations', 'motion', 'artifact', 'artifacts',
      'dataviz', 'chart', 'charts', 'css', 'tailwind', 'theme', 'figma',
    ],
    about: ['animation', 'interface design', 'frontend', 'css', 'chart', 'visual design', 'ui component'],
  },
  {
    id: 'infra',
    title: 'Infrastructure & deploy',
    from: ['cloudflare', 'railway', 'vercel', 'aws', 'gcp', 'azure', 'supabase', 'netlify', 'docker', 'stripe'],
    names: [
      'railway', 'cloudflare', 'vercel', 'deploy', 'deployment', 'docker', 'kubernetes', 'k8s', 'terraform',
      'wrangler', 'workers', 'infra', 'sandbox', 'database', 'postgres',
    ],
    about: ['infrastructure', 'deploy', 'kubernetes', 'docker', 'hosting', 'database'],
  },
  {
    id: 'browser',
    title: 'Browser & desktop',
    names: ['browser', 'chrome', 'playwright', 'computer', 'desktop', 'omarchy', 'screenshot'],
    about: ['browser', 'desktop', 'screenshot'],
  },
  {
    id: 'docs',
    title: 'Documents & data',
    from: ['notion', 'gmail', 'google'],
    names: [
      'doc', 'docs', 'docx', 'pptx', 'xlsx', 'pdf', 'sheets', 'slides', 'spreadsheet', 'google', 'notion',
      'workspace', 'gmail', 'calendar', 'drive',
    ],
    about: ['spreadsheet', 'document', 'presentation', 'slide deck', 'pdf', 'excel', 'powerpoint'],
  },
  {
    id: 'automation',
    title: 'Automation & integrations',
    from: ['zapier'],
    names: ['loop', 'schedule', 'workflow', 'workflows', 'zapier', 'zap', 'cron', 'wizard', 'steward', 'ship', 'mcp'],
    about: ['recurring', 'schedule', 'workflow', 'automat', 'cron'],
  },
  {
    id: 'setup',
    title: 'Claude Code setup',
    names: [
      'config', 'keybindings', 'permission', 'permissions', 'plugin', 'plugins', 'skill', 'skills', 'api',
      'approvals', 'agents', 'hooks', 'memory', 'authoring', 'init', 'statusline',
    ],
    about: ['claude code', 'settings.json', 'skill', 'plugin', 'mcp server'],
  },
]

const words = (text: string) => text.toLowerCase().split(/[-_:.\s]+/).filter(Boolean)

/** The Section a Card belongs to. A built-in command is always in Built-in commands. */
export function sectionOf(card: Card): Section {
  if (card.source === 'builtin') return BUILTIN
  const cut = card.name.lastIndexOf(':')
  const from = words(`${card.plugin ?? ''} ${cut < 0 ? '' : card.name.slice(0, cut)}`)
  const name = words(cut < 0 ? card.name : card.name.slice(cut + 1))
  const about = card.description.toLowerCase()
  return (
    TOPICS.find(s => s.from?.some(word => from.includes(word))) ??
    TOPICS.find(s => s.names?.some(word => name.includes(word))) ??
    TOPICS.find(s => s.about?.some(phrase => about.includes(phrase))) ??
    OTHER
  )
}

export type Filled = { section: Section; cards: Card[] }

/** The Sections that hold any of `cards`, in the Deck's order, each with its Cards by name. */
export function sectioned(cards: readonly Card[]): Filled[] {
  const order = [...TOPICS, OTHER, BUILTIN]
  const byId = new Map<string, Card[]>()
  for (const card of cards) {
    const { id } = sectionOf(card)
    byId.set(id, [...(byId.get(id) ?? []), card])
  }
  return order.flatMap(section => {
    const list = byId.get(section.id)
    return list ? [{ section, cards: list }] : []
  })
}
