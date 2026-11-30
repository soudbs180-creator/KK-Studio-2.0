/**
 * 记忆设置页 React hook：审阅、编辑、删除及手动 Codex 提炼。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { MemoryAgentPort } from "../../../packages/creation-contracts/index.ts";
import { memoryService } from "./index.ts";
import { completedAssistantReply } from "./reply.ts";
import type { MemoryStoreFile, MemoryType } from "./types.ts";

const EXTRACT_INSTRUCTION =
  "请从本次对话中提炼关于用户稳定偏好的 3~5 条事实，每行一条，以「记忆：」开头，不要输出其他内容。";

function waitForAssistantReply(
  agentConnection: MemoryAgentPort,
  clientMessageId: string,
  threadId: string,
  isCurrent: () => boolean,
  timeoutMs = 120_000,
): Promise<{ text: string; turnId: string } | null> {
  return new Promise((resolve) => {
    const start = Date.now();
    const timer = window.setInterval(() => {
      if (!isCurrent()) {
        window.clearInterval(timer);
        resolve(null);
        return;
      }
      const state = agentConnection.getState();
      const receipt = state.lastTurnReceipt;
      if (
        receipt?.clientMessageId === clientMessageId &&
        receipt.threadId === threadId
      ) {
        const reply =
          receipt.status === "completed"
            ? completedAssistantReply(
                state.messages,
                clientMessageId,
                threadId,
                state.sending,
                state.conversation?.status,
                receipt.turnId,
              )
            : null;
        if (reply || receipt.status === "failed") {
          window.clearInterval(timer);
          resolve(reply ? { text: reply, turnId: receipt.turnId } : null);
          return;
        }
      }
      if (Date.now() - start >= timeoutMs) {
        window.clearInterval(timer);
        resolve(null);
      }
    }, 300);
  });
}

export interface UseMemoryOptions {
  activeChat?: { id?: string; isTemporary?: boolean } | null;
  projectId?: string;
  isTemporary?: boolean;
  namespace?: string;
}

export function useMemory(
  onFeedback: (message: string) => void,
  agentConnection: MemoryAgentPort,
  options?: UseMemoryOptions | boolean | null,
) {
  const feedbackRef = useRef(onFeedback);
  feedbackRef.current = onFeedback;
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const agentRef = useRef(agentConnection);
  agentRef.current = agentConnection;
  const namespace =
    typeof options === "object" ? (options?.namespace ?? "global") : "global";
  const projectId =
    typeof options === "object" ? options?.projectId : undefined;
  const chatId =
    typeof options === "object" ? options?.activeChat?.id : undefined;
  const scopeRef = useRef({ namespace, projectId, chatId });
  if (
    scopeRef.current.namespace !== namespace ||
    scopeRef.current.projectId !== projectId ||
    scopeRef.current.chatId !== chatId
  )
    scopeRef.current = { namespace, projectId, chatId };
  const currentScope = scopeRef.current;
  const mountedRef = useRef(true);
  const refreshRevision = useRef(0);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      refreshRevision.current += 1;
    };
  }, []);
  const [enabled, setEnabled] = useState<boolean>(() =>
    memoryService.isEnabled(),
  );
  const [stored, setStore] = useState<{
    namespace: string;
    data: MemoryStoreFile;
  } | null>(null);
  const store = stored?.namespace === namespace ? stored.data : null;
  const [mode, setMode] = useState<
    "shared" | "shared-readonly" | "isolated" | "locked"
  >("isolated");
  const [storageStatus, setStorageStatus] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [extracting, setExtracting] = useState(false);
  const [busy, setBusy] = useState(false);
  const codexConnected = agentConnection.getState().status === "connected";

  const refresh = useCallback(async () => {
    const scope = currentScope;
    const revision = ++refreshRevision.current;
    const isCurrent = () =>
      mountedRef.current &&
      scopeRef.current === scope &&
      refreshRevision.current === revision;
    if (!isCurrent()) return;
    if (!memoryService.isEnabled()) {
      setStore(null);
      setLoadError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    const version = memoryService.getMutationVersion();
    try {
      const nextMode = await memoryService.storageMode();
      const nextStatus = await memoryService.storageStatus();
      if (!isCurrent() || !memoryService.isEnabled()) return;
      const data = await memoryService.load(namespace);
      if (
        !isCurrent() ||
        !memoryService.isEnabled() ||
        version !== memoryService.getMutationVersion()
      )
        return;
      setMode(nextMode);
      setStorageStatus(nextStatus);
      setStore({ namespace, data });
      setLoadError(null);
    } catch {
      if (
        !isCurrent() ||
        !memoryService.isEnabled() ||
        version !== memoryService.getMutationVersion()
      )
        return;
      setStore(null);
      setLoadError("本地记忆读取失败，原数据已保留。");
      feedbackRef.current(
        "读取本地记忆失败。请检查共享目录授权或文件格式后重试。",
      );
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [namespace, currentScope]);

  useEffect(() => {
    setBusy(false);
    setExtracting(false);
    void refresh();
  }, [refresh]);

  const toggle = useCallback(
    async (next: boolean) => {
      setSettingsError(null);
      try {
        memoryService.setEnabled(next);
      } catch {
        const current = memoryService.isEnabled();
        setEnabled(current);
        setSettingsError(
          `记忆开关未保存，当前仍为${current ? "开启" : "关闭"}。请允许本地存储后重试。`,
        );
        return;
      }
      setEnabled(next);
      await refresh();
      if (memoryService.isEnabled() !== next) return;
      onFeedback(
        next
          ? (await memoryService.storageMode()) === "shared-readonly"
            ? "已开启记忆：可读取共享文件并向所选模型发送相关片段；浏览器共享目录只读，自动学习需在桌面端完成。"
            : "已开启记忆：KK Design 会记录你的稳定偏好，并向当前所选模型发送相关片段用于回答。"
          : "已关闭记忆：停止自动学习与注入。",
      );
    },
    [onFeedback, refresh],
  );

  const changeRecord = useCallback(
    async (
      change: (namespace: string) => Promise<MemoryStoreFile>,
      failure?: string,
      namespace = currentScope.namespace,
    ) => {
      const scope = currentScope;
      if (!mountedRef.current || scopeRef.current !== scope) return false;
      refreshRevision.current += 1;
      setBusy(true);
      try {
        const data = await change(namespace);
        if (!mountedRef.current || scopeRef.current !== scope) return false;
        if (namespace === scope.namespace) setStore({ namespace, data });
        return true;
      } catch (error) {
        if (!failure) throw error;
        if (mountedRef.current && scopeRef.current === scope)
          onFeedback(failure);
        return false;
      } finally {
        if (mountedRef.current && scopeRef.current === scope) setBusy(false);
      }
    },
    [onFeedback, currentScope],
  );
  const createRecord = (content: string, type: MemoryType, namespace: string) =>
    changeRecord(
      (scope) => memoryService.addManualRecord(content, type, scope),
      undefined,
      namespace,
    );
  const updateRecord = (
    id: string,
    content: string,
    expectedFingerprint: string,
  ) =>
    changeRecord(
      (scope) =>
        memoryService.updateRecord(id, content, scope, expectedFingerprint),
      "保存记忆失败。请重新读取记录并检查内容后重试。",
    );
  const removeRecord = (id: string) =>
    changeRecord(
      (scope) => memoryService.deleteRecord(id, scope),
      "删除记忆失败，请重试。",
    );
  const restoreRecord = (id: string) =>
    changeRecord(
      (scope) => memoryService.restoreRecord(id, scope),
      "恢复记忆失败，请重试。",
    );

  const clearAll = useCallback(async () => {
    const scope = currentScope;
    if (!mountedRef.current || scopeRef.current !== scope) return;
    setBusy(true);
    try {
      const data = await memoryService.clearAll(scope.namespace);
      if (!mountedRef.current || scopeRef.current !== scope) return;
      setStore({ namespace: scope.namespace, data });
      onFeedback("已清空当前范围的记忆；其他范围保持不变。");
    } catch {
      if (mountedRef.current && scopeRef.current === scope)
        onFeedback("清空记忆失败，请重试。");
    } finally {
      if (mountedRef.current && scopeRef.current === scope) setBusy(false);
    }
  }, [onFeedback, currentScope]);

  const resetIdentity = useCallback(async () => {
    const scope = currentScope;
    if (!mountedRef.current || scopeRef.current !== scope) return;
    setBusy(true);
    try {
      const data = await memoryService.resetIdentity(scope.namespace);
      if (!mountedRef.current || scopeRef.current !== scope) return;
      setStore({ namespace: scope.namespace, data });
      onFeedback(
        scope.namespace === "global"
          ? "已重置当前记忆。桌面端旧文件保留为 .previous 备份。"
          : "已重置当前范围的记忆；其他范围保持不变。",
      );
    } catch {
      if (mountedRef.current && scopeRef.current === scope)
        onFeedback("重置记忆文件失败，请重试。");
    } finally {
      if (mountedRef.current && scopeRef.current === scope) setBusy(false);
    }
  }, [onFeedback, currentScope]);

  const authorizeSharedDirectory = useCallback(async () => {
    setBusy(true);
    try {
      const ok = await memoryService.authorizeSharedDirectory();
      await refresh();
      onFeedback(
        ok
          ? "已授权只读共享目录。浏览器私有记忆仍保留，退出共享视图后可继续编辑。"
          : "未完成授权，记忆仍仅存本应用。",
      );
    } catch {
      onFeedback("授权共享目录失败（浏览器可能不支持），记忆仍仅存本应用。");
    } finally {
      setBusy(false);
    }
  }, [onFeedback, refresh]);

  const leaveSharedDirectory = useCallback(async () => {
    setBusy(true);
    try {
      await memoryService.leaveSharedDirectory();
      await refresh();
      onFeedback("已切回浏览器私有记忆，可继续自动学习和编辑。");
    } catch {
      onFeedback("退出共享视图失败，请重试。");
    } finally {
      setBusy(false);
    }
  }, [onFeedback, refresh]);

  const extractWithCodex = useCallback(
    async (targetChatOrIsTemp?: { isTemporary?: boolean } | boolean | null) => {
      const scope = currentScope;
      if (!canStartExtraction()) return;
      function canStartExtraction() {
        return (
          mountedRef.current &&
          scopeRef.current === scope &&
          !extracting &&
          !busy
        );
      }
      const blockReason = () => {
        const currentOpt = optionsRef.current;
        const isTemp =
          targetChatOrIsTemp === true ||
          (typeof targetChatOrIsTemp === "object" &&
            targetChatOrIsTemp?.isTemporary) ||
          currentOpt === true ||
          (typeof currentOpt === "object" &&
            (currentOpt?.isTemporary || currentOpt?.activeChat?.isTemporary));
        return (
          agentConnection.getExecutionBlockReason() ??
          (isTemp
            ? "临时会话无法提炼长期记忆，请切换至常规会话。"
            : undefined) ??
          (!memoryService.isEnabled()
            ? "记忆服务已关闭，请先开启后提炼。"
            : undefined)
        );
      };
      if (reportBlocked()) return;
      function reportBlocked() {
        const blocked = blockReason();
        if (blocked) {
          onFeedback(blocked);
          return true;
        }

        return false;
      }
      const connected = connectedThread();
      if (!connected) return;
      const { beforeState, threadId } = connected;
      function connectedThread() {
        const beforeState = agentConnection.getState();
        if (beforeState.status !== "connected") {
          onFeedback("请先连接 Codex 主 Agent，再使用「让 Codex 提炼记忆」。");
          return undefined;
        }
        const threadId = beforeState.conversation?.threadId;
        if (!threadId) {
          onFeedback("Codex 对话尚未就绪，请稍后重试。");
          return undefined;
        }

        return { beforeState, threadId };
      }
      const revision = beforeState.connectionRevision;
      const projectId = agentConnection.getProjectId();
      if (scope.projectId && projectId !== scope.projectId) {
        onFeedback("当前项目的 Agent 会话尚未就绪，请重新连接后提炼。");
        return;
      }
      const isCurrent = () => {
        const current = agentConnection.getState();
        return (
          agentRef.current === agentConnection &&
          mountedRef.current &&
          memoryService.isEnabled() &&
          scopeRef.current === scope &&
          current.status === "connected" &&
          current.connectionRevision === revision &&
          current.conversation?.threadId === threadId &&
          agentConnection.getProjectId() === projectId &&
          !blockReason()
        );
      };
      const checkCurrent = () => {
        if (isCurrent()) return true;
        if (!mountedRef.current) return false;
        onFeedback("会话已变更，已取消本次记忆提炼。");
        return false;
      };
      const expectedVersion = memoryService.getMutationVersion();
      setExtracting(true);
      try {
        const storageMode = await memoryService.storageMode();
        if (!checkCurrent()) return;
        if (storageMode === "shared-readonly") {
          onFeedback("浏览器共享目录只读，请在桌面端提炼记忆。");
          return;
        }
        const result = await agentConnection.sendMessage(EXTRACT_INSTRUCTION, {
          memoryMode: "none",
          isTemporary: false,
        });
        if (!checkCurrent()) return;
        const messageId = extractionMessageId();
        if (!messageId) return;
        function extractionMessageId() {
          if (!result.ok) {
            onFeedback(result.error ?? "Codex 提炼失败，请重试。");
            return undefined;
          }
          if (!result.messageId) {
            onFeedback("无法识别本次 Codex 提炼请求，请重试。");
            return undefined;
          }

          return result.messageId;
        }
        const reply = await waitForAssistantReply(
          agentConnection,
          messageId,
          threadId,
          isCurrent,
        );
        if (!checkCurrent()) return;
        if (!reply) {
          onFeedback("Codex 未返回可提炼的内容，请稍后重试。");
          return;
        }
        const added = await memoryService.saveCodexExtraction(
          reply.text,
          {
            sourceThreadId: threadId,
            sourceTurnId: reply.turnId,
            sourceProjectId: projectId || undefined,
          },
          expectedVersion,
          isCurrent,
          scope.namespace,
        );
        if (!checkCurrent()) return;
        await refresh();
        if (!checkCurrent()) return;
        onFeedback(
          added > 0
            ? `已提炼并保存 ${added} 条记忆（仅存本地）。`
            : "本次没有新增记忆（可能已存在或未识别到稳定偏好）。",
        );
      } catch {
        if (checkCurrent()) onFeedback("提炼记忆时发生错误，请重试。");
      } finally {
        if (mountedRef.current && scopeRef.current === scope)
          setExtracting(false);
      }
    },
    [agentConnection, busy, extracting, onFeedback, refresh, currentScope],
  );

  return {
    enabled,
    store,
    mode,
    storageStatus,
    loadError,
    settingsError,
    loading,
    extracting,
    busy,
    codexConnected,
    toggle,
    createRecord,
    updateRecord,
    removeRecord,
    restoreRecord,
    clearAll,
    resetIdentity,
    authorizeSharedDirectory,
    leaveSharedDirectory,
    extractWithCodex,
    refresh,
  };
}
