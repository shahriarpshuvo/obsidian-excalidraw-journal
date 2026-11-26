export interface ThumbnailPage {
  number: number;
  svg: string | null;
}

export interface ThumbnailsState {
  pages: readonly ThumbnailPage[];
  current: number;
  aspect: number;
  busy: boolean;
}

export type RevealMode = "none" | "jump" | "slide";

export const DEFAULT_THUMB_ASPECT = 210 / 297;

export function normalizeAspect(aspect: number): number {
  return Number.isFinite(aspect) && aspect > 0 ? aspect : DEFAULT_THUMB_ASPECT;
}

export function normalizePageNumber(value: number, fallback: number): number {
  return Number.isFinite(value) && value >= 1 ? Math.trunc(value) : Math.trunc(fallback);
}

export function isCurrentPage(page: number, current: number): boolean {
  return page === current;
}

export function revealMode(previous: ThumbnailsState | null, next: ThumbnailsState): RevealMode {
  if (previous?.pages.length !== next.pages.length) {
    return "jump";
  }
  return previous.current === next.current ? "none" : "slide";
}

export function revealTarget(
  top: number,
  height: number,
  viewTop: number,
  viewHeight: number,
): number {
  const bottom = top + height;
  if (top < viewTop) {
    return top;
  }
  return bottom > viewTop + viewHeight ? bottom - viewHeight : viewTop;
}
