import { buildPaperSvg, NOTEBOOK_PAPER_COLORS } from "../paper/paper";
import type { PaperKind, Size } from "../types";
import { pluginInternals } from "./internal";

export const PAPER_FOLDER_NAME = "Notebook paper";

interface PaperFile {
  path: string;
}

interface PaperVault {
  getAbstractFileByPath(path: string): PaperFile | null;
  cachedRead(file: PaperFile): Promise<string>;
  createFolder(path: string): Promise<unknown>;
  create(path: string, data: string): Promise<unknown>;
  modify(file: PaperFile, data: string): Promise<unknown>;
}

const number = (value: number): string => String(Math.round(value * 100) / 100);

export function paperFilePath(folder: string, kind: PaperKind, size: Size): string {
  const base = folder.trim().replace(/^\/+|\/+$/g, "");
  const file = `${kind}-${number(size.width)}x${number(size.height)}.svg`;
  return base === "" ? `${PAPER_FOLDER_NAME}/${file}` : `${base}/${PAPER_FOLDER_NAME}/${file}`;
}

async function mkdir(vault: PaperVault, folder: string): Promise<void> {
  let at = "";
  for (const part of folder.split("/").filter(Boolean)) {
    at = at === "" ? part : `${at}/${part}`;
    if (!vault.getAbstractFileByPath(at)) {
      await vault.createFolder(at).catch(() => undefined);
    }
  }
}

export async function ensurePaperFile(
  vault: PaperVault,
  path: string,
  svg: string,
): Promise<string> {
  const existing = vault.getAbstractFileByPath(path);
  if (existing) {
    if ((await vault.cachedRead(existing)) !== svg) {
      await vault.modify(existing, svg);
    }
    return path;
  }
  const cut = path.lastIndexOf("/");
  if (cut > 0) {
    await mkdir(vault, path.slice(0, cut));
  }
  await vault.create(path, svg);
  return path;
}

export async function paperSource(
  ea: ExcalidrawAutomate,
  kind: PaperKind,
  size: Size,
): Promise<string | null> {
  const svg = buildPaperSvg(kind, size.width, size.height, NOTEBOOK_PAPER_COLORS);
  if (!svg) {
    return null;
  }
  const vault = ea.plugin.app.vault as unknown as PaperVault;
  const folder = pluginInternals(ea).settings.folder ?? "";
  return ensurePaperFile(vault, paperFilePath(folder, kind, size), svg);
}
