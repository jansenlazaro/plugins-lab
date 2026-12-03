import type { ClientModule, JsonValue } from 'claude-code'

// The shapes `popup.ts` builds, as this module reads them. It runs on the
// surface and imports nothing from the mod.
type Part = { t: string; s?: string; act?: JsonValue }
type Row = { parts: Part[]; act?: JsonValue; note?: string }
type Props = { width: number; rows: Row[]; hint: string; noteRows: number }
/** The row and the part of it under the pointer, or -1 for none. */
type Hover = { row: number; part: number }

const NONE: Hover = { row: -1, part: -1 }

function partAt(row: Row | undefined, x: number): number {
  let end = 0
  for (const [i, part] of (row?.parts ?? []).entries()) {
    end += part.t.length
    if (x < end) return i
  }
  return -1
}

/** `text` in at most `rows` lines of `width`, broken at spaces, an ellipsis where it is cut. */
function wrap(text: string, width: number, rows: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (!line || line.length + 1 + word.length <= width) {
      line = line ? `${line} ${word}` : word
      continue
    }
    lines.push(line)
    line = word
  }
  if (line) lines.push(line)
  const kept = lines.slice(0, rows).map(one => (one.length > width ? `${one.slice(0, width - 1)}…` : one))
  if (lines.length > rows) kept[rows - 1] = `${kept[rows - 1]!.slice(0, width - 1)}…`
  while (kept.length < rows) kept.push(' ')
  return kept
}

const LOOK: Record<string, { bold?: true; dimColor?: true; color?: string }> = {
  bold: { bold: true },
  dim: { dimColor: true },
  accent: { color: 'claude' },
}

/**
 * The Popup's body: one line of text to a row, read by the pointer. The row
 * under the pointer lights up and shows its note below; a press posts its act.
 */
const Menu: ClientModule<JsonValue, Hover> = (raw, surface) => {
  const { Box, Text } = surface.elements
  const props = raw as unknown as Props
  const hover = surface.state ?? NONE

  surface.onPointer(e => {
    if (e.type === 'leave') {
      if (hover.row !== -1) surface.setState(NONE)
      return
    }
    const row = props.rows[e.y]
    const part = partAt(row, e.x)
    if (e.y !== hover.row || part !== hover.part) surface.setState({ row: e.y, part })
    if (e.type !== 'down' || e.button !== 'left' || !row) return
    const act = row.parts[part]?.act ?? row.act
    if (act !== undefined) surface.post(act)
  })

  const line = (row: Row, i: number) => {
    const isOn = i === hover.row
    const isPartOn = isOn && row.parts[hover.part]?.act !== undefined
    // A row that is one target lights up whole; a part with its own act, alone.
    if (isOn && !isPartOn && row.act !== undefined) {
      return Text({ inverse: true, wrap: 'truncate-end', children: row.parts.map(p => p.t).join('').padEnd(props.width) })
    }
    if (row.parts.length === 0) return Text({ children: ' ' })
    return Text({
      wrap: 'truncate-end',
      children: row.parts.map((p, j) =>
        Text({ ...(LOOK[p.s ?? ''] ?? {}), ...(isPartOn && j === hover.part ? { inverse: true } : {}), children: p.t }),
      ),
    })
  }

  const note = props.rows[hover.row]?.note
  return Box({
    flexDirection: 'column',
    children: [
      ...props.rows.map(line),
      Text({ dimColor: true, children: '─'.repeat(props.width) }),
      ...wrap(note ?? props.hint, props.width, props.noteRows).map(text =>
        Text({ dimColor: note === undefined, wrap: 'truncate-end', children: text }),
      ),
    ],
  })
}

export default Menu
