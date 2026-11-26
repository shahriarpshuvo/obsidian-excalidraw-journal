import assert from "node:assert/strict";
import test from "node:test";
import { contrastRatio, MIN_CONTRAST, readableText } from "./contrast";
import type { Rgb } from "./contrast";

const WHITE: Rgb = { r: 255, g: 255, b: 255, a: 1 };
const BLACK: Rgb = { r: 0, g: 0, b: 0, a: 1 };
const ACCENT: Rgb = { r: 121, g: 146, b: 160, a: 1 };
const HOVER: Rgb = { r: 134, g: 160, b: 175, a: 1 };
const ERROR: Rgb = { r: 230, g: 90, b: 90, a: 1 };
const NIGHT: Rgb = { r: 38, g: 38, b: 38, a: 1 };
const PAPER: Rgb = { r: 253, g: 252, b: 248, a: 1 };

const ACCENT_OPTIONS = { candidates: [WHITE, BLACK], keepHue: false };
const HUE_OPTIONS = { candidates: [] as Rgb[], keepHue: true };

const onAccent = (current: Rgb | null, hovered: Rgb | null): Rgb | null =>
  readableText(current, hovered ? [ACCENT, hovered] : [ACCENT], ACCENT_OPTIONS);

const mustPass = (color: Rgb | null, surface: Rgb): Rgb => {
  assert.ok(color);
  assert.ok(contrastRatio(color ?? BLACK, surface) >= MIN_CONTRAST);
  return color ?? BLACK;
};

void test("contrast ratio follows WCAG", () => {
  assert.equal(Math.round(contrastRatio(WHITE, BLACK) * 100) / 100, 21);
  assert.equal(contrastRatio(ACCENT, ACCENT), 1);
  assert.equal(contrastRatio(WHITE, ACCENT), contrastRatio(ACCENT, WHITE));
  assert.equal(Math.round(contrastRatio(WHITE, ACCENT) * 100) / 100, 3.26);
});

void test("a color that already passes is left alone", () => {
  assert.equal(onAccent(BLACK, HOVER), null);
  assert.equal(readableText(WHITE, [NIGHT], HUE_OPTIONS), null);
});

void test("accent text takes the first candidate that survives hover", () => {
  assert.equal(onAccent(WHITE, HOVER), BLACK);
  assert.equal(onAccent(WHITE, null), BLACK);
  const reversed = readableText(WHITE, [ACCENT, HOVER], {
    candidates: [BLACK, WHITE],
    keepHue: false,
  });
  assert.equal(reversed, BLACK);
});

void test("a candidate that only survives the resting color is still used", () => {
  const onlyResting = readableText(WHITE, [NIGHT, WHITE], {
    candidates: [WHITE],
    keepHue: false,
  });
  assert.equal(onlyResting, WHITE);
});

void test("accent text falls back to a tint that passes on both colors", () => {
  const next = readableText(WHITE, [ACCENT, HOVER], {
    candidates: [],
    keepHue: false,
  });
  mustPass(next, ACCENT);
  mustPass(next, HOVER);
});

void test("error text keeps its hue and gets lighter on dark", () => {
  const next = mustPass(readableText(ERROR, [NIGHT], HUE_OPTIONS), NIGHT);
  assert.ok(next.r >= ERROR.r);
  assert.ok(next.g > ERROR.g);
  assert.ok(next.b > ERROR.b);
  assert.ok(next.b < next.r);
});

void test("error text keeps its hue and gets darker on light", () => {
  const next = mustPass(readableText(ERROR, [PAPER], HUE_OPTIONS), PAPER);
  assert.ok(next.r <= ERROR.r);
  assert.ok(next.g < ERROR.g);
  assert.ok(next.b < ERROR.b);
  assert.ok(next.b < next.r);
});

void test("a color that cannot pass falls back to the stronger black or white", () => {
  assert.deepEqual(readableText(ERROR, [NIGHT, PAPER], HUE_OPTIONS), BLACK);
});

void test("a missing color is rebuilt from the opposite pole", () => {
  const onNight = mustPass(readableText(null, [NIGHT], HUE_OPTIONS), NIGHT);
  assert.ok(onNight.r > 128);
  const onPaper = mustPass(readableText(null, [PAPER], HUE_OPTIONS), PAPER);
  assert.ok(onPaper.r < 128);
});
