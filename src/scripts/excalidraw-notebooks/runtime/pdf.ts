import type { TFile } from "obsidian";
import type { FrameSpec, Size } from "../types";

const pdfPageMargin = 24;

export interface PdfPageInfo {
  number: number;
  width: number;
  height: number;
  rotation: number;
}

export interface Rect extends Size {
  x: number;
  y: number;
}

export interface PdfDeps {
  app?: { vault: { readBinary(file: TFile): Promise<ArrayBuffer> } };
  window?: Pick<Window, "pdfjsLib">;
}

function hasUsableSize(box: Size): boolean {
  return (
    Number.isFinite(box.width) && Number.isFinite(box.height) && box.width > 0 && box.height > 0
  );
}

export function fitInside(area: Rect, box: Size, margin: number): Rect {
  const innerWidth = Math.max(0, area.width - 2 * margin);
  const innerHeight = Math.max(0, area.height - 2 * margin);
  let width = innerWidth;
  let height = innerHeight;
  if (hasUsableSize(box)) {
    height = (width * box.height) / box.width;
    if (height > innerHeight) {
      height = innerHeight;
      width = (height * box.width) / box.height;
    }
  }
  return {
    x: area.x + (area.width - width) / 2,
    y: area.y + (area.height - height) / 2,
    width,
    height,
  };
}

export async function readPdfPages(file: TFile, deps: PdfDeps = {}): Promise<PdfPageInfo[]> {
  const lib = (deps.window ?? window).pdfjsLib;
  if (!lib) {
    throw new Error("The PDF reader is not available in this window.");
  }
  const data = new Uint8Array(await (deps.app ?? app).vault.readBinary(file));
  const doc = await lib.getDocument({ data }).promise;
  try {
    const pages: PdfPageInfo[] = [];
    for (let number = 1; number <= doc.numPages; number += 1) {
      const page = await doc.getPage(number);
      const viewport = page.getViewport({ scale: 1 });
      pages.push({
        number,
        width: viewport.width,
        height: viewport.height,
        rotation: viewport.rotation,
      });
    }
    return pages;
  } finally {
    if (doc.destroy) {
      await doc.destroy().catch(() => undefined);
    }
  }
}

// eslint-disable-next-line max-params
export async function addPdfPageElement(
  ea: ExcalidrawAutomate,
  frameId: string,
  pdfFile: TFile,
  page: PdfPageInfo,
  spec: FrameSpec,
): Promise<string | null> {
  const id = await ea.addImage(spec.x, spec.y, `${pdfFile.path}#page=${page.number}`);
  if (!id) {
    return null;
  }
  const element = ea.getElement(id);
  const rect = fitInside(spec, { width: element.width, height: element.height }, pdfPageMargin);
  element.frameId = frameId;
  element.x = rect.x;
  element.y = rect.y;
  element.width = rect.width;
  element.height = rect.height;
  ea.addAppendUpdateCustomData(id, { pdfPage: page.number });
  return id;
}
