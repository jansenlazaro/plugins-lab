# plugin-deck

A mod for Claude Code. `/plugin-deck` opens a side panel, the Deck, that lists the skills and slash commands you can run in the session, sorted into sections by topic.

## Use

- `/plugin-deck` opens the Deck, and closes it when it is already showing. `/plugin-deck <search>` opens it already searched.
- A click on the `✦ /plugin-deck` chip, in the terminal's fullscreen layout, opens the Deck too, and a second click closes it. On a terminal under 144 columns Claude Code holds back a panel opened this way, and a toast says to type `/plugin-deck` instead. The chip sits at the right edge just above the prompt, so the prompt's lines run the full width.
- In the desktop app's Code tab, where there is room over the transcript, the chip opens a popup instead. The popup is the Deck for the mouse: click a section to open it, click a skill to put it in your prompt box, and hold the pointer on a row to read its description. It has no search; type `/plugin-deck` for that.
- Skills are sorted into sections: Prompts & planning, Code & review, Design & UI, Infrastructure & deploy, Browser & desktop, Documents & data, Automation & integrations, Claude Code setup, and Everything else. A section starts closed and shows the names of its skills on one line. Click it, or press Enter on it, to open it. Open all opens every section.
- Click a skill, or press Enter on it, to put `/<name> ` in your prompt box and close the Deck. Text you had already typed there becomes its arguments. Nothing runs until you press Enter in the prompt box.
- Type in the search field to narrow the list by name, description or plugin. Enter takes the first match.
- Skills, Built-in and All switch which commands are listed. Skills is everything that is not built into Claude Code.
- When [`improve-prompt`](../improve-prompt/) is installed, it has a card on top. Its Run button puts `/improve-prompt` in your prompt box the same way.
- Tab or the arrow keys move between buttons. Esc closes the Deck.

## How a skill finds its section

Claude Code reports skills and slash commands as one list with a name, a description and a source, and no topics. The Deck sorts them with the word lists in [`hooks/sections.ts`](hooks/sections.ts): first by the plugin a skill comes from, then by the words of its name, then by its description. To move a skill or add a section, edit that file.

A skill listed under two names, such as `cloudflare:wrangler` and `plugin_cloudflare_cloudflare:wrangler`, is shown once.

## Install

```
/plugin install plugin-deck --marketplace jansenlazaro/plugins-lab
```
