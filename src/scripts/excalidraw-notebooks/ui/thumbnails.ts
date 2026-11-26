import { beginsBusy, createEl, createFocusGuard, endsBusy, handleArrowKeys } from "./kit";
import type { FocusGuard, UiKit } from "./kit";
import {
  isCurrentPage,
  normalizeAspect,
  normalizePageNumber,
  revealMode,
  revealTarget,
} from "./thumbnailsModel";
import type { RevealMode, ThumbnailPage, ThumbnailsState } from "./thumbnailsModel";

export type { ThumbnailPage, ThumbnailsState } from "./thumbnailsModel";

export interface Thumbnails {
  el: HTMLElement;
  update(state: ThumbnailsState): void;
  destroy(): void;
}

interface ThumbItem {
  li: HTMLElement;
  button: HTMLButtonElement;
  preview: HTMLElement;
  label: HTMLElement;
  number: number;
  current: boolean;
  svg: string | null | undefined;
}

interface ThumbRefs {
  root: HTMLElement;
  list: HTMLElement;
  empty: HTMLElement;
  items: ThumbItem[];
  attached: boolean;
  focus: FocusGuard;
}

interface ThumbMemory {
  last: ThumbnailsState | null;
  aspect: number;
  busy: boolean;
}

function parsePreview(doc: Document, svg: string): SVGSVGElement | null {
  const view = doc.defaultView;
  if (!view) {
    return null;
  }
  const parsed = new view.DOMParser().parseFromString(svg, "image/svg+xml");
  const root = parsed.documentElement;
  if (!(root instanceof view.SVGSVGElement)) {
    return null;
  }
  if (parsed.getElementsByTagName("parsererror").length > 0) {
    return null;
  }
  root.querySelectorAll("script").forEach((node) => node.remove());
  Array.from(root.querySelectorAll("*")).forEach((node) => {
    Array.from(node.attributes).forEach((attr) => {
      if (/^on/i.test(attr.name)) {
        node.removeAttribute(attr.name);
      }
    });
  });
  root.removeAttribute("width");
  root.removeAttribute("height");
  root.setAttribute("preserveAspectRatio", "xMidYMid meet");
  return doc.adoptNode(root);
}

function createItem(kit: UiKit, page: ThumbnailPage, busy: boolean): ThumbItem {
  const doc = kit.doc;
  const li = createEl(doc, "li", "exn-thumb");
  const button = createEl(doc, "button", "exn-thumb-button");
  const box = createEl(doc, "span", "exn-thumb-box");
  const skeleton = createEl(doc, "span", "exn-thumb-skeleton");
  const preview = createEl(doc, "span", "exn-thumb-preview");
  const label = createEl(doc, "span", "exn-thumb-number");
  const number = normalizePageNumber(page.number, 1);
  button.type = "button";
  button.disabled = busy;
  button.dataset.page = String(number);
  button.setAttribute("aria-label", `Page ${number}`);
  box.setAttribute("aria-hidden", "true");
  label.textContent = String(number);
  li.dataset.preview = "loading";
  box.append(skeleton, preview);
  button.append(box, label);
  li.appendChild(button);
  return { li, button, preview, label, number, current: false, svg: undefined };
}

function renderPreview(kit: UiKit, item: ThumbItem, source: string | null): void {
  const svg = source === null ? null : parsePreview(kit.doc, source);
  const state = source === null ? "loading" : svg ? "ready" : "failed";
  item.li.dataset.preview = state;
  if (svg) {
    item.preview.replaceChildren(svg);
  } else {
    item.preview.replaceChildren();
  }
}

function patchItem(kit: UiKit, item: ThumbItem, page: ThumbnailPage, current: number): void {
  const number = normalizePageNumber(page.number, item.number);
  if (item.number !== number) {
    item.number = number;
    item.button.dataset.page = String(number);
    item.button.setAttribute("aria-label", `Page ${number}`);
    item.label.textContent = String(number);
  }
  const active = isCurrentPage(number, current);
  if (item.current !== active) {
    item.current = active;
    if (active) {
      item.button.setAttribute("aria-current", "page");
    } else {
      item.button.removeAttribute("aria-current");
    }
  }
  if (item.svg !== page.svg) {
    item.svg = page.svg;
    renderPreview(kit, item, page.svg);
  }
}

function syncLength(
  kit: UiKit,
  refs: ThumbRefs,
  pages: readonly ThumbnailPage[],
  busy: boolean,
): void {
  for (const item of refs.items.splice(pages.length)) {
    item.li.remove();
  }
  if (refs.items.length === pages.length) {
    return;
  }
  const fragment = kit.doc.createDocumentFragment();
  for (const page of pages.slice(refs.items.length)) {
    const item = createItem(kit, page, busy);
    refs.items.push(item);
    fragment.appendChild(item.li);
  }
  refs.list.appendChild(fragment);
}

function syncBusy(refs: ThumbRefs, busy: boolean): void {
  refs.list.setAttribute("aria-busy", String(busy));
  for (const item of refs.items) {
    item.button.disabled = busy;
  }
}

function patchPages(kit: UiKit, refs: ThumbRefs, state: ThumbnailsState, current: number): void {
  for (const [index, page] of state.pages.entries()) {
    const item = refs.items[index];
    if (item) {
      patchItem(kit, item, page, current);
    }
  }
}

function prefersReducedMotion(list: HTMLElement): boolean {
  const reduce = "(prefers-reduced-motion: reduce)";
  return list.ownerDocument.defaultView?.matchMedia(reduce).matches === true;
}

function revealCurrent(refs: ThumbRefs, mode: RevealMode): void {
  if (mode === "none") {
    return;
  }
  const { list } = refs;
  const item = refs.items.find((candidate) => candidate.current);
  if (!item) {
    return;
  }
  const viewTop = list.scrollTop;
  const target = revealTarget(item.li.offsetTop, item.li.offsetHeight, viewTop, list.clientHeight);
  const slide = mode === "slide" && !prefersReducedMotion(list);
  if (target !== viewTop) {
    list.scrollTo({ top: target, behavior: slide ? "smooth" : "instant" });
  }
}

function build(kit: UiKit): ThumbRefs {
  const root = createEl(kit.doc, "nav", "exn-thumbs");
  const list = createEl(kit.doc, "ol", "exn-thumbs-list");
  const gap = createEl(kit.doc, "li", "exn-thumbs-gap");
  const empty = createEl(kit.doc, "p", "exn-thumbs-empty");
  root.dataset.viewportUi = "side";
  root.setAttribute("aria-label", "Pages");
  list.setAttribute("role", "list");
  gap.setAttribute("aria-hidden", "true");
  empty.textContent = "No pages yet. Add the first one from the bar below.";
  list.appendChild(gap);
  root.append(list, empty);
  return {
    root,
    list,
    empty,
    items: [],
    attached: false,
    focus: createFocusGuard(kit.doc, root),
  };
}

function bindEvents(
  refs: ThumbRefs,
  handlers: { onSelect(page: number): void },
  signal: AbortSignal,
): void {
  const doc = refs.root.ownerDocument;
  refs.list.addEventListener(
    "click",
    (event) => {
      const button = event.target instanceof Element ? event.target.closest("button") : null;
      const page = button instanceof HTMLButtonElement ? Number(button.dataset.page) : NaN;
      if (button instanceof HTMLButtonElement && !button.disabled && Number.isFinite(page)) {
        handlers.onSelect(page);
      }
    },
    { signal },
  );
  refs.list.addEventListener(
    "keydown",
    (event) => {
      handleArrowKeys(
        event,
        refs.items.map((item) => item.button),
        "vertical",
        doc,
      );
    },
    { signal },
  );
}

function syncAspect(root: HTMLElement, memory: ThumbMemory, aspect: number): void {
  if (aspect !== memory.aspect) {
    root.style.setProperty("--exn-thumb-aspect", String(aspect));
    memory.aspect = aspect;
  }
}

function applyState(
  kit: UiKit,
  refs: ThumbRefs,
  memory: ThumbMemory,
  state: ThumbnailsState,
): void {
  const { root } = refs;
  const wasBusy = memory.busy;
  const attached = root.isConnected && !refs.attached;
  const mode: RevealMode = attached ? "jump" : revealMode(memory.last, state);
  refs.attached = root.isConnected;
  if (beginsBusy(wasBusy, state.busy)) {
    refs.focus.hold();
  }
  syncLength(kit, refs, state.pages, state.busy);
  if (state.busy !== wasBusy) {
    syncBusy(refs, state.busy);
  }
  syncAspect(root, memory, normalizeAspect(state.aspect));
  refs.empty.hidden = state.pages.length > 0;
  patchPages(kit, refs, state, normalizePageNumber(state.current, 1));
  if (endsBusy(wasBusy, state.busy)) {
    refs.focus.release();
  }
  memory.last = state;
  memory.busy = state.busy;
  revealCurrent(refs, mode);
}

function syncAttached(refs: ThumbRefs): void {
  const connected = refs.root.isConnected;
  refs.attached = connected;
  if (connected) {
    revealCurrent(refs, "jump");
  }
}

export function createThumbnails(
  kit: UiKit,
  handlers: { onSelect(page: number): void },
): Thumbnails {
  const refs = build(kit);
  const controller = new AbortController();
  const memory: ThumbMemory = { last: null, aspect: NaN, busy: false };
  const observer =
    typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => syncAttached(refs));
  bindEvents(refs, handlers, controller.signal);
  observer?.observe(refs.root);
  return {
    el: refs.root,
    update(state: ThumbnailsState): void {
      applyState(kit, refs, memory, state);
    },
    destroy(): void {
      controller.abort();
      observer?.disconnect();
      refs.items.length = 0;
      refs.root.remove();
    },
  };
}
