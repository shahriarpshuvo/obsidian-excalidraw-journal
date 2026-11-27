import assert from "node:assert/strict";
import { test } from "node:test";
import type { PaperKind } from "../types";
import { buildPaperSvg, type PaperColors } from "./paper";

const light: PaperColors = { page: "#fffdf7", line: "#b8c4d8", margin: "#e3a5a5" };
const dark: PaperColors = { page: "#202226", line: "#3b4252", margin: "#7c5a66" };
const patternKinds: readonly PaperKind[] = ["ruled", "dotted", "grid"];
const crispStart = '<path fill="none" stroke-width="1" shape-rendering="crispEdges"';

function dataOf(svg: string): string[] {
  return [...svg.matchAll(/ d="([^"]*)"/g)].map((match) => match[1] ?? "");
}

function matches(text: string, pattern: RegExp): number[] {
  return [...text.matchAll(pattern)].map((match) => Number(match[1]));
}

function dotRows(svg: string): Array<[number, number, number]> {
  return [...svg.matchAll(/<path d="M(\d+) (\d+)h(\d+)"\/>/g)].map((match) => [
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
  ]);
}

function barePaths(svg: string): number {
  return [...svg.matchAll(/<path (?![^>]*fill="none")[^>]*>/g)].length;
}

function assertBalanced(svg: string): void {
  const open: string[] = [];
  for (const [, slash = "", name = "", , close = ""] of svg.matchAll(
    /<(\/?)([a-z]+)([^>]*?)(\/?)>/g,
  )) {
    if (close) {
      continue;
    }
    if (slash) {
      assert.equal(open.pop(), name);
    } else {
      open.push(name);
    }
  }
  assert.deepEqual(open, []);
}

void test("plain paper is a page with only its outline", () => {
  const plain = buildPaperSvg("plain", 300, 400, light) ?? "";
  assert.equal(
    plain,
    '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400" viewBox="0 0 300 400">' +
      '<rect width="300" height="400" fill="#fffdf7"/>' +
      '<rect x="0.5" y="0.5" width="299" height="399" fill="none" stroke="#b8c4d8" stroke-width="1" shape-rendering="crispEdges"/></svg>',
  );
});

void test("every paper carries an outline as strong as its lines", () => {
  for (const kind of ["plain", "ruled", "dotted", "grid"] as const) {
    for (const colors of [light, dark]) {
      const svg = buildPaperSvg(kind, 794, 1123, colors) ?? "";
      const outline = `<rect x="0.5" y="0.5" width="793" height="1122" fill="none" stroke="${colors.line}" stroke-width="1" shape-rendering="crispEdges"/>`;
      assert.equal(svg.endsWith(`${outline}</svg>`), true);
    }
  }
  const ruled = buildPaperSvg("ruled", 794, 1123, light) ?? "";
  assert.equal(ruled.includes(`stroke="${light.line}"`), true);
});

void test("an unknown kind and unusable sizes give no paper", () => {
  assert.equal(buildPaperSvg("graph" as PaperKind, 794, 1123, light), null);
  const sizes = [
    [0, 1123],
    [794, 0],
    [-10, 500],
    [Number.NaN, 500],
    [794, Number.POSITIVE_INFINITY],
  ] as const;
  for (const [width, height] of sizes) {
    assert.equal(buildPaperSvg("ruled", width, height, light), null);
    assert.equal(buildPaperSvg("dotted", width, height, dark), null);
    assert.equal(buildPaperSvg("grid", width, height, dark), null);
    assert.equal(buildPaperSvg("plain", width, height, light), null);
  }
});

void test("the SVG carries its size and viewBox and paints the page color", () => {
  const svg = buildPaperSvg("ruled", 794, 1123, light) ?? "";
  assert.match(
    svg,
    /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="794" height="1123" viewBox="0 0 794 1123">/,
  );
  assert.match(svg, /<rect width="794" height="1123" fill="#fffdf7"\/>/);
  assert.ok(svg.endsWith("</svg>"));
  assert.match(
    buildPaperSvg("grid", 612.36, 792.5, dark) ?? "",
    /^<svg [^>]*width="612.36" height="792.5" viewBox="0 0 612.36 792.5">/,
  );
});

void test("ruled paper draws 28px rules from y 72 on half pixels", () => {
  const svg = buildPaperSvg("ruled", 794, 1123, light) ?? "";
  const [rules, margin, ...rest] = dataOf(svg);
  const ys = matches(rules ?? "", /M0 ([\d.]+)h794/g);
  assert.deepEqual([ys.length, ys[0], ys.at(-1)], [38, 72.5, 1108.5]);
  assert.ok(ys.every((y, index) => y === 72.5 + index * 28));
  assert.equal(margin, "M64.5 0v1123");
  assert.ok(svg.includes(`${crispStart} stroke="#b8c4d8" d="M0 72.5h794M0 100.5h794`));
  assert.deepEqual(rest, []);
});

void test("ruled paper draws one margin line at x 64 in the margin color", () => {
  const svg = buildPaperSvg("ruled", 794, 1123, light) ?? "";
  assert.ok(svg.includes(`${crispStart} stroke="#e3a5a5" d="M64.5 0v1123"/>`));
  assert.equal((svg.match(/#e3a5a5/g) ?? []).length, 1);
  assert.equal((svg.match(/#b8c4d8/g) ?? []).length, 2);
});

void test("ruled paper follows the page size and stops above a short page", () => {
  const [rules, margin, ...rest] = dataOf(buildPaperSvg("ruled", 400, 300, light) ?? "");
  const ys = matches(rules ?? "", /M0 ([\d.]+)h400/g);
  assert.deepEqual([ys.length, ys[0], ys.at(-1)], [9, 72.5, 296.5]);
  assert.equal(margin, "M64.5 0v300");
  assert.deepEqual(rest, []);
  assert.deepEqual(dataOf(buildPaperSvg("ruled", 100, 72, light) ?? ""), ["M64.5 0v72"]);
  assert.deepEqual(dataOf(buildPaperSvg("ruled", 100, 73, light) ?? ""), [
    "M0 72.5h100",
    "M64.5 0v73",
  ]);
});

void test("dotted paper puts a round dot on every point of a 20px lattice", () => {
  const svg = buildPaperSvg("dotted", 794, 1123, light) ?? "";
  const rows = dotRows(svg);
  assert.deepEqual([rows.length, rows[0], rows.at(-1)], [56, [17, 11, 770], [17, 1111, 770]]);
  assert.ok(rows.every(([, y]) => Number.isInteger((y - 11) / 20)));
  assert.ok(
    svg.includes('<g fill="none" stroke="#b8c4d8" stroke-width="2.2" stroke-linecap="round"'),
  );
  assert.ok(svg.includes('stroke-dasharray="0.01 19.99">'));
  assert.equal(rows.length * (Math.floor(770 / 20) + 1), 2184);
  assert.deepEqual(dataOf(svg).length, rows.length);
});

void test("grid paper draws 20px lines centered inside the page edges", () => {
  const svg = buildPaperSvg("grid", 794, 1123, dark) ?? "";
  const [lines, ...rest] = dataOf(svg);
  const xs = matches(lines ?? "", /M([\d.]+) 0v1123/g);
  const ys = matches(lines ?? "", /M0 ([\d.]+)h794/g);
  assert.deepEqual([xs.length, xs[0], xs.at(-1)], [39, 17.5, 777.5]);
  assert.deepEqual([ys.length, ys[0], ys.at(-1)], [56, 11.5, 1111.5]);
  assert.ok(xs.every((x, index) => x === 17.5 + index * 20));
  assert.ok(ys.every((y, index) => y === 11.5 + index * 20));
  assert.ok(svg.includes(`${crispStart} stroke="#3b4252" d="M17.5 0v1123`));
  assert.equal((svg.match(/#3b4252/g) ?? []).length, 2);
  assert.deepEqual(rest, []);
});

void test("lattices stay on a 20px grid for other page sizes", () => {
  const [lines] = dataOf(buildPaperSvg("grid", 300, 250, light) ?? "");
  const xs = matches(lines ?? "", /M([\d.]+) 0v250/g);
  const ys = matches(lines ?? "", /M0 ([\d.]+)h300/g);
  assert.deepEqual([xs.length, xs[0], xs.at(-1)], [15, 10.5, 290.5]);
  assert.deepEqual([ys.length, ys[0], ys.at(-1)], [12, 15.5, 235.5]);
  const dots = dotRows(buildPaperSvg("dotted", 300, 250, light) ?? "");
  assert.deepEqual([dots.length, dots[0], dots.at(-1)], [12, [10, 15, 290], [10, 235, 290]]);
});

void test("pages too small for a cell keep only the background and the outline", () => {
  const background = /^<svg [^>]*><rect [^>]*\/><rect [^>]*\/><\/svg>$/;
  assert.match(buildPaperSvg("dotted", 19, 400, light) ?? "", background);
  assert.match(buildPaperSvg("grid", 19, 400, light) ?? "", background);
  assert.match(buildPaperSvg("grid", 400, 19, light) ?? "", background);
});

void test("no SVG uses an id and every stroke stays unfilled", () => {
  for (const kind of patternKinds) {
    for (const colors of [light, dark]) {
      const svg = buildPaperSvg(kind, 794, 1123, colors) ?? "";
      assert.equal(svg.includes("id="), false);
      assert.equal(barePaths(svg), kind === "dotted" ? dotRows(svg).length : 0);
      assertBalanced(svg);
    }
  }
  assert.match(buildPaperSvg("dotted", 794, 1123, light) ?? "", /<g fill="none" stroke="/);
});

void test("the same input always gives the same SVG and colors are escaped", () => {
  for (const kind of patternKinds) {
    assert.equal(
      buildPaperSvg(kind, 794, 1123, light),
      buildPaperSvg(kind, 794, 1123, { ...light }),
    );
  }
  const svg =
    buildPaperSvg("ruled", 100, 200, {
      page: 'a"b<c&d',
      line: "1<2",
      margin: "x&y",
    }) ?? "";
  assert.ok(svg.includes('fill="a&quot;b&lt;c&amp;d"'));
  assert.ok(svg.includes('stroke="1&lt;2"'));
  assert.ok(svg.includes('stroke="x&amp;y"'));
});
