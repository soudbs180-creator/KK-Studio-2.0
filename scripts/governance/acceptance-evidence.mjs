const ROUND_FILE = /^round-([1-9][0-9]*)\.json$/;
const PLATFORMS = new Set(["browser", "desktop", "mobile", "cli"]);
const EVIDENCE_EXTENSIONS = {
  screenshot: /\.(png|jpe?g)$/i,
  recording: /\.(webm|mp4)$/i,
  "runtime-log": /\.(log|txt)$/i,
};
const PROGRAMMATIC_GATES = [
  /(?:^|\s)(?:npm|pnpm|yarn)(?:\s+--?[\w-]+)*\s+(?:run(?:\s+--?[\w-]+)*\s+)?(?:test|ci|lint|type-?check|verify|build|(?!delivery:check\b)[\w:-]+:(?:check|lint|consistency|completeness))\b/i,
  /(?:^|\s)(?:node\b[^\r\n]*\s--test\b|node\s+(?:\.[\\/])?scripts[\\/](?:governance[\\/])?check-(?!delivery\.mjs\b)[\w-]+\.mjs\b|(?:npx\s+)?(?:eslint|vitest|jest|tsc|prettier|playwright\s+test)\b|cargo\s+(?:test|clippy|check)\b)/i,
  /(?:^|\s)(?:gh(?:\.exe)?\s+(?:run|workflow|pr\s+checks)\b|(?:CI|GitHub Actions)\s+(?:job|workflow|summary|status|conclusion)\b)/i,
  /(?:\bgh(?:\.exe)?\s+api\b[^\r\n]*|\b(?:api\.)?github\.com\/[^\s"']*)\/(?:actions|check-runs|check-suites)\b/i,
];
const TEST_OUTPUT =
  /^(?:TAP version \d+|ℹ (?:tests|suites|pass|fail) \d+|(?:Test Files|Tests)\s+\d+ passed|.*error TS\d+:|(?:CI|GitHub Actions)\s+(?:status|summary|conclusion)\b|\s*\{\s*"(?:conclusion|workflowName|workflowRun)"\s*:)/im;
const VIRTUAL_DEVICE =
  /\b(?:emulat\w*|simulat\w*|virtual device|avd)\b|模拟器|模拟设备/i;
const EMULATED_ENTRY =
  /(?:^|\s)(?:emulator|simulator|emulation)\b|\b(?:emulated|simulated) (?:device|viewport)\b|模拟器|模拟设备/i;

function isProgrammaticGate(command) {
  return PROGRAMMATIC_GATES.some((pattern) => pattern.test(command));
}

function humanText(value) {
  return (
    typeof value === "string" &&
    !!value.trim() &&
    !/^(?:[-–—]+|<[^>]+>|tbd|todo|n\/a|待补|略)$/i.test(value.trim())
  );
}

function evidenceType(value) {
  return typeof value === "string" && Object.hasOwn(EVIDENCE_EXTENSIONS, value);
}

function readTree(git, revision, directory) {
  const entries = git(["ls-tree", "-r", "-l", "-z", revision, "--", directory]);
  const files = new Map();
  for (const entry of entries.split("\0").filter(Boolean)) {
    const tab = entry.indexOf("\t");
    const name = entry.slice(tab + 1).slice(directory.length + 1);
    const [mode, , oid, size] = entry.slice(0, tab).split(/\s+/);
    files.set(name, { mode, oid, size: Number(size) });
  }
  return files;
}

function checkRoundHistory(git, base, head, prefix) {
  const changes = git([
    "log",
    "--format=%x00commit%x00%H",
    "--name-status",
    "-z",
    "--no-renames",
    "--full-history",
    "--diff-merges=first-parent",
    "--topo-order",
    "--reverse",
    base + ".." + head,
    "--",
    prefix + "/",
  ])
    .split("\0")
    .filter(Boolean);
  const additions = new Map();
  const issues = [];
  let commit;
  for (let index = 0; index < changes.length; index += 2) {
    const status = changes[index].trim();
    const value = changes[index + 1];
    if (status === "commit") {
      commit = value;
    } else if (status === "A") {
      if (!additions.has(value)) additions.set(value, commit);
    } else {
      issues.push(
        value + ": submitted round evidence is immutable; append a new round.",
      );
    }
  }
  for (const [file, addedAt] of additions) {
    const round = /^round-([1-9][0-9]*)\//.exec(file.slice(prefix.length + 1));
    if (
      round &&
      additions.get(prefix + "/round-" + round[1] + ".json") !== addedAt
    ) {
      issues.push(
        file +
          ": submitted round evidence is immutable; commit the JSON and attachments together.",
      );
    }
  }
  return issues;
}

function hasEvidenceContent(type, bytes) {
  if (type === "runtime-log") {
    const log = bytes.toString("utf8");
    return (
      !!log.trim() &&
      !TEST_OUTPUT.test(log) &&
      !log
        .split(/\r?\n/)
        .some((line) => /^>\s/.test(line) && isProgrammaticGate(line))
    );
  }
  if (type === "screenshot") {
    return (
      bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")) ||
      bytes.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex"))
    );
  }
  return (
    bytes.subarray(0, 4).equals(Buffer.from("1a45dfa3", "hex")) ||
    bytes.subarray(4, 8).toString("ascii") === "ftyp"
  );
}

function hasObservableCase(entry) {
  return (
    typeof entry?.id === "string" &&
    /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(entry.id) &&
    PLATFORMS.has(entry.platform) &&
    ["entryPoint", "action", "expected", "observed"].every((key) =>
      humanText(entry[key]),
    ) &&
    !isProgrammaticGate(entry.entryPoint) &&
    ["pass", "fail", "uncertain"].includes(entry.status)
  );
}

function isPhysicalMobileCase({ platform, device, entryPoint }) {
  return (
    platform !== "mobile" ||
    (humanText(device?.model) &&
      humanText(device?.os) &&
      !VIRTUAL_DEVICE.test(device.model + " " + device.os) &&
      !EMULATED_ENTRY.test(entryPoint))
  );
}

function hasRequiredEvidenceTypes({ platform, requiredEvidence, evidence }) {
  return (
    Array.isArray(requiredEvidence) &&
    requiredEvidence.length > 0 &&
    requiredEvidence.every(evidenceType) &&
    new Set(requiredEvidence).size === requiredEvidence.length &&
    Array.isArray(evidence) &&
    (platform === "cli"
      ? requiredEvidence.includes("runtime-log")
      : requiredEvidence.some(
          (type) => type === "screenshot" || type === "recording",
        ))
  );
}

function inspectCase(entry, round, files, readBlob, label) {
  if (!hasObservableCase(entry)) {
    return {
      invalid:
        label +
        ": case requires stable id, live platform and observable action, expectation and result; unit/typecheck/lint/CI gates are auxiliary only.",
    };
  }
  if (!isPhysicalMobileCase(entry)) {
    return {
      invalid:
        label +
        ": mobile acceptance requires a physical device; record its model and OS. Use browser for an emulated viewport.",
    };
  }
  const { requiredEvidence, evidence } = entry;
  if (!hasRequiredEvidenceTypes(entry)) {
    return {
      invalid:
        label +
        ": requiredEvidence must request runtime-log for CLI or screenshot/recording for UI; evidence must be an array of live artifacts.",
    };
  }
  const covered = new Set();
  for (const item of evidence) {
    if (
      !evidenceType(item?.type) ||
      typeof item.file !== "string" ||
      !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(item.file) ||
      !EVIDENCE_EXTENSIONS[item.type].test(item.file)
    ) {
      return {
        invalid:
          label +
          ": invalid evidence type or file; unit/typecheck/lint/CI gates are auxiliary only.",
      };
    }
    const file = files.get("round-" + round + "/" + item.file);
    if (
      file?.mode === "100644" &&
      file.size > 0 &&
      hasEvidenceContent(item.type, readBlob(file.oid))
    ) {
      covered.add(item.type);
    }
  }
  const missing = requiredEvidence.filter((type) => !covered.has(type));
  return {
    status: missing.length ? "uncertain" : entry.status,
    missing,
  };
}

function checkRoundFiles(previous, current, prefix) {
  const issues = [];
  for (const [name, file] of previous) {
    const next = current.get(name);
    if (next?.oid !== file.oid || next.mode !== file.mode) {
      issues.push(
        prefix +
          "/" +
          name +
          ": submitted round evidence is immutable; append a new round.",
      );
    }
  }
  for (const name of current.keys()) {
    if (ROUND_FILE.test(name)) continue;
    const match = /^round-([1-9][0-9]*)\/[a-zA-Z0-9][a-zA-Z0-9._-]*$/.exec(
      name,
    );
    if (!match || !current.has("round-" + match[1] + ".json")) {
      issues.push(
        prefix + "/" + name + ": evidence must belong to a declared round.",
      );
    } else if (
      previous.has("round-" + match[1] + ".json") &&
      !previous.has(name)
    ) {
      issues.push(
        prefix +
          "/" +
          name +
          ": submitted round evidence is immutable; append a new round.",
      );
    }
  }
  return issues;
}

function checkCases(rounds, prefix, current, readBlob) {
  const issues = [];
  const latest = new Map();
  for (const round of rounds) {
    const filename = "round-" + round + ".json";
    const label = prefix + "/" + filename;
    let record;
    try {
      const file = current.get(filename);
      if (file.mode !== "100644") throw new Error("expected a regular file");
      record = JSON.parse(readBlob(file.oid).toString("utf8"));
    } catch (error) {
      issues.push(label + ": invalid round JSON (" + error.message + ").");
      continue;
    }
    if (
      record?.round !== round ||
      !Array.isArray(record.cases) ||
      !record.cases.length
    ) {
      issues.push(
        label + ": round must match filename and cases must be non-empty.",
      );
      continue;
    }
    const seen = new Set();
    for (const entry of record.cases) {
      const caseLabel =
        label +
        " case " +
        (typeof entry?.id === "string" ? entry.id : "(missing id)");
      const result = inspectCase(entry, round, current, readBlob, caseLabel);
      if (result.invalid || seen.has(entry.id)) {
        issues.push(result.invalid || caseLabel + ": duplicate case id.");
        continue;
      }
      seen.add(entry.id);
      const prior = latest.get(entry.id);
      if (
        prior &&
        (prior.platform !== entry.platform ||
          prior.requiredEvidence.some(
            (type) => !entry.requiredEvidence.includes(type),
          ))
      ) {
        issues.push(
          caseLabel +
            ": a rerun cannot drop required evidence or change the acceptance platform.",
        );
      }
      latest.set(entry.id, {
        ...result,
        label: caseLabel,
        platform: entry.platform,
        requiredEvidence: entry.requiredEvidence,
      });
    }
  }
  for (const { status, missing, label } of latest.values()) {
    if (status !== "pass") {
      issues.push(
        label +
          ": " +
          status +
          (missing.length
            ? "; missing valid evidence: " + missing.join(", ")
            : ""),
      );
    }
  }
  return issues;
}

export function checkAcceptancePackage(
  directory,
  { isNew, base, head, git, readBlob },
) {
  const prefix = directory + "/acceptance";
  const previous = readTree(git, base, prefix);
  const current = readTree(git, head, prefix);
  if (!isNew && !previous.size) {
    return current.size
      ? [
          prefix +
            ": legacy verification packages cannot be backfilled with acceptance rounds.",
        ]
      : checkRoundHistory(git, base, head, prefix);
  }

  const issues = [
    ...checkRoundFiles(previous, current, prefix),
    ...checkRoundHistory(git, base, head, prefix),
  ];
  const rounds = [...current.keys()]
    .map((name) => ROUND_FILE.exec(name))
    .filter(Boolean)
    .map((match) => Number(match[1]))
    .sort((a, b) => a - b);
  if (!rounds.length || !rounds.every((round, index) => round === index + 1)) {
    issues.push(
      prefix + ": expected consecutive round-N.json records starting at 1.",
    );
    return issues;
  }
  return [
    ...new Set([...issues, ...checkCases(rounds, prefix, current, readBlob)]),
  ];
}
