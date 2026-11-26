import type { TFile, WorkspaceLeaf } from "obsidian";
import { NOTEBOOK_FRONTMATTER_KEY } from "../types";
import type { NotebookSettings } from "../types";

const fileNameLimit = 120;
const headLimit = 400;
const drawingExtension = ".excalidraw.md";

export interface FileVault {
  cachedRead(file: TFile): Promise<string>;
  getAbstractFileByPath(path: string): unknown;
  getFileByPath(path: string): TFile | null;
}

export interface FileDeps {
  app?: { vault: FileVault };
  window?: Pick<Window, "ExcalidrawAutomate">;
}

type AutomationClass = new (plugin: unknown) => ExcalidrawAutomate;
type CreateParams = NonNullable<Parameters<ExcalidrawAutomate["create"]>[0]>;
type CreateWithExactPath = (params: CreateParams & { exactPath?: string }) => Promise<unknown>;

export function notebookFileName(title: string): string {
  const safe = title
    .replace(/[\\\/:*?"<>|]/g, "-")
    .trim()
    .replace(/\r\n?|\n/g, "-")
    .replace(/\s+/g, " ")
    .trim();
  const name = Array.from(safe).slice(0, fileNameLimit).join("").trim();
  return name === "" ? "Notebook" : name;
}

function isNotebookEntry(text: string): boolean {
  const separator = text.indexOf(":");
  if (separator === -1) {
    return false;
  }
  const key = text.slice(0, separator).trimEnd();
  const value = text
    .slice(separator + 1)
    .trim()
    .toLowerCase();
  return key === NOTEBOOK_FRONTMATTER_KEY && value === "true";
}

function headDeclaresNotebook(head: string): boolean {
  const lines = head.split(/\r?\n/);
  if (lines[0]?.trim() !== "---") {
    return false;
  }
  for (const line of lines.slice(1)) {
    const text = line.trim();
    if (text === "---") {
      return false;
    }
    if (isNotebookEntry(text)) {
      return true;
    }
  }
  return false;
}

function vaultOf(deps: FileDeps): FileVault {
  if (deps.app) {
    return deps.app.vault;
  }
  return app.vault as unknown as FileVault;
}

export async function isNotebookFile(file: TFile, deps: FileDeps = {}): Promise<boolean> {
  const head = (await vaultOf(deps).cachedRead(file)).slice(0, headLimit);
  return headDeclaresNotebook(head);
}

function normalizeFolder(folder: string): string {
  return folder
    .replace(/\\/g, "/")
    .split("/")
    .map((part) => part.trim())
    .filter(Boolean)
    .join("/");
}

export function notebookPath(folder: string, title: string): string {
  const name = `${notebookFileName(title)}${drawingExtension}`;
  const normalized = normalizeFolder(folder);
  return normalized === "" ? name : `${normalized}/${name}`;
}

export function notebookExists(vault: FileVault, folder: string, title: string): boolean {
  return vault.getAbstractFileByPath(notebookPath(folder, title)) !== null;
}

function availablePath(vault: FileVault, path: string): string {
  const stem = path.slice(0, -drawingExtension.length);
  for (let copy = 2; ; copy += 1) {
    if (!vault.getAbstractFileByPath(path)) {
      return path;
    }
    path = `${stem} ${copy}${drawingExtension}`;
  }
}

function newWorkbench(
  plugin: unknown,
  win: Pick<Window, "ExcalidrawAutomate"> = window,
): ExcalidrawAutomate {
  const Maker = (
    win.ExcalidrawAutomate as unknown as {
      constructor: AutomationClass;
    }
  ).constructor;
  return new Maker(plugin);
}

// eslint-disable-next-line max-params
export async function createNotebook(
  ea: ExcalidrawAutomate,
  settings: NotebookSettings,
  title: string,
  fill: (maker: ExcalidrawAutomate) => Promise<void>,
  deps: FileDeps = {},
): Promise<TFile> {
  const vault = vaultOf(deps);
  const folder = normalizeFolder(settings.folder);
  if (folder !== "") {
    await ea.checkAndCreateFolder(folder);
  }
  const path = availablePath(vault, notebookPath(folder, title));
  const maker = newWorkbench(ea.plugin, deps.window);
  try {
    await fill(maker);
    await (maker.create as unknown as CreateWithExactPath)({
      exactPath: path,
      frontmatterKeys: {
        "excalidraw-plugin": "parsed",
        [NOTEBOOK_FRONTMATTER_KEY]: "true",
      },
      silent: true,
    });
  } finally {
    maker.clear();
  }
  const file = vault.getFileByPath(path);
  if (!file) {
    throw new Error(`Notebook file was not created: ${path}`);
  }
  return file;
}

export async function openInNewTab(file: TFile): Promise<WorkspaceLeaf> {
  const leaf = app.workspace.getLeaf("tab");
  await leaf.openFile(file);
  return leaf;
}
