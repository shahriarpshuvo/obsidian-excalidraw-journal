import type { PageOrigin } from "../model/notebook";
import { PAGE_MARK, PAGE_PAPER_MARK, PAGE_SEQ_MARK, PAPER_MARK } from "../types";
import type { FrameSpec, Shift } from "../types";

export interface FrameAssignment {
  id: string;
  frameId: string | null;
}

type EditableElement = ReturnType<ExcalidrawAutomate["getElement"]>;

export function liveElements(ea: ExcalidrawAutomate): ExcalidrawElement[] {
  return ea.getViewElements().filter((element) => !element.isDeleted);
}

function pickLive(ea: ExcalidrawAutomate, ids: readonly string[]): ExcalidrawElement[] {
  const wanted = new Set(ids);
  return liveElements(ea).filter((element) => wanted.has(element.id));
}

async function editLive(
  ea: ExcalidrawAutomate,
  ids: readonly string[],
  edit: (element: EditableElement) => void,
): Promise<boolean> {
  if (ids.length === 0) {
    return true;
  }
  const live = pickLive(ea, ids);
  if (live.length === 0) {
    return false;
  }
  ea.clear();
  try {
    ea.copyViewElementsToEAforEditing(live);
    for (const element of live) {
      const copy = ea.getElement(element.id);
      if (copy) {
        edit(copy);
      }
    }
    return await ea.addElementsToView(false, true);
  } finally {
    ea.clear();
  }
}

export function applyShifts(ea: ExcalidrawAutomate, shifts: readonly Shift[]): Promise<boolean> {
  const byId = new Map<string, Shift>(shifts.map((shift) => [shift.id, shift]));
  return editLive(ea, [...byId.keys()], (element) => {
    const shift = byId.get(element.id);
    if (shift) {
      element.x += shift.dx;
      element.y += shift.dy;
    }
  });
}

export async function removeByIds(
  ea: ExcalidrawAutomate,
  ids: readonly string[],
): Promise<boolean> {
  if (ids.length === 0) {
    return true;
  }
  const targets = pickLive(ea, ids);
  if (targets.length === 0) {
    return false;
  }
  return ea.deleteViewElements(targets);
}

export function setFrameIds(
  ea: ExcalidrawAutomate,
  assignments: readonly FrameAssignment[],
): Promise<boolean> {
  const frameById = new Map<string, string | null>(
    assignments.map((assignment) => [assignment.id, assignment.frameId]),
  );
  return editLive(ea, [...frameById.keys()], (element) => {
    element.frameId = frameById.get(element.id) ?? null;
  });
}

export function setLocked(
  ea: ExcalidrawAutomate,
  ids: readonly string[],
  locked: boolean,
): Promise<boolean> {
  return editLive(ea, ids, (element) => {
    element.locked = locked;
  });
}

export function touchElements(ea: ExcalidrawAutomate, ids: readonly string[]): Promise<boolean> {
  return editLive(ea, ids, () => {});
}

export function addPageFrame(
  ea: ExcalidrawAutomate,
  spec: FrameSpec,
  origin?: PageOrigin,
): string {
  const id = ea.addFrame(spec.x, spec.y, spec.width, spec.height, spec.name);
  const marks: Record<string, string | number | boolean> = { [PAGE_MARK]: true };
  if (origin) {
    marks[PAGE_PAPER_MARK] = origin.paper;
    marks[PAGE_SEQ_MARK] = origin.seq;
  }
  ea.addAppendUpdateCustomData(id, marks);
  const frame = ea.getElement(id);
  if (frame) {
    frame.locked = true;
  }
  return id;
}

export async function addPaperElement(
  ea: ExcalidrawAutomate,
  frameId: string,
  spec: FrameSpec,
  svg: string,
): Promise<string | null> {
  const url = await ea.convertStringToDataURL(svg, "image/svg+xml");
  const id = await ea.addImage(spec.x, spec.y, url);
  if (!id) {
    return null;
  }
  const element = ea.getElement(id);
  element.frameId = frameId;
  element.x = spec.x;
  element.y = spec.y;
  element.width = spec.width;
  element.height = spec.height;
  element.locked = true;
  ea.addAppendUpdateCustomData(id, { [PAPER_MARK]: true });
  return id;
}

export async function commitWorkbench(ea: ExcalidrawAutomate, onTop: boolean): Promise<boolean> {
  try {
    return await ea.addElementsToView(false, true, onTop);
  } finally {
    ea.clear();
  }
}

export function sendToBack(ea: ExcalidrawAutomate, id: string): void {
  ea.moveViewElementToZIndex(id, -1);
}
