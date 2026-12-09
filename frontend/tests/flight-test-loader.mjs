import { registerHooks } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

// Only local TS/TSX source is transpiled; no dependency, database or credentials are needed.
registerHooks({
  resolve(specifier, context, next) {
    if (/^next\/[^/.]+$/.test(specifier)) return next(`${specifier}.js`, context);
    let url;
    if (specifier.startsWith("@/")) url = new URL(`../src/${specifier.slice(2)}`, import.meta.url);
    else if (specifier.startsWith(".") && context.parentURL?.startsWith("file:")) url = new URL(specifier, context.parentURL);
    if (url) {
      for (const suffix of ["", ".ts", ".tsx", "/index.ts"]) {
        const candidate = pathToFileURL(fileURLToPath(url) + suffix);
        if (existsSync(candidate) && /\.tsx?$/.test(candidate.pathname)) return { url: candidate.href, shortCircuit: true };
      }
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url.startsWith("file:") && /\.tsx?$/.test(new URL(url).pathname)) {
      return { format: "module", shortCircuit: true, source: ts.transpileModule(readFileSync(new URL(url), "utf8"), {
        compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX },
      }).outputText };
    }
    return next(url, context);
  },
});
