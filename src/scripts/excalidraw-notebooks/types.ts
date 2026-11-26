export type PaperKind = "plain" | "ruled" | "dotted" | "grid";

export type ViewMode = "paged" | "scroll";

export interface NotebookSettings {
  folder: string;
  pageWidth: number;
  pageHeight: number;
  gap: number;
  paper: PaperKind;
  viewMode: ViewMode;
  showThumbnails: boolean;
}

export interface ElementLike {
  id: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  frameId?: string | null;
  isDeleted?: boolean;
  name?: string | null;
  locked?: boolean;
  customData?: Record<string, unknown> | null;
}

export interface Page {
  id: string;
  number: number;
  frame: ElementLike;
  x: number;
  y: number;
  width: number;
  height: number;
  elementIds: string[];
  paperId: string | null;
}

export interface Shift {
  id: string;
  dx: number;
  dy: number;
}

export interface FrameSpec {
  x: number;
  y: number;
  width: number;
  height: number;
  name: string;
}

export interface Size {
  width: number;
  height: number;
}

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const PAGE_MARK = "exnPage";
export const PAGE_PAPER_MARK = "exnPagePaper";
export const PAGE_SEQ_MARK = "exnSeq";
export const PAPER_MARK = "exnPaper";
export const NOTEBOOK_FRONTMATTER_KEY = "exn-notebook";
