import assert from "node:assert/strict";
import test from "node:test";
import { placeAfter } from "./menuOrder";

const names = (items: string[]): string[] => items.slice();

void test("an item moves to the place right after the one it follows", () => {
  const items = ["New note", "New folder", "New canvas", "New notebook"];
  assert.equal(
    placeAfter(items, "New notebook", "New note", (item) => item),
    true,
  );
  assert.deepEqual(names(items), ["New note", "New notebook", "New folder", "New canvas"]);
});

void test("the item stays where it is when the one it follows is missing", () => {
  const items = ["Open", "New drawing", "New notebook"];
  assert.equal(
    placeAfter(items, "New notebook", "New note", (item) => item),
    false,
  );
  assert.deepEqual(names(items), ["Open", "New drawing", "New notebook"]);
});

void test("an item that is not in the list is ignored", () => {
  const items = ["New note"];
  assert.equal(
    placeAfter(items, "New notebook", "New note", (item) => item),
    false,
  );
  assert.deepEqual(names(items), ["New note"]);
});

void test("an item that already follows its anchor does not move", () => {
  const items = ["New note", "New notebook", "New folder"];
  assert.equal(
    placeAfter(items, "New notebook", "New note", (item) => item),
    true,
  );
  assert.deepEqual(names(items), ["New note", "New notebook", "New folder"]);
});

void test("an item before its anchor still lands after it", () => {
  const items = ["New notebook", "New note", "New folder"];
  assert.equal(
    placeAfter(items, "New notebook", "New note", (item) => item),
    true,
  );
  assert.deepEqual(names(items), ["New note", "New notebook", "New folder"]);
});
