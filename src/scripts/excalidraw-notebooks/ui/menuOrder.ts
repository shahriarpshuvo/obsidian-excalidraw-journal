export function placeAfter<T>(
  items: T[],
  item: T,
  title: string,
  label: (entry: T) => string | null | undefined,
): boolean {
  const at = items.indexOf(item);
  if (at < 0) {
    return false;
  }
  const target = items.findIndex((entry, index) => index !== at && label(entry) === title);
  if (target < 0) {
    return false;
  }
  items.splice(at, 1);
  items.splice(target < at ? target + 1 : target, 0, item);
  return true;
}
