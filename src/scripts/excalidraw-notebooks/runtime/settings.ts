import { normalizeSettings } from "../model/notebook";
import type { NotebookSettings } from "../types";
import { pluginInternals } from "./internal";

const STORE_KEY = "Notebooks/excalidraw-notebooks";

const asPartial = (value: unknown): Partial<NotebookSettings> | undefined =>
  typeof value === "object" && value !== null ? (value as Partial<NotebookSettings>) : undefined;

export const loadSettings = (gea: ExcalidrawAutomate): NotebookSettings =>
  normalizeSettings(asPartial(pluginInternals(gea).settings.scriptEngineSettings[STORE_KEY]));

export const saveSettings = async (
  gea: ExcalidrawAutomate,
  settings: NotebookSettings,
): Promise<void> => {
  pluginInternals(gea).settings.scriptEngineSettings[STORE_KEY] = { ...settings };
  await pluginInternals(gea).saveSettings();
};
