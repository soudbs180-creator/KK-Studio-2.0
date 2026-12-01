import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fingerprintInputs } from "../windows/desktop-release-identity.mjs";
import { CANONICAL_PEN } from "./pen-sync.mjs";

const UI_INPUTS = [
  "src",
  "public",
  "packages/creation-contracts",
  "config/platform-versions.json",
  "index.html",
  "package.json",
  "package-lock.json",
  "scripts/build-presentation.mjs",
  "scripts/design-tokens/pen-preview.mjs",
  "scripts/windows/desktop-release-identity.mjs",
  "tsconfig.json",
  "vite.config.ts",
];
const PEN_META = "kk-pen-sha256";
const SOURCE_META = "kk-ui-source-sha256";

function readIfPresent(file) {
  try {
    return fs.readFileSync(file);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

function savedPenSha(root) {
  const bytes = readIfPresent(path.join(root, CANONICAL_PEN));
  return bytes && createHash("sha256").update(bytes).digest("hex");
}

function readMeta(html, name) {
  const tag = new RegExp(
    `<meta name="${name}" content="([0-9a-f]{64})"\\s*/?>`,
  );
  return html.match(tag)?.[1] ?? null;
}

export function inspectPenPreview(root, outDir = "dist") {
  const savedPenSha256 = savedPenSha(root);
  const html = readIfPresent(path.resolve(root, outDir, "index.html"));
  const result = {
    savedPenSha256,
    builtPenSha256: null,
    builtSourceSha256: null,
  };
  if (!html) return { ...result, status: "missing" };
  result.builtPenSha256 = readMeta(html.toString("utf8"), PEN_META);
  result.builtSourceSha256 = readMeta(html.toString("utf8"), SOURCE_META);
  if (!savedPenSha256 || !result.builtPenSha256 || !result.builtSourceSha256) {
    return { ...result, status: "unverified" };
  }
  if (result.builtPenSha256 !== savedPenSha256) {
    return { ...result, status: "pen-changed" };
  }
  return {
    ...result,
    status:
      result.builtSourceSha256 === fingerprintInputs(root, UI_INPUTS)
        ? "inputs-current"
        : "source-changed",
  };
}

/** @returns {import("vite").Plugin} */
export function penPreviewFreshness() {
  let root;
  let isBuild;
  let builtPenSha256;
  let builtSourceSha256;
  return {
    name: "kk-pen-preview-freshness",
    configResolved(config) {
      root = config.root;
      isBuild = config.command === "build";
    },
    buildStart() {
      if (!isBuild) return;
      builtPenSha256 = savedPenSha(root);
      if (!builtPenSha256) this.error(`Missing ${CANONICAL_PEN}`);
      builtSourceSha256 = fingerprintInputs(root, UI_INPUTS);
    },
    transformIndexHtml() {
      if (!isBuild) return;
      return [
        { tag: "meta", attrs: { name: PEN_META, content: builtPenSha256 } },
        {
          tag: "meta",
          attrs: { name: SOURCE_META, content: builtSourceSha256 },
        },
      ];
    },
    generateBundle() {
      if (
        builtPenSha256 !== savedPenSha(root) ||
        builtSourceSha256 !== fingerprintInputs(root, UI_INPUTS)
      ) {
        this.error(
          "Pen or UI sources changed during the build. Run npm run build again.",
        );
      }
    },
    configurePreviewServer(server) {
      const { root, build, base } = server.config;
      server.middlewares.use((req, res, next) => {
        const pathname = req.url?.split("?")[0];
        const isDocument =
          pathname === base ||
          pathname === `${base}index.html` ||
          req.headers["sec-fetch-dest"] === "document" ||
          req.headers.accept?.includes("text/html");
        if (!isDocument || (req.method !== "GET" && req.method !== "HEAD"))
          return next();

        const { status } = inspectPenPreview(root, build.outDir);
        if (status === "inputs-current") return next();

        res.statusCode = 409;
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.end(
          `KK Design 预览需要更新 (${status})。请核对当前 Pen 和对应页面，再运行 npm run build，完成后刷新。开发入口使用 npm run dev。`,
        );
      });
    },
  };
}
