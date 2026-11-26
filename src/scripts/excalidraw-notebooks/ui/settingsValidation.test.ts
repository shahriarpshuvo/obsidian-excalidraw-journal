import assert from "node:assert/strict";
import test from "node:test";
import {
  PAGE_GAP_RANGE,
  PAGE_SIZE_RANGE,
  parseNumber,
  parseSettings,
  settingsValues,
  validateFolder,
  validateRange,
  validateSettings,
} from "./settingsValidation";
import type { SettingsFormValues } from "./settingsValidation";

const EMPTY_SEGMENT = ["Notes/", "/Sub"].join("");

const valid: SettingsFormValues = {
  folder: "Excalidraw/Notebooks",
  pageWidth: "794",
  pageHeight: "1123",
  gap: "40",
  paper: "ruled",
  viewMode: "paged",
  showThumbnails: false,
};

const values = (patch: Partial<SettingsFormValues>): SettingsFormValues => ({
  ...valid,
  ...patch,
});

void test("a valid form has no errors", () => {
  assert.deepEqual(validateSettings(valid), {});
});

void test("the folder is required, vault relative and uses vault safe names", () => {
  assert.equal(validateFolder(" Notes/Drawings "), null);
  assert.equal(validateFolder("   "), "Enter a folder.");
  assert.equal(validateFolder("/Notes"), "Use a folder inside the vault, without a leading slash.");
  assert.ok(validateFolder('My"Notes'));
  assert.ok(validateFolder("a:b"));
  assert.ok(validateFolder("a|b"));
  assert.ok(validateFolder("a\nb"));
  assert.ok(validateFolder(EMPTY_SEGMENT));
  assert.ok(validateFolder("Notes/"));
});

void test("the folder rules are reported under the folder key", () => {
  assert.deepEqual(validateSettings(values({ folder: "" })), { folder: "Enter a folder." });
  assert.deepEqual(validateSettings(values({ folder: "/Notes" })), {
    folder: "Use a folder inside the vault, without a leading slash.",
  });
});

void test("page sizes accept whole numbers inside the model range only", () => {
  assert.deepEqual(PAGE_SIZE_RANGE, { min: 200, max: 10000 });
  assert.equal(validateRange("200", PAGE_SIZE_RANGE), null);
  assert.equal(validateRange("10000", PAGE_SIZE_RANGE), null);
  assert.equal(validateRange("", PAGE_SIZE_RANGE), "Enter a number.");
  assert.equal(validateRange("199", PAGE_SIZE_RANGE), "Use a number between 200 and 10000.");
  assert.equal(validateRange("10001", PAGE_SIZE_RANGE), "Use a number between 200 and 10000.");
  assert.equal(validateRange("794.5", PAGE_SIZE_RANGE), "Use a whole number.");
});

void test("the gap accepts zero and rejects values outside its range", () => {
  assert.deepEqual(PAGE_GAP_RANGE, { min: 0, max: 400 });
  assert.equal(validateRange("0", PAGE_GAP_RANGE), null);
  assert.equal(validateRange("400", PAGE_GAP_RANGE), null);
  assert.equal(validateRange("-1", PAGE_GAP_RANGE), "Use a number between 0 and 400.");
  assert.equal(validateRange("401", PAGE_GAP_RANGE), "Use a number between 0 and 400.");
});

void test("every invalid field is reported under its own key", () => {
  assert.deepEqual(validateSettings(values({ pageWidth: "", pageHeight: "10", gap: "2.5" })), {
    pageWidth: "Enter a number.",
    pageHeight: "Use a number between 200 and 10000.",
    gap: "Use a whole number.",
  });
});

void test("reading returns numbers and the selected enum values", () => {
  const settings = parseSettings(
    values({ showThumbnails: true, viewMode: "scroll", paper: "grid" }),
  );
  assert.deepEqual(settings, {
    folder: "Excalidraw/Notebooks",
    pageWidth: 794,
    pageHeight: 1123,
    gap: 40,
    paper: "grid",
    viewMode: "scroll",
    showThumbnails: true,
  });
  assert.equal(Number.isNaN(parseNumber("")), true);
  assert.equal(Number.isNaN(parseNumber("abc")), true);
  assert.equal(parseNumber(" 42 "), 42);
});

void test("settings turn into form values and back", () => {
  const settings = parseSettings(valid);
  assert.deepEqual(settingsValues(settings), valid);
  assert.equal(settingsValues({ ...settings, pageWidth: Number.NaN }).pageWidth, "");
  assert.equal(settingsValues({ ...settings, showThumbnails: false }).showThumbnails, false);
});
