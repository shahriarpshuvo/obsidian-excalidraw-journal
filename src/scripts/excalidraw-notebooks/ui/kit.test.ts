import assert from "node:assert/strict";
import test from "node:test";
import { beginsBusy, endsBusy } from "./kit";

void test("focus is held when busy starts, including on the first update", () => {
  assert.equal(beginsBusy(undefined, true), true);
  assert.equal(beginsBusy(false, true), true);
  assert.equal(beginsBusy(true, true), false);
  assert.equal(beginsBusy(false, false), false);
  assert.equal(beginsBusy(undefined, false), false);
});

void test("focus is released once, when busy ends", () => {
  assert.equal(endsBusy(true, false), true);
  assert.equal(endsBusy(true, true), false);
  assert.equal(endsBusy(false, false), false);
  assert.equal(endsBusy(undefined, false), false);
  assert.equal(endsBusy(undefined, true), false);
});

void test("hold and release never happen in the same update", () => {
  for (const wasBusy of [undefined, false, true]) {
    for (const busy of [false, true]) {
      assert.equal(beginsBusy(wasBusy, busy) && endsBusy(wasBusy, busy), false);
    }
  }
});
