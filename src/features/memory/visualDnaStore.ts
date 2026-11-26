import { invoke, isTauri } from "@tauri-apps/api/core";
import {
  createInitialVisualDnaProfile,
  visualDnaProfileSchema,
  type VisualDnaProfile,
  type VisualDnaRule,
} from "../../../packages/creation-contracts/index.ts";
import {
  applyApprovedEvolutionCandidate,
  rollbackVisualDnaProfile,
  type VisualEvolutionApproval,
  type VisualEvolutionCandidate,
} from "../../domain/visualEvolution.ts";
import { MemoryConflictError } from "./storage.ts";

export interface VisualDnaDriver {
  read(): Promise<string | null>;
  write(
    serializedData: string,
    expectedSerialized: string | null,
  ): Promise<void>;
}

const desktopDriver: VisualDnaDriver = {
  async read() {
    if (!isTauri()) throw new Error("视觉基因本地档案仅在桌面可用。");
    return invoke("visual_dna_read");
  },
  async write(serializedData, expectedSerialized) {
    if (!isTauri()) throw new Error("视觉基因本地档案仅在桌面可用。");
    try {
      await invoke("visual_dna_write", { serializedData, expectedSerialized });
    } catch (error) {
      if (String(error).includes("MEMORY_CONFLICT"))
        throw new MemoryConflictError();
      throw error;
    }
  },
};

function checkedProfile(input: unknown): VisualDnaProfile {
  const profile = visualDnaProfileSchema.parse(input);
  if (
    [profile.rules, ...profile.history.map(({ rules }) => rules)].some(
      (rules) => rules.some(({ scope }) => scope === "task_ephemeral"),
    )
  )
    throw new Error("任务临时规则不能写入视觉基因档案。");
  return profile;
}

function decode(raw: string): VisualDnaProfile {
  try {
    return checkedProfile(JSON.parse(raw));
  } catch {
    throw new Error("视觉基因档案格式无效，原文件已保留。");
  }
}

function systemRules(rules: readonly VisualDnaRule[]) {
  return rules
    .filter((rule) => rule.scope === "system_safety")
    .sort((left, right) => left.id.localeCompare(right.id));
}

export function createVisualDnaStore(driver: VisualDnaDriver = desktopDriver) {
  async function read() {
    const raw = await driver.read();
    return raw === null ? null : decode(raw);
  }

  async function change(
    expectedRevision: number,
    apply: (current: VisualDnaProfile) => VisualDnaProfile,
  ) {
    const raw = await driver.read();
    if (raw === null) throw new Error("请先初始化视觉基因档案。");
    const current = decode(raw);
    if (current.revision !== expectedRevision) throw new MemoryConflictError();
    const next = checkedProfile(apply(structuredClone(current)));
    if (
      JSON.stringify(systemRules(current.rules)) !==
      JSON.stringify(systemRules(next.rules))
    )
      throw new Error("系统视觉规则只读。");
    await driver.write(JSON.stringify(next), raw);
    return next;
  }

  return {
    read,
    async initialize() {
      const existing = await read();
      if (existing) return existing;
      const initial = createInitialVisualDnaProfile(new Date().toISOString());
      try {
        await driver.write(JSON.stringify(initial), null);
        return initial;
      } catch (error) {
        if (!(error instanceof MemoryConflictError)) throw error;
        const winner = await read();
        if (!winner) throw error;
        return winner;
      }
    },
    updateRules(
      expectedRevision: number,
      edit: (rules: VisualDnaRule[]) => VisualDnaRule[],
    ) {
      return change(expectedRevision, (current) => {
        const updatedAt = new Date().toISOString();
        const previous = structuredClone(current.rules);
        return {
          ...current,
          revision: current.revision + 1,
          updatedAt,
          rules: edit(current.rules),
          history: [
            ...current.history,
            {
              revision: current.revision,
              savedAt: updatedAt,
              reason: "手动编辑视觉规则",
              rules: previous,
            },
          ].slice(-20),
        };
      });
    },
    rollback(expectedRevision: number, targetRevision: number) {
      return change(expectedRevision, (current) =>
        rollbackVisualDnaProfile(current, targetRevision),
      );
    },
    promote(
      expectedRevision: number,
      candidate: VisualEvolutionCandidate,
      approval: VisualEvolutionApproval,
    ) {
      return change(expectedRevision, (current) =>
        applyApprovedEvolutionCandidate(current, candidate, approval),
      );
    },
  };
}
