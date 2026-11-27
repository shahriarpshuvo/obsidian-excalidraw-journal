## What this adds

Excalidraw Notebooks, a startup script that turns Excalidraw drawings into paged notebooks.

- One page per screen, or a scrolling stack of pages, with a page bar
- Plain, ruled, dotted and grid paper, a thumbnail sidebar, PDF pages as notebook pages
- "New notebook" in the Obsidian file menu, right after New note
- A drawing can be turned into a notebook and back

## Files

- `ea-scripts/Excalidraw Notebooks.md` and `Excalidraw Notebooks.svg`: the built script and
  its icon
- `images/scripts-excalidraw-notebooks.png`: preview, 800 by 450
- `ea-scripts/README.md`, `ea-scripts/index-new.md`, `ea-scripts/directory-info.json`:
  entries for the new script

## Checklist

- [x] `npm run check` passes with no errors
- [ ] Every function has a JSDoc comment. Not done on purpose, the source is kept comment
      free
- [ ] No UI strings are hard-coded inside script logic. The script is English only
- [x] Script tested in Obsidian 1.15.1 on macOS against the Excalidraw plugin 2.29.4
- [x] Preview image follows the naming policy

Source and development: https://github.com/shahriarpshuvo/obsidian-excalidraw-journal
