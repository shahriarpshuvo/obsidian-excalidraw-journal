import type { PaperKind } from "../types";

export interface PaperColors {
  page: string;
  line: string;
  margin: string;
}

export const NOTEBOOK_PAPER_COLORS: PaperColors = {
  page: "#f3f1ea",
  line: "#d8dbe0",
  margin: "#e2b4b4",
};

const cellSize = 20;
const ruledTop = 72;
const ruledStep = 28;
const marginX = 64;
const dotDiameter = 2.2;
const dotDash = "0.01 19.99";
const paperKinds: readonly PaperKind[] = ["plain", "ruled", "dotted", "grid"];
const crisp = 'fill="none" stroke-width="1" shape-rendering="crispEdges"';

export function buildPaperSvg(
  kind: PaperKind,
  width: number,
  height: number,
  colors: PaperColors,
): string | null {
  if (!paperKinds.includes(kind) || !isSize(width) || !isSize(height)) {
    return null;
  }
  const opening = `<svg xmlns="http://www.w3.org/2000/svg" width="${num(width)}" height="${num(
    height,
  )}" viewBox="0 0 ${num(width)} ${num(height)}">`;
  const background = `<rect width="${num(width)}" height="${num(height)}" fill="${attr(
    colors.page,
  )}"/>`;
  return `${opening}${background}${pattern(kind, width, height, colors)}${outline(width, height, colors)}</svg>`;
}

function outline(width: number, height: number, colors: PaperColors): string {
  return `<rect x="0.5" y="0.5" width="${num(width - 1)}" height="${num(
    height - 1,
  )}" fill="none" stroke="${attr(colors.line)}" stroke-width="1" shape-rendering="crispEdges"/>`;
}

function pattern(kind: PaperKind, width: number, height: number, colors: PaperColors): string {
  switch (kind) {
    case "ruled":
      return ruled(width, height, colors);
    case "dotted":
      return dotted(width, height, colors);
    case "grid":
      return grid(width, height, colors);
    default:
      return "";
  }
}

function ruled(width: number, height: number, colors: PaperColors): string {
  let rules = "";
  for (let y = ruledTop; y < height; y += ruledStep) {
    rules += `M0 ${num(y + 0.5)}h${num(width)}`;
  }
  const margin = `M${num(marginX + 0.5)} 0v${num(height)}`;
  return strokePath(crisp, colors.line, rules) + strokePath(crisp, colors.margin, margin);
}

function dotted(width: number, height: number, colors: PaperColors): string {
  const columns = lattice(width);
  const first = columns[0];
  const last = columns[columns.length - 1];
  if (first === undefined || last === undefined) {
    return "";
  }
  const reach = num(last - first + cellSize / 2);
  const rows = lattice(height)
    .map((y) => `<path d="M${first} ${y}h${reach}"/>`)
    .join("");
  const dots = `stroke-linecap="round" stroke-dasharray="${dotDash}"`;
  const style = `fill="none" stroke="${attr(colors.line)}" stroke-width="${dotDiameter}" ${dots}`;
  return rows ? `<g ${style}>${rows}</g>` : "";
}

function grid(width: number, height: number, colors: PaperColors): string {
  const xs = lattice(width);
  const ys = lattice(height);
  if (xs.length === 0 || ys.length === 0) {
    return "";
  }
  const columns = xs.map((x) => `M${x + 0.5} 0v${num(height)}`).join("");
  const rows = ys.map((y) => `M0 ${y + 0.5}h${num(width)}`).join("");
  return strokePath(crisp, colors.line, columns + rows);
}

function lattice(size: number): number[] {
  const count = Math.max(0, Math.floor((size - cellSize) / cellSize) + 1);
  const first = Math.floor((size - (count - 1) * cellSize) / 2);
  return Array.from({ length: count }, (_, index) => first + index * cellSize);
}

function strokePath(style: string, color: string, data: string): string {
  return data ? `<path ${style} stroke="${attr(color)}" d="${data}"/>` : "";
}

function isSize(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

function num(value: number): string {
  return String(Math.round(value * 100) / 100);
}

function attr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
}
