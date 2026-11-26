export const NOTEBOOK_UI_STYLES = `
.exn-sr-only {
  position: absolute;
  width: var(--size-2-1);
  height: var(--size-2-1);
  margin: calc(var(--size-2-1) * -1);
  padding: 0;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.exn-page-bar,
.exn-thumbs,
.exn-settings {
  --exn-ring: calc(var(--border-width) * 2) solid var(--interactive-accent);
  --exn-ring-offset: var(--size-2-1);
  --exn-ease: var(--anim-duration-fast) var(--anim-motion-smooth);
  color: var(--text-normal);
  font-family: inherit;
  line-height: var(--line-height-tight);
}

.exn-page-bar {
  --exn-bar-button: var(--input-height);
  --exn-bar-bottom: calc(var(--input-height) + var(--size-4-4));
  --exn-bar-start: 0px;
  --exn-bar-end: 0px;
  position: absolute;
  inset-inline-start: var(--exn-bar-start);
  inset-inline-end: var(--exn-bar-end);
  bottom: var(--exn-bar-bottom);
  z-index: var(--layer-sidedock);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: var(--size-4-1);
  box-sizing: border-box;
  width: max-content;
  max-width: calc(
    100% - var(--exn-bar-start) - var(--exn-bar-end) - var(--size-4-4) * 2
  );
  margin-inline: auto;
  padding: var(--size-4-1);
  border: var(--border-width) solid var(--background-modifier-border);
  border-radius: var(--radius-m);
  background: var(--background-secondary);
  box-shadow: var(--shadow-s);
  font-size: var(--font-ui-small);
}

.exn-bar-group {
  display: flex;
  flex: none;
  align-items: center;
  gap: var(--size-4-1);
}

.exn-bar-divider {
  flex: none;
  width: var(--divider-width);
  height: calc(var(--exn-bar-button) - var(--size-4-2));
  background: var(--divider-color);
}

.exn-page-bar[data-wrapped="true"] {
  flex-direction: column;
  align-items: center;
  row-gap: var(--size-4-2);
}

.exn-page-bar[data-wrapped="true"] .exn-bar-divider {
  align-self: stretch;
  width: auto;
  height: var(--divider-width);
}

.exn-page-bar .exn-bar-btn {
  appearance: none;
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: var(--exn-bar-button);
  height: var(--exn-bar-button);
  margin: 0;
  padding: 0;
  border: var(--border-width) solid transparent;
  border-radius: var(--radius-s);
  background: transparent;
  box-shadow: none;
  color: var(--icon-color);
  font: inherit;
  font-variant-numeric: tabular-nums;
  cursor: var(--cursor);
  transition:
    background-color var(--exn-ease),
    border-color var(--exn-ease),
    color var(--exn-ease);
}

.exn-page-bar .exn-bar-btn:hover:not(:disabled) {
  background: var(--interactive-normal);
  color: var(--icon-color-hover);
}

.exn-page-bar .exn-bar-btn:active:not(:disabled) {
  background: var(--interactive-hover);
  color: var(--icon-color-active);
}

.exn-page-bar .exn-bar-btn:focus-visible {
  outline: var(--exn-ring);
  outline-offset: var(--exn-ring-offset);
}

.exn-page-bar .exn-bar-btn:disabled {
  background: transparent;
  color: var(--text-faint);
  cursor: default;
}

.exn-split {
  display: inline-flex;
  flex: none;
  align-items: stretch;
}

.exn-split .exn-split-main {
  border-top-right-radius: 0;
  border-bottom-right-radius: 0;
}

.exn-split .exn-split-chevron {
  width: calc(var(--size-4-3) + var(--size-4-2));
  border-top-left-radius: 0;
  border-bottom-left-radius: 0;
}

.exn-split .exn-split-chevron .exn-icon {
  width: var(--size-4-3);
  height: var(--size-4-3);
}

.exn-page-bar .exn-bar-btn[aria-pressed="true"] {
  background: var(--interactive-accent);
  color: var(--text-on-accent);
}

.exn-page-bar .exn-bar-btn[aria-pressed="true"]:hover:not(:disabled) {
  background: var(--interactive-accent-hover);
  color: var(--text-on-accent);
}

.exn-page-bar .exn-bar-btn[aria-pressed="true"]:disabled {
  opacity: var(--icon-muted);
}

.exn-icon {
  display: inline-flex;
  flex: none;
  width: var(--icon-size);
  height: var(--icon-size);
  pointer-events: none;
}

.exn-icon > svg {
  display: block;
  width: 100%;
  height: 100%;
  stroke-width: var(--icon-stroke);
}

.exn-page-bar .exn-bar-indicator {
  width: auto;
  min-width: max(
    calc(var(--exn-bar-button) * 2),
    calc(var(--exn-digits, 4) * 1ch + var(--size-4-4) + var(--size-4-2))
  );
  padding-inline: var(--size-4-1);
  color: var(--text-normal);
  white-space: nowrap;
}

.exn-bar-sep {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  min-width: var(--size-4-3);
  color: var(--text-muted);
}

.exn-spinner {
  display: none;
  box-sizing: border-box;
  width: calc(var(--size-4-2) + var(--size-2-1));
  height: calc(var(--size-4-2) + var(--size-2-1));
  border: var(--border-width) solid var(--background-modifier-border-focus);
  border-top-color: var(--text-normal);
  border-radius: 50%;
}

.exn-bar-empty {
  display: none;
}

.exn-page-bar[data-empty="true"] :is(.exn-bar-now, .exn-bar-sep, .exn-bar-total) {
  display: none;
}

.exn-page-bar[data-empty="true"] .exn-bar-empty {
  display: inline;
}

.exn-page-bar[aria-busy="true"] .exn-bar-mark {
  display: none;
}

.exn-page-bar[aria-busy="true"] .exn-spinner {
  display: block;
  animation: exn-spin var(--anim-duration-moderate) linear infinite;
}

.exn-page-bar[aria-busy="true"] .exn-bar-indicator {
  color: var(--text-muted);
}

.exn-thumbs {
  --exn-thumbs-width: calc(var(--size-4-3) * 11);
  --exn-thumb-aspect: 0.70707;
  --exn-thumb-pad: calc(var(--exn-ring-offset) + var(--border-width) * 2);
  position: absolute;
  inset-block: 0;
  inset-inline-start: 0;
  z-index: var(--layer-sidedock);
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  width: var(--exn-thumbs-width);
  border-inline-end: var(--border-width) solid var(--background-modifier-border);
  background: var(--background-secondary);
  font-size: var(--font-ui-small);
}

.exn-thumbs-list {
  position: relative;
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  margin: 0;
  padding: 0 var(--size-4-1) var(--size-4-1);
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: none;
  list-style: none;
}

.exn-thumbs-gap {
  position: sticky;
  top: 0;
  z-index: 1;
  flex: none;
  height: var(--exn-thumbs-top, var(--size-4-1));
  background: var(--background-secondary);
}

.exn-thumb {
  flex: none;
  padding: var(--exn-thumb-pad);
}

.exn-thumbs .exn-thumb-button {
  appearance: none;
  display: block;
  box-sizing: border-box;
  width: 100%;
  height: auto;
  margin: 0;
  padding: var(--size-4-1);
  border: var(--border-width) solid transparent;
  border-radius: var(--radius-m);
  background: transparent;
  box-shadow: none;
  color: var(--text-normal);
  font: inherit;
  text-align: center;
  cursor: var(--cursor);
  transition:
    background-color var(--exn-ease),
    border-color var(--exn-ease);
}

.exn-thumbs .exn-thumb-button:hover:not(:disabled) {
  background: var(--interactive-normal);
}

.exn-thumbs .exn-thumb-button:active:not(:disabled) {
  background: var(--interactive-hover);
}

.exn-thumbs .exn-thumb-button:focus-visible {
  outline: var(--exn-ring);
  outline-offset: var(--exn-ring-offset);
}

.exn-thumbs .exn-thumb-button:disabled {
  cursor: default;
}

.exn-thumb-box {
  position: relative;
  display: block;
  box-sizing: border-box;
  width: 100%;
  aspect-ratio: var(--exn-thumb-aspect);
  overflow: hidden;
  border: var(--border-width) solid var(--background-modifier-border);
  border-radius: var(--radius-s);
  background: var(--background-primary);
  transition: border-color var(--exn-ease);
}

.exn-thumb-skeleton {
  position: absolute;
  inset: 0;
  background: var(--background-modifier-hover);
  animation: exn-pulse var(--anim-duration-slow) ease-in-out infinite alternate;
}

.exn-thumb-preview {
  position: absolute;
  inset: 0;
  opacity: 0;
  transition: opacity var(--exn-ease);
}

.exn-thumb-preview > svg {
  display: block;
  width: 100%;
  height: 100%;
}

.exn-thumb:is([data-preview="ready"], [data-preview="failed"]) .exn-thumb-skeleton {
  display: none;
}

.exn-thumb[data-preview="ready"] .exn-thumb-preview {
  opacity: 1;
}

.exn-thumbs .exn-thumb-button[aria-current="page"] .exn-thumb-box {
  border-color: var(--interactive-accent);
  outline: var(--border-width) solid var(--interactive-accent);
  outline-offset: calc(var(--border-width) * -1);
}

.exn-thumb-number {
  display: block;
  margin-block-start: var(--size-4-1);
  font-size: var(--font-ui-small);
  line-height: var(--size-4-4);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.exn-thumbs .exn-thumb-button[aria-current="page"] .exn-thumb-number {
  font-weight: var(--font-semibold);
}

.exn-thumbs .exn-thumb-button:disabled .exn-thumb-number {
  color: var(--text-muted);
}

.exn-thumbs-empty {
  margin: 0;
  padding: var(--size-4-2);
  font-size: var(--font-ui-smaller);
  line-height: var(--line-height-normal);
}

.exn-settings {
  display: flex;
  flex-direction: column;
  container: exn-settings / inline-size;
  margin: 0;
  font-size: var(--font-ui-medium);
  line-height: var(--line-height-normal);
}

.exn-label {
  display: block;
  cursor: var(--cursor);
}

.exn-control {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: var(--size-4-2);
  min-width: 0;
}

.exn-input {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  margin: 0;
  font-family: inherit;
}

.exn-input-number {
  width: calc(var(--size-4-8) * 4);
}

.exn-error {
  color: var(--text-error);
  font-size: var(--font-ui-small);
  line-height: var(--line-height-tight);
  text-align: right;
}

.exn-error[hidden] {
  display: none;
}

.exn-settings .text-input[aria-invalid="true"] {
  border-color: var(--text-error);
}

.exn-toggle:has(.exn-toggle-input:focus-visible) {
  outline: var(--exn-ring);
  outline-offset: var(--exn-ring-offset);
}

.exn-settings .exn-toggle > .exn-toggle-input {
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  margin: 0;
}

@container exn-root (max-width: 479px) {
  .exn-page-bar {
    --exn-bar-button: var(--size-4-12);
  }

  .exn-split .exn-split-chevron {
    width: calc(var(--size-4-8) + var(--size-4-3));
  }

  .exn-thumbs {
    --exn-thumbs-width: calc(var(--size-4-8) * 3);
  }

  .exn-thumb-number {
    font-size: var(--font-ui-smaller);
  }
}

@container exn-settings (max-width: 479px) {
  .exn-settings .setting-item {
    flex-direction: column;
    align-items: stretch;
  }

  .exn-settings .setting-item-info {
    margin-right: 0;
    margin-bottom: var(--size-4-2);
  }

  .exn-control {
    align-items: stretch;
  }

  .exn-toggle {
    align-self: flex-start;
  }

  .exn-settings :is(.text-input, .dropdown) {
    min-height: var(--size-4-12);
  }

  .exn-settings .exn-toggle > .exn-toggle-input {
    top: calc((var(--toggle-thumb-height) + var(--toggle-border-width) * 2 - var(--size-4-12)) / 2);
    left: calc((var(--toggle-width) - var(--size-4-12)) / 2);
    width: var(--size-4-12);
    height: var(--size-4-12);
  }

  .exn-error {
    text-align: left;
  }
}

@media (prefers-reduced-motion: reduce) {
  .exn-page-bar .exn-bar-btn,
  .exn-thumbs .exn-thumb-button,
  .exn-thumb-box,
  .exn-thumb-preview {
    transition: none;
  }

  .exn-page-bar[aria-busy="true"] .exn-spinner,
  .exn-thumb-skeleton {
    animation: none;
  }
}

@keyframes exn-spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes exn-pulse {
  from {
    opacity: 1;
  }

  to {
    opacity: 0.35;
  }
}
`;
