import { useEffect, useRef, useState } from "react";
import {
  isRequirementSheet,
  prepareRequirementInput,
  type CreationDraft,
} from "../features/creation/index.ts";

export function useStartProjectSubmission(
  draft: CreationDraft,
  onSubmit: (input: CreationDraft) => void | Promise<void>,
  setStatus: (status: string) => void,
  compile?: import("../features/creation/index.ts").CompileCommercialSheet,
) {
  const submittingRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const liveDraft = useRef<CreationDraft | null>(draft);
  liveDraft.current = draft;
  useEffect(() => {
    liveDraft.current = draft;
    return () => {
      liveDraft.current = null;
    };
  }, [draft]);

  async function submitDraft(input: CreationDraft) {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    const original = liveDraft.current;
    try {
      if (input.attachments.some(isRequirementSheet)) {
        const prepared = await prepareRequirementInput(
          input,
          undefined,
          compile,
        );
        if (!liveDraft.current) return;
        if (liveDraft.current !== original) {
          setStatus("读取需求表期间草稿已更新，请提交当前草稿。");
          return;
        }
        await onSubmit(prepared);
      } else await onSubmit(input);
    } catch (error) {
      if (original && liveDraft.current === original)
        setStatus(
          error instanceof Error ? error.message : "无法开始创作，草稿已保留。",
        );
    } finally {
      submittingRef.current = false;
      if (liveDraft.current) setSubmitting(false);
    }
  }
  return { submitting, submitDraft };
}
