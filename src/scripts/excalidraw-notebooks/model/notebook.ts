import type {
  ElementLike,
  FrameSpec,
  Insets,
  NotebookSettings,
  Page,
  PaperKind,
  Shift,
  Size,
  ViewMode,
} from "../types";
import { PAGE_MARK, PAGE_PAPER_MARK, PAGE_SEQ_MARK, PAPER_MARK } from "../types";

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Move {
  page: Page;
  dx: number;
  dy: number;
}

interface Adoption {
  id: string;
  frameId: string;
}

const positionTolerance = 0.01;
const paperKinds: readonly PaperKind[] = ["plain", "ruled", "dotted", "grid"];
const viewModes: readonly ViewMode[] = ["paged", "scroll"];

export const PAGE_SIZE_RANGE = { min: 200, max: 10000 } as const;
export const PAGE_GAP_RANGE = { min: 0, max: 400 } as const;

export function defaultSettings(): NotebookSettings {
  return {
    folder: "Excalidraw/Notebooks",
    pageWidth: 794,
    pageHeight: 1123,
    gap: 40,
    paper: "dotted",
    viewMode: "paged",
    showThumbnails: false,
  };
}

export function normalizeSettings(input?: Partial<NotebookSettings>): NotebookSettings {
  const defaults = defaultSettings();
  if (!input || typeof input !== "object") {
    return defaults;
  }
  const folder = typeof input.folder === "string" ? input.folder.trim() : "";
  return {
    folder: folder === "" ? defaults.folder : folder,
    pageWidth: pageSizeOr(input.pageWidth, defaults.pageWidth),
    pageHeight: pageSizeOr(input.pageHeight, defaults.pageHeight),
    gap: clamp(finiteOr(input.gap, defaults.gap), PAGE_GAP_RANGE.min, PAGE_GAP_RANGE.max),
    paper: oneOf(input.paper, paperKinds, defaults.paper),
    viewMode: oneOf(input.viewMode, viewModes, defaults.viewMode),
    showThumbnails: input.showThumbnails === true,
  };
}

export function isPageFrame(element: ElementLike): boolean {
  return element.type === "frame" && element.customData?.[PAGE_MARK] === true;
}

export function isPaperElement(element: ElementLike): boolean {
  return element.customData?.[PAPER_MARK] === true;
}

export function getPages(elements: readonly ElementLike[]): Page[] {
  const live = elements.filter(isLive);
  const frames = live.filter(isPageFrame).sort(byPosition);
  return frames.map((frame, index) => toPage(frame, index + 1, live));
}

export function findPage(pages: readonly Page[], pageNumber: number): Page | undefined {
  return pages.find((page) => page.number === pageNumber);
}

export function pageNumberAt(pages: readonly Page[], y: number): number | null {
  const page = pages.find((candidate) => y >= candidate.y && y < candidate.y + candidate.height);
  return page?.number ?? null;
}

export function pageFrameName(pageNumber: number): string {
  return `Page ${pageNumber}`;
}

export function stepPage(pages: readonly Page[], current: number, step: 1 | -1): number {
  const last = pages.length;
  if (last === 0) {
    return 1;
  }
  return clampPageNumber(clampPageNumber(current, last) + step, last);
}

export function insertPosition(
  pages: readonly Page[],
  afterNumber: number,
  settings: NotebookSettings,
): FrameSpec {
  const first = pages[0];
  if (!first) {
    return {
      x: 0,
      y: 0,
      width: settings.pageWidth,
      height: settings.pageHeight,
      name: pageFrameName(1),
    };
  }
  if (afterNumber < 1 || !Number.isFinite(afterNumber)) {
    return {
      x: first.x,
      y: first.y - (settings.pageHeight + settings.gap),
      width: settings.pageWidth,
      height: settings.pageHeight,
      name: pageFrameName(1),
    };
  }
  const anchor = pages[clampPageNumber(afterNumber, pages.length) - 1] ?? first;
  return {
    x: anchor.x,
    y: anchor.y + anchor.height + settings.gap,
    width: settings.pageWidth,
    height: settings.pageHeight,
    name: pageFrameName(anchor.number + 1),
  };
}

export function pageRemovalIds(
  pages: readonly Page[],
  pageNumber: number,
  elements: readonly ElementLike[],
): string[] {
  const page = findPage(pages, pageNumber);
  if (!page) {
    return [];
  }
  const live = elements.filter(isLive);
  const attached = live.filter((element) => element.frameId === page.id);
  const unframed = strayElements(pages, live).filter((element) => containsBox(page, element));
  const roots = [page.id, ...attached.map(idOf), ...unframed.map(idOf)];
  return withDescendants(roots, live);
}

export function strayElements(
  _pages: readonly Page[],
  elements: readonly ElementLike[],
): ElementLike[] {
  return elements.filter(isStray);
}

export function adoptAssignments(
  pages: readonly Page[],
  elements: readonly ElementLike[],
): Adoption[] {
  const assignments: Adoption[] = [];
  for (const stray of strayElements(pages, elements)) {
    const page = largestOverlap(pages, stray);
    if (page) {
      assignments.push({ id: stray.id, frameId: page.id });
    }
  }
  return assignments;
}

export function reflowPlan(
  pages: readonly Page[],
  elements: readonly ElementLike[],
  settings: NotebookSettings,
): Shift[] {
  const moves = displacedPages(pages, settings.gap);
  if (moves.length === 0) {
    return [];
  }
  const live = elements.filter(isLive);
  const strays = claimedStrays(moves, strayElements(pages, live));
  const shifts: Shift[] = [];
  for (const move of moves) {
    const roots = moveIds(move.page, strays.get(move.page.id) ?? []);
    for (const id of withDescendants(roots, live)) {
      shifts.push({ id, dx: move.dx, dy: move.dy });
    }
  }
  return shifts;
}

export function scrollZoom(
  settings: NotebookSettings,
  viewport: Size,
  insets: Insets,
  padding = 24,
): number {
  const available = viewport.width - insets.left - insets.right - padding * 2;
  return Math.max(0.05, available / settings.pageWidth);
}

export function currentPageForScroll(
  pages: readonly Page[],
  viewportTop: number,
  viewportHeight: number,
): number {
  if (pages.length === 0) {
    return 1;
  }
  const line = viewportTop + Math.min(viewportHeight * 0.3, 240);
  const hit = pageNumberAt(pages, line);
  if (hit !== null) {
    return hit;
  }
  const below = pages.find((page) => page.y > line);
  return (below ?? pages[pages.length - 1])?.number ?? 1;
}

export interface PageOrigin {
  readonly paper: PaperKind;
  readonly seq: number;
}

export function pageOrigin(page: Page): PageOrigin | null {
  const data = page.frame.customData;
  const seq = data?.[PAGE_SEQ_MARK];
  const paper = data?.[PAGE_PAPER_MARK];
  if (typeof seq !== "number" || !Number.isFinite(seq)) {
    return null;
  }
  if (typeof paper !== "string" || !(paperKinds as readonly string[]).includes(paper)) {
    return null;
  }
  return { paper: paper as PaperKind, seq };
}

export function paperLabel(paper: PaperKind): string {
  return `${paper.charAt(0).toUpperCase()}${paper.slice(1)}`;
}

export function rememberedPaper(pages: readonly Page[], fallback: PaperKind): PaperKind {
  let best: PageOrigin | null = null;
  for (const page of pages) {
    const origin = pageOrigin(page);
    if (origin && (!best || origin.seq > best.seq)) {
      best = origin;
    }
  }
  return best ? best.paper : fallback;
}

export function nextPageSeq(pages: readonly Page[]): number {
  let highest = 0;
  for (const page of pages) {
    const seq = page.frame.customData?.[PAGE_SEQ_MARK];
    if (typeof seq === "number" && Number.isFinite(seq)) {
      highest = Math.max(highest, Math.trunc(seq));
    }
  }
  return highest + 1;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function clampPageNumber(value: number, count: number): number {
  if (!Number.isFinite(value)) {
    return 1;
  }
  return clamp(Math.trunc(value), 1, count);
}

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function pageSizeOr(value: unknown, fallback: number): number {
  return clamp(finiteOr(value, fallback), PAGE_SIZE_RANGE.min, PAGE_SIZE_RANGE.max);
}

function oneOf<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return options.find((option) => option === value) ?? fallback;
}

function isLive(element: ElementLike): boolean {
  return element.isDeleted !== true;
}

function idOf(element: ElementLike): string {
  return element.id;
}

function byPosition(a: Box, b: Box): number {
  return a.y - b.y || a.x - b.x;
}

function toPage(frame: ElementLike, pageNumber: number, live: readonly ElementLike[]): Page {
  const attached = live.filter((element) => element.frameId === frame.id);
  return {
    id: frame.id,
    number: pageNumber,
    frame,
    x: frame.x,
    y: frame.y,
    width: frame.width,
    height: frame.height,
    elementIds: attached.filter((element) => !isPaperElement(element)).map(idOf),
    paperId: attached.find(isPaperElement)?.id ?? null,
  };
}

function isStray(element: ElementLike): boolean {
  return isLive(element) && !isPageFrame(element) && !isPaperElement(element) && !element.frameId;
}

function withDescendants(roots: readonly string[], live: readonly ElementLike[]): string[] {
  const childrenOf = new Map<string, string[]>();
  for (const element of live) {
    if (element.frameId) {
      childrenOf.set(element.frameId, [...(childrenOf.get(element.frameId) ?? []), element.id]);
    }
  }
  const ids: string[] = [];
  const seen = new Set<string>();
  const queue = [...roots];
  for (const id of queue) {
    if (seen.has(id)) {
      continue;
    }
    seen.add(id);
    ids.push(id);
    queue.push(...(childrenOf.get(id) ?? []));
  }
  return ids;
}

function moveIds(page: Page, strays: readonly ElementLike[]): string[] {
  const papers = page.paperId ? [page.paperId] : [];
  return [page.id, ...page.elementIds, ...papers, ...strays.map(idOf)];
}

function claimedStrays(
  moves: readonly Move[],
  strays: readonly ElementLike[],
): Map<string, ElementLike[]> {
  const moving = moves.map((move) => move.page);
  const claims = new Map<string, ElementLike[]>();
  for (const stray of strays) {
    const page = largestOverlap(moving, stray);
    if (page) {
      claims.set(page.id, [...(claims.get(page.id) ?? []), stray]);
    }
  }
  return claims;
}

function displacedPages(pages: readonly Page[], gap: number): Move[] {
  const anchor = pages[0];
  if (!anchor) {
    return [];
  }
  const moves: Move[] = [];
  let nextY = anchor.y;
  for (const page of pages) {
    const dx = anchor.x - page.x;
    const dy = nextY - page.y;
    if (Math.abs(dx) > positionTolerance || Math.abs(dy) > positionTolerance) {
      moves.push({ page, dx, dy });
    }
    nextY += page.height + gap;
  }
  return moves;
}

function largestOverlap<T extends Box>(boxes: readonly T[], target: Box): T | undefined {
  let best: T | undefined;
  let bestArea = 0;
  for (const box of boxes) {
    const area = overlapArea(box, target);
    if (area > bestArea) {
      best = box;
      bestArea = area;
    }
  }
  return best;
}

function overlapArea(a: Box, b: Box): number {
  const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return width > 0 && height > 0 ? width * height : 0;
}

function containsBox(outer: Box, inner: Box): boolean {
  return (
    inner.x >= outer.x - positionTolerance &&
    inner.y >= outer.y - positionTolerance &&
    inner.x + inner.width <= outer.x + outer.width + positionTolerance &&
    inner.y + inner.height <= outer.y + outer.height + positionTolerance
  );
}
