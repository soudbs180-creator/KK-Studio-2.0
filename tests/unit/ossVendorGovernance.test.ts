import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  ATTRIBUTIONS_FILE,
  checkOssAttributions,
  checkVendorDirectories,
} from "../../scripts/governance/oss-attributions.mjs";

test("R-OSS vendor gate verifies shipped vendor/canvas-* directories", () => {
  const result = checkOssAttributions(process.cwd());
  assert.equal(result.scanned, 3);
  assert.deepEqual(result.issues, []);
});

test("R-OSS vendor gate blocks missing LICENSE or AGPL vendor directories", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "kk-vendor-oss-"));
  try {
    const vendorDir = path.join(root, "vendor", "bad-pkg");
    fs.mkdirSync(path.join(root, "config"), { recursive: true });
    fs.mkdirSync(vendorDir, { recursive: true });
    fs.writeFileSync(
      path.join(vendorDir, "package.json"),
      JSON.stringify({ name: "bad-pkg", license: "AGPL-3.0" }),
    );
    fs.writeFileSync(
      path.join(vendorDir, "LICENSE"),
      "GNU AFFERO GENERAL PUBLIC LICENSE Version 3",
    );
    const ledger = {
      version: 1,
      policy: {
        vendoredRoot: "src/integrations/oss",
        allowedLicenses: ["MIT", "Apache-2.0"],
        deniedLicenseFamilies: ["AGPL", "GPL", "LGPL"],
        deniedLicenses: ["AGPL-3.0"],
        integrationTypes: ["vendored", "adapter", "inspired"],
        isolatableIntegrationTypes: ["vendored", "adapter"],
        vendorDirectories: ["vendor/bad-pkg"],
      },
      attributions: [],
      restrictedReferences: [],
    };
    fs.writeFileSync(
      path.join(root, ATTRIBUTIONS_FILE),
      JSON.stringify(ledger, null, 2),
    );
    const issues = checkVendorDirectories(root, ledger).join("\n");
    assert.match(issues, /denied license AGPL-3\.0/);
    assert.match(issues, /denied copyleft terms/);
    assert.match(issues, /missing permissive attribution record/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
