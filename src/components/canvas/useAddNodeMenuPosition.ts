import {
  useEffect,
  useLayoutEffect,
  useState,
  type KeyboardEvent,
  type RefObject,
} from "react";
import type { AddMenuState } from "./useCanvasAddMenu";

export function useAddNodeMenuPosition(
  ref: RefObject<HTMLDivElement>,
  menu: AddMenuState,
  group: string,
  onDismiss: (restoreFocus?: boolean) => void,
) {
  const [position, setPosition] = useState({ x: 16, y: 16 });
  useLayoutEffect(() => {
    // Selection adds a confirmation action. Keep pointer targets stationary
    // while the scrollable list makes room inside the initial menu frame.
    let initialHeight: number | undefined;
    if (ref.current) ref.current.style.removeProperty("height");
    const place = (): void => {
      const el = ref.current;
      if (!el) return;
      const anchor = menu.trigger.getBoundingClientRect();
      const anchoredAboveToolbar = !menu.atPoint && !menu.parentId;
      el.style.maxHeight = anchoredAboveToolbar
        ? `${Math.max(160, Math.floor(anchor.top - 24))}px`
        : "";
      if (anchoredAboveToolbar) {
        initialHeight ??= el.getBoundingClientRect().height;
        el.style.height = `${initialHeight}px`;
      }
      const box = el.getBoundingClientRect();
      const top = anchoredAboveToolbar
        ? anchor.top - box.height - 12
        : menu.client.y;
      const left = anchoredAboveToolbar
        ? Math.round(anchor.left + anchor.width / 2 - box.width / 2)
        : menu.client.x;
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
    const resize = () => {
      initialHeight = undefined;
      ref.current?.style.removeProperty("height");
      place();
    };
    window.addEventListener("resize", resize);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", resize);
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

export function handleAddNodeMenuKey(
  event: KeyboardEvent<HTMLDivElement>,
  onDismiss: () => void,
) {
  if (event.nativeEvent.isComposing) return;
  event.stopPropagation();
  if (event.key === "Tab") onDismiss();
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
  event.preventDefault();
  const buttons = [
    ...event.currentTarget.querySelectorAll<HTMLButtonElement>(
      "button:not(:disabled)",
    ),
  ];
  const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
  const next =
    event.key === "Home"
      ? 0
      : event.key === "End"
        ? buttons.length - 1
        : (index + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) %
          buttons.length;
  buttons[next]?.focus({ preventScroll: true });
  buttons[next]?.scrollIntoView({ block: "nearest" });
}
