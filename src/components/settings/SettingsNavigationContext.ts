import { createContext, useEffect, type RefObject } from "react";
import { WORKSPACE_NAVIGATION_EVENT } from "../WorkspacePanel";

export function updateSettingsBusyOwners(
  current: ReadonlySet<symbol>,
  busy: boolean,
  owner: symbol,
): ReadonlySet<symbol> {
  if (current.has(owner) === busy) return current;
  const next = new Set(current);
  if (busy) next.add(owner);
  else next.delete(owner);
  return next;
}

export const SettingsNavigationContext = createContext({
  busy: false,
  providersVisit: 0,
  setBusy: (_busy: boolean, _owner: symbol) => {},
});

/** Navigation cannot unmount an in-flight credential/configuration write. */
export function useSettingsNavigationLock(
  panel: RefObject<HTMLDivElement>,
  busy: boolean,
): void {
  useEffect(() => {
    const dialog = panel.current?.closest("dialog");
    if (!busy) return;
    const cancel = (event: Event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    const backdrop = (event: MouseEvent) => {
      if (event.target === dialog) cancel(event);
    };
    window.addEventListener(WORKSPACE_NAVIGATION_EVENT, cancel);
    dialog?.addEventListener("cancel", cancel, true);
    dialog?.addEventListener("click", backdrop, true);
    return () => {
      window.removeEventListener(WORKSPACE_NAVIGATION_EVENT, cancel);
      dialog?.removeEventListener("cancel", cancel, true);
      dialog?.removeEventListener("click", backdrop, true);
    };
  }, [panel, busy]);
}
