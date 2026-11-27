import { pageFrameName } from "../model/notebook";
import type { ElementLike, FrameSpec, PaperKind, Size } from "../types";
import {
  addPageFrame,
  addPaperElement,
  commitWorkbench,
  liveElements,
  removeByIds,
  sendToBack,
  setFrameIds,
  setLocked,
} from "./io";
import { paperSource } from "./paperFiles";

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PageParts {
  frameIds: string[];
  paperIds: string[];
  childIds: string[];
}

const WRAP_MARGIN = 48;

export function contentBounds(elements: readonly ElementLike[]): Bounds | null {
  let left = Number.POSITIVE_INFINITY;
  let top = Number.POSITIVE_INFINITY;
  let right = Number.NEGATIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;
  for (const element of elements) {
    left = Math.min(left, element.x);
    top = Math.min(top, element.y);
    right = Math.max(right, element.x + element.width);
    bottom = Math.max(bottom, element.y + element.height);
  }
  if (!Number.isFinite(left)) {
    return null;
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

export function wrapPage(bounds: Bounds | null, page: Size, margin = WRAP_MARGIN): FrameSpec {
  const width = Math.max(page.width, (bounds?.width ?? 0) + margin * 2);
  const height = Math.max(page.height, (bounds?.height ?? 0) + margin * 2);
  return {
    x: bounds ? Math.round(bounds.x + bounds.width / 2 - width / 2) : 0,
    y: bounds ? Math.round(bounds.y + bounds.height / 2 - height / 2) : 0,
    width: Math.round(width),
    height: Math.round(height),
    name: pageFrameName(1),
  };
}

export const looseIds = (elements: readonly ElementLike[]): string[] =>
  elements.filter((element) => !element.frameId).map((element) => element.id);

export async function wrapIntoPage(
  ea: ExcalidrawAutomate,
  elements: readonly ExcalidrawElement[],
  spec: FrameSpec,
  paper: PaperKind,
): Promise<void> {
  ea.clear();
  const frameId = addPageFrame(ea, spec, { paper, seq: 1 });
  const source = await paperSource(ea, paper, spec);
  const paperId = source ? await addPaperElement(ea, frameId, spec, source) : null;
  await commitWorkbench(ea, true);
  if (paperId) {
    sendToBack(ea, paperId);
  }
  const loose = looseIds(elements);
  if (loose.length > 0) {
    await setFrameIds(
      ea,
      loose.map((id) => ({ id, frameId })),
    );
  }
}

export async function unwrapPages(ea: ExcalidrawAutomate, parts: PageParts): Promise<void> {
  const locked = [...parts.frameIds, ...parts.paperIds];
  if (locked.length > 0) {
    await setLocked(ea, locked, false);
  }
  await removeByIds(ea, [...parts.paperIds, ...parts.frameIds]);
  const frames = new Set(parts.frameIds);
  const stranded = liveElements(ea).filter(
    (element) => typeof element.frameId === "string" && frames.has(element.frameId),
  );
  if (stranded.length > 0) {
    await setFrameIds(
      ea,
      stranded.map((element) => ({ id: element.id, frameId: null })),
    );
  }
}
