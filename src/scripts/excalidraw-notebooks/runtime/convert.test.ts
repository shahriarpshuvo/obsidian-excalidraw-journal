import assert from "node:assert/strict";
import test from "node:test";
import { contentBounds, looseIds, wrapPage } from "./convert";
import type { ElementLike } from "../types";

const element = (id: string, x: number, y: number, width: number, height: number): ElementLike => ({
  id,
  type: "rectangle",
  x,
  y,
  width,
  height,
});

const PAGE = { width: 794, height: 1123 };

void test("an empty drawing has no bounds", () => {
  assert.equal(contentBounds([]), null);
});

void test("bounds cover every element, whatever their order", () => {
  assert.deepEqual(
    contentBounds([element("b", 300, 90, 50, 40), element("a", -40, 200, 100, 300)]),
    { x: -40, y: 90, width: 390, height: 410 },
  );
});

void test("small content sits centered on a full page", () => {
  assert.deepEqual(wrapPage({ x: 1000, y: 500, width: 100, height: 100 }, PAGE), {
    x: 653,
    y: -11,
    width: 794,
    height: 1123,
    name: "Page 1",
  });
});

void test("large content gets a page that holds all of it with a margin", () => {
  const page = wrapPage({ x: 0, y: 0, width: 1000, height: 800 }, PAGE);
  assert.deepEqual([page.x, page.y], [-48, -161]);
  assert.deepEqual([page.width, page.height], [1096, 1123]);
  const inside = (x: number, y: number): boolean =>
    x >= page.x + 48 - 0.5 && y >= page.y + 48 - 0.5 && x + 1000 <= page.x + page.width - 48 + 0.5;
  assert.equal(inside(0, 0), true);
});

void test("no content gives a page of the configured size at the origin", () => {
  assert.deepEqual(wrapPage(null, PAGE), { x: 0, y: 0, width: 794, height: 1123, name: "Page 1" });
});

void test("only elements outside any frame are loose", () => {
  const items = [
    element("loose", 0, 0, 1, 1),
    { ...element("framed", 0, 0, 1, 1), frameId: "page" },
    { ...element("cleared", 0, 0, 1, 1), frameId: null },
    { ...element("arrow", 0, 0, 1, 1), type: "arrow" },
  ];
  assert.deepEqual(looseIds(items), ["loose", "cleared", "arrow"]);
});
