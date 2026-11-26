import type { NotebookSettings } from "../types";
import { createEl } from "./kit";
import type { UiKit } from "./kit";
import {
  PAPER_OPTIONS,
  VIEW_OPTIONS,
  parseSettings,
  settingsValues,
  validateSettings,
} from "./settingsValidation";
import type {
  SettingsErrors,
  SettingsField,
  SettingsFormValues,
  SettingsOption,
} from "./settingsValidation";

export interface SettingsForm {
  el: HTMLElement;
  validate(): Record<string, string>;
  read(): NotebookSettings;
  focusFirstError(): boolean;
}

export interface SettingsFormOptions {
  onSubmit?(): void;
}

type FieldKind = "text" | "number" | "select" | "toggle";

interface FieldSpec {
  key: SettingsField;
  label: string;
  description: string;
  kind: FieldKind;
  options?: readonly SettingsOption[];
}

interface BuiltControl {
  control: HTMLElement;
  input: HTMLInputElement | HTMLSelectElement;
  toggle: HTMLElement | null;
}

interface FieldElements {
  key: SettingsField;
  row: HTMLElement;
  input: HTMLInputElement | HTMLSelectElement;
  toggle: HTMLElement | null;
  error: HTMLElement;
}

const FIELDS: readonly FieldSpec[] = [
  {
    key: "folder",
    label: "Folder",
    description: "Where new notebooks are created.",
    kind: "text",
  },
  {
    key: "pageWidth",
    label: "Page width",
    description: "Width of new pages, in pixels.",
    kind: "number",
  },
  {
    key: "pageHeight",
    label: "Page height",
    description: "Height of new pages, in pixels.",
    kind: "number",
  },
  {
    key: "gap",
    label: "Gap between pages",
    description: "Space between pages in scrolling view, in pixels.",
    kind: "number",
  },
  {
    key: "paper",
    label: "Default paper",
    description: "Paper for new pages.",
    kind: "select",
    options: PAPER_OPTIONS,
  },
  {
    key: "viewMode",
    label: "Default view",
    description: "View notebooks open in.",
    kind: "select",
    options: VIEW_OPTIONS,
  },
  {
    key: "showThumbnails",
    label: "Show thumbnails",
    description: "Show the page list on the left.",
    kind: "toggle",
  },
];

let formCount = 0;

function buildSelect(kit: UiKit, spec: FieldSpec, id: string, value: string): BuiltControl {
  const select = createEl(kit.doc, "select", "dropdown exn-input");
  for (const option of spec.options ?? []) {
    const item = createEl(kit.doc, "option", undefined, option.label);
    item.value = option.value;
    select.appendChild(item);
  }
  select.id = id;
  select.value = value;
  return { control: select, input: select, toggle: null };
}

function buildToggle(kit: UiKit, id: string, checked: boolean): BuiltControl {
  const toggle = createEl(kit.doc, "label", "checkbox-container exn-toggle");
  const input = createEl(kit.doc, "input", "exn-toggle-input");
  input.type = "checkbox";
  input.id = id;
  input.checked = checked;
  toggle.classList.toggle("is-enabled", checked);
  toggle.appendChild(input);
  return { control: toggle, input, toggle };
}

function buildText(kit: UiKit, spec: FieldSpec, id: string, value: string): BuiltControl {
  const input = createEl(kit.doc, "input", "text-input exn-input");
  input.type = spec.kind;
  input.id = id;
  input.value = value;
  if (spec.kind === "number") {
    input.step = "1";
    input.inputMode = "numeric";
    input.classList.add("exn-input-number");
  }
  return { control: input, input, toggle: null };
}

function buildControl(
  kit: UiKit,
  spec: FieldSpec,
  id: string,
  values: SettingsFormValues,
): BuiltControl {
  if (spec.kind === "select") {
    return buildSelect(kit, spec, id, String(values[spec.key]));
  }
  if (spec.kind === "toggle") {
    return buildToggle(kit, id, values.showThumbnails);
  }
  return buildText(kit, spec, id, String(values[spec.key]));
}

function buildRow(kit: UiKit, spec: FieldSpec, values: SettingsFormValues): FieldElements {
  const doc = kit.doc;
  const id = `exn-${formCount}-${spec.key}`;
  const row = createEl(doc, "div", "setting-item exn-field");
  const info = createEl(doc, "div", "setting-item-info");
  const control = createEl(doc, "div", "setting-item-control exn-control");
  const error = createEl(doc, "div", "exn-error");
  const label = createEl(doc, "label", "setting-item-name exn-label", spec.label);
  const description = createEl(doc, "div", "setting-item-description", spec.description);
  const built = buildControl(kit, spec, id, values);
  row.dataset.field = spec.key;
  label.htmlFor = id;
  description.id = `${id}-desc`;
  error.id = `${id}-error`;
  error.hidden = true;
  error.setAttribute("role", "alert");
  built.input.setAttribute("aria-describedby", `${id}-desc ${id}-error`);
  info.append(label, description);
  control.append(built.control, error);
  row.append(info, control);
  return { key: spec.key, row, input: built.input, toggle: built.toggle, error };
}

function readInput(field: FieldElements | undefined): string | boolean {
  const input = field?.input;
  if (input instanceof HTMLInputElement && input.type === "checkbox") {
    return input.checked;
  }
  return input instanceof HTMLInputElement || input instanceof HTMLSelectElement ? input.value : "";
}

function collect(fields: readonly FieldElements[]): SettingsFormValues {
  const byKey = new Map(fields.map((field) => [field.key, field] as const));
  const text = (key: SettingsField): string => String(readInput(byKey.get(key)));
  return {
    folder: text("folder"),
    pageWidth: text("pageWidth"),
    pageHeight: text("pageHeight"),
    gap: text("gap"),
    paper: text("paper"),
    viewMode: text("viewMode"),
    showThumbnails: readInput(byKey.get("showThumbnails")) === true,
  };
}

function showError(field: FieldElements, message: string | undefined): void {
  field.error.textContent = message ?? "";
  field.error.hidden = message === undefined;
  if (message === undefined) {
    field.input.removeAttribute("aria-invalid");
  } else {
    field.input.setAttribute("aria-invalid", "true");
  }
}

function showErrors(fields: readonly FieldElements[]): SettingsErrors {
  const errors = validateSettings(collect(fields));
  for (const field of fields) {
    showError(field, errors[field.key]);
  }
  return errors;
}

function validateOne(fields: readonly FieldElements[], field: FieldElements): void {
  showError(field, validateSettings(collect(fields))[field.key]);
}

function focusFirstError(fields: readonly FieldElements[]): boolean {
  const field = fields.find((candidate) => !candidate.error.hidden);
  if (!field) {
    return false;
  }
  field.input.focus();
  return true;
}

function bindValidation(
  form: HTMLFormElement,
  fields: readonly FieldElements[],
  options: SettingsFormOptions | undefined,
): void {
  const fieldFor = (target: EventTarget | null): FieldElements | undefined =>
    fields.find((field) => field.input === target);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (Object.keys(showErrors(fields)).length === 0) {
      options?.onSubmit?.();
    } else {
      focusFirstError(fields);
    }
  });
  form.addEventListener("focusout", (event) => {
    const field = fieldFor(event.target);
    if (field) {
      validateOne(fields, field);
    }
  });
  form.addEventListener("input", (event) => {
    const field = fieldFor(event.target);
    if (field && !field.error.hidden) {
      validateOne(fields, field);
    }
  });
}

function bindControls(form: HTMLFormElement, fields: readonly FieldElements[]): void {
  const isTextInput = (target: EventTarget | null): boolean =>
    target instanceof HTMLInputElement && target.type !== "checkbox";
  form.addEventListener("change", (event) => {
    const field = fields.find((candidate) => candidate.input === event.target);
    if (field?.toggle && field.input instanceof HTMLInputElement) {
      field.toggle.classList.toggle("is-enabled", field.input.checked);
    }
  });
  form.addEventListener("keydown", (event) => {
    if (isTextInput(event.target) && event.key === "Enter" && !event.isComposing) {
      event.preventDefault();
      form.requestSubmit();
    }
  });
}

export function createSettingsForm(
  kit: UiKit,
  settings: NotebookSettings,
  options?: SettingsFormOptions,
): SettingsForm {
  const fields = FIELDS.map((spec) => buildRow(kit, spec, settingsValues(settings)));
  const form = createEl(kit.doc, "form", "exn-settings");
  formCount += 1;
  form.noValidate = true;
  form.append(...fields.map((field) => field.row));
  bindValidation(form, fields, options);
  bindControls(form, fields);
  return {
    el: form,
    validate: (): Record<string, string> => showErrors(fields),
    read: (): NotebookSettings => parseSettings(collect(fields)),
    focusFirstError: (): boolean => focusFirstError(fields),
  };
}
