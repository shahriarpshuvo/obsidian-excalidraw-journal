import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from "fs";
import { basename, join, resolve } from "path";

const buildDir = resolve(process.cwd(), "build");
const targetArg = process.argv[2] ?? process.env.EXCALIDRAW_SCRIPTS_DIR;

if (!targetArg) {
  console.error("Usage: npm run deploy -- <folder>   or set EXCALIDRAW_SCRIPTS_DIR");
  process.exit(1);
}

const targetDir = resolve(targetArg);

if (!existsSync(buildDir)) {
  console.error("build/ not found. Run npm run build first.");
  process.exit(1);
}

const entries = readdirSync(buildDir, { recursive: true })
  .filter((entry) => statSync(join(buildDir, entry)).isFile())
  .sort();

if (!entries.length) {
  console.error("No built script files found under build/. Run npm run build first.");
  process.exit(1);
}

const names = new Set();
for (const entry of entries) {
  const name = basename(entry);
  if (names.has(name)) {
    console.error(`Duplicate file name in build/: ${name}. Nothing was copied.`);
    process.exit(1);
  }
  names.add(name);
}

mkdirSync(targetDir, { recursive: true });
for (const entry of entries) {
  copyFileSync(join(buildDir, entry), join(targetDir, basename(entry)));
}

console.log(`Deployed ${entries.length} file(s) to ${targetDir}`);
for (const name of names) {
  console.log(`- ${name}`);
}
