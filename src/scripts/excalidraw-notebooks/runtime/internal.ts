import type { Command, Menu, MenuItem, TFile } from "obsidian";
import { placeAfter } from "../ui/menuOrder";

export type NotebookView = NonNullable<ExcalidrawAutomate["targetView"]>;

export interface PluginInternals {
  readonly settings: { scriptEngineSettings: Record<string, unknown>; folder?: string };
  addCommand(command: Command): Command;
  saveSettings(): Promise<void>;
}

export interface ViewInternals {
  readonly excalidrawAPI: ExcalidrawAPI;
  readonly containerEl: HTMLElement;
  readonly file: TFile | null;
  readonly _loaded?: boolean;
  getViewElements(): readonly ExcalidrawElement[];
  getViewType?(): string;
  isDirty?(): boolean;
  isPersistenceBusy?(): boolean;
  save?(): Promise<unknown>;
}

interface EaHolder {
  ExcalidrawAutomate: {
    constructor: new (plugin: unknown, view?: NotebookView) => ExcalidrawAutomate;
  };
}

export const pluginInternals = (ea: ExcalidrawAutomate): PluginInternals =>
  ea.plugin as unknown as PluginInternals;

export interface CommandRegistry {
  removeCommand(id: string): void;
}

export const commandRegistry = (ea: ExcalidrawAutomate): CommandRegistry =>
  ea.plugin.app as unknown as CommandRegistry;

type FileOpenHook = (data: {
  ea: ExcalidrawAutomate;
  excalidrawFile: TFile;
  view: NotebookView;
}) => Promise<void>;

export const clearFileOpenHook = (gea: ExcalidrawAutomate): void => {
  (gea as unknown as { onFileOpenHook: FileOpenHook | null }).onFileOpenHook = null;
};

interface MenuItemInternals {
  readonly titleEl?: HTMLElement | null;
}

interface I18n {
  t(key: string, options: { ns: string }): unknown;
}

const NEW_NOTE_KEY = "plugins.file-explorer.menu-opt-new-note";
const NEW_NOTE_FALLBACK = "New note";

export const newNoteTitle = (): string => {
  const i18n = (window as unknown as { i18next?: I18n }).i18next;
  const title = i18n?.t(NEW_NOTE_KEY, { ns: "default" });
  return typeof title === "string" && title !== "" && !title.includes("menu-opt-new-note")
    ? title
    : NEW_NOTE_FALLBACK;
};

export const placeAfterNewNote = (menu: Menu, item: MenuItem): void => {
  const items = (menu as unknown as { items: MenuItemInternals[] }).items;
  placeAfter(
    items,
    item as unknown as MenuItemInternals,
    newNoteTitle(),
    (other) => other.titleEl?.textContent,
  );
};

export const hostFont = (view: NotebookView): string => {
  const container = liveView(view).containerEl;
  const host = container.parentElement ?? container;
  return host.ownerDocument.defaultView?.getComputedStyle(host).fontFamily ?? "";
};

type ViewportRequest = Parameters<ExcalidrawAPI["setViewport"]>[0];

export const applyViewport = (api: ExcalidrawAPI, request: ViewportRequest | null): Promise<void> =>
  Promise.resolve(api.setViewport(request as ViewportRequest)).then(() => undefined);

export const releaseViewport = (api: ExcalidrawAPI): void => {
  try {
    api.updateScene({ appState: { scrollConstraints: null } });
    void applyViewport(api, null);
  } catch {}
};

export const viewLocked = (view: NotebookView): boolean => {
  const api = liveView(view).excalidrawAPI;
  return Boolean(api?.getAppState().scrollConstraints);
};

export const liveView = (view: NotebookView): ViewInternals => view as unknown as ViewInternals;

export const newEa = (gea: ExcalidrawAutomate, view?: NotebookView): ExcalidrawAutomate => {
  const holder = window as unknown as EaHolder;
  return new holder.ExcalidrawAutomate.constructor(gea.plugin, view);
};

export const isTextTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
};

export const delay = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
