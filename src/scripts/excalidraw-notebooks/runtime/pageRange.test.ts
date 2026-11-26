import assert from "node:assert/strict";
import test from "node:test";
import { parsePageRange } from "./pageRange";

void test("empty text selects every page", () => {
  assert.deepEqual(parsePageRange("", 3), { pages: [1, 2, 3], error: null });
});

void test("a pdf without pages is rejected", () => {
  const result = parsePageRange("", 0);
  assert.equal(result.pages.length, 0);
  assert.ok(result.error);
});

void test("single pages, ranges and repeats are combined in order", () => {
  const result = parsePageRange("3, 1-2, 2", 5);
  assert.deepEqual(result.pages, [1, 2, 3]);
  assert.equal(result.error, null);
});

void test("spaced ranges are accepted", () => {
  assert.deepEqual(parsePageRange("2 - 4", 6).pages, [2, 3, 4]);
});

void test("out of range pages are rejected", () => {
  assert.ok(parsePageRange("7", 6).error);
  assert.ok(parsePageRange("0", 6).error);
  assert.ok(parsePageRange("5-9", 6).error);
});

void test("reversed ranges are rejected", () => {
  assert.ok(parsePageRange("4-2", 6).error);
});

void test("text that is not a page list is rejected", () => {
  assert.ok(parsePageRange("all", 6).error);
  assert.ok(parsePageRange("1, x", 6).error);
  assert.ok(parsePageRange("1.5", 6).error);
});
