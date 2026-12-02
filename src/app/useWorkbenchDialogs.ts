import { useState } from "react";
import { readCurrentSettings } from "../domain/settings.ts";
export function useWorkbenchDialogs(canNavigateWorkspace: () => boolean) {
  const [modal, setModalValue] = useState("");
  function setModal(next: string): void {
    if (canNavigateWorkspace()) setModalValue(next);
  }
  type CloseAction = "minimize" | "exit" | "cancel";
  const [closeRequest, setCloseRequest] = useState<{
    finish: (action: CloseAction) => void;
  } | null>(null);
  function askCloseAction() {
    if (readCurrentSettings().keepRunningOnClose)
      return Promise.resolve<CloseAction>("minimize");
    return new Promise<CloseAction>((resolve) =>
      setCloseRequest({
        finish: (action) => {
          setCloseRequest(null);
          resolve(action);
        },
      }),
    );
  }

  return { modal, setModalValue, setModal, closeRequest, askCloseAction };
}
