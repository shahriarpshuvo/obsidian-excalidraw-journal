import assert from "node:assert/strict";
import { test } from "node:test";
import { belowLine } from "./stacking";
import type { ElementLike, Page } from "../types";

const page = (
  id: string,
  y: number,
  elementIds: string[] = [],
  paperId: string | null = null,
): Page => ({
  id,
  number: 1,
  frame: { id, type: "frame", x: 0, y, width: 794, height: 1123 },
  x: 0,
  y,
  width: 794,
  height: 1123,
  elementIds,
  paperId,
});

const element = (
  id: string,
  type: string,
  y: number,
  frameId: string | null = null,
): ElementLike => ({
  id,
  type,
  x: 0,
  y,
  width: 10,
  height: 10,
  frameId,
});

const idsOf = (shifts: readonly { id: string; dy: number }[], dy: number): string[] =>
  shifts
    .filter((shift) => shift.dy === dy)
    .map((shift) => shift.id)
    .sort();

void test("belowLine moves whole pages under the line with their paper and content", () => {
  const pages = [page("p1", 0, ["a"]), page("p2", 1163, ["b", "c"], "paper2"), page("p3", 2326)];
  const elements = [
    element("p1", "frame", 0),
    element("a", "text", 10, "p1"),
    element("p2", "frame", 1163),
    element("b", "freedraw", 1200, "p2"),
    element("c", "rectangle", 1300, "p2"),
    element("paper2", "image", 1163, "p2"),
    element("p3", "frame", 2326),
  ];
  assert.deepEqual(idsOf(belowLine(pages, elements, 1163, 900), 900), [
    "b",
    "c",
    "p2",
    "p3",
    "paper2",
  ]);
});

void test("belowLine leaves pages and content above the line alone", () => {
  const pages = [page("p1", 0, ["a"]), page("p2", 1163, ["b"])];
  const elements = [
    element("p1", "frame", 0),
    element("a", "text", 10, "p1"),
    element("p2", "frame", 1163),
    element("b", "text", 1200, "p2"),
  ];
  assert.deepEqual(belowLine(pages, elements, 2326, 500), []);
});

void test("belowLine moves loose elements under the line, including a frame and its children", () => {
  const pages = [page("p1", 0)];
  const elements = [
    element("p1", "frame", 0),
    element("loose-up", "text", 10),
    element("loose-down", "text", 2400),
    element("inner", "frame", 2500),
    element("inner-child", "text", 2510, "inner"),
  ];
  assert.deepEqual(idsOf(belowLine(pages, elements, 1163, -100), -100), [
    "inner",
    "inner-child",
    "loose-down",
  ]);
});

void test("belowLine tolerates small floating point drift around the line", () => {
  const pages = [page("p1", 0), page("p2", 1163.2)];
  const elements = [element("p1", "frame", 0), element("p2", "frame", 1163.2)];
  assert.deepEqual(idsOf(belowLine(pages, elements, 1163, 40), 40), ["p2"]);
});
