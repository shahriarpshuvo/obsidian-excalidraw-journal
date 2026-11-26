import { isPageFrame } from "../model/notebook";
import type { ElementLike, Page, Shift } from "../types";

const LINE_TOLERANCE = 0.5;

const ownedByPage = (element: ElementLike, pageIds: ReadonlySet<string>): boolean =>
  typeof element.frameId === "string" && pageIds.has(element.frameId);

const addChildFrames = (ids: Set<string>, elements: readonly ElementLike[]): void => {
  let grew = true;
  while (grew) {
    grew = false;
    for (const element of elements) {
      if (element.frameId && ids.has(element.frameId) && !ids.has(element.id)) {
        ids.add(element.id);
        grew = true;
      }
    }
  }
};

export function belowLine(
  pages: readonly Page[],
  elements: readonly ElementLike[],
  line: number,
  dy: number,
): Shift[] {
  const ids = new Set<string>();
  for (const page of pages) {
    if (page.y < line - LINE_TOLERANCE) {
      continue;
    }
    ids.add(page.id);
    if (page.paperId) {
      ids.add(page.paperId);
    }
    for (const id of page.elementIds) {
      ids.add(id);
    }
  }
  const pageIds = new Set(pages.map((page) => page.id));
  for (const element of elements) {
    const loose = !ownedByPage(element, pageIds) && !isPageFrame(element);
    if (loose && element.y >= line - LINE_TOLERANCE) {
      ids.add(element.id);
    }
  }
  addChildFrames(ids, elements);
  return [...ids].map((id) => ({ id, dx: 0, dy }));
}
