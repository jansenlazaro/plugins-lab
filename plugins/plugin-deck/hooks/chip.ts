import type { ClientModule } from 'claude-code'

/**
 * The Chip beside the prompt. It runs on the surface, where the pointer is:
 * it lights up under the pointer and, when pressed, posts which of the two
 * the press opens: the Popup, or the pane where the Popup has no room.
 * The cell beside the prompt takes no Button, so the pointer is read here.
 */
const Chip: ClientModule<{ label: string; opens: 'popup' | 'pane' }, { isOver: boolean }> = (props, surface) => {
  const { Text } = surface.elements
  const isOver = surface.state?.isOver ?? false
  surface.onPointer(e => {
    if (e.type === 'enter' && !isOver) surface.setState({ isOver: true })
    if (e.type === 'leave' && isOver) surface.setState({ isOver: false })
    // A press always starts inside the chip; a release may come from anywhere.
    if (e.type === 'down' && e.button === 'left') surface.post({ opens: props.opens })
  })
  return isOver
    ? Text({ children: props.label, color: 'claude', bold: true, underline: true })
    : Text({ children: props.label, dimColor: true })
}

export default Chip
