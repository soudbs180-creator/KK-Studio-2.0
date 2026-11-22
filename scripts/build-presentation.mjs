import { build } from "vite";
import { copyFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
const output = resolve("public/plugins/presentation");
await mkdir(output, { recursive: true });
await build({
  configFile: false,
  publicDir: false,
  logLevel: "error",
  build: {
    outDir: output,
    emptyOutDir: false,
    target: "es2020",
    reportCompressedSize: false,
    lib: {
      entry: resolve("src/integrations/presentation/reader.ts"),
      name: "KKPresentation",
      formats: ["iife"],
      fileName: () => "reader.js",
      cssFileName: "reader",
    },
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
await copyFile(
  "src/integrations/presentation/index.html",
  resolve(output, "index.html"),
);
for (const name of ["LICENSE", "NOTICE"]) {
  await copyFile(
    resolve("node_modules/pptx-vanilla-viewer", name),
    resolve(output, name),
  );
}
