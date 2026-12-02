import { getGenerationUiState } from "../domain/uiGovernance.ts";
export function conversationGenerationState(
  prompt: string,
  readingFiles: number,
  modelConfigured: boolean,
) {
  return getGenerationUiState({
    prompt,
    inputValid: !readingFiles,
    modelConfigured,
    quotaAvailable: true,
    online: typeof navigator === "undefined" ? true : navigator.onLine,
    serviceConfigured: modelConfigured,
  });
}
