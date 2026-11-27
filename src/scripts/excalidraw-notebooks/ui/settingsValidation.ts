import { PAGE_GAP_RANGE, PAGE_SIZE_RANGE } from "../model/notebook";
import type { NotebookSettings, PaperKind, ViewMode } from "../types";

export { PAGE_GAP_RANGE, PAGE_SIZE_RANGE };

export interface SettingsFormValues {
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
    pageWidth: Number.isFinite(settings.pageWidth) ? String(settings.pageWidth) : "",
    pageHeight: Number.isFinite(settings.pageHeight) ? String(settings.pageHeight) : "",
    gap: Number.isFinite(settings.gap) ? String(settings.gap) : "",
    paper: settings.paper,
    viewMode: settings.viewMode,
    showThumbnails: settings.showThumbnails === true,
  };
}

export const FIELD_ORDER: readonly SettingsField[] = [
  "pageWidth",
  "pageHeight",
  "gap",
  "paper",
  "viewMode",
  "showThumbnails",
];
