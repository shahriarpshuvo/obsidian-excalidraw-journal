# Obsidian Excalidraw Journal

Paged notebooks for [Excalidraw](https://github.com/zsviczian/obsidian-excalidraw-plugin)
drawings in [Obsidian](https://obsidian.md). One page per screen, or a stack of pages you
scroll through, with a page bar, paper templates, thumbnails and PDF pages. The way a notes
app like GoodNotes works, inside Excalidraw.

It is a single Excalidraw Automate script, not a plugin. You drop one file into your vault
and set it as the startup script.

Built and tested on macOS with Obsidian 1.15 and the Excalidraw plugin 2.29.4. This is not
an official part of the Excalidraw plugin.

## What you get

- **Notebooks with pages.** A notebook is a normal Excalidraw drawing. Each page is a frame.
- **Two views.** One page per screen, or the pages stacked in a scrolling view.
- **Paper for every page.** Plain, ruled, dotted and grid. Dotted is the default.
- **A page bar** at the bottom of every notebook: previous, page number, next, add page,
  view, thumbnails and more.
- **A split add button.** The plus adds the paper you used last in that notebook. The arrow
  next to it lists the paper types and the PDF import.
- **Page thumbnails** in a sidebar on the left.
- **PDF pages** imported as notebook pages.
- **Safe deleting.** Select all and Backspace removes what is on the page, never the page.
- **Settings** for the notebook folder, page size, gap, default paper, default view and
  thumbnails.

## Requirements

- Obsidian on desktop. Only macOS has been tested.
- The Excalidraw plugin, version 2.29.0 or newer.

## Install

1. Download `excalidraw-notebooks.md` and `excalidraw-notebooks.svg` from the
   [`dist`](dist) folder.
2. Copy both files into your vault, in a subfolder of your Excalidraw Automate script
   folder. With the default script folder that is `Excalidraw/Scripts/Notebooks/`.
3. Open Obsidian settings, go to Excalidraw, find **Startup script** and pick
   `Notebooks/excalidraw-notebooks`.
4. Reload Obsidian, or turn the Excalidraw plugin off and on again.

To check it, open the command palette and search for `Notebooks`. The notebook commands are
listed there.

Running the script by hand from the command palette also works, but only until Obsidian
restarts. The startup script setting is what keeps it running.

## Use it

### Start a notebook

Run **Notebooks: New notebook**, type a name and press Create. The notebook is saved in the
folder from the settings. Open any notebook again later and the page bar comes back.

### Move between pages

- Use Previous and Next in the page bar.
- Scroll with the mouse wheel or trackpad over the page.
- Press Page Up or Page Down.
- Click the page number in the bar, or run **Notebooks: Go to page**, to jump to a page.

In the scrolling view the wheel scrolls as usual and the page number follows the page at
the top of the screen.

### Add a page

- The plus button adds a page after the one you are on, with the paper you used last in
  this notebook. A new notebook starts with dotted paper.
- The arrow next to the plus opens the page types: plain, ruled, dotted and grid. Pick one
  to add a page of that paper. The notebook remembers your choice.

### Change the paper of a page

Open the More button in the page bar, then choose **Change paper of this page**.

### Import PDF pages

Open the arrow next to the plus button and choose **Import PDF pages**. Pick a PDF from the
vault, then type the pages to import, for example `1-5` or `3, 7`. Leave the field empty for
every page. Each PDF page becomes a notebook page after the current one.

### Delete a page

Open the More button and choose **Delete page**. It asks first, and a notebook always keeps
at least one page.

### Settings

Open the More button and choose **Notebooks settings**, or run
**Notebooks: Open settings**.

| Setting | What it changes |
| --- | --- |
| Folder | Where new notebooks are saved |
| Page width, Page height | Size of new pages, in pixels |
| Gap between pages | Space between pages in the scrolling view |
| Default paper | Paper for new pages and for new notebooks |
| Default view | One page per screen, or scrolling pages |
| Show thumbnails | Show or hide the page list on the left |

### Commands

| Command | Action |
| --- | --- |
| Notebooks: New notebook | Ask for a name and create a notebook |
| Notebooks: Add page after this page | Add a page with the remembered paper |
| Notebooks: Delete this page | Ask, then delete the current page |
| Notebooks: Previous page | Go to the previous page |
| Notebooks: Next page | Go to the next page |
| Notebooks: Go to page | Ask for a page number |
| Notebooks: Toggle paged or scrolling view | Switch the view |
| Notebooks: Toggle page thumbnails | Show or hide the thumbnails |
| Notebooks: Change paper of this page | Pick a paper for the current page |
| Notebooks: Import PDF pages | Pick a PDF and a page range |
| Notebooks: Open settings | Open the settings |

Every command except New notebook, the two toggles and Open settings needs a notebook to
be open.

## How notebooks are stored

A notebook is a regular `*.excalidraw.md` file with `exn-notebook: true` in its front
matter. Pages are frames named `Page 1`, `Page 2` and so on, and the paper is a locked
image inside each frame. The remembered paper is stored on the pages, so it travels with
the file.

Pages are locked so that they cannot be removed by accident. To remove a page, use
**Delete page**. Everything else in Excalidraw keeps working in the same drawing.

## Development

The source is TypeScript in `src/scripts/excalidraw-notebooks/`:

- `model/` holds the rules for pages, notebooks and settings. Plain functions, no Obsidian.
- `paper/` builds the SVG for each paper type.
- `ui/` holds the page bar, the thumbnails, the settings form and the stylesheet.
- `runtime/` is the glue that talks to Obsidian and Excalidraw Automate.

It builds into one Markdown file that the Excalidraw Automate script engine runs. You need
Node 22.13 or newer.

```sh
npm install
```

| Command | What it does |
| --- | --- |
| `npm run check` | Typecheck and lint |
| `npm test` | Unit tests |
| `npm run build` | Bundle the script into `build/` |
| `npm run dist` | Build and copy the result into `dist/` |
| `npm run deploy -- <folder>` | Copy the build into a vault folder for testing |

`dist/` holds the files people install. Refresh it with `npm run dist` whenever the source
changes.

The workspace is based on the official
[Excalidraw Automate script template](https://github.com/zsviczian/ea-script-template).
Read [AUTHORING_GUIDE.md](AUTHORING_GUIDE.md) before changing the script, and
[CONTRIBUTING.md](CONTRIBUTING.md) for the repository conventions.

## License

AGPL-3.0. See [LICENSE](LICENSE).
