import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  ATTRIBUTIONS_FILE,
  checkAttributionLedger,
  checkOssAttributions,
  evaluateOssAttributions,
  isAllowedLicense,
  isDeniedLicense,
  matchesOssDir,
} from "../../scripts/governance/oss-attributions.mjs";

const ROOT = "src/integrations/oss";

function makeLedger() {
  return {
    version: 1,
    policy: {
      vendoredRoot: ROOT,
      allowedLicenses: [
        "MIT",
        "Apache-2.0",
        "BSD-2-Clause",
        "BSD-3-Clause",
        "ISC",
      ],
      deniedLicenseFamilies: ["AGPL", "GPL", "LGPL"],
      deniedLicenses: ["AGPL-3.0", "LGPL-3.0"],
      integrationTypes: ["vendored", "adapter", "inspired"],
      isolatableIntegrationTypes: ["vendored", "adapter"],
    },
    attributions: [],
    restrictedReferences: [],
  };
}

function makeRecord(overrides = {}) {
  return {
    name: "example-lib",
    author: "Example Org",
    repoUrl: "https://github.com/example/example-lib",
    license: "MIT",
    integrationType: "vendored",
    usedInModules: ["src/integrations/oss/example-lib"],
    note: "unit test fixture",
    ...overrides,
  };
}

function withRecords(ledger, records, restricted = []) {
  return {
    ...ledger,
    attributions: records,
    restrictedReferences: restricted,
  };
}

function makeTempRepo(records, restricted = []) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "kk-oss-gate-"));
  fs.mkdirSync(path.join(root, "config"), { recursive: true });
  fs.mkdirSync(path.join(root, ROOT, "example-lib"), { recursive: true });
  fs.writeFileSync(
    path.join(root, ATTRIBUTIONS_FILE),
    JSON.stringify(withRecords(makeLedger(), records, restricted), null, 2),
  );
  return root;
}

function cleanup(root) {
  fs.rmSync(root, { recursive: true, force: true });
}

test("R-OSS: a valid ledger passes structural validation", () => {
  assert.deepEqual(checkAttributionLedger(makeLedger()), []);
});

test("R-OSS: the seven required attribution fields are enforced", () => {
  const ledger = withRecords(makeLedger(), [makeRecord({ author: "" })]);
  assert.match(checkAttributionLedger(ledger).join("\n"), /\.author/);
  const missingPaths = withRecords(makeLedger(), [
    makeRecord({ usedInModules: "not-an-array" }),
  ]);
  assert.match(
    checkAttributionLedger(missingPaths).join("\n"),
    /usedInModules/,
  );
});

test("R-OSS: repoUrl must be https and names must be unique", () => {
  const badUrl = withRecords(makeLedger(), [
    makeRecord({ repoUrl: "http://example.com/x" }),
  ]);
  assert.match(checkAttributionLedger(badUrl).join("\n"), /repoUrl/);
  const duplicate = withRecords(makeLedger(), [
    makeRecord(),
    makeRecord({ usedInModules: [ROOT] }),
  ]);
  assert.match(checkAttributionLedger(duplicate).join("\n"), /duplicate name/);
});

test("R-OSS: policy version and allowlist must stay intact", () => {
  const badVersion = { ...makeLedger(), version: 2 };
  assert.match(checkAttributionLedger(badVersion).join("\n"), /version/);
  const noAllowlist = makeLedger();
  noAllowlist.policy.allowedLicenses = [];
  assert.match(
    checkAttributionLedger(noAllowlist).join("\n"),
    /allowedLicenses/,
  );
});

test("R-OSS: AGPL/GPL/LGPL detection covers family variants", () => {
  const policy = makeLedger().policy;
  for (const license of [
    "AGPL-3.0",
    "GPL-3.0-or-later",
    "LGPL-2.1",
    "GNU AGPL v3",
  ])
    assert.equal(isDeniedLicense(license, policy), true, license);
  for (const license of ["MIT", "Apache-2.0", "ISC", "BSD-3-Clause"])
    assert.equal(isDeniedLicense(license, policy), false, license);
  assert.equal(isAllowedLicense("MIT", policy), true);
  assert.equal(isAllowedLicense("MPL-2.0", policy), false);
});

test("R-OSS: zero isolated components passes", () => {
  assert.deepEqual(evaluateOssAttributions([], makeLedger()), []);
});

test("R-OSS: a correctly attributed MIT component passes", () => {
  const ledger = withRecords(makeLedger(), [makeRecord()]);
  assert.deepEqual(evaluateOssAttributions(["example-lib"], ledger), []);
});

test("R-OSS: an unregistered oss directory fails", () => {
  const ledger = withRecords(makeLedger(), [makeRecord()]);
  assert.match(
    evaluateOssAttributions(["rogue-lib"], ledger).join("\n"),
    /missing attribution/,
  );
});

test("R-OSS: non-permissive licenses fail at ledger level", () => {
  for (const license of ["AGPL-3.0", "GPL-3.0", "LGPL-3.0"]) {
    const ledger = withRecords(makeLedger(), [makeRecord({ license })]);
    assert.match(
      evaluateOssAttributions(["example-lib"], ledger).join("\n"),
      /non-permissive/,
    );
  }
});

test("R-OSS: restricted AGPL/LGPL projects must never be vendored", () => {
  const ledger = withRecords(
    makeLedger(),
    [],
    [
      makeRecord({
        name: "CodexPlusPlus",
        license: "AGPL-3.0",
        integrationType: "inspired",
        usedInModules: [],
      }),
    ],
  );
  const issues = evaluateOssAttributions(["CodexPlusPlus"], ledger).join("\n");
  assert.match(issues, /copying or bundling/);
  assert.match(issues, /non-permissive/);
});

test("R-OSS: inspired-only records may not place source under oss/", () => {
  const ledger = withRecords(makeLedger(), [
    makeRecord({ integrationType: "inspired" }),
  ]);
  assert.match(
    evaluateOssAttributions(["example-lib"], ledger).join("\n"),
    /must not place source/,
  );
});

test("R-OSS: licenses outside the allowlist are rejected", () => {
  const ledger = withRecords(makeLedger(), [
    makeRecord({ license: "MPL-2.0" }),
  ]);
  assert.match(
    evaluateOssAttributions(["example-lib"], ledger).join("\n"),
    /outside policy.allowedLicenses/,
  );
});

test("R-OSS: vendored entries must cite an oss directory", () => {
  const ledger = withRecords(makeLedger(), [
    makeRecord({ usedInModules: ["vendor/somewhere"] }),
  ]);
  assert.match(
    evaluateOssAttributions([], ledger).join("\n"),
    /must cite src\/integrations\/oss\/<dir>/,
  );
});

test("R-OSS: directory matching accepts explicit usedInModules paths", () => {
  assert.equal(
    matchesOssDir(makeRecord({ name: "different" }), "example-lib", ROOT),
    true,
  );
  assert.equal(matchesOssDir(makeRecord(), "other-lib", ROOT), false);
});

test("R-OSS: the shipped ledger holds the first batch and the A2 SDK API attribution", () => {
  const ledger = JSON.parse(
    fs.readFileSync(path.resolve(ATTRIBUTIONS_FILE), "utf8"),
  );
  assert.deepEqual(checkAttributionLedger(ledger), []);
  assert.equal(ledger.attributions.length, 4);
  assert.equal(ledger.restrictedReferences.length, 4);
  assert.ok(
    ledger.attributions.every((entry) => entry.license === "MIT"),
    "first batch must be MIT inspired records",
  );
  const sdk = ledger.attributions.find(
    (entry) =>
      entry.name === "modelcontextprotocol/typescript-sdk (A2 API reuse)",
  );
  assert.equal(sdk?.author, "Anthropic, PBC");
  assert.equal(sdk?.integrationType, "inspired");
  assert.equal(
    sdk?.repoUrl,
    "https://github.com/modelcontextprotocol/typescript-sdk",
  );
});

test("R-OSS: the shipped LobeHub attribution permits inspiration only", () => {
  const ledger = JSON.parse(
    fs.readFileSync(path.resolve(ATTRIBUTIONS_FILE), "utf8"),
  );
  const entry = ledger.restrictedReferences.find(
    (record: { name: string }) => record.name === "LobeHub",
  );
  assert.equal(entry?.integrationType, "inspired");
  assert.equal(isAllowedLicense(entry.license, ledger.policy), false);
  assert.match(
    evaluateOssAttributions(["lobehub"], ledger).join("\n"),
    /clean-room reimplementation only/,
  );
  for (const integrationType of ["vendored", "adapter"]) {
    entry.integrationType = integrationType;
    assert.match(
      evaluateOssAttributions([], ledger).join("\n"),
      /LobeHub: restricted reference must stay inspired/,
    );
  }
});

test("R-OSS: filesystem gate passes for an attributed MIT component", () => {
  const root = makeTempRepo([makeRecord()]);
  try {
    const result = checkOssAttributions(root);
    assert.equal(result.scanned, 1);
    assert.deepEqual(result.issues, []);
  } finally {
    cleanup(root);
  }
});

test("R-OSS: filesystem gate fails when attribution is missing", () => {
  const root = makeTempRepo([]);
  try {
    assert.match(
      checkOssAttributions(root).issues.join("\n"),
      /missing attribution/,
    );
  } finally {
    cleanup(root);
  }
});

test("R-OSS: filesystem gate fails for an AGPL component", () => {
  const root = makeTempRepo([makeRecord({ license: "AGPL-3.0" })]);
  try {
    assert.match(
      checkOssAttributions(root).issues.join("\n"),
      /non-permissive/,
    );
  } finally {
    cleanup(root);
  }
});

test("R-OSS: a missing ledger file fails the gate", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "kk-oss-gate-"));
  try {
    assert.match(
      checkOssAttributions(root).issues.join("\n"),
      /missing attribution ledger/,
    );
  } finally {
    cleanup(root);
  }
});

test("R-OSS: loose source files under the oss root are rejected", () => {
  const root = makeTempRepo([makeRecord()]);
  try {
    fs.writeFileSync(path.join(root, ROOT, "stray.ts"), "export {};\n");
    assert.match(
      checkOssAttributions(root).issues.join("\n"),
      /named component directory/,
    );
  } finally {
    cleanup(root);
  }
});
