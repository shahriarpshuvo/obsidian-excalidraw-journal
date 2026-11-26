import { PAGE_GAP_RANGE, PAGE_SIZE_RANGE } from "../model/notebook";
import type { NotebookSettings, PaperKind, ViewMode } from "../types";

export { PAGE_GAP_RANGE, PAGE_SIZE_RANGE };

export interface SettingsFormValues {
  folder: string;
  pageWidth: string;
  pageHeight: string;
  gap: string;
  paper: string;
  viewMode: string;
  showThumbnails: boolean;
}

export type SettingsField = keyof SettingsFormValues;
export type SettingsErrors = Record<string, string>;

export interface SettingsOption {
  value: string;
  label: string;
}

export const PAPER_OPTIONS: readonly SettingsOption[] = [
  { value: "plain", label: "Plain" },
  { value: "ruled", label: "Ruled" },
  { value: "dotted", label: "Dotted" },
  { value: "grid", label: "Grid" },
];

export const VIEW_OPTIONS: readonly SettingsOption[] = [
  { value: "paged", label: "One page per screen" },
  { value: "scroll", label: "Scrolling pages" },
];

const FORBIDDEN = /[*":<>?|]/;
const LINE_BREAK = /[\r\n]/;

export function validateFolder(value: string): string | null {
  const folder = value.trim();
  if (folder === "") {
    return "Enter a folder.";
  }
  if (folder.startsWith("/")) {
    return "Use a folder inside the vault, without a leading slash.";
  }
  if (FORBIDDEN.test(folder) || LINE_BREAK.test(folder)) {
    return 'Folder names cannot contain * " : < > ? | or line breaks.';
  }
  if (folder.split("/").some((part) => part.trim() === "")) {
    return "Folder names cannot be empty.";
  }
  return null;
}

export function validateRange(
  value: string,
  range: { readonly min: number; readonly max: number },
): string | null {
  const text = value.trim();
  const number = Number(text);
  if (text === "") {
    return "Enter a number.";
  }
  if (!Number.isInteger(number)) {
    return "Use a whole number.";
  }
  if (number < range.min || number > range.max) {
    return `Use a number between ${range.min} and ${range.max}.`;
  }
  return null;
}

export function validateSettings(values: SettingsFormValues): SettingsErrors {
  const errors: SettingsErrors = {};
  const checks: ReadonlyArray<[SettingsField, string | null]> = [
    ["folder", validateFolder(values.folder)],
    ["pageWidth", validateRange(values.pageWidth, PAGE_SIZE_RANGE)],
    ["pageHeight", validateRange(values.pageHeight, PAGE_SIZE_RANGE)],
    ["gap", validateRange(values.gap, PAGE_GAP_RANGE)],
  ];
  for (const [field, message] of checks) {
    if (message !== null) {
      errors[field] = message;
    }
  }
  return errors;
}

export function parseNumber(value: string): number {
  const text = value.trim();
  const number = Number(text);
  return text === "" || !Number.isFinite(number) ? NaN : number;
}

export function parseSettings(values: SettingsFormValues): NotebookSettings {
  return {
    folder: values.folder.trim(),
    pageWidth: parseNumber(values.pageWidth),
    pageHeight: parseNumber(values.pageHeight),
    gap: parseNumber(values.gap),
    paper: values.paper as PaperKind,
    viewMode: values.viewMode as ViewMode,
    showThumbnails: values.showThumbnails,
  };
}

export function settingsValues(settings: NotebookSettings): SettingsFormValues {
  return {
    folder: settings.folder,
    pageWidth: Number.isFinite(settings.pageWidth) ? String(settings.pageWidth) : "",
    pageHeight: Number.isFinite(settings.pageHeight) ? String(settings.pageHeight) : "",
    gap: Number.isFinite(settings.gap) ? String(settings.gap) : "",
    paper: settings.paper,
    viewMode: settings.viewMode,
    showThumbnails: settings.showThumbnails === true,
  };
}

export const FIELD_ORDER: readonly SettingsField[] = [
  "folder",
  "pageWidth",
  "pageHeight",
  "gap",
  "paper",
  "viewMode",
  "showThumbnails",
];
