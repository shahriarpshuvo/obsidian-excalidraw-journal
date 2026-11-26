import { build, transform } from "esbuild";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "fs";
import { join } from "path";
import { Script } from "vm";
import ts from "typescript";

const pkg = JSON.parse(readFileSync("./package.json", "utf8"));
const scriptsRoot = join(process.cwd(), "src", "scripts");
const outRoot = join(process.cwd(), "build");
const LINE_COMMENT = `${"/"}/`;

function placeholderPreviewSvg(scriptSlug) {
  const title = scriptSlug.replace(/-/g, " ");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 800 450" role="img" aria-label="${scriptSlug} preview">
  <rect width="800" height="450" fill="#f8f9fb" />
  <rect x="56" y="56" width="688" height="338" rx="20" fill="#ffffff" stroke="#c4ceda" />
  <text x="86" y="180" fill="#374151" font-size="24" font-family="ui-sans-serif, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif">Preview for ${title}</text>
</svg>`;
}

function titleFromSlug(slug) {
  return slug
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function isLiteralConfiguration(expression) {
  if (!expression) return false;
  if (
    ts.isAsExpression(expression) ||
    ts.isSatisfiesExpression(expression) ||
    ts.isParenthesizedExpression(expression)
  ) {
    return isLiteralConfiguration(expression.expression);
  }
  if (
    ts.isLiteralExpression(expression) ||
    [ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword, ts.SyntaxKind.NullKeyword].includes(
      expression.kind,
    )
  )
    return true;
  if (ts.isPrefixUnaryExpression(expression)) return ts.isNumericLiteral(expression.operand);
  if (ts.isArrayLiteralExpression(expression))
    return expression.elements.every(isLiteralConfiguration);
  if (ts.isObjectLiteralExpression(expression)) {
    return expression.properties.every(
      (property) =>
        ts.isPropertyAssignment(property) &&
        !ts.isComputedPropertyName(property.name) &&
        isLiteralConfiguration(property.initializer),
    );
  }
  return false;
}

function moveConfigurationConstants(sourceText) {
  const sourceFile = ts.createSourceFile(
    "main.ts",
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );

  const statements = [];
  for (const statement of sourceFile.statements) {
    if (!ts.isVariableStatement(statement)) {
      continue;
    }

    const isConst = (statement.declarationList.flags & ts.NodeFlags.Const) === ts.NodeFlags.Const;
    if (!isConst) {
      continue;
    }

    const isConfiguration = statement.declarationList.declarations.every(
      (declaration) =>
        ts.isIdentifier(declaration.name) &&
        /^[A-Z][A-Z0-9_]*$/.test(declaration.name.text) &&
        isLiteralConfiguration(declaration.initializer),
    );
    if (
      !isConfiguration ||
      statement.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)
    ) {
      continue;
    }

    statements.push({
      start: statement.getStart(sourceFile),
      end: statement.end,
      source: sourceText.slice(statement.getStart(sourceFile), statement.end),
    });
  }

  let bundleSource = sourceText;
  for (const statement of statements.toReversed()) {
    bundleSource = bundleSource.slice(0, statement.start) + bundleSource.slice(statement.end);
  }

  return {
    constantsSource: statements
      .map((statement) => statement.source)
      .join("\n\n")
      .trim(),
    bundleSource,
  };
}

function stripCommentLines(source) {
  return source
    .split("\n")
    .filter((line) => !line.trimStart().startsWith(LINE_COMMENT))
    .join("\n");
}

function createScriptMarkdown({ title, version, constantsJs, bundleJs }) {
  const lines = ["/*", `${title} v${version}`, "", "```javascript", "*/", ""];
  if (constantsJs.trim()) {
    lines.push(constantsJs.trim());
    lines.push("");
  }
  lines.push(bundleJs.trim());
  return `${lines.join("\n")}\n`;
}

if (!existsSync(scriptsRoot)) {
  throw new Error(`Scripts directory not found: ${scriptsRoot}`);
}

const scriptSlugs = readdirSync(scriptsRoot, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

if (!scriptSlugs.length) {
  throw new Error(
    "No script directories found under src/scripts. Add at least one script folder with main.ts.",
  );
}

rmSync(outRoot, { recursive: true, force: true });
mkdirSync(outRoot, { recursive: true });

for (const slug of scriptSlugs) {
  const scriptDir = join(scriptsRoot, slug);
  const entryPoint = join(scriptDir, "main.ts");
  if (!existsSync(entryPoint)) {
    console.warn(`Skipping ${slug}: missing main.ts`);
    continue;
  }

  const scriptOutDir = join(outRoot, slug);
  mkdirSync(scriptOutDir, { recursive: true });

  const sourceText = readFileSync(entryPoint, "utf8");
  const { constantsSource, bundleSource } = moveConfigurationConstants(sourceText);
  const constDeclarationsJs = constantsSource
    ? (
        await transform(constantsSource, {
          loader: "ts",
          format: "esm",
          target: "es2022",
        })
      ).code
    : "";

  const buildResult = await build({
    stdin: {
      contents: bundleSource,
      loader: "ts",
      resolveDir: scriptDir,
      sourcefile: entryPoint,
    },
    bundle: true,
    plugins: [
      {
        name: "script-engine-runtime",
        setup(builder) {
          builder.onResolve(
            { filter: /^(obsidian|obsidian-excalidraw-plugin|@zsviczian\/excalidraw)(\/|$)/ },
            (args) => ({
              errors: [
                {
                  text: `Runtime import of ${args.path} is unavailable in the Script Engine. Use import type for declarations and ea.obsidian / ea methods at runtime.`,
                },
              ],
            }),
          );
        },
      },
    ],
    outfile: join(scriptOutDir, `${slug}.js`),
    format: "iife",
    platform: "browser",
    target: "es2022",
    minify: false,
    sourcemap: false,
    write: false,
    logLevel: "warning",
  });

  const bundleFile = buildResult.outputFiles?.find((file) => file.path.endsWith(".js"));
  if (!bundleFile) {
    throw new Error(`Failed to build script bundle for ${slug}`);
  }

  const markdownScript = createScriptMarkdown({
    title: titleFromSlug(slug),
    version: pkg.version,
    constantsJs: constDeclarationsJs,
    bundleJs: stripCommentLines(bundleFile.text),
  });

  writeFileSync(join(scriptOutDir, `${slug}.md`), markdownScript, "utf8");
  new Script(markdownScript, { filename: `${slug}.md` });

  const previewSource = join(scriptDir, "preview.svg");
  const previewTarget = join(scriptOutDir, `${slug}.svg`);
  if (existsSync(previewSource)) {
    copyFileSync(previewSource, previewTarget);
  } else {
    writeFileSync(previewTarget, placeholderPreviewSvg(slug), "utf8");
  }
}

console.log(`Built ${scriptSlugs.length} script target(s) into ${outRoot}`);
