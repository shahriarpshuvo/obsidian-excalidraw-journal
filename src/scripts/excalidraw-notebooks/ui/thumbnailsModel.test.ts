import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_THUMB_ASPECT,
  isCurrentPage,
  normalizeAspect,
  normalizePageNumber,
  revealMode,
  revealTarget,
} from "./thumbnailsModel";
import type { ThumbnailsState } from "./thumbnailsModel";

const state = (patch: Partial<ThumbnailsState>): ThumbnailsState => ({
  pages: [
    { number: 1, svg: null },
    { number: 2, svg: null },
  ],
  current: 1,
  aspect: 794 / 1123,
  busy: false,
  ...patch,
});

const pages = (count: number): { number: number; svg: null }[] =>
  Array.from({ length: count }, (_, index) => ({ number: index + 1, svg: null }));

void test("a usable aspect ratio is kept and anything else falls back", () => {
  assert.equal(normalizeAspect(1.5), 1.5);
  assert.equal(normalizeAspect(0), DEFAULT_THUMB_ASPECT);
  assert.equal(normalizeAspect(-1), DEFAULT_THUMB_ASPECT);
  assert.equal(normalizeAspect(Number.NaN), DEFAULT_THUMB_ASPECT);
  assert.equal(normalizeAspect(Number.POSITIVE_INFINITY), DEFAULT_THUMB_ASPECT);
  assert.ok(DEFAULT_THUMB_ASPECT > 0 && DEFAULT_THUMB_ASPECT < 1);
});

void test("page numbers are whole and at least one", () => {
  assert.equal(normalizePageNumber(7, 1), 7);
  assert.equal(normalizePageNumber(7.9, 1), 7);
  assert.equal(normalizePageNumber(0, 3), 3);
  assert.equal(normalizePageNumber(-2, 3), 3);
  assert.equal(normalizePageNumber(Number.NaN, 5), 5);
  assert.equal(normalizePageNumber(4.2, 2.9), 4);
  assert.equal(isCurrentPage(4, 4), true);
  assert.equal(isCurrentPage(4, 3), false);
});

void test("the current page is revealed when the page or the list length changes", () => {
  assert.equal(revealMode(null, state({})), "jump");
  assert.equal(revealMode(state({}), state({})), "none");
  assert.equal(revealMode(state({}), state({ current: 2 })), "slide");
  assert.equal(revealMode(state({}), state({ pages: pages(3) })), "jump");
  assert.equal(revealMode(state({}), state({ pages: pages(1) })), "jump");
});

void test("arriving previews do not move the scroll position", () => {
  const before = state({});
  const after = state({
    pages: [
      { number: 1, svg: "<svg />" },
      { number: 2, svg: null },
    ],
  });
  assert.equal(revealMode(before, after), "none");
  assert.equal(revealMode(before, state({ busy: true })), "none");
});

void test("the scroll target brings the current page into view and otherwise stays put", () => {
  assert.equal(revealTarget(445, 187, 0, 1062), 0);
  assert.equal(revealTarget(344, 136, 0, 275), 205);
  assert.equal(revealTarget(100, 136, 205, 275), 100);
  assert.equal(revealTarget(210, 136, 205, 275), 205);
});
