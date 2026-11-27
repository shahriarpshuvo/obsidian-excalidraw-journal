import assert from "node:assert/strict";
import test from "node:test";
import type { PaperKind } from "../types";
import { fillMenu, moreMenu, pageTypeMenu } from "./menus";
import type { MenuItemLike, MenuLike, MoreMenuActions } from "./menus";

class FakeItem implements MenuItemLike {
  readonly icon: string[] = [];
  title = "";
  warning = false;
  checked: boolean | null = null;
  submenu: FakeMenu | null = null;
  private onChoose: (() => void) | null = null;

  setIcon(icon: string): MenuItemLike {
    this.icon.push(icon);
    return this;
  }

  setTitle(title: string): MenuItemLike {
    this.title = title;
    return this;
  }

  setWarning(warning: boolean): MenuItemLike {
    this.warning = warning;
    return this;
  }

  setChecked(checked: boolean): MenuItemLike {
    this.checked = checked;
    return this;
  }

  onClick(callback: () => void): MenuItemLike {
    this.onChoose = callback;
    return this;
  }

  setSubmenu(): MenuLike {
    this.submenu = new FakeMenu();
    return this.submenu;
  }

  choose(): void {
    this.onChoose?.();
  }
}

class FakeMenu implements MenuLike {
  lines: Array<FakeItem | null> = [];
  native = true;

  addSeparator(): void {
    this.lines.push(null);
  }

  addItem(callback: (item: MenuItemLike) => void): void {
    const item = new FakeItem();
    callback(item);
    this.lines.push(item);
  }

  setUseNativeMenu(useNative: boolean): void {
    this.native = useNative;
  }

  items(): FakeItem[] {
    return this.lines.filter((line): line is FakeItem => line !== null);
  }

  titles(): string[] {
    return this.lines.map((line) => (line === null ? "---" : line.title));
  }
}

const recorder = (): { calls: string[]; actions: MoreMenuActions } => {
  const calls: string[] = [];
  return {
    calls,
    actions: {
      goToPage: (): void => {
        calls.push("go");
      },
      importPdf: (): void => {
        calls.push("pdf");
      },
      setPaper: (kind: PaperKind): void => {
        calls.push(`paper:${kind}`);
      },
      deletePage: (): void => {
        calls.push("delete");
      },
      turnIntoDrawing: (): void => {
        calls.push("drawing");
      },
      openSettings: (): void => {
        calls.push("settings");
      },
    },
  };
};

void test("the More menu holds only what the page bar does not already offer", () => {
  const menu = new FakeMenu();
  fillMenu(menu, moreMenu(2, recorder().actions));
  assert.deepEqual(menu.titles(), [
    "Go to page",
    "Import PDF",
    "Change paper type",
    "Delete page 2",
    "---",
    "Turn into a drawing",
    "---",
    "Settings",
  ]);
  const at = (index: number): FakeItem => {
    const item = menu.items()[index];
    assert.ok(item);
    return item;
  };
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5].map((index) => at(index).icon),
    ["file-digit", "file-up", "sticky-note", "trash-2", "undo-2", "settings"].map((icon) => [icon]),
  );
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5].map((index) => at(index).warning),
    [false, false, false, false, true, false],
  );
  const submenu = at(2).submenu as FakeMenu;
  assert.deepEqual(submenu.titles(), ["Plain", "Ruled", "Dotted", "Grid"]);
  assert.equal(submenu.native, false);
});

void test("every More menu entry runs its own action when chosen", () => {
  const menu = new FakeMenu();
  const { actions, calls } = recorder();
  fillMenu(menu, moreMenu(2, actions));
  assert.deepEqual(calls, []);
  for (const item of menu.items()) {
    item.choose();
  }
  assert.deepEqual(calls, ["go", "pdf", "delete", "drawing", "settings"]);
  for (const kind of menu.items()[2]?.submenu?.items() ?? []) {
    kind.choose();
  }
  assert.deepEqual(calls.slice(5), ["paper:plain", "paper:ruled", "paper:dotted", "paper:grid"]);
});

void test("the page type menu lists the papers, marks the remembered one, then PDF", () => {
  const menu = new FakeMenu();
  const kinds: PaperKind[] = [];
  let imported = 0;
  fillMenu(
    menu,
    pageTypeMenu("dotted", {
      addPage: (kind) => {
        kinds.push(kind);
      },
      importPdf: () => {
        imported += 1;
      },
    }),
  );
  assert.deepEqual(menu.titles(), [
    "Add plain page",
    "Add ruled page",
    "Add dotted page",
    "Add grid page",
    "Import PDF",
  ]);
  assert.deepEqual(
    menu.items().map((item) => item.checked),
    [false, false, true, false, null],
  );
  for (const item of menu.items()) {
    item.choose();
  }
  assert.deepEqual(kinds, ["plain", "ruled", "dotted", "grid"]);
  assert.equal(imported, 1);
});
