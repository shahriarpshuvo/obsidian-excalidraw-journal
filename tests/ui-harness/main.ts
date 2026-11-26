import type { NotebookSettings, ViewMode } from "../../src/scripts/excalidraw-notebooks/types";
import type { UiKit } from "../../src/scripts/excalidraw-notebooks/ui/kit";
import {
  createPageBar,
  type PageBar,
  type PageBarState,
} from "../../src/scripts/excalidraw-notebooks/ui/pageBar";
import {
  createSettingsForm,
  type SettingsForm,
} from "../../src/scripts/excalidraw-notebooks/ui/settingsForm";
import { NOTEBOOK_UI_STYLES } from "../../src/scripts/excalidraw-notebooks/ui/styles";
import {
  createThumbnails,
  type ThumbnailPage,
  type Thumbnails,
} from "../../src/scripts/excalidraw-notebooks/ui/thumbnails";
import { DARK_TOKENS, LIGHT_TOKENS } from "./tokens";

interface Scene {
  page: number;
  count: number;
  viewMode: ViewMode;
  showThumbnails: boolean;
  busy: boolean;
  paperLabel: string;
}

interface Shell {
  root: HTMLElement;
  container: HTMLElement;
  pages: HTMLElement;
}

const params = new URLSearchParams(window.location.search);
const param = (name: string, fallback: string): string => params.get(name) ?? fallback;

const SVG_NS = ["http:", "", "www.w3.org", "2000", "svg"].join("/");

const BASE: Scene = {
  page: 3,
  count: 12,
  viewMode: "paged",
  showThumbnails: false,
  busy: false,
  paperLabel: "Dotted",
};

const SCENES: Record<string, Scene> = {
  default: BASE,
  busy: { ...BASE, busy: true },
  first: { ...BASE, page: 1 },
  last: { ...BASE, page: 12 },
  single: { ...BASE, page: 1, count: 1 },
  scroll: { ...BASE, viewMode: "scroll" },
  thumbs: { ...BASE, showThumbnails: true },
  large: { ...BASE, page: 123, count: 456 },
  many: { ...BASE, page: 120, count: 200, showThumbnails: true },
  empty: { ...BASE, page: 0, count: 0 },
  settings: BASE,
};

const ICONS: Record<string, string> = {
  "chevron-left": '<path d="m15 18-6-6 6-6"/>',
  "chevron-right": '<path d="m9 18 6-6-6-6"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  minus: '<path d="M5 12h14"/>',
  "more-horizontal":
    '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  "panel-left": '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/>',
  "gallery-vertical":
    '<path d="M3 2h18"/><rect width="18" height="12" x="3" y="6" rx="1"/><path d="M3 22h18"/>',
  "book-open":
    '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
  "undo-2":
    '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5 5.5 5.5 0 0 1-5.5 5.5H11"/>',
  "redo-2":
    '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0-5.5 5.5 5.5 5.5 0 0 0 5.5 5.5H13"/>',
  settings:
    '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  "file-up":
    '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M12 12v6"/><path d="m15 15-3-3-3 3"/>',
  "trash-2":
    '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
};

const kit: UiKit = {
  doc: document,
  setIcon(el: HTMLElement, icon: string): void {
    const svg = document.createElementNS(SVG_NS, "svg");
    const fallback = '<circle cx="12" cy="12" r="5"/>';
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = ICONS[icon] ?? fallback;
    el.replaceChildren(svg);
  },
};

function make(tag: string, className: string, text?: string): HTMLElement {
  const el = document.createElement(tag);
  el.className = className;
  if (text !== undefined) {
    el.textContent = text;
  }
  return el;
}

function injectStyles(): void {
  for (const css of [DARK_TOKENS, LIGHT_TOKENS, NOTEBOOK_UI_STYLES]) {
    const style = make("style", "");
    style.textContent = css;
    document.head.appendChild(style);
  }
}

function pageMarkup(seed: number): string {
  const lines = Array.from(
    { length: 22 },
    (_, index) => `<line x1="60" y1="${190 + index * 40}" x2="734" y2="${190 + index * 40}"/>`,
  ).join("");
  const ink = Array.from(
    { length: 5 },
    (_, index) =>
      `<path d="M70 ${210 + index * 80} c 40 ${-16 - index * 3}, 90 ${12 + (seed % 5)}, 150 ${
        index % 2 === 0 ? -8 : 6
      } s 120 ${-10 + (seed % 7)}, 180 ${((seed + index) % 9) - 4}"/>`,
  ).join("");
  const titles = ["Week 3 notes", "Cell structure", "Problem set 4", "Lab outline", "Draft 2"];
  const title = titles[seed % titles.length];
  return (
    `<svg xmlns="${SVG_NS}" width="794" height="1123" viewBox="0 0 794 1123">` +
    '<rect width="794" height="1123" fill="#fffdf8"/>' +
    `<g stroke="#c5d3df" stroke-width="1.5">${lines}</g>` +
    '<line x1="60" y1="150" x2="734" y2="150" stroke="#1f2933" stroke-width="2"/>' +
    `<text x="60" y="118" font-size="44" fill="#1f2933" font-family="Segoe UI, Helvetica, Arial, sans-serif">${title}</text>` +
    `<text x="60" y="980" font-size="26" fill="#8a94a0" font-family="Segoe UI, Helvetica, Arial, sans-serif">Page ${seed}</text>` +
    `<g fill="none" stroke="#1e66a5" stroke-width="4" stroke-linecap="round">${ink}</g>` +
    "</svg>"
  );
}

function buildFooter(): HTMLElement {
  const footer = make("div", "harness-footer");
  for (const icon of ["undo-2", "redo-2", "minus", "plus"]) {
    const holder = make("span", "exn-icon");
    kit.setIcon(holder, icon);
    footer.appendChild(holder);
  }
  return footer;
}

function buildShell(): Shell {
  const workspace = document.getElementById("harness");
  const header = make("div", "view-header", "Notebooks UI harness");
  const content = make("div", "view-content");
  const container = make("div", "excalidraw-container");
  const pages = make("div", "harness-pages");
  const root = make("div", "exn-root");
  content.appendChild(container);
  container.append(pages, buildFooter(), root);
  workspace?.replaceChildren(header, content);
  return { root, container, pages };
}

function fitPages(shell: Shell, scene: Scene): void {
  const bar = shell.root.querySelector<HTMLElement>(".exn-page-bar");
  const thumbs = shell.root.querySelector<HTMLElement>(".exn-thumbs");
  const left = thumbs ? thumbs.getBoundingClientRect().width : 0;
  const box = shell.container.getBoundingClientRect();
  const belowBar = bar ? box.bottom - bar.getBoundingClientRect().bottom : 0;
  const barSpace = bar ? bar.offsetHeight + belowBar : 0;
  const side = Math.max(24, (shell.container.clientWidth - left) * 0.04);
  const width = shell.container.clientWidth - left - side * 2;
  const height = shell.container.clientHeight - 24 - barSpace - 24;
  const pageWidth = Math.min(width, (height * 794) / 1123);
  const extra = height - (pageWidth * 1123) / 794;
  shell.pages.style.left = `${left}px`;
  shell.pages.style.paddingTop = `${24 + (scene.viewMode === "paged" ? extra / 2 : 0)}px`;
  shell.pages.style.gap = `${scene.viewMode === "scroll" ? Math.max(40, extra / 2) : 0}px`;
  for (const page of Array.from(shell.pages.children)) {
    (page as HTMLElement).style.width = `${Math.max(0, pageWidth)}px`;
  }
}

function showPages(shell: Shell, scene: Scene): void {
  const count = scene.viewMode === "scroll" ? 2 : 1;
  const pages = Array.from({ length: count }, (_, index) => {
    const page = make("div", "harness-page");
    page.innerHTML = pageMarkup(scene.page + index);
    return page;
  });
  shell.pages.replaceChildren(...pages);
}

function showMenu(anchor: HTMLElement): void {
  const menu = make("div", "harness-menu");
  const close = (): void => {
    document.removeEventListener("pointerdown", outside, true);
    menu.remove();
    anchor.focus();
  };
  const outside = (event: PointerEvent): void => {
    if (!menu.contains(event.target as Node)) {
      close();
    }
  };
  const items: Array<[string, string]> = [
    ["settings", "Notebook settings"],
    ["file-up", "Import PDF pages"],
    ["trash-2", "Delete page"],
  ];
  menu.setAttribute("role", "menu");
  menu.setAttribute("aria-label", "More actions");
  for (const [icon, label] of items) {
    const item = make("button", "harness-menu-item");
    const holder = make("span", "exn-icon");
    item.type = "button";
    item.setAttribute("role", "menuitem");
    item.append(holder, document.createTextNode(label));
    kit.setIcon(holder, icon);
    item.addEventListener("click", close);
    menu.appendChild(item);
  }
  const rect = anchor.getBoundingClientRect();
  menu.style.left = `${Math.max(8, rect.right - 208)}px`;
  menu.style.bottom = `${window.innerHeight - rect.top + 8}px`;
  menu.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      close();
    }
  });
  document.addEventListener("pointerdown", outside, true);
  document.body.appendChild(menu);
  (menu.querySelector("button") as HTMLElement).focus();
}

function barState(scene: Scene): PageBarState {
  return {
    page: scene.page,
    count: scene.count,
    viewMode: scene.viewMode,
    showThumbnails: scene.showThumbnails,
    busy: scene.busy,
    paperLabel: scene.paperLabel,
  };
}

function thumbPages(count: number): ThumbnailPage[] {
  return Array.from({ length: count }, (_, index) => {
    const number = index + 1;
    const loading = count > 40 && number % 7 === 0;
    return { number, svg: loading ? null : pageMarkup(number) };
  });
}

function mountNotebook(shell: Shell, scene: Scene): void {
  const state = { ...scene };
  let bar: PageBar;
  let thumbs: Thumbnails | null = null;
  let cache: ThumbnailPage[] = [];
  const sync = (): void => {
    const started = performance.now();
    if (cache.length !== state.count) {
      cache = thumbPages(state.count);
    }
    bar.update(barState(state));
    if (state.showThumbnails && !thumbs) {
      thumbs = createThumbnails(kit, {
        onSelect(page: number): void {
          if (state.busy) {
            return;
          }
          state.page = page;
          sync();
        },
      });
      shell.root.appendChild(thumbs.el);
    } else if (!state.showThumbnails && thumbs) {
      thumbs.destroy();
      thumbs = null;
    }
    thumbs?.update({
      pages: cache,
      current: state.page,
      aspect: 794 / 1123,
      busy: state.busy,
    });
    fitPages(shell, state);
    document.documentElement.dataset.syncMs = String(Math.round(performance.now() - started));
  };
  bar = createPageBar(kit, {
    onPrevious(): void {
      state.page = Math.max(1, state.page - 1);
      sync();
    },
    onNext(): void {
      state.page = Math.min(state.count, state.page + 1);
      sync();
    },
    onAddPage(): void {
      if (state.busy) {
        return;
      }
      state.busy = true;
      sync();
      window.setTimeout(() => {
        state.busy = false;
        state.count += 1;
        state.page = state.count;
        sync();
      }, 800);
    },
    onChoosePageType(): void {
      const answer = window.prompt("Page type: plain, ruled, dotted or grid", state.paperLabel);
      const choice = String(answer ?? "").trim().toLowerCase();
      if (choice === "plain" || choice === "ruled" || choice === "dotted" || choice === "grid") {
        state.paperLabel = `${choice.charAt(0).toUpperCase()}${choice.slice(1)}`;
        sync();
      }
    },
    onGoToPage(): void {
      const answer = window.prompt("Go to page", String(state.page));
      const page = Number(answer);
      if (answer !== null && Number.isFinite(page)) {
        state.page = Math.min(Math.max(1, Math.trunc(page)), state.count);
        sync();
      }
    },
    onToggleViewMode(): void {
      state.viewMode = state.viewMode === "paged" ? "scroll" : "paged";
      showPages(shell, state);
      sync();
    },
    onToggleThumbnails(): void {
      state.showThumbnails = !state.showThumbnails;
      sync();
    },
    onOpenMenu(anchor: HTMLElement): void {
      showMenu(anchor);
    },
  });
  shell.root.appendChild(bar.el);
  showPages(shell, state);
  sync();
  window.addEventListener("resize", () => fitPages(shell, state));
  const busyFor = Number(param("busy", "0"));
  if (busyFor > 0) {
    window.setTimeout(() => {
      state.busy = true;
      sync();
    }, 600);
    window.setTimeout(() => {
      state.busy = false;
      sync();
    }, 600 + busyFor);
  }
}

function openSettings(initial: NotebookSettings, withErrors: boolean): void {
  const overlay = make("div", "modal-container");
  const modal = make("div", "modal");
  const body = make("div", "exn-dialog");
  const status = make("p", "", "");
  const actions = make("div", "exn-dialog-actions");
  const cancel = make("button", "", "Cancel");
  const save = make("button", "mod-cta", "Save");
  const form: SettingsForm = createSettingsForm(kit, initial, {
    onSubmit(): void {
      status.textContent = "Saved";
    },
  });
  const close = (): void => overlay.remove();
  status.setAttribute("role", "status");
  cancel.type = "button";
  save.type = "button";
  cancel.addEventListener("click", close);
  save.addEventListener("click", () => {
    if (Object.keys(form.validate()).length === 0) {
      status.textContent = "Saved";
    } else {
      form.focusFirstError();
    }
  });
  overlay.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      close();
    }
  });
  body.append(form.el, status, actions);
  actions.append(cancel, save);
  modal.append(make("div", "modal-title", "Excalidraw Notebooks settings"), body);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
  if (withErrors) {
    setInvalidValues(form.el);
    form.validate();
  }
}

function setInvalidValues(form: HTMLElement): void {
  const field = (name: string): HTMLInputElement | HTMLSelectElement | null =>
    form.querySelector(`[data-field="${name}"]`)?.querySelector("input, select") ?? null;
  const values: Record<string, string> = {
    folder: "",
    pageWidth: "12.5",
    pageHeight: "199",
    gap: "",
  };
  for (const [name, value] of Object.entries(values)) {
    const input = field(name);
    if (input) {
      input.value = value;
    }
  }
}

function applyFocus(shell: Shell): void {
  const [target, raw] = param("focus", "").split(":");
  const index = Number(raw);
  const controls = Array.from(shell.root.querySelectorAll<HTMLElement>(".exn-page-bar button"));
  const focuses: Record<string, HTMLElement | null | undefined> = {
    bar: controls[index],
    thumb: shell.root.querySelector(`.exn-thumb-button[data-page="${raw}"]`),
    first: document.querySelector<HTMLElement>(".modal input, .modal select"),
    toggle: document.querySelector<HTMLElement>(".modal .exn-toggle-input"),
    select: document.querySelector<HTMLElement>(".modal select"),
    save: document.querySelector<HTMLElement>(".modal .mod-cta"),
    error: null,
  };
  if (target === "error") {
    document.querySelector<HTMLFormElement>(".modal form")?.dispatchEvent(new Event("submit"));
    return;
  }
  (focuses[target] ?? null)?.focus();
}

function render(): void {
  const name = param("state", "default");
  const base = SCENES[name] ?? BASE;
  const scene: Scene = param("thumbs", "0") === "1" ? { ...base, showThumbnails: true } : base;
  const shell = buildShell();
  const content = shell.container.parentElement;
  const pane = Number(param("pane", "0"));
  if (content && pane > 0) {
    content.style.maxWidth = `${pane}px`;
  }
  document.documentElement.classList.toggle("theme-light", param("theme", "dark") === "light");
  injectStyles();
  if (name === "settings") {
    openSettings(
      {
        folder: "Excalidraw/Notebooks",
        pageWidth: 794,
        pageHeight: 1123,
        gap: 40,
        paper: "ruled",
        viewMode: "paged",
        showThumbnails: false,
      },
      param("errors", "0") === "1",
    );
  } else {
    mountNotebook(shell, scene);
  }
  applyFocus(shell);
  document.documentElement.dataset.ready = "true";
}

render();
