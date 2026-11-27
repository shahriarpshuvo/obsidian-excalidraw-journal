import assert from "node:assert/strict";
import { test } from "node:test";
import type { TFile } from "obsidian";
import {
  createNotebook,
  isNotebookFile,
  newNotebookName,
  notebookFileName,
  notebookTheme,
} from "./files";
import type { FileVault } from "./files";

class FakeVault implements FileVault {
  files = new Map<string, string>();
  reads: TFile[] = [];

  add(path: string, content = ""): TFile {
    this.files.set(path, content);
    return { path } as TFile;
  }

  async cachedRead(file: TFile): Promise<string> {
    this.reads.push(file);
    return this.files.get(file.path) ?? "";
  }

  getAbstractFileByPath(path: string): unknown {
    return this.files.has(path) ? { path } : null;
  }

  getFileByPath(path: string): TFile | null {
    return this.files.has(path) ? ({ path } as TFile) : null;
  }
}

class FakeMaker {
  static instances: FakeMaker[] = [];
  static onCreate: ((path: string) => void) | null = null;
  readonly plugin: unknown;
  frames: Array<[number, number, number, number, string | undefined]> = [];
  createCalls: unknown[] = [];
  clears = 0;
  canvas = { theme: "light", viewBackgroundColor: "#FFFFFF", gridSize: 0 };

  constructor(plugin: unknown) {
    this.plugin = plugin;
    FakeMaker.instances.push(this);
  }

  // eslint-disable-next-line max-params
  addFrame(x: number, y: number, width: number, height: number, name?: string): string {
    this.frames.push([x, y, width, height, name]);
    return `frame-${this.frames.length}`;
  }

  clear(): void {
    this.clears += 1;
  }

  async create(params: { exactPath?: string }): Promise<{ path: string }> {
    this.createCalls.push(params);
    FakeMaker.onCreate?.(params.exactPath ?? "");
    return { path: params.exactPath ?? "" };
  }
}

interface Harness {
  ea: ExcalidrawAutomate;
  vault: FakeVault;
  folders: string[];
  workbenches(): FakeMaker[];
  deps(): {
    app: { vault: FileVault };
    window: Pick<Window, "ExcalidrawAutomate" | "document">;
  };
}

function harness(): Harness {
  const vault = new FakeVault();
  const folders: string[] = [];
  const plugin = { name: "plugin" };
  FakeMaker.instances = [];
  FakeMaker.onCreate = (path: string): void => {
    vault.add(path);
  };
  const globalAutomation = new FakeMaker("global");
  const host = {
    ExcalidrawAutomate: globalAutomation,
    document: { body: { className: "mod-macos theme-dark" } },
  } as unknown as Pick<Window, "ExcalidrawAutomate" | "document">;
  return {
    vault,
    folders,
    workbenches: () => FakeMaker.instances.slice(1),
    deps: () => ({ app: { vault }, window: host }),
    ea: {
      plugin,
      checkAndCreateFolder: async (folder: string): Promise<void> => {
        folders.push(folder);
      },
    } as unknown as ExcalidrawAutomate,
  };
}

async function addFirstPage(maker: ExcalidrawAutomate): Promise<void> {
  maker.addFrame(0, 0, 1191, 1684, "Page 1");
}

void test("a new notebook takes the theme Obsidian is showing", () => {
  assert.equal(notebookTheme("mod-macos theme-dark is-frameless"), "dark");
  assert.equal(notebookTheme("theme-dark"), "dark");
  assert.equal(notebookTheme("mod-macos theme-light"), "light");
  assert.equal(notebookTheme("theme-darker is-focused"), "light");
  assert.equal(notebookTheme(""), "light");
});

void test("a new notebook is named after the moment it was created", () => {
  assert.equal(newNotebookName(new Date(2026, 10, 27, 17, 40, 5)), "Notebook 2026-11-27 17.40.05");
  assert.equal(newNotebookName(new Date(2026, 0, 3, 9, 2, 0)), "Notebook 2026-01-03 09.02.00");
});

void test("notebookFileName keeps an ordinary title as it is", () => {
  assert.equal(notebookFileName("Physics 101"), "Physics 101");
  assert.equal(notebookFileName("Notebook"), "Notebook");
});

void test("notebookFileName replaces every unsafe character with a hyphen", () => {
  assert.equal(notebookFileName('a/b\\c:d*e?f"g<h>i|j'), "a-b-c-d-e-f-g-h-i-j");
  assert.equal(notebookFileName("What? Why!"), "What- Why!");
  assert.equal(notebookFileName("Lecture <draft>"), "Lecture -draft-");
});

void test("notebookFileName turns line breaks into hyphens", () => {
  assert.equal(notebookFileName("Math\nNotes"), "Math-Notes");
  assert.equal(notebookFileName("Math\r\nNotes\rNow"), "Math-Notes-Now");
});

void test("notebookFileName collapses whitespace and trims the ends", () => {
  assert.equal(notebookFileName("  My    \t Notebook  "), "My Notebook");
  assert.equal(notebookFileName("Two  spaces\tand   more"), "Two spaces and more");
});

void test("notebookFileName cuts the name at 120 characters", () => {
  assert.equal(notebookFileName("a".repeat(130)).length, 120);
  assert.equal(notebookFileName("a".repeat(120)), "a".repeat(120));
});

void test("notebookFileName does not split a character when cutting the name", () => {
  const glyph = String.fromCodePoint(0x1f600);
  const name = notebookFileName(glyph.repeat(125));
  const characters = Array.from(name);
  assert.equal(characters.length, 120);
  assert.ok(characters.every((character) => character === glyph));
});

void test("notebookFileName trims the end of a name that was cut at a space", () => {
  const name = notebookFileName(`${"a".repeat(119)} ${"b".repeat(5)}`);
  assert.equal(name, "a".repeat(119));
});

void test("notebookFileName falls back to Notebook when nothing is left", () => {
  const titles = ["", "   ", "\n", "\t \n ", "\r\n", " \n\t"];
  for (const title of titles) {
    assert.equal(notebookFileName(title), "Notebook", JSON.stringify(title));
  }
});

void test("notebookFileName ignores line breaks at the ends of the title", () => {
  assert.equal(notebookFileName("\nMath\n"), "Math");
  assert.equal(notebookFileName(" Math \n Notes "), "Math - Notes");
});

const notebookFrontmatter = [
  "---",
  "",
  "excalidraw-plugin: parsed",
  "exn-notebook: true",
  "",
  "---",
  "# Excalidraw Data",
  "## Text Elements",
  "",
].join("\n");

async function read(content: string): Promise<boolean> {
  const vault = new FakeVault();
  return isNotebookFile(vault.add("Notebooks/Physics.excalidraw.md", content), {
    app: { vault },
  });
}

void test("isNotebookFile accepts the frontmatter the plugin writes for a notebook", async () => {
  const vault = new FakeVault();
  const file = vault.add("Notebooks/Physics.excalidraw.md", notebookFrontmatter);
  assert.equal(await isNotebookFile(file, { app: { vault } }), true);
  assert.deepEqual(vault.reads, [file]);
});

void test("isNotebookFile tolerates case, spacing and Windows line endings", async () => {
  const contents = [
    "---\r\nexn-notebook: True\r\n---\r\n",
    "---\n  exn-notebook  :  TRUE  \n---\n",
    "---\r\n\r\nexcalidraw-plugin: parsed\r\nexn-notebook: true\r\n\r\n---\r\n# Text\r\n",
  ];
  for (const content of contents) {
    assert.equal(await read(content), true, content);
  }
});

void test("isNotebookFile rejects other drawings", async () => {
  const contents = [
    "# Excalidraw Data\n",
    "---\nexcalidraw-plugin: parsed\n---\n",
    "---\nexn-notebook: false\n---\n",
    "---\nexn-notebook: yes\n---\n",
    "exn-notebook: true\n",
    "---\nexcalidraw-plugin: parsed\n---\nexn-notebook: true\n",
    "## Text Elements\nexn-notebook: true\n",
    "---\nother: exn-notebook: true\n---\n",
  ];
  for (const content of contents) {
    assert.equal(await read(content), false, content);
  }
});

void test("isNotebookFile only looks at the first 400 characters", async () => {
  const far = `---\n# ${"x".repeat(380)}\nexn-notebook: true\n---\n`;
  const near = `---\n# ${"x".repeat(340)}\nexn-notebook: true\n---\n`;
  assert.equal(far.indexOf("exn-notebook"), 387);
  assert.equal(await read(far), false);
  assert.equal(await read(near), true);
});

void test("createNotebook fills a fresh automation object and creates the drawing at an available path", async () => {
  const world = harness();
  const expected = "Notebooks/Physics- 101.excalidraw.md";
  const file = await createNotebook(
    world.ea,
    "Notebooks",
    "Physics: 101",
    addFirstPage,
    world.deps(),
  );
  const [maker] = world.workbenches();
  assert.equal(file.path, expected);
  assert.deepEqual(world.folders, ["Notebooks"]);
  assert.notEqual(maker, world.ea);
  assert.equal(maker?.plugin, (world.ea as unknown as { plugin: unknown }).plugin);
  assert.deepEqual(maker?.frames, [[0, 0, 1191, 1684, "Page 1"]]);
  assert.equal(maker?.canvas.theme, "dark");
  assert.deepEqual(maker?.createCalls, [
    {
      exactPath: expected,
      frontmatterKeys: { "excalidraw-plugin": "parsed", "exn-notebook": "true" },
      silent: true,
    },
  ]);
  assert.equal(maker?.clears, 1);
});

void test("createNotebook throws when the drawing file is missing after creation", async () => {
  const world = harness();
  FakeMaker.onCreate = null;
  const request = createNotebook(world.ea, "Notebooks", "Physics", addFirstPage, world.deps());
  await assert.rejects(
    request,
    /Notebook file was not created: Notebooks\/Physics\.excalidraw\.md/,
  );
});

void test("createNotebook clears the automation object and skips creation when filling fails", async () => {
  const world = harness();
  const failing = async (): Promise<void> => {
    throw new Error("paper failed");
  };
  await assert.rejects(
    createNotebook(world.ea, "Notebooks", "Physics", failing, world.deps()),
    /paper failed/,
  );
  const [maker] = world.workbenches();
  assert.equal(maker?.createCalls.length, 0);
  assert.equal(maker?.clears, 1);
});

void test("createNotebook skips folder creation for a blank folder", async () => {
  const world = harness();
  const expected = "Notebook.excalidraw.md";
  const file = await createNotebook(world.ea, "  ", "   ", async () => {}, world.deps());
  assert.equal(file.path, expected);
  assert.deepEqual(world.folders, []);
});

void test("createNotebook adds a number when a notebook with that name already exists", async () => {
  const world = harness();
  world.vault.add("Notebooks/Journal.excalidraw.md");
  world.vault.add("Notebooks/Journal 2.excalidraw.md");
  const file = await createNotebook(
    world.ea,
    "/Notebooks/",
    "Journal",
    async () => {},
    world.deps(),
  );
  assert.equal(file.path, "Notebooks/Journal 3.excalidraw.md");
  assert.deepEqual(world.folders, ["Notebooks"]);
});
