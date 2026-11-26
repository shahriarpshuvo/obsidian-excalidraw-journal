export interface PageRange {
  readonly pages: number[];
  readonly error: string | null;
}

const allPages = (count: number): number[] => {
  const pages: number[] = [];
  for (let page = 1; page <= count; page += 1) {
    pages.push(page);
  }
  return pages;
};

const fail = (error: string): PageRange => ({ pages: [], error });

export const parsePageRange = (text: string, count: number): PageRange => {
  if (count < 1) {
    return fail("This PDF has no pages.");
  }
  const trimmed = text.trim();
  if (trimmed === "") {
    return { pages: allPages(count), error: null };
  }
  const pages = new Set<number>();
  const compact = trimmed.replace(/(\d)\s*-\s*(\d)/g, "$1-$2");
  for (const part of compact.split(/[\s,]+/).filter(Boolean)) {
    const match = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(part);
    if (!match) {
      return fail("Use page numbers like 3 or ranges like 1-10, separated by commas.");
    }
    const from = Number(match[1]);
    const to = match[2] ? Number(match[2]) : from;
    if (from < 1 || to > count || from > to) {
      return fail(`Pages must be between 1 and ${count}, with the start before the end.`);
    }
    for (let page = from; page <= to; page += 1) {
      pages.add(page);
    }
  }
  if (pages.size === 0) {
    return fail("Enter at least one page.");
  }
  return { pages: [...pages].sort((a, b) => a - b), error: null };
};
