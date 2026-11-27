import { registerHooks } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import ts from "typescript";

// Public feature entries also export UI. Node strips TS, but does not compile JSX.
const contractsRoot = new URL(
  "../../packages/creation-contracts/",
  import.meta.url,
);

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@kk-studio/creation-contracts") {
      return {
        url: new URL("index.ts", contractsRoot).href,
        shortCircuit: true,
      };
    }
    if (specifier === "@kk-studio/creation-contracts/routes") {
      return {
        url: new URL("routeRegistry.ts", contractsRoot).href,
        shortCircuit: true,
      };
    }
    if (specifier.startsWith("@kk-studio/creation-contracts/")) {
      const sub = specifier.slice("@kk-studio/creation-contracts/".length);
      for (const suffix of ["", ".ts", "/index.ts"]) {
        const candidate = new URL(sub + suffix, contractsRoot);
        if (existsSync(candidate))
          return { url: candidate.href, shortCircuit: true };
      }
    }
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (
        !["ERR_MODULE_NOT_FOUND", "MODULE_NOT_FOUND"].includes(error.code) ||
        !specifier.startsWith(".")
      )
        throw error;
      if (
        specifier.endsWith(".js") &&
        context.parentURL.includes("/vendor/canvas-agent/")
      ) {
        const source = new URL(
          specifier.slice(0, -3) + ".ts",
          context.parentURL,
        );
        if (existsSync(source)) return { url: source.href, shortCircuit: true };
      }
      for (const suffix of [".ts", ".tsx", "/index.ts"]) {
        const url = new URL(specifier + suffix, context.parentURL);
        if (existsSync(url)) return { url: url.href, shortCircuit: true };
      }
      throw error;
    }
  },
  load(url, context, nextLoad) {
    if (
      url.startsWith("file:") &&
      (url.endsWith(".tsx") ||
        (url.endsWith(".ts") && url.includes("/vendor/canvas-agent/")))
    ) {
      return {
        format: "module",
        shortCircuit: true,
        source: ts.transpileModule(readFileSync(new URL(url), "utf8"), {
          compilerOptions: {
            target: ts.ScriptTarget.ES2022,
            module: ts.ModuleKind.ESNext,
            jsx: ts.JsxEmit.ReactJSX,
          },
          fileName: new URL(url).pathname,
        }).outputText,
      };
    }
    // Unit tests do not render styles; CSS behavior is checked in the real browser.
    if (url.startsWith("file:") && url.endsWith(".css"))
      return { format: "module", shortCircuit: true, source: "export {};" };
    return nextLoad(url, context);
  },
});
