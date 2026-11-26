import { isRtl } from "./focusNav";
import {
  beginsBusy,
  createEl,
  createFocusGuard,
  endsBusy,
  handleArrowKeys,
  setIconOnce,
} from "./kit";
import type { UiKit } from "./kit";
import { PAGE_BAR_ICONS, PAGE_BAR_LABELS, pageBarModel, samePageBarModel } from "./pageBarModel";
import type { PageBarModel, PageBarState } from "./pageBarModel";

export type { PageBarState } from "./pageBarModel";

export interface PageBarHandlers {
  onPrevious(): void;
  onNext(): void;
  onAddPage(): void;
  onChoosePageType(anchor: HTMLElement): void;
  onGoToPage(): void;
  onToggleViewMode(): void;
  onToggleThumbnails(): void;
  onOpenMenu(anchor: HTMLElement): void;
}

export interface PageBar {
  el: HTMLElement;
  update(state: PageBarState): void;
  destroy(): void;
}

interface IconHolder {
  button: HTMLButtonElement;
  holder: HTMLElement;
}

interface PageBarElements {
  root: HTMLElement;
  paging: HTMLElement;
  actions: HTMLElement;
  previous: HTMLButtonElement;
  indicator: HTMLButtonElement;
  current: HTMLElement;
  total: HTMLElement;
  next: HTMLButtonElement;
  addPage: HTMLButtonElement;
  choosePageType: HTMLButtonElement;
  viewMode: IconHolder;
  thumbnails: HTMLButtonElement;
  more: HTMLButtonElement;
  live: HTMLElement;
}

function iconButton(kit: UiKit, icon: string, label: string): IconHolder {
  const button = createEl(kit.doc, "button", "exn-bar-btn");
  const holder = createEl(kit.doc, "span", "exn-icon");
  button.type = "button";
  button.title = label;
  button.setAttribute("aria-label", label);
  button.appendChild(holder);
  setIconOnce(kit, holder, icon);
  return { button, holder };
}

function buildIndicator(kit: UiKit): {
  button: HTMLButtonElement;
  current: HTMLElement;
  total: HTMLElement;
} {
  const doc = kit.doc;
  const button = createEl(doc, "button", "exn-bar-btn exn-bar-indicator");
  const sep = createEl(doc, "span", "exn-bar-sep");
  const spinner = createEl(doc, "span", "exn-spinner");
  const current = createEl(doc, "span", "exn-bar-now");
  const total = createEl(doc, "span", "exn-bar-total");
  button.type = "button";
  button.title = PAGE_BAR_LABELS.goToPage;
  button.setAttribute("aria-label", PAGE_BAR_LABELS.goToPage);
  spinner.setAttribute("aria-hidden", "true");
  sep.append(createEl(doc, "span", "exn-bar-mark", "/"), spinner);
  button.append(
    current,
    sep,
    total,
    createEl(doc, "span", "exn-bar-empty", PAGE_BAR_LABELS.noPages),
  );
  return { button, current, total };
}

function buildPaging(kit: UiKit): {
  group: HTMLElement;
  previous: HTMLButtonElement;
  next: HTMLButtonElement;
  indicator: HTMLButtonElement;
  current: HTMLElement;
  total: HTMLElement;
} {
  const indicator = buildIndicator(kit);
  const previous = iconButton(kit, PAGE_BAR_ICONS.previous, PAGE_BAR_LABELS.previous);
  const next = iconButton(kit, PAGE_BAR_ICONS.next, PAGE_BAR_LABELS.next);
  const group = createEl(kit.doc, "div", "exn-bar-group");
  group.append(previous.button, indicator.button, next.button);
  return {
    group,
    previous: previous.button,
    next: next.button,
    indicator: indicator.button,
    current: indicator.current,
    total: indicator.total,
  };
}

function buildActions(kit: UiKit): {
  group: HTMLElement;
  addPage: HTMLButtonElement;
  choosePageType: HTMLButtonElement;
  viewMode: IconHolder;
  thumbnails: HTMLButtonElement;
  more: HTMLButtonElement;
} {
  const doc = kit.doc;
  const addPage = iconButton(kit, PAGE_BAR_ICONS.addPage, PAGE_BAR_LABELS.addPage);
  const choose = iconButton(kit, PAGE_BAR_ICONS.choosePageType, PAGE_BAR_LABELS.choosePageType);
  const viewMode = iconButton(kit, "gallery-vertical", "Switch to scrolling view");
  const thumbnails = iconButton(kit, PAGE_BAR_ICONS.thumbnails, "Show page thumbnails");
  const more = iconButton(kit, PAGE_BAR_ICONS.more, PAGE_BAR_LABELS.more);
  addPage.button.classList.add("exn-split-main");
  choose.button.classList.add("exn-split-chevron");
  choose.button.setAttribute("aria-haspopup", "menu");
  thumbnails.button.setAttribute("aria-pressed", "false");
  more.button.setAttribute("aria-haspopup", "menu");
  const split = createEl(doc, "div", "exn-split");
  split.setAttribute("role", "group");
  split.setAttribute("aria-label", PAGE_BAR_LABELS.addPage);
  split.append(addPage.button, choose.button);
  const divider = createEl(doc, "div", "exn-bar-divider");
  divider.setAttribute("aria-hidden", "true");
  const group = createEl(doc, "div", "exn-bar-group");
  group.append(split, divider, viewMode.button, thumbnails.button, more.button);
  return {
    group,
    addPage: addPage.button,
    choosePageType: choose.button,
    viewMode,
    thumbnails: thumbnails.button,
    more: more.button,
  };
}

function buildBar(kit: UiKit): PageBarElements {
  const doc = kit.doc;
  const root = createEl(doc, "div", "exn-page-bar");
  const divider = createEl(doc, "div", "exn-bar-divider");
  const live = createEl(doc, "span", "exn-sr-only");
  const paging = buildPaging(kit);
  const actions = buildActions(kit);
  root.dataset.viewportUi = "bottom";
  root.setAttribute("role", "toolbar");
  root.setAttribute("aria-label", PAGE_BAR_LABELS.toolbar);
  divider.setAttribute("aria-hidden", "true");
  live.setAttribute("aria-live", "polite");
  live.setAttribute("aria-atomic", "true");
  root.append(paging.group, divider, actions.group, live);
  return { root, paging: paging.group, actions: actions.group, ...paging, ...actions, live };
}

function applyModel(kit: UiKit, refs: PageBarElements, model: PageBarModel): void {
  const { root } = refs;
  const label = (button: HTMLButtonElement, text: string): void => {
    button.title = text;
    button.setAttribute("aria-label", text);
  };
  root.setAttribute("aria-busy", String(model.busy));
  root.dataset.empty = String(model.count === 0);
  root.style.setProperty("--exn-digits", String(model.digits));
  refs.previous.disabled = model.busy || model.previousDisabled;
  refs.next.disabled = model.busy || model.nextDisabled;
  for (const button of [
    refs.addPage,
    refs.choosePageType,
    refs.viewMode.button,
    refs.thumbnails,
    refs.more,
  ]) {
    button.disabled = model.busy;
  }
  refs.indicator.disabled = model.busy || model.count === 0;
  refs.current.textContent = String(model.page);
  refs.total.textContent = String(model.count);
  label(refs.indicator, model.indicatorLabel);
  label(refs.addPage, model.addLabel);
  label(refs.viewMode.button, model.viewLabel);
  label(refs.thumbnails, model.thumbnailsLabel);
  refs.thumbnails.setAttribute("aria-pressed", String(model.thumbnailsPressed));
  setIconOnce(kit, refs.viewMode.holder, model.viewIcon);
}

function bindEvents(refs: PageBarElements, handlers: PageBarHandlers, signal: AbortSignal): void {
  const doc = refs.root.ownerDocument;
  const clicks: Array<[HTMLButtonElement, () => void]> = [
    [refs.previous, handlers.onPrevious],
    [refs.indicator, handlers.onGoToPage],
    [refs.next, handlers.onNext],
    [refs.addPage, handlers.onAddPage],
    [refs.choosePageType, () => handlers.onChoosePageType(refs.choosePageType)],
    [refs.viewMode.button, handlers.onToggleViewMode],
    [refs.thumbnails, handlers.onToggleThumbnails],
  ];
  const buttons = clicks.map(([button]) => button);
  for (const [button, handler] of clicks) {
    button.addEventListener("click", handler, { signal });
  }
  refs.more.addEventListener("click", () => handlers.onOpenMenu(refs.more), { signal });
  buttons.push(refs.more);
  refs.root.addEventListener(
    "keydown",
    (event) => {
      handleArrowKeys(event, buttons, "horizontal", doc);
    },
    { signal },
  );
}

function syncWrapped(refs: PageBarElements): void {
  const { root } = refs;
  if (!root.isConnected) {
    root.dataset.wrapped = "false";
    return;
  }
  root.dataset.wrapped = "false";
  const pagingTop = refs.paging.getBoundingClientRect().top;
  const actionsTop = refs.actions.getBoundingClientRect().top;
  if (Math.abs(pagingTop - actionsTop) > 1) {
    root.dataset.wrapped = "true";
  }
}

function sideInsets(root: HTMLElement, rtl: boolean): { start: number; end: number } {
  const parent = root.parentElement;
  if (!parent) {
    return { start: 0, end: 0 };
  }
  const box = parent.getBoundingClientRect();
  const middle = box.left + box.width / 2;
  let left = 0;
  let right = 0;
  const sides = Array.from(parent.querySelectorAll<HTMLElement>('[data-viewport-ui="side"]'));
  for (const side of sides) {
    const rect = side.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const before = rect.left + rect.width / 2 < middle;
      left = Math.max(left, before ? rect.right - box.left : 0);
      right = Math.max(right, before ? 0 : box.right - rect.left);
    }
  }
  return rtl ? { start: right, end: left } : { start: left, end: right };
}

function syncSide(doc: Document, root: HTMLElement): void {
  const insets = sideInsets(root, isRtl(doc));
  root.style.setProperty("--exn-bar-start", `${insets.start}px`);
  root.style.setProperty("--exn-bar-end", `${insets.end}px`);
}

interface LayoutSync {
  request(): void;
  stop(): void;
}

function createLayoutSync(kit: UiKit, refs: PageBarElements): LayoutSync {
  let frame = 0;
  let watched: Element | null = null;
  const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => run());
  function run(): void {
    const parent = refs.root.parentElement;
    frame = 0;
    if (observer && parent && parent !== watched) {
      observer.disconnect();
      observer.observe(parent);
      watched = parent;
    }
    syncWrapped(refs);
    syncSide(kit.doc, refs.root);
  }
  return {
    request(): void {
      if (frame === 0) {
        frame = requestAnimationFrame(run);
      }
    },
    stop(): void {
      cancelAnimationFrame(frame);
      observer?.disconnect();
    },
  };
}

function announce(refs: PageBarElements, last: PageBarModel | null, model: PageBarModel): void {
  if (last && last.announcement !== model.announcement) {
    refs.live.textContent = model.announcement;
  }
}

export function createPageBar(kit: UiKit, handlers: PageBarHandlers): PageBar {
  const refs = buildBar(kit);
  const doc = kit.doc;
  const controller = new AbortController();
  const focus = createFocusGuard(doc, refs.root);
  const layout = createLayoutSync(kit, refs);
  let last: PageBarModel | null = null;
  bindEvents(refs, handlers, controller.signal);
  layout.request();
  return {
    el: refs.root,
    update(state: PageBarState): void {
      const model = pageBarModel(state);
      const wasBusy = last?.busy;
      if (last && samePageBarModel(last, model)) {
        return;
      }
      if (beginsBusy(wasBusy, model.busy)) {
        focus.hold();
      }
      applyModel(kit, refs, model);
      if (endsBusy(wasBusy, model.busy)) {
        focus.release();
      }
      announce(refs, last, model);
      last = model;
      layout.request();
    },
    destroy(): void {
      controller.abort();
      layout.stop();
      refs.root.remove();
    },
  };
}
