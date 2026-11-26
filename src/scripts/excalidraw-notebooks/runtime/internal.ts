import type { Command, Menu, MenuItem, TFile } from "obsidian";

export type NotebookView = NonNullable<ExcalidrawAutomate["targetView"]>;

export interface PluginInternals {
  readonly settings: { scriptEngineSettings: Record<string, unknown> };
  addCommand(command: Command): Command;
  saveSettings(): Promise<void>;
}

export interface ViewInternals {
  readonly excalidrawAPI: ExcalidrawAPI;
  readonly containerEl: HTMLElement;
  readonly file: TFile | null;
  getViewElements(): readonly ExcalidrawElement[];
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

export const submenuOf = (item: MenuItem): Menu =>
  (item as unknown as { setSubmenu(): Menu }).setSubmenu();

export const hostFont = (view: NotebookView): string => {
  const container = liveView(view).containerEl;
  const host = container.parentElement ?? container;
  return host.ownerDocument.defaultView?.getComputedStyle(host).fontFamily ?? "";
};

type ViewportRequest = Parameters<ExcalidrawAPI["setViewport"]>[0];

export const applyViewport = (
  api: ExcalidrawAPI,
  request: ViewportRequest | null,
): Promise<void> =>
  Promise.resolve(api.setViewport(request as ViewportRequest)).then(
    () => undefined,
  );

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
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
};

export const delay = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
