import type { TFile } from "obsidian";
import {
  adoptAssignments,
  currentPageForScroll,
  findPage,
  getPages,
  insertPosition,
  nextPageSeq,
  pageNumberAt,
  pageFrameName,
  pageRemovalIds,
  paperKinds,
  paperLabel,
  rememberedPaper,
  stepPage,
} from "../model/notebook";
import { createPageBar } from "../ui/pageBar";
import type { PageBar } from "../ui/pageBar";
import { createThumbnails } from "../ui/thumbnails";
import type { Thumbnails } from "../ui/thumbnails";
import type { UiKit } from "../ui/kit";
import { PAGE_PAPER_MARK, PAGE_SEQ_MARK } from "../types";
import type { FrameSpec, Insets, NotebookSettings, Page, PaperKind, Shift, Size } from "../types";
import { fitContrast, watchContrast } from "./contrast";
import { openConfirm } from "./dialogs";
import {
  applyViewport,
  delay,
  hostFont,
  isTextTarget,
  liveView,
  newEa,
  releaseViewport as unlockViewport,
} from "./internal";
import type { NotebookView, ViewInternals } from "./internal";
import {
  addPageFrame,
  addPaperElement,
  applyShifts,
  commitWorkbench,
  liveElements,
  removeByIds,
  sendToBack,
  setFrameIds,
  setLocked,
} from "./io";
import { addPdfPageElement, readPdfPages } from "./pdf";
import type { PdfPageInfo } from "./pdf";
import { ensureStyles } from "./styles";
import type { PageParts } from "./convert";
import { paperSource } from "./paperFiles";
import { belowLine } from "./stacking";
import { pageThumbnailSvg } from "./thumbs";

const DEFAULT_ZOOM = 1;
const VIEW_LOCK = { scroll: true, zoom: false, overscroll: 120 };
const EDGE_SLACK = 2;
const FLIP_ANIMATION = { duration: 220 };
const REFRESH_DELAY = 120;
const RESIZE_DELAY = 150;
const WHEEL_FLIP_THRESHOLD = 90;
const FLIP_COOLDOWN = 450;
const WHEEL_REST = 220;
const SCROLL_HEAD_MARGIN = 24;
const CONTAINER_TIMEOUT = 3000;
const SETTLE_DELAY = 1800;
const MASK_DARKEN = 0.6;
const MASK_LIGHTEN = 0.95;
const BACKGROUND_RETRIES = 25;
const BACKGROUND_RETRY_DELAY = 120;
const MASK_SIDES = ["top", "bottom", "left", "right"] as const;
const SAMPLE_POINTS: ReadonlyArray<readonly [number, number]> = [
  [10, 10],
  [26, 18],
  [44, 30],
  [16, 44],
  [60, 12],
  [34, 58],
];

export interface ControllerHost {
  readonly gea: ExcalidrawAutomate;
  settings(): NotebookSettings;
  toggleViewMode(): Promise<void>;
  toggleThumbnails(): Promise<void>;
  openMenu(controller: NotebookController, anchor: HTMLElement): void;
  openPageTypeMenu(controller: NotebookController, anchor: HTMLElement): void;
  goToPage(controller: NotebookController): Promise<void>;
  detach(view: NotebookView): void;
  fileOpened(view: NotebookView, file: TFile): void;
}

interface ScrollState {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
  readonly theme: string;
  readonly color: string;
}

const luminanceOf = (r: number, g: number, b: number): number =>
  (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

type Rgb = readonly [number, number, number];

const readCanvasColor = (
  container: HTMLElement,
  points: ReadonlyArray<readonly [number, number]>,
): Rgb | null => {
  const canvas = container.querySelector<HTMLCanvasElement>("canvas.excalidraw__canvas.static");
  const context = canvas?.getContext("2d");
  if (!canvas || !context) {
    return null;
  }
  try {
    const scale = canvas.width / Math.max(1, canvas.clientWidth);
    const counts = new Map<string, number>();
    for (const [x, y] of points) {
      const data = context.getImageData(Math.round(x * scale), Math.round(y * scale), 1, 1).data;
      if ((data[3] ?? 0) < 255) {
        return null;
      }
      const key = `${data[0] ?? 0},${data[1] ?? 0},${data[2] ?? 0}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    if (!best) {
      return null;
    }
    const [red, green, blue] = best.split(",").map(Number);
    return [red ?? 0, green ?? 0, blue ?? 0];
  } catch {
    return null;
  }
};

interface InsertionPlan {
  readonly specs: FrameSpec[];
  readonly shifts: Shift[];
}

const describeError = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const shiftedElements = (
  elements: readonly ExcalidrawElement[],
  shifts: readonly Shift[],
): ExcalidrawElement[] => {
  const ids = new Set(shifts.map((shift) => shift.id));
  return elements.filter((element) => ids.has(element.id));
};

const signatureOf = (elements: readonly ExcalidrawElement[], page: Page): string => {
  let total = 0;
  let count = 0;
  for (const element of elements) {
    if (element.frameId === page.id || element.id === page.id) {
      total += element.version;
      count += 1;
    }
  }
  return `${page.x},${page.y},${page.width},${page.height},${count},${total}`;
};

const findContainer = async (view: NotebookView): Promise<HTMLElement | null> => {
  const deadline = Date.now() + CONTAINER_TIMEOUT;
  while (Date.now() < deadline) {
    const container = view.contentEl.querySelector<HTMLElement>(".excalidraw.excalidraw-container");
    if (container) {
      return container;
    }
    await delay(100);
  }
  return null;
};

const suppressAutozoom = (view: NotebookView): void => {
  const target = liveView(view) as ViewInternals & { suppressAutozoomOnce?: () => void };
  target.suppressAutozoomOnce?.();
};

export class NotebookController {
  readonly file: TFile;

  private readonly view: NotebookView;
  private readonly ea: ExcalidrawAutomate;
  private readonly api: ExcalidrawAPI;
  private readonly doc: Document;
  private root!: HTMLElement;
  private bar!: PageBar;
  private thumbs!: Thumbnails;
  private masks!: HTMLElement[];
  private readonly thumbCache = new Map<string, string>();
  private readonly signatures = new Map<string, string>();
  private readonly resizeObserver: ResizeObserver;
  private pages: Page[] = [];
  private current = 1;
  private busy = false;
  private navigating = false;
  private disposed = false;
  private rendering = false;
  private refreshTimer: number | null = null;
  private resizeTimer: number | null = null;
  private wheelTimer: number | null = null;
  private settleTimer: number | null = null;
  private wheelAccum = 0;
  private flipCooldownUntil = 0;
  private opened = false;
  private lastScroll: ScrollState | null = null;
  private background = "";
  private readonly releaseContrast: () => void;

  private constructor(
    private readonly host: ControllerHost,
    view: NotebookView,
    file: TFile,
    container: HTMLElement,
  ) {
    this.view = view;
    this.file = file;
    this.api = liveView(view).excalidrawAPI;
    this.doc = view.ownerDocument;
    ensureStyles(this.doc);
    this.ea = newEa(host.gea, view);
    this.buildUi(container);
    this.releaseContrast = watchContrast(this.root);
    this.resizeObserver = new ResizeObserver(() => this.scheduleResize());
    this.resizeObserver.observe(view.contentEl);
    this.wireEvents();
    this.wireHooks();
  }

  private buildUi(container: HTMLElement): void {
    const ob = this.host.gea.obsidian;
    const kit: UiKit = {
      doc: this.doc,
      setIcon: (el, icon) => {
        ob.setIcon(el, icon);
      },
    };
    this.root = this.doc.createElement("div");
    this.root.className = "exn-root";
    this.root.style.fontFamily = hostFont(this.view);
    container.appendChild(this.root);
    this.bar = createPageBar(kit, {
      onPrevious: () => {
        void this.step(-1);
      },
      onNext: () => {
        void this.step(1);
      },
      onAddPage: () => {
        void this.addPage();
      },
      onChoosePageType: (anchor) => this.host.openPageTypeMenu(this, anchor),
      onGoToPage: () => {
        void this.host.goToPage(this);
      },
      onToggleViewMode: () => {
        void this.host.toggleViewMode();
      },
      onToggleThumbnails: () => {
        void this.host.toggleThumbnails();
      },
      onOpenMenu: (anchor) => this.host.openMenu(this, anchor),
    });
    this.thumbs = createThumbnails(kit, {
      onSelect: (page) => {
        void this.showPage(page, true);
      },
    });
    this.masks = MASK_SIDES.map((side) => {
      const mask = this.doc.createElement("div");
      mask.className = `exn-mask exn-mask-${side}`;
      mask.hidden = true;
      this.root.appendChild(mask);
      return mask;
    });
    this.root.appendChild(this.bar.el);
  }

  private updateMasks(): void {
    const page = findPage(this.pages, this.current);
    const paged = this.host.settings().viewMode === "paged";
    const [top, bottom, left, right] = this.masks;
    if (!page || !paged || !top || !bottom || !left || !right) {
      for (const mask of this.masks) {
        mask.hidden = true;
      }
      return;
    }
    const state = this.api.getAppState();
    const zoom = state.zoom.value;
    const box = {
      top: Math.max(0, (page.y + state.scrollY) * zoom),
      bottom: Math.min(state.height, (page.y + page.height + state.scrollY) * zoom),
      left: Math.max(0, (page.x + state.scrollX) * zoom),
      right: Math.min(state.width, (page.x + page.width + state.scrollX) * zoom),
    };
    const height = Math.max(0, box.bottom - box.top);
    this.place(top, 0, 0, state.width, box.top);
    this.place(bottom, 0, box.bottom, state.width, Math.max(0, state.height - box.bottom));
    this.place(left, 0, box.top, box.left, height);
    this.place(right, box.right, box.top, Math.max(0, state.width - box.right), height);
    for (const mask of this.masks) {
      mask.hidden = false;
    }
  }

  private sampleBackground(attempt = 0): void {
    const color = readCanvasColor(this.view.contentEl, SAMPLE_POINTS);
    if (!color) {
      if (!this.disposed && attempt < BACKGROUND_RETRIES) {
        this.view.ownerWindow.setTimeout(
          () => this.sampleBackground(attempt + 1),
          BACKGROUND_RETRY_DELAY,
        );
      }
      return;
    }
    const [red, green, blue] = color;
    const factor = luminanceOf(red, green, blue) < 0.5 ? MASK_DARKEN : MASK_LIGHTEN;
    this.background = `rgb(${color.map((channel) => Math.round(channel * factor)).join(", ")})`;
    this.root.style.setProperty("--exn-mask-color", this.background);
    this.updateMasks();
  }

  private place(mask: HTMLElement, x: number, y: number, width: number, height: number): void {
    mask.style.transform = `translate(${x}px, ${y}px)`;
    mask.style.width = `${Math.max(0, width)}px`;
    mask.style.height = `${Math.max(0, height)}px`;
  }

  static async open(
    host: ControllerHost,
    view: NotebookView,
    file: TFile,
  ): Promise<NotebookController | null> {
    const container = await findContainer(view);
    if (!container) {
      return null;
    }
    suppressAutozoom(view);
    const controller = new NotebookController(host, view, file, container);
    await controller.start();
    controller.settleTimer = view.ownerWindow.setTimeout(() => {
      controller.settleTimer = null;
      void controller.refit();
    }, SETTLE_DELAY);
    return controller;
  }

  get pageNumber(): number {
    return this.current;
  }

  get pageCount(): number {
    return this.pages.length;
  }

  get viewRef(): NotebookView {
    return this.view;
  }

  pageParts(): PageParts {
    const paperIds: string[] = [];
    for (const page of this.pages) {
      if (page.paperId) {
        paperIds.push(page.paperId);
      }
    }
    return {
      frameIds: this.pages.map((page) => page.id),
      paperIds,
      childIds: this.pages.flatMap((page) => page.elementIds),
    };
  }

  private wireEvents(): void {
    const content = this.view.contentEl;
    content.addEventListener("wheel", this.onWheel, { capture: true, passive: false });
    content.addEventListener("keydown", this.onKeyDown, true);
  }

  private wireHooks(): void {
    this.ea.onViewUnloadHook = () => this.host.detach(this.view);
    this.ea.onFileOpenHook = (data) => {
      this.host.fileOpened(this.view, data.excalidrawFile);
      return Promise.resolve();
    };
    this.ea.onSceneChangeHook = {
      appStateKeys: [
        "scrollX",
        "scrollY",
        "zoom",
        "width",
        "height",
        "theme",
        "viewBackgroundColor",
      ],
      trackElements: true,
      callback: () => this.onSceneChange(),
    };
    this.ea.registerThisAsViewEA();
  }

  private async start(): Promise<void> {
    await this.refreshPages();
    await this.refreshPaper();
    this.current = this.initialPage();
    await this.showPage(this.current, false);
    this.afterPaint(() => {
      this.sampleBackground();
      this.updateMasks();
    });
  }

  private afterPaint(task: () => void): void {
    const win = this.view.ownerWindow;
    win.requestAnimationFrame(() =>
      win.requestAnimationFrame(() => {
        if (!this.disposed) {
          task();
        }
      }),
    );
  }

  private initialPage(): number {
    const state = this.api.getAppState();
    const center = (state.height / 2 - state.scrollY) / state.zoom.value;
    const at = pageNumberAt(this.pages, center);
    if (at) {
      return at;
    }
    let best = this.pages[0]?.number ?? 1;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const page of this.pages) {
      const distance = Math.abs(page.y + page.height / 2 - center);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = page.number;
      }
    }
    return best;
  }

  private onSceneChange(): void {
    if (this.disposed) {
      return;
    }
    const state = this.api.getAppState();
    const next: Pick<ScrollState, "x" | "y" | "zoom"> = {
      x: state.scrollX,
      y: state.scrollY,
      zoom: state.zoom.value,
    };
    const moved =
      this.lastScroll !== null &&
      (this.lastScroll.x !== next.x ||
        this.lastScroll.y !== next.y ||
        this.lastScroll.zoom !== next.zoom);
    const reskinned =
      this.lastScroll !== null &&
      (this.lastScroll.theme !== state.theme ||
        this.lastScroll.color !== state.viewBackgroundColor);
    this.lastScroll = { ...next, theme: state.theme, color: state.viewBackgroundColor };
    if (moved && this.host.settings().viewMode === "scroll" && !this.busy && !this.navigating) {
      this.trackScrollPage();
    }
    if (moved || reskinned) {
      if (reskinned) {
        this.afterPaint(() => {
          this.sampleBackground();
          this.updateMasks();
          void this.renderThumbnails(liveElements(this.ea));
        });
      }
      this.updateMasks();
    }
    if (this.background === "") {
      this.sampleBackground();
    }
    this.scheduleRefresh();
  }

  private trackScrollPage(): void {
    const state = this.api.getAppState();
    const offsets = this.insets();
    const zoom = state.zoom.value;
    const top = offsets.top / zoom - state.scrollY;
    const height = (state.height - offsets.top - offsets.bottom) / zoom;
    const page = currentPageForScroll(this.pages, top, height);
    if (page !== this.current) {
      this.current = page;
      this.syncUi();
    }
  }

  private scheduleRefresh(): void {
    if (this.refreshTimer !== null) {
      return;
    }
    this.refreshTimer = this.view.ownerWindow.setTimeout(() => {
      this.refreshTimer = null;
      void this.refreshPages();
    }, REFRESH_DELAY);
  }

  private scheduleResize(): void {
    if (this.resizeTimer !== null) {
      return;
    }
    this.resizeTimer = this.view.ownerWindow.setTimeout(() => {
      this.resizeTimer = null;
      void this.refit();
    }, RESIZE_DELAY);
  }

  async refreshPages(): Promise<void> {
    if (this.disposed) {
      return;
    }
    const elements = liveElements(this.ea);
    this.pages = getPages(elements);
    this.hideFrameChrome();
    const unlocked = this.pages.filter((page) => page.frame.locked !== true);
    if (unlocked.length > 0) {
      await setLocked(
        this.ea,
        unlocked.map((page) => page.id),
        true,
      );
    }
    if (this.canAdopt()) {
      const assignments = adoptAssignments(this.pages, elements);
      if (assignments.length > 0) {
        await setFrameIds(this.ea, assignments);
      }
    }
    this.current = Math.min(Math.max(this.current, 1), Math.max(this.pages.length, 1));
    if (this.api.getAppState().showWelcomeScreen) {
      this.api.updateScene({ appState: { showWelcomeScreen: false } });
    }
    this.syncUi();
    void this.renderThumbnails(elements);
  }

  private hideFrameChrome(): void {
    const rendering = this.api.getAppState().frameRendering;
    if (rendering.outline || rendering.name) {
      this.api.updateScene({
        appState: { frameRendering: { ...rendering, outline: false, name: false } },
        captureUpdate: "NEVER",
      });
    }
  }

  private canAdopt(): boolean {
    const state = this.api.getAppState();
    return (
      state.cursorButton !== "down" &&
      !state.selectedElementsAreBeingDragged &&
      !state.editingTextElement &&
      state.editingGroupId === null
    );
  }

  private async refit(): Promise<void> {
    this.sampleBackground();
    const page = findPage(this.pages, this.current) ?? this.pages[0];
    if (page) {
      await this.fitPage(page, false);
    }
    this.updateMasks();
  }

  async showPage(number: number, animate: boolean): Promise<void> {
    if (this.disposed) {
      return;
    }
    const page = findPage(this.pages, number) ?? this.pages[0];
    if (!page) {
      return;
    }
    this.current = page.number;
    this.syncUi();
    await this.fitPage(page, animate);
    this.updateMasks();
  }

  async step(direction: 1 | -1): Promise<void> {
    if (this.busy) {
      return;
    }
    const target = stepPage(this.pages, this.current, direction);
    if (target !== this.current) {
      await this.showPage(target, true);
    }
  }

  private insets(): Insets {
    const offsets = this.api.getViewportOffsets();
    const insets = {
      top: offsets.top ?? 0,
      right: offsets.right ?? 0,
      bottom: offsets.bottom ?? 0,
      left: offsets.left ?? 0,
    };
    this.thumbs.el.style.setProperty("--exn-thumbs-top", `${Math.ceil(insets.top)}px`);
    return insets;
  }

  private async fitPage(page: Page, animate: boolean): Promise<void> {
    const frame = this.frameOf(page);
    if (!frame) {
      return;
    }
    const paged = this.host.settings().viewMode === "paged";
    const zoom = this.opened ? this.api.getAppState().zoom.value : DEFAULT_ZOOM;
    this.opened = true;
    const offsets = this.insets();
    this.navigating = true;
    try {
      await applyViewport(this.api, {
        target: this.viewportAt(page, zoom, offsets, paged),
        fit: "contain",
        lock: VIEW_LOCK,
        offsets,
        animation: animate ? FLIP_ANIMATION : false,
      });
      await this.settleViewport();
      this.lockTo(page, zoom, offsets, paged);
      if (!paged) {
        this.trackScrollPage();
      }
      this.syncUi();
    } finally {
      this.navigating = false;
    }
    this.updateMasks();
  }

  private scrollKey(): string {
    const state = this.api.getAppState();
    return `${state.scrollX.toFixed(2)}|${state.scrollY.toFixed(2)}|${state.zoom.value}`;
  }

  private async settleViewport(): Promise<void> {
    let last = this.scrollKey();
    let stable = 0;
    for (let attempt = 0; attempt < 80 && stable < 3 && !this.disposed; attempt += 1) {
      await delay(40);
      const next = this.scrollKey();
      stable = next === last ? stable + 1 : 0;
      last = next;
    }
  }

  private stackBounds(): { x: number; y: number; width: number; height: number } {
    const first = this.pages[0];
    const last = this.pages[this.pages.length - 1];
    if (!first || !last) {
      return { x: 0, y: 0, width: 0, height: 0 };
    }
    const left = Math.min(...this.pages.map((page) => page.x));
    const right = Math.max(...this.pages.map((page) => page.x + page.width));
    return {
      x: left,
      y: first.y,
      width: right - left,
      height: last.y + last.height - first.y,
    };
  }

  private viewportAt(page: Page, zoom: number, offsets: Insets, paged: boolean): FrameSpec {
    const state = this.api.getAppState();
    const width = (state.width - offsets.left - offsets.right) / zoom;
    const height = (state.height - offsets.top - offsets.bottom) / zoom;
    const stack = this.stackBounds();
    const centerX = paged ? page.x + page.width / 2 : stack.x + stack.width / 2;
    const centerY =
      paged && page.height <= height
        ? page.y + page.height / 2
        : page.y + height / 2 - SCROLL_HEAD_MARGIN / zoom;
    return { x: centerX - width / 2, y: centerY - height / 2, width, height, name: "" };
  }

  private lockTo(page: Page, zoom: number, offsets: Insets, paged: boolean): void {
    const bounds = paged
      ? { x: page.x, y: page.y, width: page.width, height: page.height }
      : this.stackBounds();
    this.api.updateScene({
      appState: {
        scrollConstraints: {
          ...bounds,
          lockScroll: true,
          lockZoom: false,
          zoom,
          overscroll: VIEW_LOCK.overscroll,
          offsets: {
            top: offsets.top,
            right: offsets.right,
            bottom: offsets.bottom,
            left: offsets.left,
          },
        },
      },
    });
  }

  private frameOf(page: Page): ExcalidrawElement | undefined {
    return liveElements(this.ea).find((element) => element.id === page.id);
  }

  private syncUi(): void {
    if (this.disposed) {
      return;
    }
    const settings = this.host.settings();
    this.bar.update({
      page: this.current,
      count: this.pages.length,
      viewMode: settings.viewMode,
      showThumbnails: settings.showThumbnails,
      busy: this.busy,
      paperLabel: paperLabel(this.paperToAdd()),
    });
    this.thumbs.update({
      pages: this.pages.map((page) => ({
        number: page.number,
        svg: this.thumbCache.get(page.id) ?? null,
      })),
      current: this.current,
      aspect: this.pages[0] ? this.pages[0].width / this.pages[0].height : 0.707,
      busy: this.busy,
    });
    const attached = this.thumbs.el.parentElement === this.root;
    if (settings.showThumbnails && !attached) {
      this.root.appendChild(this.thumbs.el);
    } else if (!settings.showThumbnails && attached) {
      this.thumbs.el.remove();
    }
    fitContrast(this.root);
  }

  private async renderThumbnails(elements: readonly ExcalidrawElement[]): Promise<void> {
    if (this.rendering || !this.host.settings().showThumbnails) {
      return;
    }
    this.rendering = true;
    try {
      for (const page of this.pages) {
        if (this.disposed || !this.host.settings().showThumbnails) {
          return;
        }
        const theme = this.api.getAppState().theme;
        const signature = `${theme}:${signatureOf(elements, page)}`;
        if (this.signatures.get(page.id) === signature) {
          continue;
        }
        const svg = await pageThumbnailSvg(this.ea, page, theme);
        if (!svg) {
          continue;
        }
        this.thumbCache.set(page.id, svg);
        this.signatures.set(page.id, signature);
        this.syncUi();
        await delay(0);
      }
    } finally {
      this.rendering = false;
    }
  }

  private pageFitsVertically(): boolean {
    const page = findPage(this.pages, this.current);
    const state = this.api.getAppState();
    if (!page || state.height <= 0) {
      return true;
    }
    const offsets = this.insets();
    return (
      page.height * state.zoom.value <= state.height - offsets.top - offsets.bottom + EDGE_SLACK
    );
  }

  private atPageEdge(direction: number): boolean {
    const page = findPage(this.pages, this.current);
    const state = this.api.getAppState();
    if (!page || direction === 0) {
      return false;
    }
    const offsets = this.insets();
    const zoom = state.zoom.value;
    const top = (page.y + state.scrollY) * zoom;
    const bottom = (page.y + page.height + state.scrollY) * zoom;
    if (direction > 0) {
      return bottom <= state.height - offsets.bottom + EDGE_SLACK;
    }
    return top >= offsets.top - EDGE_SLACK;
  }

  private wheelFlips(event: WheelEvent): boolean {
    if (this.disposed || this.busy || this.host.settings().viewMode !== "paged") {
      return false;
    }
    if (event.ctrlKey || event.metaKey) {
      return false;
    }
    const target = event.target;
    if (target instanceof Node && this.root.contains(target)) {
      return false;
    }
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
    return this.pageFitsVertically() || this.atPageEdge(event.deltaY * unit);
  }

  private onWheel = (event: WheelEvent): void => {
    if (!this.wheelFlips(event)) {
      this.wheelAccum = 0;
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    const now = Date.now();
    if (now < this.flipCooldownUntil) {
      return;
    }
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
    const delta = event.deltaY * unit;
    this.wheelAccum = this.wheelAccum * delta >= 0 ? this.wheelAccum + delta : delta;
    if (this.wheelTimer !== null) {
      this.view.ownerWindow.clearTimeout(this.wheelTimer);
    }
    this.wheelTimer = this.view.ownerWindow.setTimeout(() => {
      this.wheelAccum = 0;
      this.wheelTimer = null;
    }, WHEEL_REST);
    if (Math.abs(this.wheelAccum) >= WHEEL_FLIP_THRESHOLD) {
      const direction = this.wheelAccum > 0 ? 1 : -1;
      this.wheelAccum = 0;
      this.flipCooldownUntil = now + FLIP_COOLDOWN;
      void this.step(direction);
    }
  };

  private onKeyDown = (event: KeyboardEvent): void => {
    if (this.isSelectAll(event)) {
      this.selectPageContent();
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (event.key !== "PageDown" && event.key !== "PageUp") {
      return;
    }
    if (isTextTarget(event.target)) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    void this.step(event.key === "PageDown" ? 1 : -1);
  };

  private isSelectAll(event: KeyboardEvent): boolean {
    const typing = isTextTarget(event.target) || this.api.getAppState().editingTextElement !== null;
    const active = this.host.gea.plugin.app.workspace.activeLeaf === this.view.leaf;
    return (
      (event.metaKey || event.ctrlKey) &&
      !event.altKey &&
      !event.shiftKey &&
      event.key.toLowerCase() === "a" &&
      !typing &&
      active &&
      !this.disposed
    );
  }

  private selectPageContent(): void {
    const paged = this.host.settings().viewMode === "paged";
    const current = paged ? findPage(this.pages, this.current) : undefined;
    const pageIds = new Set(this.pages.map((page) => page.id));
    const chosen = liveElements(this.ea).filter(
      (element) =>
        !element.locked &&
        element.type !== "frame" &&
        typeof element.frameId === "string" &&
        pageIds.has(element.frameId) &&
        (!current || element.frameId === current.id),
    );
    this.api.selectElements(chosen);
  }

  async applySettings(): Promise<void> {
    if (this.disposed) {
      return;
    }
    this.syncUi();
    await this.refit();
    void this.renderThumbnails(liveElements(this.ea));
  }

  paperToAdd(): PaperKind {
    return rememberedPaper(this.pages, this.host.settings().paper);
  }

  async addPage(after = this.current, kind = this.paperToAdd()): Promise<void> {
    await this.run(async () => {
      const settings = this.host.settings();
      const plan = this.insertionPlan(liveElements(this.ea), after, 1, settings);
      const spec = plan.specs[0];
      if (!spec) {
        return;
      }
      this.ea.clear();
      this.ea.copyViewElementsToEAforEditing(shiftedElements(liveElements(this.ea), plan.shifts));
      this.applyShiftsToWorkbench(plan.shifts);
      const frameId = addPageFrame(this.ea, spec, {
        paper: kind,
        seq: nextPageSeq(this.pages),
      });
      await this.addPaperTo(frameId, spec, kind);
      await commitWorkbench(this.ea, true);
      await this.refreshPages();
      await this.showPage(this.numberOf(frameId), true);
    });
  }

  async addPageWith(kind: PaperKind): Promise<void> {
    await this.addPage(this.current, kind);
  }

  private insertionPlan(
    elements: readonly ExcalidrawElement[],
    after: number,
    count: number,
    settings: NotebookSettings,
  ): InsertionPlan {
    const first = insertPosition(this.pages, after, settings);
    const pitch = settings.pageHeight + settings.gap;
    const specs = Array.from({ length: count }, (_, index) => ({
      x: first.x,
      y: first.y + index * pitch,
      width: first.width,
      height: first.height,
      name: pageFrameName(after + 1 + index),
    }));
    const anchor =
      after >= 1 ? findPage(this.pages, Math.min(after, this.pages.length)) : undefined;
    const line = anchor
      ? anchor.y + anchor.height + settings.gap
      : after >= 1
        ? null
        : (this.pages[0]?.y ?? null);
    const shifts = line === null ? [] : belowLine(this.pages, elements, line, pitch * count);
    return { specs, shifts };
  }

  private numberOf(frameId: string): number {
    return this.pages.find((page) => page.id === frameId)?.number ?? this.current;
  }

  private applyShiftsToWorkbench(shifts: readonly Shift[]): void {
    for (const shift of shifts) {
      const copy = this.ea.getElement(shift.id);
      if (copy) {
        copy.x += shift.dx;
        copy.y += shift.dy;
      }
    }
  }

  async deletePage(number = this.current): Promise<void> {
    await this.run(async () => {
      const page = findPage(this.pages, number);
      if (!page) {
        return;
      }
      const title = `Delete page ${page.number}?`;
      const message =
        page.elementIds.length > 0
          ? "This page and everything on it will be removed. You can undo with Command Z."
          : "This empty page will be removed.";
      const ok = await openConfirm(this.host.gea.obsidian, {
        title,
        message,
        actionLabel: "Delete page",
      });
      if (!ok) {
        return;
      }
      await removeByIds(this.ea, pageRemovalIds(this.pages, number, liveElements(this.ea)));
      await this.closeGap(page);
      await this.refreshPages();
      await this.showPage(Math.min(number, this.pages.length), false);
    });
  }

  private async closeGap(removed: Page): Promise<void> {
    const settings = this.host.settings();
    const elements = liveElements(this.ea);
    const rest = getPages(elements);
    if (rest.length > 0) {
      const line = removed.y + removed.height;
      await applyShifts(this.ea, belowLine(rest, elements, line, -(removed.height + settings.gap)));
      return;
    }
    const spec = {
      x: removed.x,
      y: removed.y,
      width: removed.width,
      height: removed.height,
      name: pageFrameName(1),
    };
    this.ea.clear();
    const frameId = addPageFrame(this.ea, spec);
    await this.addPaperTo(frameId, spec, settings.paper);
    await commitWorkbench(this.ea, true);
  }

  private async refreshPaper(): Promise<void> {
    const settings = this.host.settings();
    const sizes = new Map<string, Size>();
    const add = (width: number, height: number): void => {
      sizes.set(`${width}x${height}`, { width, height });
    };
    add(settings.pageWidth, settings.pageHeight);
    for (const page of this.pages) {
      add(page.width, page.height);
    }
    for (const size of sizes.values()) {
      for (const kind of paperKinds) {
        await paperSource(this.ea, kind, size);
      }
    }
  }

  async ensurePaper(): Promise<void> {
    const page = findPage(this.pages, this.current) ?? this.pages[0];
    if (!page || page.paperId) {
      return;
    }
    await this.setPaper(this.host.settings().paper, page.number);
  }

  async setPaper(kind: PaperKind, number = this.current): Promise<void> {
    await this.run(async () => {
      const page = findPage(this.pages, number);
      if (!page) {
        return;
      }
      const spec = {
        x: page.x,
        y: page.y,
        width: page.width,
        height: page.height,
        name: page.frame.name ?? "",
      };
      if (page.paperId) {
        await removeByIds(this.ea, [page.paperId]);
      }
      this.ea.clear();
      this.markPagePaper(page, kind);
      const paperId = await this.addPaperTo(page.id, spec, kind);
      await commitWorkbench(this.ea, true);
      if (paperId) {
        sendToBack(this.ea, paperId);
      }
      this.thumbCache.delete(page.id);
      this.signatures.delete(page.id);
      await this.refreshPages();
    });
  }

  private markPagePaper(page: Page, kind: PaperKind): void {
    if (typeof page.frame.customData?.[PAGE_SEQ_MARK] !== "number") {
      return;
    }
    this.ea.copyViewElementsToEAforEditing([page.frame as ExcalidrawElement]);
    const frame = this.ea.getElement(page.id);
    if (frame) {
      this.ea.addAppendUpdateCustomData(frame.id, { [PAGE_PAPER_MARK]: kind });
    }
  }

  private async addPaperTo(
    frameId: string,
    spec: FrameSpec,
    kind: PaperKind,
  ): Promise<string | null> {
    const source = await paperSource(this.ea, kind, spec);
    if (!source) {
      return null;
    }
    return addPaperElement(this.ea, frameId, spec, source);
  }

  async importPdf(file: TFile, numbers: readonly number[]): Promise<void> {
    await this.run(async () => {
      const wanted = await this.wantedPdfPages(file, numbers);
      if (wanted.length === 0) {
        return;
      }
      const plan = this.insertionPlan(
        liveElements(this.ea),
        this.current,
        wanted.length,
        this.host.settings(),
      );
      this.ea.clear();
      this.ea.copyViewElementsToEAforEditing(shiftedElements(liveElements(this.ea), plan.shifts));
      this.applyShiftsToWorkbench(plan.shifts);
      let firstFrame = "";
      for (const [index, pdfPage] of wanted.entries()) {
        const spec = plan.specs[index];
        if (!spec) {
          continue;
        }
        const frameId = addPageFrame(this.ea, spec);
        firstFrame ||= frameId;
        await addPdfPageElement(this.ea, frameId, file, pdfPage, spec);
      }
      await commitWorkbench(this.ea, true);
      await this.refreshPages();
      await this.showPage(this.numberOf(firstFrame), true);
      const suffix = wanted.length === 1 ? "page" : "pages";
      new this.host.gea.obsidian.Notice(`Imported ${wanted.length} ${suffix} from ${file.name}.`);
    });
  }

  private async wantedPdfPages(file: TFile, numbers: readonly number[]): Promise<PdfPageInfo[]> {
    const info = await readPdfPages(file);
    return numbers
      .slice()
      .sort((a, b) => a - b)
      .map((number) => info[number - 1])
      .filter((page): page is PdfPageInfo => page !== undefined);
  }

  private async run(task: () => Promise<void>): Promise<void> {
    if (this.busy || this.disposed) {
      return;
    }
    this.busy = true;
    this.syncUi();
    try {
      await task();
    } catch (error) {
      new this.host.gea.obsidian.Notice(`Excalidraw Notebooks: ${describeError(error)}`, 6000);
    } finally {
      this.busy = false;
      if (!this.disposed) {
        await this.refreshPages();
        this.syncUi();
      }
    }
  }

  dispose(releaseViewport = true): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    const content = this.view.contentEl;
    content.removeEventListener("wheel", this.onWheel, { capture: true });
    content.removeEventListener("keydown", this.onKeyDown, true);
    this.resizeObserver.disconnect();
    for (const timer of [this.refreshTimer, this.resizeTimer, this.wheelTimer, this.settleTimer]) {
      if (timer !== null) {
        this.view.ownerWindow.clearTimeout(timer);
      }
    }
    this.bar.destroy();
    this.thumbs.destroy();
    this.releaseContrast();
    this.root.remove();
    if (releaseViewport) {
      unlockViewport(this.api);
    }
    this.ea.destroy();
  }
}
