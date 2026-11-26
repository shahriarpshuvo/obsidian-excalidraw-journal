import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { NOTEBOOK_UI_STYLES } from "./styles";

const OBSIDIAN_CLASSES = new Set(["setting-item", "setting-item-info", "text-input", "dropdown"]);

const SET_FROM_SCRIPT = new Set([
  "--exn-digits",
  "--exn-thumb-aspect",
  "--exn-bar-bottom",
  "--exn-thumbs-top",
]);

const SLASHES = [47, 47].map((code) => String.fromCharCode(code)).join("");
const BLOCK_COMMENT = new RegExp(String.raw`${SLASHES}\*`);
const LINE_COMMENT = new RegExp(String.raw`(^|[^:\\])${SLASHES}`);

const OBSIDIAN_VARIABLES = new Set(
  [
    "background-modifier-border",
    "background-modifier-border-focus",
    "background-modifier-hover",
    "background-primary",
    "background-secondary",
    "border-width",
    "divider-color",
    "divider-width",
    "font-interface-theme",
    "font-semibold",
    "font-text",
    "font-ui-medium",
    "font-ui-small",
    "font-ui-smaller",
    "anim-duration-fast",
    "anim-duration-moderate",
    "anim-duration-slow",
    "anim-motion-smooth",
    "icon-color",
    "icon-color-active",
    "icon-color-hover",
    "icon-muted",
    "icon-size",
    "icon-stroke",
    "input-height",
    "interactive-accent",
    "interactive-accent-hover",
    "interactive-hover",
    "interactive-normal",
    "layer-sidedock",
    "line-height-normal",
    "line-height-tight",
    "radius-m",
    "radius-s",
    "cursor",
    "shadow-s",
    "size-2-1",
    "size-2-2",
    "size-4-1",
    "size-4-10",
    "size-4-12",
    "size-4-2",
    "size-4-3",
    "size-4-4",
    "size-4-8",
    "text-error",
    "text-faint",
    "text-muted",
    "text-normal",
    "text-on-accent",
    "toggle-border-width",
    "toggle-thumb-height",
    "toggle-width",
  ].map((name) => `--${name}`),
);

const collect = (pattern: RegExp): string[] => NOTEBOOK_UI_STYLES.match(pattern) ?? [];

const declarations = NOTEBOOK_UI_STYLES.replaceAll(/@(?:media|container)[^{]*\{/g, "");

const uiFolder = dirname(fileURLToPath(import.meta.url));
const sourceFiles = readdirSync(uiFolder)
  .filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts"))
  .map((name) => join(uiFolder, name));

const quoted = /"[^"\n]*"|'[^'\n]*'/g;

const DASH = new RegExp("[\\u2013\\u2014\\u00b7]");

const pixelsOf = (css: string): string[] => css.match(/\b(?!0px\b)\d*\.?\d+px\b/g) ?? [];

void test("the stylesheet has no hex colors, pixel literals or comments", () => {
  assert.equal(collect(/#[0-9a-f]{3,8}\b/i).length, 0);
  assert.equal(collect(/@container[^{]*479px[^{]*\{/g).length, 2);
  assert.deepEqual(pixelsOf(NOTEBOOK_UI_STYLES), ["479px", "479px"]);
  assert.deepEqual(pixelsOf(declarations), []);
  assert.equal(BLOCK_COMMENT.test(NOTEBOOK_UI_STYLES), false);
  assert.equal(NOTEBOOK_UI_STYLES.includes(SLASHES), false);
});

void test("every class in the stylesheet is prefixed or belongs to Obsidian", () => {
  const classes = new Set(collect(/\.([a-zA-Z_][\w-]*)/g).map((name) => name.slice(1)));
  const offending = [...classes].filter(
    (name) => !name.startsWith("exn-") && !OBSIDIAN_CLASSES.has(name),
  );
  assert.deepEqual(offending, []);
});

void test("every custom property comes from Obsidian or is defined by the stylesheet", () => {
  const used = new Set(collect(/var\((--[\w-]+)/g).map((name) => name.slice(4)));
  const defined = new Set(collect(/--exn-[\w-]+\s*:/g).map((name) => name.replace(/\s*:$/, "")));
  const offending = [...used].filter((name) => {
    if (!name.startsWith("--exn-")) {
      return !OBSIDIAN_VARIABLES.has(name);
    }
    return !defined.has(name) && !SET_FROM_SCRIPT.has(name);
  });
  assert.deepEqual(offending, []);
});

void test("the stylesheet respects reduced motion and shows focus rings", () => {
  assert.match(NOTEBOOK_UI_STYLES, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(NOTEBOOK_UI_STYLES, /@container exn-root \(max-width: 479px\)/);
  assert.match(NOTEBOOK_UI_STYLES, /@container exn-settings \(max-width: 479px\)/);
  assert.equal(collect(/:focus-visible/g).length >= 2, true);
});

void test("no ui source file has comments, dashes or middle dots", () => {
  const offenders: string[] = [];
  for (const file of sourceFiles) {
    const text = readFileSync(file, "utf8");
    if (DASH.test(text)) {
      offenders.push(`${file}: dash or middle dot`);
    }
    const code = text.replace(quoted, '""');
    if (BLOCK_COMMENT.test(code) || LINE_COMMENT.test(code)) {
      offenders.push(`${file}: comment`);
    }
  }
  assert.deepEqual(offenders, []);
});
