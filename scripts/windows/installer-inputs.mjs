import path from "node:path";
import { fileURLToPath } from "node:url";
import { recordInstallerInputs } from "./installer-receipt.mjs";
import { verifyReleaseNotices } from "./release-notices.mjs";

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
verifyReleaseNotices({ root, packaged: true });
await recordInstallerInputs(root);
console.log(
  "Recorded pre-bundle executable, runtime and installer configuration.",
);
