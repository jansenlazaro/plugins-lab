# plugin-deck

A side panel that lists the skills and slash commands the person can run, sorted by topic, and puts the one they pick in the prompt box.

## Language

**Deck**:
The pane `/plugin-deck` opens, and the list it shows.
_Avoid_: Panel, palette, menu

**Card**:
One skill or slash command in the Deck: its name, where it comes from and its description.
_Avoid_: Row, item, entry

**Section**:
One topic of the Deck, such as Infrastructure & deploy or Design & UI, holding the Cards that belong to it. It starts closed, showing its Cards' names on one line, and the person opens it. A Card is in exactly one Section: the first that claims it by where it comes from, by a word of its name, or by its description. Everything else and Built-in commands take the rest.
_Avoid_: Group, category, folder

**Pick**:
Choosing a Card. It puts `/<name> ` in the prompt box, before the Draft, and closes the Deck; nothing runs until the person presses Enter there.
_Avoid_: Run, select, execute

**Draft**:
The text in the person's prompt box when they Pick. It becomes the command's arguments, unless it is itself a bare command, which the Pick replaces.
_Avoid_: Prompt, input

**Improve prompt card**:
The framed card on top for `improve-prompt`. Its Run button is a Pick of that command. Shown only when the session has the command and nothing is searched for.
_Avoid_: Featured card, pinned

**Chip**:
The `✦ /plugin-deck` mark at the prompt's right edge: beside it in the desktop app, and just above it on the terminal. A click on it opens the Popup where the surface has room to float it over the transcript, and the Deck where it has not, as on the terminal. A second click closes what the first opened.
_Avoid_: Icon, hint, badge

**Popup**:
The Deck as the Chip opens it: its Sections floating over the transcript above the Chip, worked by the pointer alone. One Section is open at a time, a long one a page at a time, and the row under the pointer shows its description. It has no search and no Scope: it lists Skills only.
_Avoid_: Menu, dropdown, pane

**Scope**:
Which Cards the Deck shows: Skills (everything that is not built in), Built-in, or All.
_Avoid_: Filter, tab
