/**
 * R-OSS 开源署名与许可归属硬门禁（TASK-OSS-GOVERNANCE-RULE-20261111）。
 *
 * 事实源：config/oss-attributions.json。隔离引入目录 src/integrations/oss/
 * 下每出现一个组件目录，必须能在台账里找到唯一、宽松许可、非 inspired 的
 * 署名记录；缺失署名或出现 AGPL/GPL/LGPL 一律判失败。
 *
 * 本模块只做只读校验，纯函数导出供单测使用，不改任何产品源码。
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const ATTRIBUTIONS_FILE = "config/oss-attributions.json";
export const DEFAULT_VENDORED_ROOT = "src/integrations/oss";
export const INTEGRATION_TYPES = Object.freeze([
  "vendored",
  "adapter",
  "inspired",
]);
export const REQUIRED_FIELDS = Object.freeze([
  "name",
  "author",
  "repoUrl",
  "license",
  "integrationType",
  "usedInModules",
  "note",
]);

const DENIED_LICENSE_FAMILY =
  /AGPL|LGPL|GPL|GNU\s+(?:AFFERO\s+|LESSER\s+|LIBRARY\s+)?GENERAL\s+PUBLIC\s+LICENSE/i;
const PERMISSIVE_LICENSE_TEXT =
  /Permission is hereby granted, free of charge|MIT License|Apache License,\s*Version 2\.0|BSD (?:2|3)-Clause|ISC License/i;
const CODE_FILE = /\.(?:ts|tsx|js|jsx|mjs|cjs|mts|cts)$/i;

/** SPDX 许可是否属于传染性家族；白名单之外的写法同样按家族前缀拦截。 */
export function isDeniedLicense(license, policy = {}) {
  const value = String(license ?? "").trim();
  const explicit = Array.isArray(policy.deniedLicenses)
    ? policy.deniedLicenses
    : [];
  if (
    explicit.some((item) => String(item).toUpperCase() === value.toUpperCase())
  )
    return true;
  return DENIED_LICENSE_FAMILY.test(value);
}

/** 只有 policy.allowedLicenses 精确命中的许可才允许隔离引入。 */
export function isAllowedLicense(license, policy = {}) {
  const value = String(license ?? "").trim();
  const allowed = Array.isArray(policy.allowedLicenses)
    ? policy.allowedLicenses
    : [];
  return allowed.some(
    (item) => String(item).toUpperCase() === value.toUpperCase(),
  );
}

function slug(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/\(.*?\)/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** 目录可由 usedInModules 显式指向，或由组件名与目录名归一化后匹配。 */
export function matchesOssDir(record, dir, vendoredRoot) {
  const prefix = `${vendoredRoot}/${dir}`;
  const paths = Array.isArray(record.usedInModules) ? record.usedInModules : [];
  if (
    paths.some(
      (item) =>
        typeof item === "string" &&
        (item === prefix || item.startsWith(`${prefix}/`)),
    )
  )
    return true;
  return slug(record.name) === slug(dir);
}

/** 台账自身的结构与许可红线校验，不依赖文件系统。 */
export function checkAttributionLedger(ledger) {
  const issues = [];
  if (!ledger || typeof ledger !== "object" || Array.isArray(ledger))
    return [`${ATTRIBUTIONS_FILE}: ledger must be a JSON object`];
  if (ledger.version !== 1)
    issues.push(`${ATTRIBUTIONS_FILE}: unsupported ledger version`);
  const policy = ledger.policy;
  if (!policy || typeof policy !== "object" || Array.isArray(policy)) {
    issues.push(`${ATTRIBUTIONS_FILE}: missing policy object`);
    return issues;
  }
  if (typeof policy.vendoredRoot !== "string" || !policy.vendoredRoot.trim())
    issues.push(`${ATTRIBUTIONS_FILE}: policy.vendoredRoot must be a path`);
  if (
    !Array.isArray(policy.allowedLicenses) ||
    policy.allowedLicenses.length === 0 ||
    policy.allowedLicenses.some((item) => typeof item !== "string")
  )
    issues.push(
      `${ATTRIBUTIONS_FILE}: policy.allowedLicenses must be a non-empty string array`,
    );
  if (
    !Array.isArray(policy.integrationTypes) ||
    INTEGRATION_TYPES.some((type) => !policy.integrationTypes.includes(type))
  )
    issues.push(
      `${ATTRIBUTIONS_FILE}: policy.integrationTypes must contain vendored, adapter and inspired`,
    );
  if (
    !Array.isArray(policy.isolatableIntegrationTypes) ||
    policy.isolatableIntegrationTypes.length === 0 ||
    policy.isolatableIntegrationTypes.some(
      (item) => !INTEGRATION_TYPES.includes(item),
    )
  )
    issues.push(
      `${ATTRIBUTIONS_FILE}: policy.isolatableIntegrationTypes must list vendored/adapter`,
    );

  const names = new Set();
  for (const key of ["attributions", "restrictedReferences"]) {
    const records = ledger[key];
    if (!Array.isArray(records)) {
      issues.push(`${ATTRIBUTIONS_FILE}: ${key} must be an array`);
      continue;
    }
    records.forEach((record, index) => {
      const label = `${ATTRIBUTIONS_FILE}: ${key}[${index}]`;
      if (!record || typeof record !== "object" || Array.isArray(record)) {
        issues.push(`${label}: must be an object`);
        return;
      }
      for (const field of REQUIRED_FIELDS) {
        if (field === "usedInModules") {
          if (
            !Array.isArray(record.usedInModules) ||
            record.usedInModules.some((item) => typeof item !== "string")
          )
            issues.push(`${label}.usedInModules: must be a string array`);
        } else if (typeof record[field] !== "string" || !record[field].trim()) {
          issues.push(`${label}.${field}: must be a non-empty string`);
        }
      }
      if (typeof record.name === "string" && record.name.trim()) {
        const name = record.name.trim().toLowerCase();
        if (names.has(name))
          issues.push(`${label}: duplicate name ${record.name}`);
        names.add(name);
      }
      if (
        typeof record.integrationType === "string" &&
        !INTEGRATION_TYPES.includes(record.integrationType)
      )
        issues.push(
          `${label}: invalid integrationType ${record.integrationType}`,
        );
      if (
        typeof record.repoUrl === "string" &&
        !/^https:\/\//i.test(record.repoUrl)
      )
        issues.push(`${label}.repoUrl: must be an https URL`);
    });
  }
  return issues;
}

/**
 * 核心判定（纯函数）：台账结构 → 台账级许可红线 → 目录级署名与许可。
 * @param {string[]} entries src/integrations/oss/ 下的一级组件目录名
 */
export function evaluateOssAttributions(entries, ledger, options = {}) {
  const issues = checkAttributionLedger(ledger);
  if (issues.length) return issues;
  const policy = ledger.policy;
  const vendoredRoot =
    options.vendoredRoot ?? policy.vendoredRoot ?? DEFAULT_VENDORED_ROOT;
  const isolatable = policy.isolatableIntegrationTypes;
  const records = [
    ...ledger.attributions.map((record) => ({ record, restricted: false })),
    ...ledger.restrictedReferences.map((record) => ({
      record,
      restricted: true,
    })),
  ];

  // 台账级：任何可隔离引入的记录必须宽松许可，且显式指向 oss/ 目录。
  for (const { record, restricted } of records) {
    const label = `${ATTRIBUTIONS_FILE}: ${record.name}`;
    if (restricted && isolatable.includes(record.integrationType))
      issues.push(
        `${label}: restricted reference must stay inspired, never vendored/adapter`,
      );
    if (!isolatable.includes(record.integrationType)) continue;
    if (isDeniedLicense(record.license, policy))
      issues.push(
        `${label}: non-permissive license ${record.license} must not be vendored`,
      );
    else if (!isAllowedLicense(record.license, policy))
      issues.push(
        `${label}: license ${record.license} is outside policy.allowedLicenses`,
      );
    if (
      !record.usedInModules.some(
        (item) => item === vendoredRoot || item.startsWith(`${vendoredRoot}/`),
      )
    )
      issues.push(
        `${label}: vendored entry must cite ${vendoredRoot}/<dir> in usedInModules`,
      );
  }

  // 目录级：oss/ 下每个组件目录必须有唯一、宽松许可、非 inspired 的署名。
  for (const dir of entries) {
    const target = `${vendoredRoot}/${dir}`;
    const matches = records.filter(({ record }) =>
      matchesOssDir(record, dir, vendoredRoot),
    );
    if (matches.length === 0) {
      issues.push(
        `${target}: missing attribution entry in ${ATTRIBUTIONS_FILE}`,
      );
      continue;
    }
    if (matches.length > 1) {
      issues.push(
        `${target}: ambiguous attribution (${matches.length} matching records)`,
      );
      continue;
    }
    const { record, restricted } = matches[0];
    if (restricted)
      issues.push(
        `${target}: ${record.name} is ${record.license}; copying or bundling its source is forbidden, clean-room reimplementation only`,
      );
    if (isDeniedLicense(record.license, policy))
      issues.push(
        `${target}: non-permissive license ${record.license}; AGPL/GPL/LGPL must stay clean-room inspired`,
      );
    else if (!isAllowedLicense(record.license, policy))
      issues.push(
        `${target}: license ${record.license} is outside policy.allowedLicenses`,
      );
    if (!isolatable.includes(record.integrationType))
      issues.push(
        `${target}: ${record.integrationType} records must not place source under ${vendoredRoot}`,
      );
  }
  return issues;
}

/** 列出隔离根下的一级组件目录；目录不存在视为零引入。 */
export function listOssDirs(root, vendoredRoot = DEFAULT_VENDORED_ROOT) {
  const base = path.join(root, vendoredRoot);
  if (!fs.existsSync(base)) return [];
  return fs
    .readdirSync(base, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, "en"));
}

function findLicenseFile(dirPath) {
  for (const name of ["LICENSE", "LICENSE.md", "LICENSE.txt"]) {
    const candidate = path.join(dirPath, name);
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function checkSingleVendorDir(root, relDir, ledger) {
  const issues = [];
  const policy = ledger.policy;
  const fullDir = path.join(root, relDir);
  if (!fs.existsSync(fullDir)) {
    return [`${relDir}: declared vendor directory is missing`];
  }
  const pkgPath = path.join(fullDir, "package.json");
  if (!fs.existsSync(pkgPath)) {
    issues.push(`${relDir}: missing package.json in vendor directory`);
  } else {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
      if (typeof pkg.license === "string" && pkg.license.trim()) {
        if (isDeniedLicense(pkg.license, policy)) {
          issues.push(
            `${relDir}: denied license ${pkg.license} in package.json`,
          );
        } else if (!isAllowedLicense(pkg.license, policy)) {
          issues.push(
            `${relDir}: license ${pkg.license} is outside policy.allowedLicenses`,
          );
        }
      }
    } catch (error) {
      issues.push(`${relDir}: invalid package.json (${error.message})`);
    }
  }
  const licenseFile = findLicenseFile(fullDir);
  if (!licenseFile) {
    issues.push(`${relDir}: missing LICENSE file in vendor directory`);
  } else {
    const text = fs.readFileSync(licenseFile, "utf8");
    if (DENIED_LICENSE_FAMILY.test(text)) {
      issues.push(`${relDir}: LICENSE contains denied copyleft terms`);
    } else if (!PERMISSIVE_LICENSE_TEXT.test(text)) {
      issues.push(`${relDir}: LICENSE lacks recognized permissive terms`);
    }
  }
  const attributed = (ledger.attributions ?? []).some(
    (record) =>
      Array.isArray(record.usedInModules) &&
      record.usedInModules.includes(relDir) &&
      !isDeniedLicense(record.license, policy) &&
      isAllowedLicense(record.license, policy),
  );
  if (!attributed) {
    issues.push(
      `${relDir}: missing permissive attribution record citing ${relDir} in ${ATTRIBUTIONS_FILE}`,
    );
  }
  return issues;
}

/** 校验 policy.vendorDirectories 下各第三方隔离目录的许可文本、package.json 与台账署名。 */
export function checkVendorDirectories(root, ledger) {
  const vendorDirs = ledger?.policy?.vendorDirectories;
  if (!Array.isArray(vendorDirs) || vendorDirs.length === 0) return [];
  const issues = [];
  for (const relDir of vendorDirs) {
    if (typeof relDir !== "string" || !relDir.trim()) {
      issues.push(
        `${ATTRIBUTIONS_FILE}: vendorDirectories entries must be strings`,
      );
      continue;
    }
    issues.push(...checkSingleVendorDir(root, normalizeRel(relDir), ledger));
  }
  return issues;
}

function normalizeRel(value) {
  return value.replaceAll("\\", "/").replace(/\/+$/, "");
}

/** 供 scripts/check-governance.mjs 与独立 CLI 共用的只读检查。 */
export function checkOssAttributions(root = process.cwd(), options = {}) {
  const file = path.join(root, ATTRIBUTIONS_FILE);
  if (!fs.existsSync(file))
    return {
      scanned: 0,
      issues: [`${ATTRIBUTIONS_FILE}: missing attribution ledger`],
    };
  let ledger;
  try {
    ledger = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    return {
      scanned: 0,
      issues: [`${ATTRIBUTIONS_FILE}: invalid JSON (${error.message})`],
    };
  }
  const vendoredRoot =
    options.vendoredRoot ??
    (typeof ledger?.policy?.vendoredRoot === "string"
      ? ledger.policy.vendoredRoot
      : DEFAULT_VENDORED_ROOT);
  const dirs = listOssDirs(root, vendoredRoot);
  const issues = [
    ...evaluateOssAttributions(dirs, ledger, { vendoredRoot }),
    ...checkVendorDirectories(root, ledger),
  ];
  const base = path.join(root, vendoredRoot);
  if (fs.existsSync(base)) {
    for (const entry of fs.readdirSync(base, { withFileTypes: true })) {
      if (entry.isFile() && CODE_FILE.test(entry.name))
        issues.push(
          `${vendoredRoot}/${entry.name}: source must live in a named component directory with attribution`,
        );
    }
  }
  const vendorCount = Array.isArray(ledger?.policy?.vendorDirectories)
    ? ledger.policy.vendorDirectories.length
    : 0;
  return { scanned: dirs.length + vendorCount, issues };
}

function parseRoot(args) {
  const index = args.indexOf("--root");
  if (index === -1) return process.cwd();
  const value = args[index + 1];
  if (!value)
    throw new Error(
      "Usage: node scripts/governance/oss-attributions.mjs [--root <dir>]",
    );
  return path.resolve(value);
}

function main() {
  try {
    const { scanned, issues } = checkOssAttributions(
      parseRoot(process.argv.slice(2)),
    );
    issues.forEach((issue) => console.error(issue));
    console.log(
      `OSS attributions: ${scanned} isolated components, ${issues.length} violations.`,
    );
    process.exitCode = issues.length ? 1 : 0;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main();
