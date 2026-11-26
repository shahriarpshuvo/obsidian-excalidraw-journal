# Repository-specific guidance

This repository ships one script: Obsidian Excalidraw Journal, in
`src/scripts/excalidraw-notebooks/`.

## Layout

- `model/` holds the rules for pages, notebooks and settings. Plain functions, no Obsidian
  and no DOM, so they run in the unit tests.
- `paper/` builds the SVG for each paper type.
- `ui/` holds the page bar, the thumbnails, the settings form and the stylesheet. They are
  built from a small `UiKit` (`doc` and `setIcon`) so they also run in the harness under
  `tests/ui-harness/`.
- `runtime/` is the glue that talks to Obsidian and Excalidraw Automate. Anything that
  touches `app`, `ea` or a live view lives here.

## Rules

- The stylesheet in `ui/styles.ts` uses Obsidian variables only. `ui/styles.test.ts` checks
  it, along with the class prefix `exn-`.
- A page is a locked frame. Select all is scoped to the content of the page. Nothing removes
  a page frame except the delete flow, and that flow asks first.
- Settings are loaded and saved through `runtime/settings.ts`.
- The remembered paper is stored on the page frames (`customData`), never in the plugin
  settings, so it travels with the notebook file.

## Testing

`npm test` runs the unit tests. Layout, theme colors, viewport locking and the Excalidraw
hooks are not covered by them. Check those in the real Obsidian app, in the light and the
dark theme, with a narrow and a wide pane.

## Publication

`npm run dist` refreshes `dist/`, the files people install. Refresh it whenever `src/`
changes and commit it together with the source.
