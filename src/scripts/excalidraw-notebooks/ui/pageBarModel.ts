import type { ViewMode } from "../types";

export interface PageBarState {
  page: number;
  count: number;
  viewMode: ViewMode;
  showThumbnails: boolean;
  busy: boolean;
  paperLabel: string;
}

export interface PageBarModel {
  busy: boolean;
  page: number;
  count: number;
  digits: number;
  previousDisabled: boolean;
  nextDisabled: boolean;
  indicator: string;
  indicatorLabel: string;
  announcement: string;
  viewIcon: string;
  viewLabel: string;
  thumbnailsPressed: boolean;
  thumbnailsLabel: string;
  addLabel: string;
}

export interface PageBarLabels {
  previous: string;
  next: string;
  addPage: string;
  addPageWith: string;
  choosePageType: string;
  goToPage: string;
  pageOf: string;
  more: string;
  toolbar: string;
  noPages: string;
}

export const PAGE_BAR_LABELS: PageBarLabels = {
  previous: "Previous page",
  next: "Next page",
  addPage: "Add page after this page",
  addPageWith: "Add {paper} page after this page",
  choosePageType: "Choose page type",
  goToPage: "Go to page",
  pageOf: "Page {page} of {total}, go to page",
  more: "More actions",
  toolbar: "Notebook pages",
  noPages: "No pages",
};

const VIEW_TOGGLE: Record<ViewMode, { icon: string; label: string }> = {
  paged: { icon: "gallery-vertical", label: "Switch to scrolling view" },
  scroll: { icon: "move-vertical", label: "Switch to paged view" },
};

export const PAGE_BAR_ICONS = {
  previous: "chevron-left",
  next: "chevron-right",
  addPage: "plus",
  choosePageType: "chevron-down",
  more: "more-horizontal",
  thumbnails: "panel-left",
} as const;

export const digitCount = (value: number): number => String(Math.trunc(Math.abs(value))).length;

const toCount = (count: number): number =>
  Number.isFinite(count) ? Math.max(Math.trunc(count), 0) : 0;

const addPageLabel = (paperLabel: string): string => {
  const paper = paperLabel.trim().toLowerCase();
  return paper === ""
    ? PAGE_BAR_LABELS.addPage
    : PAGE_BAR_LABELS.addPageWith.replace("{paper}", paper);
};

const indicatorLabel = (current: string, total: string): string =>
  PAGE_BAR_LABELS.pageOf.replace("{page}", current).replace("{total}", total);

export function pageBarModel(state: PageBarState): PageBarModel {
  const count = toCount(state.count);
  const requested = Number.isFinite(state.page) ? Math.trunc(state.page) : 1;
  const page = count === 0 ? 0 : Math.min(Math.max(requested, 1), count);
  const toggle = VIEW_TOGGLE[state.viewMode] ?? VIEW_TOGGLE.paged;
  const current = String(page);
  const total = String(count);
  return {
    busy: state.busy,
    page,
    count,
    digits: digitCount(count) * 2,
    previousDisabled: page <= 1,
    nextDisabled: page >= count,
    indicator: count === 0 ? PAGE_BAR_LABELS.noPages : `${current} / ${total}`,
    indicatorLabel: count === 0 ? PAGE_BAR_LABELS.noPages : indicatorLabel(current, total),
    announcement: count === 0 ? PAGE_BAR_LABELS.noPages : `Page ${current} of ${total}`,
    viewIcon: toggle.icon,
    viewLabel: toggle.label,
    thumbnailsPressed: state.showThumbnails,
    thumbnailsLabel: state.showThumbnails ? "Hide page thumbnails" : "Show page thumbnails",
    addLabel: addPageLabel(state.paperLabel),
  };
}

export function samePageBarModel(a: PageBarModel, b: PageBarModel): boolean {
  return (
    a.busy === b.busy &&
    a.page === b.page &&
    a.count === b.count &&
    a.viewIcon === b.viewIcon &&
    a.viewLabel === b.viewLabel &&
    a.thumbnailsPressed === b.thumbnailsPressed &&
    a.thumbnailsLabel === b.thumbnailsLabel &&
    a.addLabel === b.addLabel
  );
}
