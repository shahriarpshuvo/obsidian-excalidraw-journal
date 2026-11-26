export function showNotice(message: string): void {
  new ea.obsidian.Notice(message);
}

export function showError(message: string): void {
  new ea.obsidian.Notice(`Error: ${message}`);
}
