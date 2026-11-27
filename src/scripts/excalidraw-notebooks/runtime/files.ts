import type { TFile, WorkspaceLeaf } from "obsidian";
import { NOTEBOOK_FRONTMATTER_KEY } from "../types";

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
  window?: Pick<Window, "ExcalidrawAutomate" | "document">;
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

export function notebookTheme(bodyClass: string): "light" | "dark" {
  return /(?:^|\s)theme-dark(?:\s|$)/.test(bodyClass) ? "dark" : "light";
}

export function newNotebookName(now = new Date()): string {
  const pad = (value: number): string => String(value).padStart(2, "0");
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}.${pad(now.getMinutes())}.${pad(now.getSeconds())}`;
  return `Notebook ${date} ${time}`;
}

export function notebookPath(folder: string, title: string): string {
  const name = `${notebookFileName(title)}${drawingExtension}`;
  const normalized = normalizeFolder(folder);
  return normalized === "" ? name : `${normalized}/${name}`;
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

type ScriptWindow = Pick<Window, "ExcalidrawAutomate" | "document">;

function newWorkbench(plugin: unknown, win: ScriptWindow = window): ExcalidrawAutomate {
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
  folder: string,
  title: string,
  fill: (maker: ExcalidrawAutomate) => Promise<void>,
  deps: FileDeps = {},
): Promise<TFile> {
  const vault = vaultOf(deps);
  const target = normalizeFolder(folder);
  if (target !== "") {
    await ea.checkAndCreateFolder(target);
  }
  const path = availablePath(vault, notebookPath(target, title));
  const host = deps.window ?? window;
  const maker = newWorkbench(ea.plugin, host);
  if (maker.canvas) {
    maker.canvas.theme = notebookTheme(host.document.body.className);
  }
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
