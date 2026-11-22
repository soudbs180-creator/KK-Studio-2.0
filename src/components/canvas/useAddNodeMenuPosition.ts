import { useEffect, useLayoutEffect, useState, type RefObject } from "react";
import type { AddMenuState } from "./useCanvasAddMenu";

export function useAddNodeMenuPosition(
  ref: RefObject<HTMLDivElement>,
  menu: AddMenuState,
  group: string,
  onDismiss: (restoreFocus?: boolean) => void,
) {
  const [position, setPosition] = useState({ x: 16, y: 16 });
  useLayoutEffect(() => {
    const place = (): void => {
      const box = ref.current?.getBoundingClientRect();
      if (!box) return;
      const anchor = menu.trigger.getBoundingClientRect();
      const top =
        menu.atPoint || menu.parentId
          ? menu.client.y
          : anchor.top - box.height - 8;
      const left = menu.atPoint || menu.parentId ? menu.client.x : anchor.left;
      setPosition({
        x: Math.max(16, Math.min(left, innerWidth - box.width - 16)),
        y: Math.max(16, Math.min(top, innerHeight - box.height - 16)),
      });
    };
    place();
    const observer = new ResizeObserver(place);
    if (ref.current) observer.observe(ref.current);
    ref.current
      ?.querySelector<HTMLButtonElement>("button:not(:disabled)")
      ?.focus({ preventScroll: true });
    window.addEventListener("resize", place);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
    };
  }, [ref, menu, group]);
  useEffect(() => {
    const outside = (event: Event): void => {
      if (
        event.target instanceof Node &&
        !ref.current?.contains(event.target) &&
        (menu.atPoint || !menu.trigger.contains(event.target))
      )
        onDismiss(false);
    };
    document.addEventListener("focusin", outside, true);
    return () => {
      document.removeEventListener("focusin", outside, true);
    };
  }, [ref, menu.trigger, menu.atPoint, onDismiss]);
  return position;
}
