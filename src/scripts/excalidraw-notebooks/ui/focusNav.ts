export type FocusAxis = "horizontal" | "vertical";

export interface FocusMove {
  step: number;
  jump: boolean;
}

export function focusMove(key: string, axis: FocusAxis, rtl = false): FocusMove | null {
  const horizontal: Record<string, FocusMove> = {
    ArrowRight: { step: rtl ? -1 : 1, jump: false },
    ArrowLeft: { step: rtl ? 1 : -1, jump: false },
  };
  const vertical: Record<string, FocusMove> = {
    ArrowDown: { step: 1, jump: false },
    ArrowUp: { step: -1, jump: false },
  };
  const edges: Record<string, FocusMove> = {
    Home: { step: 1, jump: true },
    End: { step: -1, jump: true },
  };
  return (axis === "vertical" ? vertical : horizontal)[key] ?? edges[key] ?? null;
}

export function focusTargetIndex(
  length: number,
  from: number,
  move: FocusMove,
  isDisabled: (index: number) => boolean,
): number {
  let index = move.jump ? (move.step > 0 ? 0 : length - 1) : from + move.step;
  while (index >= 0 && index < length) {
    if (!isDisabled(index)) {
      return index;
    }
    index += move.step;
  }
  return -1;
}

export function indexOfTarget(items: readonly HTMLElement[], target: EventTarget | null): number {
  for (let index = 0; index < items.length; index += 1) {
    if (items[index] === target) {
      return index;
    }
  }
  return -1;
}

export function isRtl(doc: Document): boolean {
  return doc.documentElement.dir === "rtl" || doc.body.dir === "rtl";
}
