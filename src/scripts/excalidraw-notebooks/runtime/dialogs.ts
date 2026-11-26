import type { FuzzySuggestModal, Modal, TFile } from "obsidian";
import type { NotebookSettings } from "../types";
import type { UiKit } from "../ui/kit";
import { createSettingsForm } from "../ui/settingsForm";
import { watchContrast } from "./contrast";

type Obsidian = ExcalidrawAutomate["obsidian"];

export interface TextDialogOptions {
  readonly title: string;
  readonly description?: string;
  readonly label: string;
  readonly value: string;
  readonly placeholder?: string;
  readonly submitLabel: string;
  readonly warning?: boolean;
  readonly validate: (value: string) => string | null;
}

export interface ConfirmOptions {
  readonly title: string;
  readonly message: string;
  readonly actionLabel: string;
}

interface Actions {
  readonly el: HTMLElement;
  readonly submit: HTMLButtonElement;
  readonly cancel: HTMLButtonElement;
}

interface TextForm extends Actions {
  readonly el: HTMLElement;
  readonly input: HTMLInputElement;
  readonly error: HTMLElement;
}

const make = (doc: Document, tag: string, className: string, text?: string): HTMLElement => {
  const node = doc.createElement(tag);
  node.className = className;
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
};

const makeButton = (doc: Document, className: string, text: string): HTMLButtonElement => {
  const button = make(doc, "button", className, text) as HTMLButtonElement;
  button.type = "button";
  return button;
};

const buildActions = (doc: Document, submitLabel: string, submitClass: string): Actions => {
  const el = make(doc, "div", "exn-dialog-actions");
  const cancel = makeButton(doc, "mod-muted", "Cancel");
  const submit = makeButton(doc, submitClass, submitLabel);
  el.append(cancel, submit);
  return { el, submit, cancel };
};

const buildTextForm = (doc: Document, options: TextDialogOptions): TextForm => {
  const el = make(doc, "div", "exn-dialog");
  if (options.description) {
    el.appendChild(make(doc, "p", "exn-dialog-text", options.description));
  }
  const field = make(doc, "div", "exn-dialog-field");
  const input = doc.createElement("input");
  input.type = "text";
  input.className = "exn-dialog-input";
  input.value = options.value;
  input.placeholder = options.placeholder ?? "";
  const label = make(doc, "label", "exn-dialog-label", options.label) as HTMLLabelElement;
  const error = make(doc, "div", "exn-dialog-error");
  error.setAttribute("aria-live", "polite");
  input.id = `exn-input-${Math.random().toString(36).slice(2, 8)}`;
  error.id = `${input.id}-error`;
  label.htmlFor = input.id;
  input.setAttribute("aria-describedby", error.id);
  field.append(label, input, error);
  const actions = buildActions(
    doc,
    options.submitLabel,
    options.warning ? "mod-warning" : "mod-cta",
  );
  el.append(field, actions.el);
  return { ...actions, el, input, error };
};

const focusable = (root: HTMLElement): HTMLElement[] =>
  Array.from(
    root.querySelectorAll<HTMLElement>(
      "button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex='-1'])",
    ),
  );

const trapTab = (root: HTMLElement, event: KeyboardEvent): void => {
  if (event.key !== "Tab") {
    return;
  }
  const items = focusable(root);
  const first = items[0];
  const last = items[items.length - 1];
  if (!first || !last) {
    event.preventDefault();
    return;
  }
  const active = root.ownerDocument.activeElement;
  const outside = !active || !root.contains(active);
  const wrapBack = event.shiftKey && (active === first || outside);
  const wrapForward = !event.shiftKey && (active === last || outside);
  if (wrapBack) {
    event.preventDefault();
    last.focus();
  } else if (wrapForward) {
    event.preventDefault();
    first.focus();
  }
};

const activeElement = (doc: Document): HTMLElement | null =>
  doc.activeElement instanceof HTMLElement ? doc.activeElement : null;

const decorate = (modal: Modal, previousFocus: HTMLElement | null): (() => void) => {
  const onKeydown = (event: KeyboardEvent): void => trapTab(modal.modalEl, event);
  const onClick = (event: MouseEvent): void => {
    if (event.target === modal.containerEl) {
      modal.close();
    }
  };
  modal.modalEl.classList.add("exn-dialog-modal");
  modal.modalEl.addEventListener("keydown", onKeydown);
  modal.containerEl.addEventListener("click", onClick);
  const unwatch = watchContrast(modal.modalEl);
  return () => {
    unwatch();
    modal.modalEl.removeEventListener("keydown", onKeydown);
    modal.containerEl.removeEventListener("click", onClick);
    if (previousFocus?.isConnected) {
      previousFocus.focus();
    }
  };
};

type TextDialogConstructor = new (
  options: TextDialogOptions,
  done: (value: string | null) => void,
) => Modal;

const textDialogClass = (ob: Obsidian): TextDialogConstructor => {
  const ModalClass = ob.Modal;
  return class TextDialog extends ModalClass {
    private answer: string | null = null;
    private readonly form: TextForm;
    private readonly release: () => void;

    constructor(
      private readonly options: TextDialogOptions,
      private readonly done: (value: string | null) => void,
    ) {
      super(app);
      this.titleEl.setText(options.title);
      const doc = this.contentEl.ownerDocument;
      this.form = buildTextForm(doc, options);
      this.contentEl.appendChild(this.form.el);
      this.release = decorate(this, activeElement(doc));
      this.wire(this.form, () => this.submit());
    }

    onOpen(): void {
      this.form.input.focus();
      this.form.input.select();
    }

    onClose(): void {
      this.release();
      this.done(this.answer);
    }

    private wire(form: TextForm, submit: () => void): void {
      form.cancel.addEventListener("click", () => this.close());
      form.submit.addEventListener("click", submit);
      form.input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          submit();
        }
      });
      form.input.addEventListener("input", () => this.showError(null));
      form.input.addEventListener("blur", () => {
        if (form.input.value.trim() !== "") {
          this.showError(this.options.validate(form.input.value));
        }
      });
    }

    private showError(message: string | null): void {
      this.form.error.textContent = message ?? "";
      this.form.input.setAttribute("aria-invalid", message ? "true" : "false");
    }

    private submit(): void {
      const message = this.options.validate(this.form.input.value);
      this.showError(message);
      if (message) {
        this.form.input.focus();
        return;
      }
      this.answer = this.form.input.value.trim();
      this.close();
    }
  };
};

export const openTextDialog = (ob: Obsidian, options: TextDialogOptions): Promise<string | null> =>
  new Promise((resolve) => {
    new (textDialogClass(ob))(options, resolve).open();
  });

type ConfirmConstructor = new (options: ConfirmOptions, done: (value: boolean) => void) => Modal;

const confirmClass = (ob: Obsidian): ConfirmConstructor => {
  const ModalClass = ob.Modal;
  return class ConfirmDialog extends ModalClass {
    private confirmed = false;
    private readonly release: () => void;
    private readonly initialFocus: HTMLElement;

    constructor(
      private readonly options: ConfirmOptions,
      private readonly done: (value: boolean) => void,
    ) {
      super(app);
      this.titleEl.setText(options.title);
      const doc = this.contentEl.ownerDocument;
      this.contentEl.appendChild(make(doc, "p", "exn-dialog-text", options.message));
      const actions = buildActions(doc, options.actionLabel, "mod-warning");
      this.contentEl.appendChild(actions.el);
      this.release = decorate(this, activeElement(doc));
      this.initialFocus = actions.cancel;
      actions.cancel.addEventListener("click", () => this.close());
      actions.submit.addEventListener("click", () => {
        this.confirmed = true;
        this.close();
      });
    }

    onOpen(): void {
      this.initialFocus.focus();
    }

    onClose(): void {
      this.release();
      this.done(this.confirmed);
    }
  };
};

export const openConfirm = (ob: Obsidian, options: ConfirmOptions): Promise<boolean> =>
  new Promise((resolve) => {
    new (confirmClass(ob))(options, resolve).open();
  });

type SettingsConstructor = new (
  initial: NotebookSettings,
  onSave: (settings: NotebookSettings) => Promise<void>,
) => Modal;

type SettingsForm = ReturnType<typeof createSettingsForm>;

const settingsClass = (ob: Obsidian, kit: UiKit): SettingsConstructor => {
  const ModalClass = ob.Modal;
  return class SettingsDialog extends ModalClass {
    private readonly form: SettingsForm;
    private readonly release: () => void;
    private readonly submit: HTMLButtonElement;
    private saving = false;

    constructor(
      initial: NotebookSettings,
      private readonly onSave: (settings: NotebookSettings) => Promise<void>,
    ) {
      super(app);
      this.titleEl.setText("Excalidraw Notebooks settings");
      const doc = this.contentEl.ownerDocument;
      this.form = createSettingsForm(kit, initial, {
        onSubmit: () => {
          void this.save();
        },
      });
      const body = make(doc, "div", "exn-dialog");
      body.appendChild(this.form.el);
      const actions = buildActions(doc, "Save", "mod-cta");
      body.appendChild(actions.el);
      this.contentEl.appendChild(body);
      this.release = decorate(this, activeElement(doc));
      this.submit = actions.submit;
      actions.cancel.addEventListener("click", () => this.close());
      actions.submit.addEventListener("click", () => {
        void this.save();
      });
    }

    onOpen(): void {
      this.form.el.querySelector<HTMLElement>("input, select, button")?.focus();
    }

    onClose(): void {
      this.release();
    }

    private async save(): Promise<void> {
      if (this.saving) {
        return;
      }
      if (Object.keys(this.form.validate()).length > 0) {
        this.form.focusFirstError();
        return;
      }
      this.saving = true;
      this.submit.disabled = true;
      try {
        await this.onSave(this.form.read());
        this.close();
      } finally {
        this.saving = false;
        this.submit.disabled = false;
      }
    }
  };
};

export const openSettingsDialog = (
  ob: Obsidian,
  kit: UiKit,
  settings: NotebookSettings,
  onSave: (settings: NotebookSettings) => Promise<void>,
): void => {
  new (settingsClass(ob, kit))(settings, onSave).open();
};

type PdfPickerConstructor = new () => FuzzySuggestModal<TFile>;

const pdfPickerClass = (ob: Obsidian, done: (file: TFile | null) => void): PdfPickerConstructor => {
  const Picker = ob.FuzzySuggestModal<TFile>;
  return class PdfPicker extends Picker {
    private chosen: TFile | null = null;

    constructor() {
      super(app);
      this.setPlaceholder("Type to find a PDF in the vault");
      this.limit = 100;
    }

    getItems(): TFile[] {
      return app.vault.getFiles().filter((file) => file.extension.toLowerCase() === "pdf");
    }

    getItemText(file: TFile): string {
      return file.path;
    }

    onChooseItem(file: TFile): void {
      this.chosen = file;
      done(file);
    }

    onClose(): void {
      const win = this.containerEl.ownerDocument.defaultView ?? window;
      win.setTimeout(() => {
        if (this.chosen === null) {
          done(null);
        }
      }, 0);
    }
  };
};

export const pickPdf = (ob: Obsidian): Promise<TFile | null> =>
  new Promise((resolve) => {
    new (pdfPickerClass(ob, resolve))().open();
  });
