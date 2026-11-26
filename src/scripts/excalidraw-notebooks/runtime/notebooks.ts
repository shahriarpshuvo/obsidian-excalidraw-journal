import type { Menu, TFile } from "obsidian";
import { normalizeSettings, pageFrameName, paperLabel } from "../model/notebook";
import type { NotebookSettings, PaperKind } from "../types";
import { NotebookController } from "./controller";
import type { ControllerHost } from "./controller";
import { openSettingsDialog, openTextDialog, pickPdf } from "./dialogs";
import { createNotebook, isNotebookFile, notebookExists, openInNewTab } from "./files";
import type { FileVault } from "./files";
import { addPageFrame } from "./io";
import {
  clearFileOpenHook,
  commandRegistry,
  delay,
  liveView,
  pluginInternals,
  submenuOf,
} from "./internal";
import type { NotebookView } from "./internal";
import { parsePageRange } from "./pageRange";
import { readPdfPages } from "./pdf";
import { loadSettings, saveSettings } from "./settings";

const COMMAND_PREFIX = "exn-";
const MOUNT_TIMEOUT = 6000;
const PAPER_LABELS: ReadonlyArray<readonly [string, PaperKind]> = [
  ["Plain", "plain"],
  ["Ruled", "ruled"],
  ["Dotted", "dotted"],
  ["Grid", "grid"],
];

type Command = readonly [id: string, name: string, callback: () => void];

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

const notebookNameError = (vault: FileVault, folder: string, text: string): string | null => {
  if (text.trim() === "") {
    return "Enter a name for the notebook.";
  }
  return notebookExists(vault, folder, text) ? "A notebook with this name already exists." : null;
};

export class NotebookApp implements ControllerHost {
  private settingsValue: NotebookSettings;
  private readonly controllers = new Map<NotebookView, NotebookController>();
  private readonly pending = new Map<NotebookView, TFile>();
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
    const launch = (task: () => Promise<void>) => (): void => {
      void task();
    };
    const onActive = (task: (controller: NotebookController) => Promise<void>) => (): void => {
      const controller = this.active();
      if (!controller) {
        new this.gea.obsidian.Notice("Open a notebook first, then run the command again.");
        return;
      }
      void task(controller);
    };
    return [
      ["new-notebook", "Notebooks: New notebook", launch(() => this.newNotebook())],
      ["add-page", "Notebooks: Add page after this page", onActive((c) => c.addPage())],
      ["delete-page", "Notebooks: Delete this page", onActive((c) => c.deletePage())],
      ["previous-page", "Notebooks: Previous page", onActive((c) => c.step(-1))],
      ["next-page", "Notebooks: Next page", onActive((c) => c.step(1))],
      ["go-to-page", "Notebooks: Go to page", onActive((c) => this.goToPage(c))],
      [
        "toggle-view-mode",
        "Notebooks: Toggle paged or scrolling view",
        launch(() => this.toggleViewMode()),
      ],
      [
        "toggle-thumbnails",
        "Notebooks: Toggle page thumbnails",
        launch(() => this.toggleThumbnails()),
      ],
      [
        "change-paper",
        "Notebooks: Change paper of this page",
        onActive((c) => this.changePaper(c)),
      ],
      ["import-pdf", "Notebooks: Import PDF pages", onActive((c) => this.importPdf(c))],
      ["settings", "Notebooks: Open settings", () => this.openSettings()],
    ];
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
      this.addPageItems(menu, controller);
      menu.addSeparator();
      this.addViewItems(menu);
    });
  }

  openPageTypeMenu(controller: NotebookController, anchor: HTMLElement): void {
    const current = controller.paperToAdd();
    this.showMenu(anchor, "start", (menu) => {
      for (const [label, kind] of PAPER_LABELS) {
        menu.addItem((item) => {
          item
            .setTitle(`Add ${label.toLowerCase()} page`)
            .setChecked(kind === current)
            .onClick(() => {
              void controller.addPageWith(kind);
            });
        });
      }
      menu.addSeparator();
      menu.addItem((item) =>
        item.setTitle("Import PDF pages").onClick(() => {
          void this.importPdf(controller);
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

  private addItem(menu: Menu, icon: string, title: string, run: () => void): void {
    menu.addItem((item) => {
      item.setIcon(icon).setTitle(title).onClick(run);
    });
  }

  private addPageItems(menu: Menu, controller: NotebookController): void {
    this.addItem(menu, "file-digit", "Go to page", () => {
      void this.goToPage(controller);
    });
    this.addItem(
      menu,
      "plus",
      `Add ${paperLabel(controller.paperToAdd()).toLowerCase()} page after this page`,
      () => {
        void controller.addPage();
      },
    );
    this.addItem(menu, "file-up", "Import PDF pages", () => {
      void this.importPdf(controller);
    });
    menu.addSeparator();
    menu.addItem((item) => {
      item.setIcon("sticky-note").setTitle("Change paper of this page");
      const submenu = submenuOf(item);
      submenu.setUseNativeMenu(false);
      for (const [label, kind] of PAPER_LABELS) {
        submenu.addItem((paper) =>
          paper.setTitle(label).onClick(() => {
            void controller.setPaper(kind);
          }),
        );
      }
    });
    menu.addSeparator();
    this.addItem(menu, "trash-2", `Delete page ${controller.pageNumber}`, () => {
      void controller.deletePage();
    });
  }

  private addViewItems(menu: Menu): void {
    const paged = this.settingsValue.viewMode === "paged";
    this.addItem(
      menu,
      paged ? "gallery-vertical" : "book-open",
      paged ? "Switch to scrolling view" : "Switch to paged view",
      () => {
        void this.toggleViewMode();
      },
    );
    const shown = this.settingsValue.showThumbnails;
    this.addItem(
      menu,
      "panel-left",
      shown ? "Hide page thumbnails" : "Show page thumbnails",
      () => {
        void this.toggleThumbnails();
      },
    );
    this.addItem(menu, "settings", "Notebooks settings", () => this.openSettings());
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
      PAPER_LABELS.map(([label]) => label),
      PAPER_LABELS.map(([, paper]) => paper),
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

  async newNotebook(): Promise<void> {
    const ob = this.gea.obsidian;
    const settings = this.settingsValue;
    const title = await openTextDialog(ob, {
      title: "New notebook",
      label: "Notebook name",
      value: "Notebook",
      submitLabel: "Create",
      validate: (text) => notebookNameError(this.gea.plugin.app.vault, settings.folder, text),
    });
    if (title === null) {
      return;
    }
    try {
      const file = await createNotebook(this.gea, settings, title, async (maker) => {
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
