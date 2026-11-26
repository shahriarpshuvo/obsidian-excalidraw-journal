export interface Rgb {
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly a: number;
}

export interface ReadableOptions {
  readonly candidates: readonly Rgb[];
  readonly keepHue: boolean;
}

export const MIN_CONTRAST = 4.5;

const MIX_STEPS = 16;
const ERROR_TEXT = ".exn-dialog-error, .exn-error";
const ACCENT_TEXT = "button.mod-cta, button.mod-warning, .exn-bar-btn[aria-pressed]";
const FITTED = `${ERROR_TEXT}, ${ACCENT_TEXT}`;
const WHITE: Rgb = { r: 255, g: 255, b: 255, a: 1 };
const BLACK: Rgb = { r: 0, g: 0, b: 0, a: 1 };
const HEX = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i;
const RGBA = /^rgba\(([\d.]+), ([\d.]+), ([\d.]+), ([\d.]+)\)$/;

type View = NonNullable<Document["defaultView"]>;
type Palette = (value: string) => Rgb | null;

const palettes = new WeakMap<Document, Palette>();

const luminance = ({ r, g, b }: Rgb): number => {
  const channel = (value: number): number => {
    const scaled = value / 255;
    return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};

export const contrastRatio = (first: Rgb, second: Rgb): number => {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
};

const weakest = (color: Rgb, surfaces: readonly Rgb[]): number =>
  Math.min(...surfaces.map((surface) => contrastRatio(color, surface)));

const mix = (color: Rgb, target: Rgb, amount: number): Rgb => {
  const blend = (from: number, to: number): number => Math.round(from + (to - from) * amount);
  return {
    r: blend(color.r, target.r),
    g: blend(color.g, target.g),
    b: blend(color.b, target.b),
    a: 1,
  };
};

const pole = (surfaces: readonly Rgb[]): Rgb =>
  weakest(WHITE, surfaces) >= weakest(BLACK, surfaces) ? WHITE : BLACK;

const pickCandidate = (candidates: readonly Rgb[], surfaces: readonly Rgb[]): Rgb | null =>
  candidates.find((color) => weakest(color, surfaces) >= MIN_CONTRAST) ??
  candidates.find((color) => contrastRatio(color, surfaces[0] ?? BLACK) >= MIN_CONTRAST) ??
  null;

const tint = (base: Rgb, surfaces: readonly Rgb[]): Rgb => {
  const target = pole(surfaces);
  for (let step = 1; step <= MIX_STEPS; step += 1) {
    const next = mix(base, target, step / MIX_STEPS);
    if (weakest(next, surfaces) >= MIN_CONTRAST) {
      return next;
    }
  }
  return target;
};

export const readableText = (
  current: Rgb | null,
  surfaces: readonly Rgb[],
  options: ReadableOptions,
): Rgb | null => {
  if (current && weakest(current, surfaces) >= MIN_CONTRAST) {
    return null;
  }
  if (!options.keepHue) {
    const pick = pickCandidate(options.candidates, surfaces);
    if (pick) {
      return pick;
    }
  }
  const target = pole(surfaces);
  return tint(current ?? (target === BLACK ? WHITE : BLACK), surfaces);
};

const parseStored = (stored: string): Rgb | null => {
  const hex = HEX.exec(stored);
  if (hex) {
    return {
      r: Number.parseInt(hex[1] ?? "0", 16),
      g: Number.parseInt(hex[2] ?? "0", 16),
      b: Number.parseInt(hex[3] ?? "0", 16),
      a: 1,
    };
  }
  const rgba = RGBA.exec(stored);
  return rgba
    ? { r: Number(rgba[1]), g: Number(rgba[2]), b: Number(rgba[3]), a: Number(rgba[4]) }
    : null;
};

const createPalette = (doc: Document): Palette => {
  const context = doc.createElement("canvas").getContext("2d");
  return (value: string): Rgb | null => {
    if (!context || !value) {
      return null;
    }
    context.fillStyle = "rgba(0, 0, 0, 0)";
    context.fillStyle = value;
    return parseStored(context.fillStyle);
  };
};

const paletteFor = (doc: Document): Palette => {
  const cached = palettes.get(doc);
  if (cached) {
    return cached;
  }
  const palette = createPalette(doc);
  palettes.set(doc, palette);
  return palette;
};

const backgroundOf = (el: HTMLElement, view: View, palette: Palette): Rgb | null => {
  for (let node: HTMLElement | null = el; node; node = node.parentElement) {
    const color = palette(view.getComputedStyle(node).backgroundColor);
    if (color && color.a >= 0.95) {
      return color;
    }
    if (color && color.a > 0.05) {
      return null;
    }
  }
  return null;
};

const createFitter = (view: View, palette: Palette, candidates: readonly Rgb[]) => {
  const solid = (value: string): Rgb | null => {
    const color = palette(value);
    return color && color.a >= 0.95 ? color : null;
  };
  return (el: HTMLElement, keepHue: boolean): void => {
    const style = view.getComputedStyle(el);
    const background = backgroundOf(el, view, palette);
    if (!background) {
      return;
    }
    const hovered = keepHue
      ? null
      : solid(style.getPropertyValue("--interactive-accent-hover").trim());
    const next = readableText(
      palette(style.color),
      hovered ? [background, hovered] : [background],
      { candidates, keepHue },
    );
    if (next) {
      el.style.color = `rgb(${next.r}, ${next.g}, ${next.b})`;
    }
  };
};

export const fitContrast = (root: HTMLElement): void => {
  const view = root.ownerDocument.defaultView;
  if (!view) {
    return;
  }
  const palette = paletteFor(root.ownerDocument);
  const rootStyle = view.getComputedStyle(root);
  const candidates = [
    palette(rootStyle.getPropertyValue("--text-on-accent-inverted").trim()),
    palette(rootStyle.getPropertyValue("--text-normal").trim()),
    BLACK,
    WHITE,
  ].filter((color): color is Rgb => color !== null);
  const fit = createFitter(view, palette, candidates);
  for (const el of Array.from(root.querySelectorAll<HTMLElement>(ERROR_TEXT))) {
    if (el.textContent?.trim()) {
      fit(el, true);
    }
  }
  for (const el of Array.from(root.querySelectorAll<HTMLElement>(ACCENT_TEXT))) {
    if (el.hasAttribute("aria-pressed") && el.getAttribute("aria-pressed") !== "true") {
      el.style.removeProperty("color");
    } else {
      const warning = el.classList.contains("mod-warning");
      fit(el, warning);
    }
  }
};

export const watchContrast = (root: HTMLElement): (() => void) => {
  const doc = root.ownerDocument;
  const view = doc.defaultView;
  fitContrast(root);
  if (!view || !doc.body) {
    return () => {};
  }
  const frame = view.requestAnimationFrame(() => fitContrast(root));
  const changes = new view.MutationObserver(() => fitContrast(root));
  changes.observe(root, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["hidden"],
  });
  const theme = new view.MutationObserver(() => {
    for (const el of Array.from(root.querySelectorAll<HTMLElement>(FITTED))) {
      el.style.removeProperty("color");
    }
    fitContrast(root);
  });
  theme.observe(doc.body, { attributes: true, attributeFilter: ["class"] });
  return () => {
    view.cancelAnimationFrame(frame);
    changes.disconnect();
    theme.disconnect();
  };
};
