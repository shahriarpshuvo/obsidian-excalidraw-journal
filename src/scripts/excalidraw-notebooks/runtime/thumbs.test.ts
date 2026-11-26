import assert from "node:assert/strict";
import { test } from "node:test";
import type { Page } from "../types";
import { pageThumbnailSvg } from "./thumbs";

const page: Page = {
  id: "page-1",
  number: 1,
  frame: { id: "page-1", type: "frame", x: 10, y: 20, width: 300, height: 400 },
  x: 10,
  y: 20,
  width: 300,
  height: 400,
  elementIds: ["page-1"],
  paperId: null,
};

void test("pageThumbnailSvg exports exactly the page area in the canvas theme", async () => {
  const calls: unknown[] = [];
  const fake = {
    async createViewSVG(options: unknown): Promise<{ outerHTML: string }> {
      calls.push(options);
      return { outerHTML: "<svg><rect></rect></svg>" };
    },
  };
  const svg = await pageThumbnailSvg(fake as unknown as ExcalidrawAutomate, page, "dark");
  assert.equal(svg, "<svg><rect></rect></svg>");
  assert.deepEqual(calls, [
    { exportArea: { x: 10, y: 20, width: 300, height: 400 }, padding: 0, theme: "dark" },
  ]);
});

void test("pageThumbnailSvg returns null when the view has nothing to export", async () => {
  const fake = { createViewSVG: async (): Promise<undefined> => undefined };
  assert.equal(await pageThumbnailSvg(fake as unknown as ExcalidrawAutomate, page, "light"), null);
});

void test("pageThumbnailSvg returns null when the export fails", async () => {
  const fake = {
    createViewSVG: async (): Promise<never> => {
      throw new Error("scene is still rendering");
    },
  };
  assert.equal(await pageThumbnailSvg(fake as unknown as ExcalidrawAutomate, page, "light"), null);
});
