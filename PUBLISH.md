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
2. Copy the built script in, under the name people will see:

   ```sh
   cp dist/excalidraw-notebooks.md "ea-scripts/Excalidraw Notebooks.md"
   ```

3. Copy the preview image in. It should be 800 by 450 pixels:

   ```sh
   cp docs/preview.png images/scripts-excalidraw-notebooks.png
   ```

4. Add one row to the table in `ea-scripts/README.md`. Alphabetical order is not
   required, most people add at the top:

   ```markdown
   |[Excalidraw Notebooks](Excalidraw%20Notebooks.md)|Paged notebooks inside Excalidraw. One page per screen or a scrolling stack of pages, with a page bar, plain, ruled, dotted and grid paper, a thumbnail sidebar and PDF pages as notebook pages. "New notebook" sits in the file menu next to New note, and a drawing can be turned into a notebook and back. Set it as the startup script once.|![](https://raw.githubusercontent.com/zsviczian/obsidian-excalidraw-plugin/master/images/scripts-excalidraw-notebooks.png)|[@shahriarpshuvo](https://github.com/shahriarpshuvo)|
   ```

5. Add an entry to `ea-scripts/index-new.md`:

   ```markdown
   ### Excalidraw Notebooks

   Paged notebooks inside Excalidraw. **New notebook** in the file menu, right under New note, creates one. See one page per screen or a scrolling stack of pages. A page bar turns pages and adds plain, ruled, dotted or grid paper, a sidebar shows thumbnails, and PDF pages can be imported as notebook pages. A drawing can be turned into a notebook and back. After installing, set it as the startup script in the Excalidraw settings, under Excalidraw Automate.

   ![preview](images/scripts-excalidraw-notebooks.png)
   ```

6. Add one object to the list in `ea-scripts/directory-info.json`. Use the time of your
   build in milliseconds:

   ```sh
   node -e "console.log(Date.now())"
   ```

   ```json
   { "fname": "Excalidraw Notebooks.md", "mtime": 1764250000000 }
   ```

7. Open the pull request with only these files in it. The title the maintainers ask for:

   ```
   feat(scripts): add Excalidraw Notebooks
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
