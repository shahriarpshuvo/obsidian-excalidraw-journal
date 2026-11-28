# Publishing

There are two ways people get this script. Your own repository, and the Excalidraw
Script Store.

## 1. Your repository

People install the two files in [`dist`](dist):

- `excalidraw-notebooks.md` is the script.
- `excalidraw-notebooks.svg` is its icon in the script list.

`npm run dist` rebuilds them. Run it after every change to `src/` and commit the result
together with the source. The [README](README.md) has the install steps, and
`docs/preview.png` is the screenshot it shows.

## 2. Excalidraw Script Store

The Excalidraw plugin lists community scripts under **Install or update Excalidraw
Scripts**. A script gets there through a pull request to
[zsviczian/obsidian-excalidraw-plugin](https://github.com/zsviczian/obsidian-excalidraw-plugin).

1. Fork that repository and clone your fork.

2. Copy the built script and its icon in, under the name people will see:

   ```sh
   cp dist/excalidraw-notebooks.md "ea-scripts/Excalidraw Notebooks.md"
   cp dist/excalidraw-notebooks.svg "ea-scripts/Excalidraw Notebooks.svg"
   ```

3. Copy the preview image in. It is 800 by 450 pixels:

   ```sh
   cp docs/preview.png images/scripts-excalidraw-notebooks.png
   ```

4. Add one row to the table in `ea-scripts/README.md`, at its alphabetical
   place among the other `Excalidraw` scripts:

   ```markdown
   |[Excalidraw Notebooks](Excalidraw%20Notebooks.md)|Paged notebooks inside Excalidraw. One page per screen or a scrolling stack of pages, with a page bar, plain, ruled, dotted and grid paper, a thumbnail sidebar and PDF pages as notebook pages. "New notebook" sits in the Obsidian file menu next to New note, and a drawing can be turned into a notebook and back. Set it as the startup script once.|![](https://raw.githubusercontent.com/zsviczian/obsidian-excalidraw-plugin/master/images/scripts-excalidraw-notebooks.png)|[@shahriarpshuvo](https://github.com/shahriarpshuvo)|
   ```

5. Add an entry to `ea-scripts/index-new.md`. The list at the bottom is
   alphabetical. This one goes between **Excalidraw Collaboration Frame** and
   **Expand rectangles horizontally keep text centered**:

   ````markdown
   ## Excalidraw Notebooks

   ```excalidraw-script-install
   https://raw.githubusercontent.com/zsviczian/obsidian-excalidraw-plugin/master/ea-scripts/Excalidraw%20Notebooks.md
   ```

   <table><tr  valign='top'><td class="label">Author</td><td class="data"><a href='https://github.com/shahriarpshuvo'>@shahriarpshuvo</a></td></tr><tr valign='top'><td class="label">Source</td><td class="data"><a href='https://github.com/zsviczian/obsidian-excalidraw-plugin/blob/master/ea-scripts/Excalidraw%20Notebooks.md'>File on GitHub</a></td></tr><tr valign='top'><td class="label">Description</td><td class="data">Paged notebooks inside Excalidraw. One page per screen or a scrolling stack of pages, with a page bar, plain, ruled, dotted and grid paper, a thumbnail sidebar and PDF pages as notebook pages. "New notebook" sits in the Obsidian file menu next to New note, and a drawing can be turned into a notebook and back. Set it as the startup script once.<br><img src='https://raw.githubusercontent.com/zsviczian/obsidian-excalidraw-plugin/master/images/scripts-excalidraw-notebooks.png'></td></tr></table>
   ````

6. Add one object to the list in `ea-scripts/directory-info.json`. Use the time
   of your build in milliseconds:

   ```sh
   node -e "console.log(Date.now())"
   ```

   ```json
   { "fname": "Excalidraw Notebooks.md", "mtime": 1764250000000 }
   ```

7. Open the pull request with only these files in it. The title the maintainers
   ask for:

   ```
   feat(scripts): add Excalidraw Notebooks
   ```

The script was submitted on 28 November 2026 as
[pull request 3078](https://github.com/zsviczian/obsidian-excalidraw-plugin/pull/3078). The
pull request text is in [docs/script-store-pr.md](docs/script-store-pr.md).

For a later version, while that pull request is open, update the branch
`add-excalidraw-notebooks` on your fork of the plugin repository with the new build, refresh
the two `mtime` values in `ea-scripts/directory-info.json`, and push. Once the script is
merged, open a new pull request the same way and refresh the existing `mtime` values.

```sh
gh pr create --repo zsviczian/obsidian-excalidraw-plugin --base master --head shahriarpshuvo:add-excalidraw-notebooks --title "feat(scripts): add Excalidraw Notebooks" --body-file docs/script-store-pr.md
```

Optional: the top of `index-new.md` groups some scripts by topic, with their
icons. To list the script under **Utilities and Tools**, add this row to that
table:

```markdown
|<div><img src="https://raw.githubusercontent.com/zsviczian/obsidian-excalidraw-plugin/master/ea-scripts/Excalidraw%20Notebooks.svg"/></div>|[[#Excalidraw Notebooks]]|
```

## Things to know

- The script store installs into `Excalidraw/Scripts/Downloaded`. The script works from
  any folder. It asks once to be set as the startup script, and keeps running after that.
- The paper images are small SVG files kept once in `Notebook paper`, inside the folder
  where Obsidian puts new drawings.
- The plugin's contributing guide asks for a JSDoc comment on every function. This
  repository keeps its code comment free on purpose, so expect that remark in review.
- Before you open the pull request, run `npm run check` and `npm test`, and try the
  script once in Obsidian with the latest Excalidraw plugin.
