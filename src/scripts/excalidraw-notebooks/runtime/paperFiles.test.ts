import assert from "node:assert/strict";
import test from "node:test";
import { ensurePaperFile, paperFilePath, PAPER_FOLDER_NAME } from "./paperFiles";

class FakeVault {
  files = new Set<string>();
  folders = new Set<string>();
  created: string[] = [];

  content = new Map<string, string>();
  modified: string[] = [];

  getAbstractFileByPath(path: string): { path: string } | null {
    return this.files.has(path) || this.folders.has(path) ? { path } : null;
  }

  async cachedRead(file: { path: string }): Promise<string> {
    return this.content.get(file.path) ?? "";
  }

  async modify(file: { path: string }, data: string): Promise<unknown> {
    this.modified.push(file.path);
    this.content.set(file.path, data);
    return file;
  }

  async createFolder(path: string): Promise<unknown> {
    if (this.folders.has(path)) {
      throw new Error("Folder already exists.");
    }
    this.folders.add(path);
    return { path };
  }

  async create(path: string, data: string): Promise<unknown> {
    this.files.add(path);
    this.content.set(path, data);
    this.created.push(path);
    return { path };
  }
}

void test("paper files are named after the kind and the page size", () => {
  assert.equal(
    paperFilePath("Excalidraw", "dotted", { width: 794, height: 1123 }),
    "Excalidraw/Notebook paper/dotted-794x1123.svg",
  );
  assert.equal(
    paperFilePath("", "ruled", { width: 612.5, height: 792 }),
    "Notebook paper/ruled-612.5x792.svg",
  );
  assert.equal(
    paperFilePath(" /Notes/ ", "grid", { width: 200, height: 200 }),
    "Notes/Notebook paper/grid-200x200.svg",
  );
  assert.equal(PAPER_FOLDER_NAME, "Notebook paper");
});

void test("a missing paper file is created together with its folders, once", async () => {
  const vault = new FakeVault();
  const path = "Drawings/Notebook paper/dotted-794x1123.svg";
  assert.equal(await ensurePaperFile(vault, path, "<svg />"), path);
  assert.deepEqual(vault.created, [path]);
  assert.deepEqual([...vault.folders], ["Drawings", "Drawings/Notebook paper"]);
  assert.equal(await ensurePaperFile(vault, path, "<svg />"), path);
  assert.deepEqual(vault.created, [path]);
});

void test("an existing paper file with the same content is left alone", async () => {
  const vault = new FakeVault();
  vault.files.add("Notebook paper/plain-100x100.svg");
  vault.content.set("Notebook paper/plain-100x100.svg", "<svg />");
  assert.equal(
    await ensurePaperFile(vault, "Notebook paper/plain-100x100.svg", "<svg />"),
    "Notebook paper/plain-100x100.svg",
  );
  assert.deepEqual(vault.created, []);
  assert.deepEqual([...vault.folders], []);
});

void test("a paper file with an outdated design is rewritten in place", async () => {
  const vault = new FakeVault();
  vault.files.add("Notebook paper/dotted-794x1123.svg");
  vault.content.set("Notebook paper/dotted-794x1123.svg", "<svg>old</svg>");
  await ensurePaperFile(vault, "Notebook paper/dotted-794x1123.svg", "<svg>new</svg>");
  assert.deepEqual(vault.modified, ["Notebook paper/dotted-794x1123.svg"]);
  assert.equal(vault.content.get("Notebook paper/dotted-794x1123.svg"), "<svg>new</svg>");
  assert.deepEqual(vault.created, []);
});

void test("a folder that appears while it is being created does not stop the file", async () => {
  const vault = new FakeVault();
  vault.folders.add("Books/Notebook paper");
  vault.createFolder = async (): Promise<unknown> => {
    throw new Error("Folder already exists.");
  };
  const original = vault.getAbstractFileByPath.bind(vault);
  vault.getAbstractFileByPath = (path: string): { path: string } | null =>
    path.endsWith(PAPER_FOLDER_NAME) ? null : original(path);
  await ensurePaperFile(vault, "Books/Notebook paper/ruled-10x10.svg", "<svg />");
  assert.ok(vault.files.has("Books/Notebook paper/ruled-10x10.svg"));
});
