import type { EventRef, Menu, MenuItem, TAbstractFile, TFile } from "obsidian";
import { isPageFrame, normalizeSettings, pageFrameName } from "../model/notebook";
import { NOTEBOOK_FRONTMATTER_KEY } from "../types";
import type { NotebookSettings } from "../types";
import { NotebookController } from "./controller";
import type { ControllerHost } from "./controller";
import { openConfirm, openSettingsDialog, openTextDialog, pickPdf } from "./dialogs";
import { contentBounds, unwrapPages, wrapIntoPage, wrapPage } from "./convert";
import { createNotebook, isNotebookFile, newNotebookName, openInNewTab } from "./files";
import { addPageFrame, liveElements } from "./io";
import {
  clearFileOpenHook,
  commandRegistry,
  delay,
  liveView,
  newEa,
  placeAfterNewNote,
  releaseViewport,
  pluginInternals,
  viewLocked,
} from "./internal";
import type { NotebookView } from "./internal";
import { fillMenu, moreMenu, PAPER_NAMES, pageTypeMenu } from "./menus";
import { parsePageRange } from "./pageRange";
import { readPdfPages } from "./pdf";
import { loadSettings, saveSettings } from "./settings";

const COMMAND_PREFIX = "exn-";
const MOUNT_TIMEOUT = 6000;
const SCENE_TIMEOUT = 8000;
const POLL_DELAY = 100;
const DRAWING_PATH = /\.excalidraw\.md$/i;

type Command = readonly [id: string, name: string, callback: () => void];
type Launch = (task: () => Promise<void>) => () => void;
type OnActive = (task: (controller: NotebookController) => Promise<void>) => () => void;

const describeError = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const rangePlaceholder = (count: number): string => {
  if (count <= 1) {
    return "All 1 page";
  }
  const example =
    count >= 12 ? "1-10 or 3, 7, 12" : count === 2 ? "1 or 2" : `1-${count - 1} or ${count}`;
  return `All ${count} pages, or for example ${example}`;
};

const parentFolder = (path: string): string => {
  const cut = path.lastIndexOf("/");
  return cut < 0 ? "" : path.slice(0, cut);
};

const markedAsNotebook = (cache: { frontmatter?: Record<string, unknown> } | null): boolean => {
  const value = cache?.frontmatter?.[NOTEBOOK_FRONTMATTER_KEY];
  return value === true || value === "true";
};

const commandsFor = (app: NotebookApp, launch: Launch, onActive: OnActive): Command[] => [
  ["new-notebook", "Notebooks: New notebook", launch(() => app.newNotebook())],
  ["add-page", "Notebooks: Add page after this page", onActive((c) => c.addPage())],
  ["delete-page", "Notebooks: Delete this page", onActive((c) => c.deletePage())],
  ["previous-page", "Notebooks: Previous page", onActive((c) => c.step(-1))],
  ["next-page", "Notebooks: Next page", onActive((c) => c.step(1))],
  ["go-to-page", "Notebooks: Go to page", onActive((c) => app.goToPage(c))],
  [
    "toggle-view-mode",
    "Notebooks: Toggle paged or scrolling view",
    launch(() => app.toggleViewMode()),
  ],
  ["toggle-thumbnails", "Notebooks: Toggle page thumbnails", launch(() => app.toggleThumbnails())],
  ["change-paper", "Notebooks: Change paper of this page", onActive((c) => app.changePaper(c))],
  ["import-pdf", "Notebooks: Import PDF pages", onActive((c) => app.importPdf(c))],
  [
    "turn-into-notebook",
    "Notebooks: Turn this drawing into a notebook",
    () => app.turnActiveIntoNotebook(),
  ],
  [
    "turn-into-drawing",
    "Notebooks: Turn this notebook into a drawing",
    onActive((c) => app.switchType(c.file)),
  ],
  ["settings", "Notebooks: Open settings", () => app.openSettings()],
];

const sceneReady = (view: NotebookView): boolean => {
  const live = liveView(view);
  return live._loaded === true && Boolean(live.excalidrawAPI);
};

const sceneHasPage = (view: NotebookView): boolean => {
  const api = liveView(view).excalidrawAPI;
  if (!api) {
    return false;
  }
  return api.getSceneElements().some((element) => !element.isDeleted && isPageFrame(element));
};

export class NotebookApp implements ControllerHost {
  private settingsValue: NotebookSettings;
  private readonly controllers = new Map<NotebookView, NotebookController>();
  private readonly pending = new Map<NotebookView, TFile>();
  private fileMenu: EventRef | null = null;
  private disposed = false;

  private readonly fileOpenHook = async (data: {
    view: NotebookView;
    excalidrawFile: TFile;
  }): Promise<void> => {
    await this.attach(data.view, data.excalidrawFile);
  };

  constructor(
    readonly gea: ExcalidrawAutomate,
    private readonly utils: ScriptUtils,
  ) {
    this.settingsValue = loadSettings(gea);
  }

  settings(): NotebookSettings {
    return this.settingsValue;
  }

  async start(): Promise<void> {
    this.gea.onFileOpenHook = this.fileOpenHook;
    this.registerCommands();
    this.fileMenu = this.gea.plugin.app.workspace.on("file-menu", (menu, file) =>
      this.addFileMenuItems(menu, file),
    );
    for (const leaf of this.gea.plugin.app.workspace.getLeavesOfType("excalidraw")) {
      const view = leaf.view as unknown as NotebookView;
      const file = liveView(view).file;
      if (file) {
        await this.attach(view, file);
      }
    }
  }

  dispose(): void {
    this.disposed = true;
    if (this.gea.onFileOpenHook === this.fileOpenHook) {
      clearFileOpenHook(this.gea);
    }
    if (this.fileMenu) {
      this.gea.plugin.app.workspace.offref(this.fileMenu);
      this.fileMenu = null;
    }
    for (const controller of [...this.controllers.values()]) {
      controller.dispose(false);
    }
    this.controllers.clear();
  }

  active(): NotebookController | null {
    const leaf = this.gea.plugin.app.workspace.activeLeaf;
    const view = leaf?.view;
    if (!view) {
      return null;
    }
    return this.controllers.get(view as unknown as NotebookView) ?? null;
  }

  async attach(view: NotebookView, file: TFile): Promise<void> {
    const existing = this.controllers.get(view);
    if (existing) {
      if (existing.file === file) {
        return;
      }
      this.controllers.delete(view);
      existing.dispose();
    }
    if (this.disposed || this.pending.get(view) === file) {
      return;
    }
    this.pending.set(view, file);
    try {
      if (!(await isNotebookFile(file))) {
        return;
      }
      const controller = await NotebookController.open(this, view, file);
      if (controller && !this.disposed) {
        this.controllers.set(view, controller);
      }
    } finally {
      this.pending.delete(view);
    }
  }

  detach(view: NotebookView): void {
    const controller = this.controllers.get(view);
    if (controller) {
      this.controllers.delete(view);
      controller.dispose(false);
    }
  }

  fileOpened(view: NotebookView, file: TFile): void {
    void this.attach(view, file);
  }

  private registerCommands(): void {
    const plugin = pluginInternals(this.gea);
    for (const [id, name, callback] of this.commandTable()) {
      const command = plugin.addCommand({ id: `${COMMAND_PREFIX}${id}`, name, callback });
      this.gea.registerCleanup(() => {
        if (command.id) {
          commandRegistry(this.gea).removeCommand(command.id);
        }
      });
    }
  }

  private commandTable(): Command[] {
    const onActive: OnActive = (task) => (): void => {
      const controller = this.active();
      if (!controller) {
        new this.gea.obsidian.Notice("Open a notebook first, then run the command again.");
        return;
      }
      void task(controller);
    };
    const launch: Launch = (task) => (): void => {
      void task();
    };
    return commandsFor(this, launch, onActive);
  }

  async toggleViewMode(): Promise<void> {
    const next = this.settingsValue.viewMode === "paged" ? "scroll" : "paged";
    await this.updateSettings({ viewMode: next });
  }

  async toggleThumbnails(): Promise<void> {
    await this.updateSettings({ showThumbnails: !this.settingsValue.showThumbnails });
  }

  private async updateSettings(patch: Partial<NotebookSettings>): Promise<void> {
    this.settingsValue = normalizeSettings({ ...this.settingsValue, ...patch });
    await saveSettings(this.gea, this.settingsValue);
    for (const controller of this.controllers.values()) {
      await controller.applySettings();
    }
  }

  openSettings(): void {
    const ob = this.gea.obsidian;
    openSettingsDialog(
      ob,
      { doc: document, setIcon: (el, icon) => ob.setIcon(el, icon) },
      this.settingsValue,
      async (next) => {
        this.settingsValue = normalizeSettings(next);
        await saveSettings(this.gea, this.settingsValue);
        for (const controller of this.controllers.values()) {
          await controller.applySettings();
        }
      },
    );
  }

  openMenu(controller: NotebookController, anchor: HTMLElement): void {
    this.showMenu(anchor, "center", (menu) => {
      fillMenu(
        menu,
        moreMenu(controller.pageNumber, {
          goToPage: () => {
            void this.goToPage(controller);
          },
          importPdf: () => {
            void this.importPdf(controller);
          },
          setPaper: (kind) => {
            void controller.setPaper(kind);
          },
          deletePage: () => {
            void controller.deletePage();
          },
          turnIntoDrawing: () => {
            void this.switchType(controller.file);
          },
          openSettings: () => this.openSettings(),
        }),
      );
    });
  }

  openPageTypeMenu(controller: NotebookController, anchor: HTMLElement): void {
    this.showMenu(anchor, "start", (menu) => {
      fillMenu(
        menu,
        pageTypeMenu(controller.paperToAdd(), {
          addPage: (kind) => {
            void controller.addPageWith(kind);
          },
          importPdf: () => {
            void this.importPdf(controller);
          },
        }),
      );
    });
  }

  private showMenu(
    anchor: HTMLElement,
    align: "start" | "center",
    build: (menu: Menu) => void,
  ): void {
    const rect = anchor.getBoundingClientRect();
    const x = align === "center" ? rect.left + rect.width / 2 : rect.left;
    anchor.ownerDocument.defaultView?.setTimeout(() => {
      if (this.disposed) {
        return;
      }
      const menu = new this.gea.obsidian.Menu();
      menu.setUseNativeMenu(false);
      build(menu);
      menu.showAtPosition({ x, y: rect.top - 8 });
    }, 0);
  }

  async goToPage(controller: NotebookController): Promise<void> {
    const count = controller.pageCount;
    const value = await openTextDialog(this.gea.obsidian, {
      title: "Go to page",
      label: `Page, from 1 to ${count}`,
      value: String(controller.pageNumber),
      submitLabel: "Go",
      validate: (text) => {
        const page = Number(text.trim());
        return Number.isInteger(page) && page >= 1 && page <= count
          ? null
          : `Enter a whole number from 1 to ${count}.`;
      },
    });
    if (value === null) {
      return;
    }
    await controller.showPage(Number(value), true);
  }

  async changePaper(controller: NotebookController): Promise<void> {
    const kind = await this.utils.suggester(
      PAPER_NAMES.map(([label]) => label),
      PAPER_NAMES.map(([, paper]) => paper),
      "Paper for this page",
    );
    if (kind) {
      await controller.setPaper(kind);
    }
  }

  async importPdf(controller: NotebookController): Promise<void> {
    const file = await pickPdf(this.gea.obsidian);
    if (!file) {
      return;
    }
    const count = (await readPdfPages(file)).length;
    const range = await openTextDialog(this.gea.obsidian, {
      title: "Import PDF pages",
      description: `${file.name} has ${count === 1 ? "1 page" : `${count} pages`}. Each imported page becomes a notebook page after page ${controller.pageNumber}.`,
      label: "Pages to import",
      value: "",
      placeholder: rangePlaceholder(count),
      submitLabel: "Import",
      validate: (text) => parsePageRange(text, count).error,
    });
    if (range === null) {
      return;
    }
    await controller.importPdf(file, parsePageRange(range, count).pages);
  }

  async newNotebook(folder: string | null = null): Promise<void> {
    const ob = this.gea.obsidian;
    const settings = this.settingsValue;
    const target = folder ?? pluginInternals(this.gea).settings.folder ?? "";
    try {
      const file = await createNotebook(this.gea, target, newNotebookName(), async (maker) => {
        addPageFrame(
          maker,
          {
            x: 0,
            y: 0,
            width: settings.pageWidth,
            height: settings.pageHeight,
            name: pageFrameName(1),
          },
          { paper: settings.paper, seq: 1 },
        );
      });
      const leaf = await openInNewTab(file);
      const controller = await this.waitForController(leaf.view as unknown as NotebookView);
      if (controller) {
        await controller.ensurePaper();
        await controller.showPage(1, false);
      }
    } catch (error) {
      new ob.Notice(`Excalidraw Notebooks: ${describeError(error)}`, 6000);
    }
  }

  private addFileMenuItems(menu: Menu, file: TAbstractFile | null): void {
    const ob = this.gea.obsidian;
    const folder =
      file instanceof ob.TFolder
        ? file.path
        : file instanceof ob.TFile
          ? parentFolder(file.path)
          : null;
    let create: MenuItem | undefined;
    menu.addItem((item) => {
      create = item;
      item
        .setSection("action-primary")
        .setTitle("New notebook")
        .setIcon("notebook")
        .onClick(() => {
          void this.newNotebook(folder);
        });
    });
    if (create) {
      placeAfterNewNote(menu, create);
    }
    if (file instanceof ob.TFile && DRAWING_PATH.test(file.path)) {
      const notebook = markedAsNotebook(this.gea.plugin.app.metadataCache.getFileCache(file));
      menu.addItem((item) =>
        item.setTitle(notebook ? "Turn into a drawing" : "Turn into a notebook").onClick(() => {
          void this.switchType(file);
        }),
      );
    }
  }

  turnActiveIntoNotebook(): void {
    if (this.active()) {
      new this.gea.obsidian.Notice("This drawing is already a notebook.");
      return;
    }
    const view = this.gea.plugin.app.workspace.activeLeaf?.view as NotebookView | undefined;
    const live = view ? liveView(view) : null;
    const file = live?.getViewType?.() === "excalidraw" ? live.file : null;
    if (!file) {
      new this.gea.obsidian.Notice("Open a drawing first, then run the command again.");
      return;
    }
    void this.switchType(file);
  }

  async switchType(file: TFile): Promise<void> {
    try {
      if (await isNotebookFile(file)) {
        await this.notebookToDrawing(file);
      } else {
        await this.drawingToNotebook(file);
      }
    } catch (error) {
      new this.gea.obsidian.Notice(`Excalidraw Notebooks: ${describeError(error)}`, 6000);
    }
  }

  private async drawingToNotebook(file: TFile): Promise<void> {
    const view = await this.openDrawing(file);
    if (!view || this.controllers.has(view)) {
      return;
    }
    const ready = await this.waitFor(() => sceneReady(view));
    if (!ready) {
      throw new Error("The drawing did not finish opening.");
    }
    const settings = this.settingsValue;
    const ea = newEa(this.gea, view);
    try {
      const elements = liveElements(ea);
      const page = { width: settings.pageWidth, height: settings.pageHeight };
      await wrapIntoPage(ea, elements, wrapPage(contentBounds(elements), page), settings.paper);
    } finally {
      ea.destroy();
    }
    await this.saveView(view);
    await this.markNotebook(file, true);
    await this.waitFor(async () => {
      const cache = this.gea.plugin.app.metadataCache.getFileCache(file);
      return markedAsNotebook(cache) && this.sceneSettled(view) && sceneHasPage(view);
    });
    await this.attach(view, file);
  }

  private async notebookToDrawing(file: TFile): Promise<void> {
    const view = await this.openDrawing(file);
    if (!view) {
      return;
    }
    const controller = await this.waitFor(() => this.controllers.get(view));
    if (!controller) {
      throw new Error("The notebook did not finish opening.");
    }
    const ok = await openConfirm(this.gea.obsidian, {
      title: "Turn this notebook into a drawing?",
      message:
        "The pages and their paper will be removed. Everything drawn on them stays where it is. You can turn it back into a notebook later.",
      actionLabel: "Turn into drawing",
    });
    if (!ok) {
      return;
    }
    const parts = controller.pageParts();
    this.release(view);
    const ea = newEa(this.gea, view);
    try {
      await unwrapPages(ea, parts);
    } finally {
      ea.destroy();
    }
    await this.saveView(view);
    await this.markNotebook(file, false);
    await this.waitFor(async () => {
      const cache = this.gea.plugin.app.metadataCache.getFileCache(file);
      if (markedAsNotebook(cache) || !this.sceneSettled(view)) {
        return false;
      }
      if (viewLocked(view)) {
        releaseViewport(liveView(view).excalidrawAPI);
        return false;
      }
      return true;
    });
  }

  private release(view: NotebookView): void {
    const controller = this.controllers.get(view);
    if (controller) {
      this.controllers.delete(view);
      controller.dispose();
    }
  }

  private async openDrawing(file: TFile): Promise<NotebookView | null> {
    const workspace = this.gea.plugin.app.workspace;
    const open = workspace
      .getLeavesOfType("excalidraw")
      .find((leaf) => liveView(leaf.view as unknown as NotebookView).file === file);
    const leaf = open ?? workspace.getLeaf("tab");
    if (!open) {
      await leaf.openFile(file);
    }
    const view = leaf.view as unknown as NotebookView;
    return liveView(view).file === file ? view : null;
  }

  private sceneSettled(view: NotebookView): boolean {
    const live = liveView(view);
    return sceneReady(view) && live.isDirty?.() !== true && live.isPersistenceBusy?.() !== true;
  }

  private async saveView(view: NotebookView): Promise<void> {
    await liveView(view).save?.();
    await this.waitFor(() => this.sceneSettled(view));
  }

  private async markNotebook(file: TFile, notebook: boolean): Promise<void> {
    await this.gea.plugin.app.fileManager.processFrontMatter(file, (frontmatter) => {
      if (notebook) {
        frontmatter[NOTEBOOK_FRONTMATTER_KEY] = true;
      } else {
        delete frontmatter[NOTEBOOK_FRONTMATTER_KEY];
      }
    });
  }

  private async waitFor<T>(probe: () => T | Promise<T>): Promise<T | null> {
    const deadline = Date.now() + SCENE_TIMEOUT;
    while (Date.now() < deadline) {
      const found = await probe();
      if (found) {
        return found;
      }
      await delay(POLL_DELAY);
    }
    return null;
  }

  private async waitForController(view: NotebookView): Promise<NotebookController | null> {
    const deadline = Date.now() + MOUNT_TIMEOUT;
    while (Date.now() < deadline) {
      const controller = this.controllers.get(view);
      if (controller) {
        return controller;
      }
      await delay(100);
    }
    return null;
  }
}
