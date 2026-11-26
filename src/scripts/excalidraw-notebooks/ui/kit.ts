import { focusMove, focusTargetIndex, indexOfTarget, isRtl } from "./focusNav";
import type { FocusAxis } from "./focusNav";

export interface UiKit {
  doc: Document;
  setIcon(el: HTMLElement, icon: string): void;
}

export function createEl<K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const el = doc.createElement(tag);
  if (className !== undefined) {
    el.className = className;
  }
  if (text !== undefined) {
    el.textContent = text;
  }
  return el;
}

export function setIconOnce(kit: UiKit, holder: HTMLElement, icon: string): void {
  if (holder.dataset.exnIcon === icon) {
    return;
  }
  holder.dataset.exnIcon = icon;
  holder.replaceChildren();
  kit.setIcon(holder, icon);
}

export function captureFocus(doc: Document, root: HTMLElement): HTMLElement | null {
  const active = doc.activeElement;
  const view = doc.defaultView;
  if (!view || !(active instanceof view.HTMLElement) || !root.contains(active)) {
    return null;
  }
  return active;
}

export function restoreFocus(doc: Document, root: HTMLElement, target: HTMLElement | null): void {
  if (!target) {
    return;
  }
  const active = doc.activeElement;
  if (active === null || active === doc.body || root.contains(active)) {
    target.focus({ preventScroll: true });
  }
}

const hasModifier = (event: KeyboardEvent): boolean =>
  event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;

export interface FocusGuard {
  hold(): void;
  release(): void;
}

export const beginsBusy = (wasBusy: boolean | undefined, busy: boolean): boolean =>
  busy && wasBusy !== true;

export const endsBusy = (wasBusy: boolean | undefined, busy: boolean): boolean =>
  !busy && wasBusy === true;

export function createFocusGuard(doc: Document, root: HTMLElement): FocusGuard {
  let target: HTMLElement | null = null;
  return {
    hold(): void {
      target ??= captureFocus(doc, root);
    },
    release(): void {
      restoreFocus(doc, root, target);
      target = null;
    },
  };
}

export function handleArrowKeys(
  event: KeyboardEvent,
  items: readonly HTMLElement[],
  axis: FocusAxis,
  doc: Document,
): boolean {
  if (hasModifier(event)) {
    return false;
  }
  const index = indexOfTarget(items, event.target);
  const move = index < 0 ? null : focusMove(event.key, axis, isRtl(doc));
  if (!move) {
    return false;
  }
  const disabled = (position: number): boolean => items[position]?.matches(":disabled") === true;
  const target = focusTargetIndex(items.length, index, move, disabled);
  const next = target < 0 ? undefined : items[target];
  if (!next) {
    return false;
  }
  event.preventDefault();
  event.stopPropagation();
  next.focus();
  return true;
}
