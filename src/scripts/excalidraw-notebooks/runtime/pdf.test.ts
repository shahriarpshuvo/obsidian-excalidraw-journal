import assert from "node:assert/strict";
import { test } from "node:test";
import type { TFile } from "obsidian";
import type { FrameSpec } from "../types";
import { addPdfPageElement, fitInside, readPdfPages } from "./pdf";
import type { PdfPageInfo, Rect } from "./pdf";

interface FakePage {
  width: number;
  height: number;
  rotation: number;
}

type PdfDocument = Awaited<ReturnType<NonNullable<Window["pdfjsLib"]>["getDocument"]>["promise"]>;

interface PdfReader {
  lib: NonNullable<Window["pdfjsLib"]>;
  calls: Uint8Array[];
  destroyed: number;
}

interface FakePdfElement {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  frameId: string | null;
  customData: Record<string, unknown>;
}

const area: Rect = { x: 1000, y: 2000, width: 1000, height: 1400 };

interface ReaderBehavior {
  pages: FakePage[];
  failOnPage?: number;
  failDestroy?: boolean;
  noDestroy?: boolean;
}

function makeDocument(behavior: ReaderBehavior, reader: PdfReader): PdfDocument {
  const failOnPage = behavior.failOnPage ?? 0;
  const pages = behavior.pages;
  const document: PdfDocument = {
    numPages: pages.length,
    async getPage(n: number) {
      if (n === failOnPage) {
        throw new Error(`page ${n} failed`);
      }
      const page = pages[n - 1] ?? { width: 0, height: 0, rotation: 0 };
      return {
        getViewport: ({ scale }: { scale: number }) => ({
          width: page.width * scale,
          height: page.height * scale,
          rotation: page.rotation,
        }),
      };
    },
  };
  if (behavior.noDestroy) {
    return document;
  }
  return {
    ...document,
    async destroy(): Promise<void> {
      reader.destroyed += 1;
      if (behavior.failDestroy) {
        throw new Error("worker was destroyed");
      }
    },
  };
}

function pdfReader(behavior: ReaderBehavior): PdfReader {
  const reader: PdfReader = {
    calls: [],
    destroyed: 0,
    lib: {
      getDocument: (args) => {
        reader.calls.push(args.data);
        return { promise: Promise.resolve(makeDocument(behavior, reader)) };
      },
    },
  };
  return reader;
}

function fakeApp(buffer: ArrayBuffer): {
  app: { vault: { readBinary(file: TFile): Promise<ArrayBuffer> } };
  reads: TFile[];
} {
  const reads: TFile[] = [];
  return {
    reads,
    app: {
      vault: {
        readBinary: (file: TFile): Promise<ArrayBuffer> => {
          reads.push(file);
          return Promise.resolve(buffer);
        },
      },
    },
  };
}

class FakePdfAutomation {
  bench = new Map<string, FakePdfElement>();
  images: Array<[number, number, string]> = [];
  size = { width: 354, height: 500 };
  imageId: string | null = "pdf-page-1";
  commits = 0;

  async addImage(x: number, y: number, imageFile: string): Promise<string | null> {
    this.images.push([x, y, imageFile]);
    if (this.imageId === null) {
      return null;
    }
    this.bench.set(this.imageId, {
      id: this.imageId,
      x,
      y,
      width: this.size.width,
      height: this.size.height,
      frameId: null,
      customData: { pdfPageViewProps: { top: 0 } },
    });
    return this.imageId;
  }

  getElement(id: string): FakePdfElement | undefined {
    return this.bench.get(id);
  }

  addAppendUpdateCustomData(id: string, patch: Record<string, unknown>): void {
    const element = this.bench.get(id);
    if (element) {
      element.customData = { ...element.customData, ...patch };
    }
  }

  async addElementsToView(): Promise<boolean> {
    this.commits += 1;
    return true;
  }
}

function near(actual: number, expected: number): void {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not close to ${expected}`);
}

void test("fitInside is limited by width for a portrait box and keeps its ratio", () => {
  const height = (952 * 707) / 500;
  assert.deepEqual(fitInside(area, { width: 500, height: 707 }, 24), {
    x: 1024,
    y: 2000 + (1400 - height) / 2,
    width: 952,
    height,
  });
});

void test("fitInside is limited by height for a tall box", () => {
  assert.deepEqual(fitInside(area, { width: 500, height: 1000 }, 24), {
    x: 1162,
    y: 2024,
    width: 676,
    height: 1352,
  });
});

void test("fitInside centers the result when the area has a different shape", () => {
  const wide: Rect = { x: 0, y: 0, width: 2000, height: 1000 };
  const rect = fitInside(wide, { width: 1, height: 1 }, 40);
  assert.deepEqual(rect, { x: 540, y: 40, width: 920, height: 920 });
  assert.equal(rect.x, (wide.width - rect.width) / 2);
  assert.equal(rect.y, (wide.height - rect.height) / 2);
});

void test("fitInside with no margin returns the area for a box of the same shape", () => {
  const page: Rect = { x: 0, y: 0, width: 1191, height: 1684 };
  assert.deepEqual(fitInside(page, { width: 1191, height: 1684 }, 0), page);
});

void test("fitInside collapses to the center when the margin leaves no room", () => {
  assert.deepEqual(fitInside(area, { width: 500, height: 500 }, 500), {
    x: 1500,
    y: 2700,
    width: 0,
    height: 0,
  });
});

void test("fitInside falls back to the shrunk area when the box has no usable size", () => {
  const boxes = [
    { width: 0, height: 500 },
    { width: 500, height: 0 },
    { width: 0, height: 0 },
    { width: Number.NaN, height: 500 },
    { width: -3, height: 500 },
  ];
  for (const box of boxes) {
    assert.deepEqual(fitInside(area, box, 24), { x: 1024, y: 2024, width: 952, height: 1352 });
  }
});

void test("fitInside always stays inside the shrunk area and keeps the box ratio", () => {
  for (const width of [1, 300, 800, 5000]) {
    for (const height of [1, 300, 800, 5000]) {
      for (const margin of [0, 24, 100]) {
        const rect = fitInside(area, { width, height }, margin);
        assert.ok(rect.width <= area.width - 2 * margin + 1e-9);
        assert.ok(rect.height <= area.height - 2 * margin + 1e-9);
        assert.ok(rect.x >= area.x + margin - 1e-9);
        assert.ok(rect.y >= area.y + margin - 1e-9);
        near(rect.width / rect.height, width / height);
      }
    }
  }
});

void test("readPdfPages lists every page with its displayed size and releases the document", async () => {
  const reader = pdfReader({
    pages: [
      { width: 612, height: 792, rotation: 0 },
      { width: 842, height: 595, rotation: 90 },
    ],
  });
  const host = fakeApp(new Uint8Array([37, 80, 68, 70]).buffer);
  const file = { path: "Notes/Chapter 1.pdf" } as TFile;
  const pages = await readPdfPages(file, { app: host.app, window: { pdfjsLib: reader.lib } });
  assert.deepEqual(host.reads, [file]);
  assert.equal(reader.calls.length, 1);
  assert.deepEqual(Array.from(reader.calls[0] ?? []), [37, 80, 68, 70]);
  assert.deepEqual(pages, [
    { number: 1, width: 612, height: 792, rotation: 0 },
    { number: 2, width: 842, height: 595, rotation: 90 },
  ]);
  assert.equal(reader.destroyed, 1);
});

void test("readPdfPages releases the document when a page cannot be read", async () => {
  const reader = pdfReader({ pages: [{ width: 612, height: 792, rotation: 0 }], failOnPage: 1 });
  const host = fakeApp(new ArrayBuffer(0));
  const request = readPdfPages({ path: "Broken.pdf" } as TFile, {
    app: host.app,
    window: { pdfjsLib: reader.lib },
  });
  await assert.rejects(request, /page 1 failed/);
  assert.equal(reader.destroyed, 1);
});

void test("readPdfPages still returns the pages when releasing the document fails", async () => {
  const reader = pdfReader({
    pages: [{ width: 612, height: 792, rotation: 0 }],
    failDestroy: true,
  });
  const host = fakeApp(new ArrayBuffer(0));
  const pages = await readPdfPages({ path: "Fine.pdf" } as TFile, {
    app: host.app,
    window: { pdfjsLib: reader.lib },
  });
  assert.deepEqual(pages, [{ number: 1, width: 612, height: 792, rotation: 0 }]);
  assert.equal(reader.destroyed, 1);
});

void test("readPdfPages works with a document that cannot be released", async () => {
  const reader = pdfReader({
    pages: [{ width: 595, height: 842, rotation: 270 }],
    noDestroy: true,
  });
  const host = fakeApp(new ArrayBuffer(0));
  const pages = await readPdfPages({ path: "Legacy.pdf" } as TFile, {
    app: host.app,
    window: { pdfjsLib: reader.lib },
  });
  assert.deepEqual(pages, [{ number: 1, width: 595, height: 842, rotation: 270 }]);
  assert.equal(reader.destroyed, 0);
});

void test("readPdfPages fails before reading the file when the PDF reader is missing", async () => {
  const host = fakeApp(new ArrayBuffer(0));
  const request = readPdfPages({ path: "Notes.pdf" } as TFile, { app: host.app, window: {} });
  await assert.rejects(request, /PDF reader/);
  assert.equal(host.reads.length, 0);
});

void test("addPdfPageElement fits the rendered page into its page frame and marks the page number", async () => {
  const fake = new FakePdfAutomation();
  const spec: FrameSpec = { x: 1000, y: 2000, width: 1191, height: 1684, name: "Page 2" };
  const pdfFile = { path: "Notes/Chapter 1.pdf" } as TFile;
  const page: PdfPageInfo = { number: 2, width: 842, height: 595, rotation: 0 };
  const id = await addPdfPageElement(
    fake as unknown as ExcalidrawAutomate,
    "page-2",
    pdfFile,
    page,
    spec,
  );
  assert.equal(id, "pdf-page-1");
  assert.deepEqual(fake.images, [[1000, 2000, "Notes/Chapter 1.pdf#page=2"]]);
  const element = fake.bench.get("pdf-page-1");
  assert.ok(element);
  const height = (1143 * 500) / 354;
  assert.equal(element.frameId, "page-2");
  assert.equal(element.x, 1024);
  assert.equal(element.width, 1143);
  near(element.height, height);
  near(element.y, 2000 + (1684 - height) / 2);
  assert.deepEqual(element.customData, { pdfPageViewProps: { top: 0 }, pdfPage: 2 });
  assert.equal(fake.commits, 0);
});

void test("addPdfPageElement centers a tall page between the side margins", async () => {
  const fake = new FakePdfAutomation();
  fake.size = { width: 300, height: 800 };
  const spec: FrameSpec = { x: 1000, y: 2000, width: 1191, height: 1684, name: "Page 3" };
  const id = await addPdfPageElement(
    fake as unknown as ExcalidrawAutomate,
    "page-3",
    { path: "Tall.pdf" } as TFile,
    { number: 1, width: 300, height: 800, rotation: 0 },
    spec,
  );
  const element = fake.bench.get(id ?? "");
  assert.ok(element);
  assert.equal(element.height, 1636);
  near(element.width, (1636 * 300) / 800);
  near(element.x, 1000 + (1191 - element.width) / 2);
  assert.equal(element.y, 2024);
});

void test("addPdfPageElement returns null when no image was added", async () => {
  const fake = new FakePdfAutomation();
  fake.imageId = null;
  const spec: FrameSpec = { x: 0, y: 0, width: 1191, height: 1684, name: "Page 1" };
  const id = await addPdfPageElement(
    fake as unknown as ExcalidrawAutomate,
    "page-1",
    { path: "Empty.pdf" } as TFile,
    { number: 1, width: 612, height: 792, rotation: 0 },
    spec,
  );
  assert.equal(id, null);
  assert.equal(fake.bench.size, 0);
});
