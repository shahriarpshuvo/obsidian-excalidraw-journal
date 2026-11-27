import assert from "node:assert/strict";
import test from "node:test";
import { digitCount, pageBarModel } from "./pageBarModel";
import type { PageBarState } from "./pageBarModel";

const state = (patch: Partial<PageBarState>): PageBarState => ({
  page: 3,
  count: 12,
  viewMode: "paged",
  showThumbnails: false,
  busy: false,
  paperLabel: "Dotted",
  ...patch,
});

void test("the add button names the page type it will add", () => {
  assert.equal(pageBarModel(state({})).addLabel, "Add dotted page after this page");
  assert.equal(
    pageBarModel(state({ paperLabel: "Grid" })).addLabel,
    "Add grid page after this page",
  );
  assert.equal(pageBarModel(state({ paperLabel: "  " })).addLabel, "Add page after this page");
});

void test("a page in the middle can move both ways", () => {
  const model = pageBarModel(state({}));
  assert.equal(model.previousDisabled, false);
  assert.equal(model.nextDisabled, false);
  assert.equal(model.indicator, "3 / 12");
  assert.equal(model.indicatorLabel, "Page 3 of 12, go to page");
  assert.equal(model.announcement, "Page 3 of 12");
});

void test("the first page cannot go back and the last page cannot go forward", () => {
  assert.equal(pageBarModel(state({ page: 1 })).previousDisabled, true);
  assert.equal(pageBarModel(state({ page: 1 })).nextDisabled, false);
  assert.equal(pageBarModel(state({ page: 12 })).previousDisabled, false);
  assert.equal(pageBarModel(state({ page: 12 })).nextDisabled, true);
});

void test("a single page cannot move", () => {
  const model = pageBarModel(state({ page: 1, count: 1 }));
  assert.equal(model.previousDisabled, true);
  assert.equal(model.nextDisabled, true);
});

void test("busy is passed through and reports itself", () => {
  const model = pageBarModel(state({ busy: true }));
  assert.equal(model.busy, true);
  assert.equal(model.indicator, "3 / 12");
});

void test("the view toggle shows the current view and names the one it switches to", () => {
  const paged = pageBarModel(state({ viewMode: "paged" }));
  const scroll = pageBarModel(state({ viewMode: "scroll" }));
  assert.equal(paged.viewIcon, "gallery-vertical");
  assert.equal(paged.viewLabel, "Switch to scrolling view");
  assert.equal(scroll.viewIcon, "move-vertical");
  assert.equal(scroll.viewLabel, "Switch to paged view");
});

void test("the thumbnails toggle is a pressed state with matching labels", () => {
  const hidden = pageBarModel(state({ showThumbnails: false }));
  const shown = pageBarModel(state({ showThumbnails: true }));
  assert.equal(hidden.thumbnailsPressed, false);
  assert.equal(hidden.thumbnailsLabel, "Show page thumbnails");
  assert.equal(shown.thumbnailsPressed, true);
  assert.equal(shown.thumbnailsLabel, "Hide page thumbnails");
});

void test("out of range and invalid pages are shown inside the notebook", () => {
  assert.equal(pageBarModel(state({ page: 99 })).page, 12);
  assert.equal(pageBarModel(state({ page: 0 })).page, 1);
  assert.equal(pageBarModel(state({ page: -4 })).page, 1);
  assert.equal(pageBarModel(state({ page: Number.NaN })).page, 1);
  assert.equal(pageBarModel(state({ page: 4.9 })).page, 4);
});

void test("a notebook without pages says so", () => {
  const model = pageBarModel(state({ page: 3, count: 0 }));
  assert.equal(model.page, 0);
  assert.equal(model.indicator, "No pages");
  assert.equal(model.indicatorLabel, "No pages");
  assert.equal(model.announcement, "No pages");
  assert.equal(model.previousDisabled, true);
  assert.equal(model.nextDisabled, true);
});

void test("the reserved digit width follows the page count", () => {
  assert.equal(pageBarModel(state({ count: 9 })).digits, 2);
  assert.equal(pageBarModel(state({ count: 12 })).digits, 4);
  assert.equal(pageBarModel(state({ count: 456 })).digits, 6);
  assert.equal(digitCount(1000), 4);
});
