import assert from "node:assert/strict";
import { test } from "node:test";
import {
  PAGE_MARK,
  PAGE_PAPER_MARK,
  PAGE_SEQ_MARK,
  PAPER_MARK,
} from "../types";
import type { FrameSpec, Shift } from "../types";
import {
  addPageFrame,
  addPaperElement,
  applyShifts,
  commitWorkbench,
  liveElements,
  removeByIds,
  sendToBack,
  setFrameIds,
  setLocked,
  touchElements,
} from "./io";

interface FakeElement {
  id: string;
  type: string;
  name: string | null;
  x: number;
  y: number;
  width: number;
  height: number;
  locked: boolean;
  isDeleted: boolean;
  frameId: string | null;
  customData: Record<string, unknown>;
}

interface CommitCall {
  reposition: boolean | undefined;
  save: boolean | undefined;
  onTop: boolean | undefined;
}

function makeElement(id: string, patch: Partial<FakeElement> = {}): FakeElement {
  return {
    id,
    type: "rectangle",
    name: null,
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    locked: false,
    isDeleted: false,
    frameId: null,
    customData: {},
    ...patch,
  };
}

function asAutomation(fake: FakeAutomation): ExcalidrawAutomate {
  return fake as unknown as ExcalidrawAutomate;
}

function byId(fake: FakeAutomation): Record<string, FakeElement> {
  return Object.fromEntries(fake.scene.map((element) => [element.id, element]));
}

function positions(fake: FakeAutomation): Record<string, [number, number]> {
  return Object.fromEntries(fake.scene.map((element) => [element.id, [element.x, element.y]]));
}

class FakeAutomation {
  scene: FakeElement[] = [];
  bench = new Map<string, FakeElement>();
  commits: CommitCall[] = [];
  deletions: string[][] = [];
  zMoves: Array<[string, number]> = [];
  images: Array<[number, number, string]> = [];
  dataUrls: string[] = [];
  imageId: string | null = "image-1";
  imageSize = { width: 354, height: 500 };
  commitResult = true;
  commitError: Error | null = null;
  private counter = 0;

  private nextId(prefix: string): string {
    this.counter += 1;
    return `${prefix}-${this.counter}`;
  }

  getViewElements(): readonly FakeElement[] {
    return this.scene;
  }

  clear(): void {
    this.bench.clear();
  }

  copyViewElementsToEAforEditing(elements: readonly FakeElement[]): void {
    for (const element of elements) {
      this.bench.set(element.id, { ...element, customData: { ...element.customData } });
    }
  }

  getElement(id: string): FakeElement | undefined {
    return this.bench.get(id);
  }

  async addElementsToView(reposition?: boolean, save?: boolean, onTop?: boolean): Promise<boolean> {
    this.commits.push({ reposition, save, onTop });
    if (this.commitError) {
      throw this.commitError;
    }
    const known = byId(this);
    for (const element of this.bench.values()) {
      if (known[element.id]) {
        this.scene = this.scene.map((item) => (item.id === element.id ? element : item));
      } else {
        this.scene.push(element);
      }
    }
    return this.commitResult;
  }

  deleteViewElements(elements: readonly FakeElement[]): boolean {
    const ids = elements.map((element) => element.id);
    this.deletions.push(ids);
    this.scene = this.scene.filter((element) => !ids.includes(element.id));
    return true;
  }

  // eslint-disable-next-line max-params
  addFrame(x: number, y: number, width: number, height: number, name?: string): string {
    const id = this.nextId("frame");
    this.bench.set(id, makeElement(id, { type: "frame", name: name ?? null, x, y, width, height }));
    return id;
  }

  async addImage(x: number, y: number, imageFile: string): Promise<string | null> {
    this.images.push([x, y, imageFile]);
    if (this.imageId === null) {
      return null;
    }
    this.bench.set(
      this.imageId,
      makeElement(this.imageId, { type: "image", x, y, ...this.imageSize }),
    );
    return this.imageId;
  }

  async convertStringToDataURL(data: string, type?: string): Promise<string> {
    const url = `data:${type};base64,${btoa(data)}`;
    this.dataUrls.push(url);
    return url;
  }

  addAppendUpdateCustomData(id: string, patch: Record<string, unknown>): void {
    const element = this.bench.get(id);
    if (element) {
      element.customData = { ...element.customData, ...patch };
    }
  }

  moveViewElementToZIndex(id: string, zIndex: number): void {
    this.zMoves.push([id, zIndex]);
  }
}

const spec: FrameSpec = { x: 0, y: 0, width: 1191, height: 1684, name: "Page 1" };
const editCommit: CommitCall = { reposition: false, save: true, onTop: undefined };

void test("liveElements leaves out deleted elements", () => {
  const fake = new FakeAutomation();
  fake.scene = [makeElement("a"), makeElement("gone", { isDeleted: true })];
  const live = liveElements(asAutomation(fake));
  assert.deepEqual(
    live.map((element) => element.id),
    ["a"],
  );
});

void test("applyShifts moves each listed live element by its own offset in one transaction", async () => {
  const fake = new FakeAutomation();
  fake.scene = [
    makeElement("a"),
    makeElement("b", { x: 10, y: 20 }),
    makeElement("gone", { x: 1, y: 1, isDeleted: true }),
    makeElement("stay", { x: 5, y: 5 }),
  ];
  const shifts: Shift[] = [
    { id: "a", dx: 0, dy: 300 },
    { id: "b", dx: 40, dy: -10 },
    { id: "gone", dx: 1, dy: 1 },
    { id: "missing", dx: 5, dy: 5 },
  ];
  assert.equal(await applyShifts(asAutomation(fake), shifts), true);
  assert.deepEqual(positions(fake), { a: [0, 300], b: [50, 10], gone: [1, 1], stay: [5, 5] });
  assert.deepEqual(fake.commits, [editCommit]);
  assert.equal(fake.bench.size, 0);
});

void test("applyShifts makes no transaction for an empty or unmatched request", async () => {
  const fake = new FakeAutomation();
  fake.scene = [makeElement("gone", { isDeleted: true })];
  assert.equal(await applyShifts(asAutomation(fake), []), true);
  assert.equal(await applyShifts(asAutomation(fake), [{ id: "gone", dx: 1, dy: 1 }]), false);
  assert.equal(fake.commits.length, 0);
});

void test("applyShifts empties the workbench when the commit fails and reports the plugin result", async () => {
  const fake = new FakeAutomation();
  const request: Shift[] = [{ id: "a", dx: 1, dy: 1 }];
  fake.scene = [makeElement("a")];
  fake.commitError = new Error("view closed");
  await assert.rejects(applyShifts(asAutomation(fake), request), /view closed/);
  assert.equal(fake.bench.size, 0);
  fake.commitError = null;
  fake.commitResult = false;
  assert.equal(await applyShifts(asAutomation(fake), request), false);
});

void test("removeByIds deletes only the live elements with the listed ids", async () => {
  const fake = new FakeAutomation();
  fake.scene = [
    makeElement("a"),
    makeElement("b"),
    makeElement("c"),
    makeElement("gone", { isDeleted: true }),
  ];
  assert.equal(await removeByIds(asAutomation(fake), ["a", "c", "gone", "missing"]), true);
  assert.deepEqual(
    fake.scene.map((element) => element.id),
    ["b", "gone"],
  );
  assert.equal(
    fake.scene.some((element) => element.id === "gone" && !element.isDeleted),
    false,
  );
  assert.deepEqual(fake.deletions, [["a", "c"]]);
  assert.equal(await removeByIds(asAutomation(fake), ["missing"]), false);
  assert.equal(await removeByIds(asAutomation(fake), []), true);
  assert.equal(fake.deletions.length, 1);
});

void test("setFrameIds assigns and clears frame ids in one transaction", async () => {
  const fake = new FakeAutomation();
  fake.scene = [makeElement("a"), makeElement("b"), makeElement("c")];
  const ok = await setFrameIds(asAutomation(fake), [
    { id: "a", frameId: "page-1" },
    { id: "b", frameId: "page-1" },
    { id: "c", frameId: null },
  ]);
  assert.equal(ok, true);
  assert.deepEqual(
    Object.values(byId(fake)).map((element) => element.frameId),
    ["page-1", "page-1", null],
  );
  assert.deepEqual(fake.commits, [editCommit]);
  assert.equal(fake.bench.size, 0);
});

void test("setLocked locks and unlocks the listed elements in one transaction", async () => {
  const fake = new FakeAutomation();
  fake.scene = [makeElement("a"), makeElement("b"), makeElement("c")];
  assert.equal(await setLocked(asAutomation(fake), ["a", "b"], true), true);
  assert.deepEqual(
    Object.values(byId(fake)).map((element) => element.locked),
    [true, true, false],
  );
  await setLocked(asAutomation(fake), ["a"], false);
  assert.deepEqual(
    Object.values(byId(fake)).map((element) => element.locked),
    [false, true, false],
  );
  assert.deepEqual(fake.commits, [editCommit, editCommit]);
});

void test("touchElements re-commits the live elements without changing them", async () => {
  const fake = new FakeAutomation();
  const a = makeElement("a", { x: 3, y: 4, customData: { keep: 1 } });
  const gone = makeElement("gone", { isDeleted: true });
  fake.scene = [{ ...a, customData: { ...a.customData } }, gone];
  assert.equal(await touchElements(asAutomation(fake), ["a", "gone"]), true);
  assert.deepEqual(fake.scene, [a, gone]);
  assert.deepEqual(fake.commits, [editCommit]);
  assert.equal(fake.bench.size, 0);
});

void test("addPageFrame adds a locked, marked frame in the workbench without committing", () => {
  const fake = new FakeAutomation();
  const id = addPageFrame(asAutomation(fake), spec);
  assert.equal(id, "frame-1");
  assert.deepEqual(fake.bench.get(id), {
    id,
    type: "frame",
    name: "Page 1",
    x: 0,
    y: 0,
    width: 1191,
    height: 1684,
    locked: true,
    isDeleted: false,
    frameId: null,
    customData: { [PAGE_MARK]: true },
  });
  assert.equal(fake.commits.length, 0);
});

void test("addPageFrame records the paper and creation order when given an origin", () => {
  const fake = new FakeAutomation();
  const id = addPageFrame(asAutomation(fake), spec, { paper: "dotted", seq: 4 });
  assert.deepEqual(fake.bench.get(id)?.customData, {
    [PAGE_MARK]: true,
    [PAGE_SEQ_MARK]: 4,
    [PAGE_PAPER_MARK]: "dotted",
  });
});

void test("addPaperElement adds a locked, marked paper image that fills its page frame", async () => {
  const fake = new FakeAutomation();
  const page: FrameSpec = { ...spec, x: 1231, name: "Page 2" };
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"></svg>';
  const url = `data:image/svg+xml;base64,${btoa(svg)}`;
  const id = await addPaperElement(asAutomation(fake), "page-2", page, svg);
  assert.ok(id !== null);
  assert.equal(id, "image-1");
  assert.deepEqual(fake.dataUrls, [url]);
  assert.deepEqual(fake.images, [[page.x, page.y, url]]);
  assert.deepEqual(fake.bench.get(id), {
    id,
    type: "image",
    name: null,
    x: 1231,
    y: 0,
    width: 1191,
    height: 1684,
    locked: true,
    isDeleted: false,
    frameId: "page-2",
    customData: { [PAPER_MARK]: true },
  });
  assert.equal(fake.commits.length, 0);
});

void test("addPaperElement returns null when no image was added", async () => {
  const fake = new FakeAutomation();
  fake.imageId = null;
  const id = await addPaperElement(asAutomation(fake), "page-1", spec, "<svg></svg>");
  assert.equal(id, null);
  assert.equal(fake.bench.size, 0);
});

void test("commitWorkbench commits with saving and the given stacking, then clears the workbench", async () => {
  const fake = new FakeAutomation();
  addPageFrame(asAutomation(fake), spec);
  assert.equal(await commitWorkbench(asAutomation(fake), false), true);
  assert.deepEqual(fake.commits, [{ reposition: false, save: true, onTop: false }]);
  assert.equal(fake.bench.size, 0);
  assert.equal(fake.scene.length, 1);
  addPageFrame(asAutomation(fake), spec);
  fake.commitResult = false;
  assert.equal(await commitWorkbench(asAutomation(fake), true), false);
  assert.equal(fake.bench.size, 0);
});

void test("commitWorkbench clears the workbench when the commit fails", async () => {
  const fake = new FakeAutomation();
  fake.commitError = new Error("view closed");
  addPageFrame(asAutomation(fake), spec);
  await assert.rejects(commitWorkbench(asAutomation(fake), true), /view closed/);
  assert.equal(fake.bench.size, 0);
});

void test("sendToBack moves the element to the back of the scene", () => {
  const fake = new FakeAutomation();
  sendToBack(asAutomation(fake), "paper-1");
  assert.deepEqual(fake.zMoves, [["paper-1", -1]]);
});
