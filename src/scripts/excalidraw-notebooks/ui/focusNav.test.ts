import assert from "node:assert/strict";
import test from "node:test";
import { focusMove, focusTargetIndex } from "./focusNav";

const disabledIn =
  (disabled: readonly number[]) =>
  (index: number): boolean =>
    disabled.includes(index);

void test("arrow keys map to a step along one axis", () => {
  assert.deepEqual(focusMove("ArrowRight", "horizontal"), { step: 1, jump: false });
  assert.deepEqual(focusMove("ArrowLeft", "horizontal"), { step: -1, jump: false });
  assert.deepEqual(focusMove("ArrowDown", "vertical"), { step: 1, jump: false });
  assert.deepEqual(focusMove("ArrowUp", "vertical"), { step: -1, jump: false });
  assert.equal(focusMove("ArrowDown", "horizontal"), null);
  assert.equal(focusMove("Enter", "vertical"), null);
});

void test("right to left layouts swap the horizontal arrows", () => {
  assert.deepEqual(focusMove("ArrowLeft", "horizontal", true), { step: 1, jump: false });
  assert.deepEqual(focusMove("ArrowRight", "horizontal", true), { step: -1, jump: false });
  assert.deepEqual(focusMove("ArrowUp", "vertical", true), { step: -1, jump: false });
});

void test("home and end jump to the edges", () => {
  assert.deepEqual(focusMove("Home", "vertical"), { step: 1, jump: true });
  assert.deepEqual(focusMove("End", "vertical"), { step: -1, jump: true });
});

void test("focus moves to the neighbour and stops at the edges", () => {
  const none = disabledIn([]);
  assert.equal(focusTargetIndex(5, 2, { step: 1, jump: false }, none), 3);
  assert.equal(focusTargetIndex(5, 2, { step: -1, jump: false }, none), 1);
  assert.equal(focusTargetIndex(5, 4, { step: 1, jump: false }, none), -1);
  assert.equal(focusTargetIndex(5, 0, { step: -1, jump: false }, none), -1);
  assert.equal(focusTargetIndex(0, 0, { step: 1, jump: false }, none), -1);
});

void test("disabled items are skipped in both directions", () => {
  const disabled = disabledIn([1, 3]);
  assert.equal(focusTargetIndex(5, 0, { step: 1, jump: false }, disabled), 2);
  assert.equal(focusTargetIndex(5, 4, { step: -1, jump: false }, disabled), 2);
  assert.equal(focusTargetIndex(5, 0, { step: 1, jump: false }, disabledIn([1, 2, 3])), 4);
  assert.equal(focusTargetIndex(3, 0, { step: 1, jump: false }, disabledIn([1, 2])), -1);
});

void test("jumps land on the first or last item that is enabled", () => {
  const disabled = disabledIn([0, 4]);
  assert.equal(focusTargetIndex(5, 2, { step: 1, jump: true }, disabled), 1);
  assert.equal(focusTargetIndex(5, 2, { step: -1, jump: true }, disabled), 3);
  assert.equal(focusTargetIndex(5, 2, { step: -1, jump: true }, disabledIn([0, 1, 2, 3, 4])), -1);
});
