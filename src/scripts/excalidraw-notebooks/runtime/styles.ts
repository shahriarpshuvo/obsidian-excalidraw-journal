import { NOTEBOOK_UI_STYLES } from "../ui/styles";

const STYLE_ID = "exn-notebook-styles";

const RUNTIME_STYLES = `
.exn-root {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 3;
  container: exn-root / inline-size;
}
.exn-root > * {
  pointer-events: auto;
}
.exn-root .exn-icon svg.svg-icon,
.exn-root svg {
  color: inherit;
}
.exn-mask {
  position: absolute;
  top: 0;
  left: 0;
  pointer-events: none;
  background: var(--exn-mask-color, var(--background-primary));
}
.exn-dialog {
  display: flex;
  flex-direction: column;
  gap: var(--size-4-3);
  min-width: min(24rem, 70vw);
}
.exn-dialog-modal {
  container: exn-dialog / inline-size;
  --background-modifier-border-focus: var(--interactive-accent);
}
.exn-dialog-text {
  margin: 0;
  color: var(--text-muted);
  font-size: var(--font-ui-small);
  line-height: var(--line-height-normal);
}
.exn-dialog-field {
  display: flex;
  flex-direction: column;
  gap: var(--size-4-1);
}
.exn-dialog-label {
  color: var(--text-normal);
  font-size: var(--font-ui-small);
  font-weight: var(--font-semibold);
}
.exn-dialog-input {
  width: 100%;
}
.exn-dialog-modal .exn-dialog-input[aria-invalid="true"] {
  border-color: var(--text-error);
}
.exn-dialog-error {
  min-height: 1.5em;
  color: var(--text-error);
  font-size: var(--font-ui-smaller);
  line-height: var(--line-height-normal);
}
.exn-dialog-error:empty {
  min-height: 1.5em;
}
.exn-dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--size-4-2);
  margin-top: var(--size-4-2);
}
@container exn-dialog (max-width: 479px) {
  .exn-dialog-modal :is(.exn-dialog-actions button, .exn-dialog-input) {
    min-height: var(--size-4-12);
  }
}
`;

export const ensureStyles = (doc: Document): void => {
  const css = `${NOTEBOOK_UI_STYLES}\n${RUNTIME_STYLES}`;
  const existing = doc.getElementById(STYLE_ID);
  if (existing) {
    existing.textContent = css;
    return;
  }
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = css;
  doc.head.appendChild(style);
};
