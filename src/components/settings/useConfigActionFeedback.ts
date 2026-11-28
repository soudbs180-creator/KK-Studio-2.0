import { useEffect } from "react";
import { configActionReceiptSchema } from "../../domain/configTools.ts";
import {
  CONFIG_CHANGED_EVENT,
  getLastConfigActionReceipt,
} from "../../features/providers/index.ts";

export function useConfigActionFeedback(
  setFeedback: (value: { message: string; error: boolean }) => void,
) {
  useEffect(() => {
    function show(receipt: unknown) {
      const parsed = configActionReceiptSchema.safeParse(receipt);
      if (!parsed.success) return;
      const { outcome, action } = parsed.data;
      setFeedback({
        message:
          outcome === "uncertain"
            ? "配置写入未确认，请重新读取当前配置。"
            : outcome === "cancelled"
              ? "配置操作已取消，配置未修改。"
              : action === "kk_config_apply"
                ? "配置已保存，可撤销。"
                : "配置回滚已保存。",
        error: outcome === "uncertain",
      });
    }
    function onConfigReceipt(event: Event) {
      show((event as CustomEvent<{ receipt?: unknown }>).detail?.receipt);
    }
    show(getLastConfigActionReceipt());
    window.addEventListener(CONFIG_CHANGED_EVENT, onConfigReceipt);
    return () =>
      window.removeEventListener(CONFIG_CHANGED_EVENT, onConfigReceipt);
  }, [setFeedback]);
}
