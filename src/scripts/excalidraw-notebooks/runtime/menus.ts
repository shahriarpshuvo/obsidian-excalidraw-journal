import type { PaperKind } from "../types";

export interface MenuItemLike {
  setIcon(icon: string): MenuItemLike;
  setTitle(title: string): MenuItemLike;
  setWarning?(warning: boolean): MenuItemLike;
  setChecked?(checked: boolean): MenuItemLike;
  onClick(callback: () => void): MenuItemLike;
  setSubmenu?(): MenuLike;
}

export interface MenuLike {
  addSeparator(): unknown;
  addItem(callback: (item: MenuItemLike) => void): unknown;
  setUseNativeMenu?(useNative: boolean): unknown;
}

export interface MenuEntry {
  readonly icon: string;
  readonly title: string;
  readonly warning?: boolean;
  readonly checked?: boolean;
  readonly choices?: ReadonlyArray<readonly [title: string, run: () => void]>;
  readonly run?: () => void;
}

export type MenuLine = { readonly separator: true } | MenuEntry;

export interface MoreMenuActions {
  goToPage(): void;
  importPdf(): void;
  setPaper(kind: PaperKind): void;
  deletePage(): void;
  turnIntoDrawing(): void;
  openSettings(): void;
}

export interface PageTypeMenuActions {
  addPage(kind: PaperKind): void;
  importPdf(): void;
}

export const PAPER_NAMES: ReadonlyArray<readonly [title: string, kind: PaperKind]> = [
  ["Plain", "plain"],
  ["Ruled", "ruled"],
  ["Dotted", "dotted"],
  ["Grid", "grid"],
];

export function moreMenu(pageNumber: number, actions: MoreMenuActions): MenuLine[] {
  return [
    { icon: "file-digit", title: "Go to page", run: actions.goToPage },
    { icon: "file-up", title: "Import PDF", run: actions.importPdf },
    {
      icon: "sticky-note",
      title: "Change paper type",
      choices: PAPER_NAMES.map(([title, kind]) => [title, () => actions.setPaper(kind)] as const),
    },
    { icon: "trash-2", title: `Delete page ${pageNumber}`, run: actions.deletePage },
    { separator: true },
    { icon: "undo-2", title: "Turn into a drawing", warning: true, run: actions.turnIntoDrawing },
    { separator: true },
    { icon: "settings", title: "Settings", run: actions.openSettings },
  ];
}

export function pageTypeMenu(current: PaperKind, actions: PageTypeMenuActions): MenuEntry[] {
  return [
    ...PAPER_NAMES.map(([title, kind]): MenuEntry => {
      const name = title.toLowerCase();
      return {
        icon: "sticky-note",
        title: `Add ${name} page`,
        checked: kind === current,
        run: () => actions.addPage(kind),
      };
    }),
    { icon: "file-up", title: "Import PDF", run: actions.importPdf },
  ];
}

const fillSubmenu = (item: MenuItemLike, choices: MenuEntry["choices"]): void => {
  if (!choices || !item.setSubmenu) {
    return;
  }
  const submenu = item.setSubmenu();
  submenu.setUseNativeMenu?.(false);
  for (const [title, run] of choices) {
    submenu.addItem((entry) => {
      entry.setTitle(title).onClick(run);
    });
  }
};

const fillEntry = (item: MenuItemLike, entry: MenuEntry): void => {
  let built = item.setIcon(entry.icon).setTitle(entry.title);
  if (entry.warning) {
    built = built.setWarning?.(true) ?? built;
  }
  if (entry.checked !== undefined) {
    built = built.setChecked?.(entry.checked) ?? built;
  }
  fillSubmenu(built, entry.choices);
  if (entry.run) {
    built.onClick(entry.run);
  }
};

export function fillMenu(menu: MenuLike, lines: readonly MenuLine[]): void {
  for (const line of lines) {
    if ("separator" in line) {
      menu.addSeparator();
    } else {
      menu.addItem((item) => fillEntry(item, line));
    }
  }
}
