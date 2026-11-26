import type { Page } from "../types";

export type CanvasTheme = "light" | "dark";

export async function pageThumbnailSvg(
  ea: ExcalidrawAutomate,
  page: Page,
  theme: CanvasTheme,
): Promise<string | null> {
  try {
    const svg = await ea.createViewSVG({
      exportArea: { x: page.x, y: page.y, width: page.width, height: page.height },
      padding: 0,
      theme,
    });
    return svg?.outerHTML || null;
  } catch {
    return null;
  }
}
