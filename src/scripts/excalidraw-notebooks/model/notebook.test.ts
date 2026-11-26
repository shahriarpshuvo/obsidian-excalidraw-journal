import assert from "node:assert/strict";
import { test } from "node:test";
import type { ElementLike, Insets, NotebookSettings, Page, Shift, Size } from "../types";
import { PAGE_MARK, PAGE_PAPER_MARK, PAGE_SEQ_MARK, PAPER_MARK } from "../types";
import {
  PAGE_GAP_RANGE,
  PAGE_SIZE_RANGE,
  adoptAssignments,
  currentPageForScroll,
  defaultSettings,
  findPage,
  getPages,
  insertPosition,
  isPageFrame,
  isPaperElement,
  nextPageSeq,
  normalizeSettings,
  pageOrigin,
  pageNumberAt,
  pageFrameName,
  pageRemovalIds,
  paperLabel,
  rememberedPaper,
  reflowPlan,
  scrollZoom,
  stepPage,
  strayElements,
} from "./notebook";

type ElementInput = Partial<ElementLike> & Pick<ElementLike, "id" | "type">;

const settings: NotebookSettings = defaultSettings();
const noInsets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

function element(input: ElementInput): ElementLike {
  return { x: 0, y: 0, width: 40, height: 20, ...input };
}

function pageFrame(id: string, y: number, input: Partial<ElementLike> = {}): ElementLike {
  return element({
    id,
    type: "frame",
    y,
    width: 794,
    height: 1123,
    frameId: null,
    customData: { [PAGE_MARK]: true },
    ...input,
  });
}

function paper(id: string, frameId: string, input: Partial<ElementLike> = {}): ElementLike {
  return element({
    id,
    type: "image",
    frameId,
    width: 794,
    height: 1123,
    customData: { [PAPER_MARK]: true },
    ...input,
  });
}

function notebook(): ElementLike[] {
  return [
    pageFrame("p1", 0),
    paper("bg1", "p1"),
    element({ id: "t1", type: "text", frameId: "p1", x: 10, y: 80 }),
    pageFrame("p2", 1163),
    paper("bg2", "p2"),
    element({ id: "t2", type: "text", frameId: "p2", x: 10, y: 1240 }),
    pageFrame("p3", 2326),
    paper("bg3", "p3"),
    element({ id: "t3", type: "text", frameId: "p3", x: 10, y: 2400 }),
  ];
}

function displacedNotebook(): ElementLike[] {
  return [
    pageFrame("p1", 0),
    paper("bg1", "p1"),
    element({ id: "t1", type: "text", frameId: "p1", x: 10, y: 80 }),
    pageFrame("p2", 1213, { x: 30 }),
    paper("bg2", "p2", { x: 30, y: 1213 }),
    element({ id: "t2", type: "text", frameId: "p2", x: 60, y: 1300 }),
    pageFrame("p3", 2326),
    element({ id: "t3", type: "text", frameId: "p3", x: 10, y: 2400 }),
    element({ id: "on-2", type: "text", x: 30, y: 1300 }),
    element({ id: "on-3", type: "text", x: 10, y: 2500 }),
  ];
}

function pages(): Page[] {
  return getPages(notebook());
}

function garbage(value: unknown): Partial<NotebookSettings> {
  return value as Partial<NotebookSettings>;
}

function shifted(elements: readonly ElementLike[], shifts: readonly Shift[]): ElementLike[] {
  const byId = new Map(shifts.map((shift) => [shift.id, shift]));
  return elements.map((source) => {
    const shift = byId.get(source.id);
    return shift ? { ...source, x: source.x + shift.dx, y: source.y + shift.dy } : source;
  });
}

void test("defaultSettings returns the documented notebook defaults", () => {
  assert.deepEqual(defaultSettings(), {
    folder: "Excalidraw/Notebooks",
    pageWidth: 794,
    pageHeight: 1123,
    gap: 40,
    paper: "dotted",
    viewMode: "paged",
    showThumbnails: false,
  });
});

void test("normalizeSettings fills in defaults", () => {
  assert.deepEqual(normalizeSettings(), defaultSettings());
  assert.deepEqual(normalizeSettings({}), defaultSettings());
  assert.deepEqual(normalizeSettings(garbage(null)), defaultSettings());
  assert.deepEqual(normalizeSettings(garbage("junk")), defaultSettings());
  assert.deepEqual(normalizeSettings({ folder: "Books/Sketches" }), {
    ...defaultSettings(),
    folder: "Books/Sketches",
  });
});

void test("normalizeSettings clamps page sizes and the gap to the exported limits", () => {
  assert.deepEqual(PAGE_SIZE_RANGE, { min: 200, max: 10000 });
  assert.deepEqual(PAGE_GAP_RANGE, { min: 0, max: 400 });
  const clamped = normalizeSettings({ pageWidth: 10, pageHeight: 99999, gap: -5 });
  assert.deepEqual([clamped.pageWidth, clamped.pageHeight, clamped.gap], [200, 10000, 0]);
  const limits = normalizeSettings({
    pageWidth: PAGE_SIZE_RANGE.min,
    pageHeight: PAGE_SIZE_RANGE.max,
    gap: PAGE_GAP_RANGE.max,
  });
  assert.deepEqual([limits.pageWidth, limits.pageHeight, limits.gap], [200, 10000, 400]);
  const kept = normalizeSettings({ pageWidth: 612.5, pageHeight: 792, gap: 12 });
  assert.deepEqual([kept.pageWidth, kept.pageHeight, kept.gap], [612.5, 792, 12]);
});

void test("normalizeSettings replaces invalid values with defaults", () => {
  const repaired = normalizeSettings(
    garbage({
      folder: "   ",
      pageWidth: "wide",
      pageHeight: Number.NaN,
      gap: Number.POSITIVE_INFINITY,
      paper: "graph",
      viewMode: "free",
      showThumbnails: "yes",
    }),
  );
  assert.deepEqual(repaired, defaultSettings());
});

void test("normalizeSettings keeps valid values and trims the folder", () => {
  const kept = normalizeSettings({
    folder: "  Notes/Ink  ",
    paper: "dotted",
    viewMode: "scroll",
    showThumbnails: true,
  });
  assert.deepEqual(kept, {
    ...defaultSettings(),
    folder: "Notes/Ink",
    paper: "dotted",
    viewMode: "scroll",
    showThumbnails: true,
  });
  for (const paperKind of ["plain", "ruled", "dotted", "grid"] as const) {
    assert.equal(normalizeSettings({ paper: paperKind }).paper, paperKind);
  }
});

void test("page and paper marks drive frame and paper detection", () => {
  assert.equal(isPageFrame(pageFrame("a", 0)), true);
  assert.equal(isPageFrame(element({ id: "f", type: "frame", name: "Page 1" })), false);
  assert.equal(
    isPageFrame(element({ id: "r", type: "rectangle", customData: { [PAGE_MARK]: true } })),
    false,
  );
  assert.equal(isPageFrame(pageFrame("b", 0, { customData: { [PAGE_MARK]: "yes" } })), false);
  assert.equal(isPaperElement(paper("bg", "a")), true);
  assert.equal(isPaperElement(pageFrame("a", 0)), false);
  assert.equal(isPaperElement(element({ id: "i", type: "image" })), false);
});

void test("getPages sorts page frames by y then x and numbers them from 1", () => {
  const found = getPages([
    pageFrame("low", 2400),
    pageFrame("right", 1200, { x: 900 }),
    pageFrame("left", 1200, { x: 100 }),
    pageFrame("gone", 5000, { isDeleted: true }),
    element({ id: "note", type: "text" }),
  ]);
  assert.deepEqual(
    found.map((page) => [page.id, page.number]),
    [
      ["left", 1],
      ["right", 2],
      ["low", 3],
    ],
  );
  assert.deepEqual(getPages([]), []);
});

void test("getPages lists live children in scene order and the first paper", () => {
  const found = getPages([
    paper("bg-b", "b"),
    pageFrame("a", 0),
    element({ id: "gone", type: "text", frameId: "a", isDeleted: true }),
    element({ id: "stale", type: "text", frameId: "missing" }),
    pageFrame("b", 1200),
    element({ id: "ink", type: "freedraw", frameId: "a" }),
    paper("bg-a2", "a"),
    paper("bg-a1", "a"),
    element({ id: "tag", type: "text", frameId: "b" }),
  ]);
  assert.deepEqual(
    found.map((page) => [page.id, page.elementIds, page.paperId]),
    [
      ["a", ["ink"], "bg-a2"],
      ["b", ["tag"], "bg-b"],
    ],
  );
});

void test("getPages copies geometry from the frame and reports missing paper as null", () => {
  const frame = pageFrame("a", 300, { x: 50, width: 600, height: 800 });
  const [page] = getPages([frame]);
  assert.equal(page?.frame, frame);
  assert.deepEqual(
    [page?.x, page?.y, page?.width, page?.height, page?.paperId, page?.elementIds],
    [50, 300, 600, 800, null, []],
  );
});

void test("findPage and pageFrameName work from page numbers", () => {
  const all = pages();
  assert.equal(findPage(all, 2)?.id, "p2");
  assert.equal(findPage(all, 4), undefined);
  assert.equal(pageFrameName(3), "Page 3");
});

void test("pageNumberAt uses half open vertical ranges", () => {
  const all = pages();
  assert.equal(pageNumberAt(all, 0), 1);
  assert.equal(pageNumberAt(all, 1122.5), 1);
  assert.equal(pageNumberAt(all, 1123), null);
  assert.equal(pageNumberAt(all, 1163), 2);
  assert.equal(pageNumberAt(all, -50), null);
  assert.equal(pageNumberAt([], 10), null);
});

void test("stepPage moves one page and clamps at both ends", () => {
  const all = pages();
  assert.equal(stepPage(all, 2, 1), 3);
  assert.equal(stepPage(all, 2, -1), 1);
  assert.equal(stepPage(all, 3, 1), 3);
  assert.equal(stepPage(all, 1, -1), 1);
});

void test("stepPage snaps out of range input and handles an empty notebook", () => {
  const all = pages();
  assert.equal(stepPage(all, 9, 1), 3);
  assert.equal(stepPage(all, -4, -1), 1);
  assert.equal(stepPage(all, Number.NaN, 1), 2);
  assert.equal(stepPage([], 7, 1), 1);
  assert.equal(stepPage([], 7, -1), 1);
});

void test("insertPosition starts an empty notebook at the origin", () => {
  const expected = { x: 0, y: 0, width: 794, height: 1123, name: "Page 1" };
  assert.deepEqual(insertPosition([], 0, settings), expected);
  assert.deepEqual(insertPosition([], 4, settings), expected);
  const custom = normalizeSettings({ pageWidth: 600, pageHeight: 800 });
  assert.deepEqual(insertPosition([], 0, custom), {
    x: 0,
    y: 0,
    width: 600,
    height: 800,
    name: "Page 1",
  });
});

void test("insertPosition puts a page above the first page for a slot below one", () => {
  const all = pages();
  assert.deepEqual(insertPosition(all, 0, settings), {
    x: 0,
    y: -1163,
    width: 794,
    height: 1123,
    name: "Page 1",
  });
  const custom = normalizeSettings({ pageHeight: 500, gap: 10 });
  assert.deepEqual(insertPosition(all, -3, custom).y, -510);
});

void test("insertPosition stacks after the chosen page and clamps to the last one", () => {
  const all = pages();
  assert.deepEqual(insertPosition(all, 1, settings), {
    x: 0,
    y: 1163,
    width: 794,
    height: 1123,
    name: "Page 2",
  });
  assert.deepEqual(insertPosition(all, 3, settings), {
    x: 0,
    y: 3489,
    width: 794,
    height: 1123,
    name: "Page 4",
  });
  assert.deepEqual(insertPosition(all, 99, settings).name, "Page 4");
});

void test("insertPosition uses the anchor page's own x and height", () => {
  const all = getPages([
    pageFrame("a", 0, { x: 12 }),
    pageFrame("b", 1200, { x: 345, height: 500 }),
    pageFrame("c", 3000, { x: 7 }),
  ]);
  assert.deepEqual(insertPosition(all, 2, settings), {
    x: 345,
    y: 1740,
    width: 794,
    height: 1123,
    name: "Page 3",
  });
});

void test("pageRemovalIds returns nothing for a missing page", () => {
  assert.deepEqual(pageRemovalIds(pages(), 9, notebook()), []);
  assert.deepEqual(pageRemovalIds([], 1, []), []);
});

void test("pageRemovalIds removes the frame, its children, its paper and strays inside it", () => {
  const elements = [
    ...notebook(),
    element({ id: "loose", type: "text", x: 20, y: 1250 }),
    element({ id: "flush", type: "rectangle", x: 0, y: 1163, width: 794, height: 1123 }),
    element({ id: "hanging", type: "rectangle", x: 700, y: 1200, width: 200 }),
    element({ id: "dead", type: "text", x: 10, y: 1250, isDeleted: true }),
  ];
  assert.deepEqual(pageRemovalIds(getPages(elements), 2, elements), [
    "p2",
    "bg2",
    "t2",
    "loose",
    "flush",
  ]);
});

void test("pageRemovalIds takes everything nested in frames on the page and nothing else", () => {
  const elements = [
    ...notebook(),
    element({
      id: "inner",
      type: "frame",
      frameId: "p2",
      x: 100,
      y: 1300,
      width: 200,
      height: 200,
    }),
    element({ id: "in-inner", type: "text", frameId: "inner", x: 120, y: 1320 }),
    element({
      id: "deep",
      type: "frame",
      frameId: "inner",
      x: 140,
      y: 1340,
      width: 50,
      height: 50,
    }),
    element({ id: "in-deep", type: "text", frameId: "deep", x: 150, y: 1350 }),
    element({ id: "loose-frame", type: "frame", x: 100, y: 1600, width: 100, height: 100 }),
    element({ id: "in-loose", type: "text", frameId: "loose-frame", x: 110, y: 1610 }),
    element({ id: "in-elsewhere", type: "text", frameId: "elsewhere", x: 10, y: 1300 }),
    element({ id: "dead", type: "text", frameId: "inner", isDeleted: true }),
  ];
  assert.deepEqual(pageRemovalIds(getPages(elements), 2, elements), [
    "p2",
    "bg2",
    "t2",
    "inner",
    "loose-frame",
    "in-inner",
    "deep",
    "in-loose",
    "in-deep",
  ]);
});

void test("strayElements lists only live content that sits in no frame at all", () => {
  const elements = [
    ...notebook(),
    element({ id: "free", type: "text", x: 5000 }),
    element({ id: "blank-frame", type: "text", frameId: "", x: 5000 }),
    element({ id: "own-frame", type: "frame", x: 5000, width: 200, height: 200 }),
    element({ id: "in-own", type: "text", frameId: "own-frame", x: 5000 }),
    element({ id: "in-gone", type: "text", frameId: "deleted-frame", x: 5000 }),
    element({ id: "loose-paper", type: "image", customData: { [PAPER_MARK]: true } }),
    element({ id: "dead", type: "text", isDeleted: true }),
  ];
  assert.deepEqual(
    strayElements(getPages(elements), elements).map((item) => item.id),
    ["free", "blank-frame", "own-frame"],
  );
});

void test("adoptAssignments pairs each stray with the page it overlaps most", () => {
  const elements = [
    ...notebook(),
    element({ id: "mostly-2", type: "text", x: 700, y: 1100, width: 200, height: 100 }),
    element({ id: "tiny", type: "text", x: 10, y: 10, width: 5, height: 5 }),
    element({ id: "far", type: "text", x: 9000, y: 9000 }),
    element({ id: "edge", type: "text", x: 794, y: 10 }),
  ];
  assert.deepEqual(adoptAssignments(getPages(elements), elements), [
    { id: "mostly-2", frameId: "p2" },
    { id: "tiny", frameId: "p1" },
  ]);
});

void test("adoptAssignments breaks ties towards the earlier page and skips paper", () => {
  const elements = [
    ...notebook(),
    element({ id: "tied", type: "text", x: 10, y: 1100, width: 100, height: 86 }),
    element({ id: "loose-paper", type: "image", x: 10, y: 10, customData: { [PAPER_MARK]: true } }),
  ];
  assert.deepEqual(adoptAssignments(getPages(elements), elements), [{ id: "tied", frameId: "p1" }]);
});

void test("adoptAssignments adopts a user frame but leaves its contents inside it", () => {
  const elements = [
    ...notebook(),
    element({ id: "inner", type: "frame", x: 100, y: 200, width: 300, height: 300 }),
    element({ id: "in-inner", type: "text", frameId: "inner", x: 120, y: 220 }),
    element({ id: "in-elsewhere", type: "text", frameId: "elsewhere", x: 120, y: 220 }),
    element({ id: "off-page", type: "frame", x: 6000, width: 100, height: 100 }),
  ];
  assert.deepEqual(adoptAssignments(getPages(elements), elements), [
    { id: "inner", frameId: "p1" },
  ]);
});

void test("reflowPlan returns no shifts for a neat stack", () => {
  const elements = notebook();
  assert.deepEqual(reflowPlan(getPages(elements), elements, settings), []);
  assert.deepEqual(reflowPlan([], [], settings), []);
});

void test("reflowPlan moves a displaced page with its children, paper and strays", () => {
  const elements = displacedNotebook();
  const plan = reflowPlan(getPages(elements), elements, settings);
  const delta = { dx: -30, dy: -50 };
  assert.deepEqual(plan, [
    { id: "p2", ...delta },
    { id: "t2", ...delta },
    { id: "bg2", ...delta },
    { id: "on-2", ...delta },
  ]);
});

void test("reflowPlan yields a neat stack once applied", () => {
  const elements = displacedNotebook();
  const after = shifted(elements, reflowPlan(getPages(elements), elements, settings));
  assert.deepEqual(reflowPlan(getPages(after), after, settings), []);
  assert.deepEqual(
    getPages(after).map((page) => [page.x, page.y]),
    [
      [0, 0],
      [0, 1163],
      [0, 2326],
    ],
  );
});

void test("reflowPlan measures every page against the stack anchored at page 1", () => {
  const elements = [pageFrame("p1", 100), pageFrame("p2", 1363, { x: 5 }), pageFrame("p3", 2526)];
  assert.deepEqual(reflowPlan(getPages(elements), elements, settings), [
    { id: "p2", dx: -5, dy: -100 },
    { id: "p3", dx: 0, dy: -100 },
  ]);
});

void test("reflowPlan uses each page's own height and the configured gap", () => {
  const elements = [
    pageFrame("p1", 0, { height: 500 }),
    pageFrame("p2", 700),
    pageFrame("p3", 2000, { height: 300 }),
  ];
  const custom = normalizeSettings({ gap: 20 });
  assert.deepEqual(reflowPlan(getPages(elements), elements, custom), [
    { id: "p2", dx: 0, dy: -180 },
    { id: "p3", dx: 0, dy: -337 },
  ]);
});

void test("reflowPlan ignores offsets within the position tolerance", () => {
  const snug = [pageFrame("p1", 0), pageFrame("p2", 1163.00390625, { x: -0.00390625 })];
  assert.deepEqual(reflowPlan(getPages(snug), snug, settings), []);
  const off = [pageFrame("p1", 0), pageFrame("p2", 1163.03125)];
  assert.deepEqual(reflowPlan(getPages(off), off, settings), [{ id: "p2", dx: 0, dy: -0.03125 }]);
});

void test("reflowPlan moves a stray that overlaps two displaced pages only once", () => {
  const elements = [
    pageFrame("p1", 0),
    pageFrame("p2", 1213),
    pageFrame("p3", 2386),
    element({ id: "span", type: "rectangle", x: 10, y: 2300, width: 100, height: 120 }),
  ];
  const plan = reflowPlan(getPages(elements), elements, settings);
  assert.deepEqual(plan, [
    { id: "p2", dx: 0, dy: -50 },
    { id: "span", dx: 0, dy: -50 },
    { id: "p3", dx: 0, dy: -60 },
  ]);
});

void test("reflowPlan carries nested frame contents with their frame", () => {
  const elements = [
    pageFrame("p1", 0),
    pageFrame("p2", 1250),
    element({
      id: "inner",
      type: "frame",
      frameId: "p2",
      x: 100,
      y: 1300,
      width: 200,
      height: 200,
    }),
    element({ id: "in-inner", type: "text", frameId: "inner", x: 120, y: 1320 }),
    element({ id: "loose-note", type: "text", x: 10, y: 1400 }),
    element({ id: "elsewhere", type: "frame", x: 6000, width: 200, height: 200 }),
    element({ id: "in-elsewhere", type: "text", frameId: "elsewhere", x: 10, y: 1400 }),
  ];
  const delta = { dx: 0, dy: -87 };
  assert.deepEqual(reflowPlan(getPages(elements), elements, settings), [
    { id: "p2", ...delta },
    { id: "inner", ...delta },
    { id: "loose-note", ...delta },
    { id: "in-inner", ...delta },
  ]);
});

void test("scrollZoom fits the page width between the insets and padding", () => {
  const viewport: Size = { width: 1200, height: 800 };
  const insets: Insets = { top: 0, right: 280, bottom: 0, left: 0 };
  assert.equal(scrollZoom(settings, viewport, insets), (1200 - 280 - 48) / 794);
  assert.equal(scrollZoom(settings, viewport, noInsets, 0), 1200 / 794);
  const wide = normalizeSettings({ pageWidth: 1000 });
  assert.equal(scrollZoom(wide, viewport, insets, 50), (1200 - 280 - 100) / 1000);
});

void test("scrollZoom never drops below five percent", () => {
  const tiny: Size = { width: 10, height: 10 };
  const insets: Insets = { top: 0, right: 40, bottom: 0, left: 40 };
  assert.equal(scrollZoom(settings, tiny, insets), 0.05);
  assert.equal(scrollZoom(settings, { width: 60, height: 60 }, noInsets), 0.05);
});

void test("currentPageForScroll reads the page under the reading line", () => {
  const all = pages();
  assert.equal(currentPageForScroll(all, 0, 800), 1);
  assert.equal(currentPageForScroll(all, 1000, 800), 2);
  assert.equal(currentPageForScroll(all, 950, 400), 1);
  assert.equal(currentPageForScroll(all, 0, 5000), 1);
});

void test("currentPageForScroll picks the next page below when the line is in a gap", () => {
  const all = pages();
  assert.equal(currentPageForScroll(all, 2046, 800), 3);
  assert.equal(currentPageForScroll(all, 2060, 800), 3);
});

void test("currentPageForScroll falls back to the nearest page outside the stack", () => {
  assert.equal(currentPageForScroll(pages(), 3500, 800), 3);
  const lowered = getPages(notebook().map((item) => ({ ...item, y: item.y + 5000 })));
  assert.equal(currentPageForScroll(lowered, 4000, 800), 1);
  assert.equal(currentPageForScroll([], 400, 800), 1);
});

const origin = (seq: number, paper: string): Record<string, unknown> => ({
  [PAGE_MARK]: true,
  [PAGE_SEQ_MARK]: seq,
  [PAGE_PAPER_MARK]: paper,
});

void test("the remembered page type is the paper of the most recently created page", () => {
  const created = getPages([
    pageFrame("p1", 0, { customData: origin(2, "grid") }),
    pageFrame("p2", 1163, { customData: origin(5, "dotted") }),
    pageFrame("p3", 2326, { customData: origin(1, "ruled") }),
  ]);
  assert.equal(rememberedPaper(created, "plain"), "dotted");
  assert.equal(nextPageSeq(created), 6);
});

void test("pages without a usable origin fall back to the default paper", () => {
  const created = getPages([
    pageFrame("p1", 0),
    pageFrame("p2", 1163, { customData: origin(1, "chart") }),
    pageFrame("p3", 2326, { customData: { [PAGE_MARK]: true, [PAGE_SEQ_MARK]: 4 } }),
  ]);
  assert.deepEqual(created.map((page) => pageOrigin(page)), [null, null, null]);
  assert.equal(rememberedPaper(created, "plain"), "plain");
  assert.equal(nextPageSeq(created), 5);
  assert.equal(nextPageSeq([]), 1);
});

void test("paperLabel capitalises the paper name", () => {
  assert.equal(paperLabel("dotted"), "Dotted");
  assert.equal(paperLabel("grid"), "Grid");
});
