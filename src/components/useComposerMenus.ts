import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { useDismissible } from "./useDismissible";
import { useHiddenControlFocus } from "./useHiddenControlFocus";

type ComposerMenu =
  "add" | "model" | "skill" | "plugin" | "mode" | "params" | "count" | "more";

/** One open menu per composer; share modal, IME and focus rules with other menus. */
export function useComposerMenus(boundary: RefObject<HTMLElement>) {
  const [menu, setMenu] = useState<ComposerMenu | null>(null);
  const anchor = useRef<HTMLElement | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const restoreHiddenFocus = useHiddenControlFocus(boundary, () =>
    document.querySelector<HTMLButtonElement>(".chat-reopen"),
  );

  useLayoutEffect(() => {
    trigger.current =
      boundary.current?.querySelector<HTMLButtonElement>(
        'button[aria-haspopup][aria-expanded="true"]',
      ) ?? null;
    anchor.current = trigger.current?.parentElement ?? null;
    const popover = anchor.current?.querySelector<HTMLElement>(
      '[role="menu"], [role="dialog"]',
    );
    if (!popover) return;
    const home = boundary.current?.closest<HTMLElement>(".start-composer");
    const parentPopover = boundary.current?.closest(".start-compact-popover");
    const clearance = parentPopover
      ? "--kk-home-nested-menu-clearance"
      : "--kk-home-menu-clearance";
    const hero = home?.closest<HTMLElement>(".start-hero");
    const resetSpace = () => {
      home?.style.removeProperty(clearance);
      hero?.style.removeProperty("min-height");
    };
    let closedHeight = hero?.offsetHeight ?? 0;
    const viewport = window.visualViewport;
    const place = () => {
      const panel = boundary.current?.closest(
        ".start-page, .conversation-panel",
      );
      const bounds = panel?.getBoundingClientRect();
      if (panel?.matches(".conversation-panel") && bounds?.width === 0) {
        restoreHiddenFocus();
        setMenu(null);
        return;
      }
      const viewportLeft = viewport?.offsetLeft ?? 0;
      const viewportTop = viewport?.offsetTop ?? 0;
      const viewportRight =
        viewportLeft + (viewport?.width ?? window.innerWidth);
      const viewportBottom =
        viewportTop + (viewport?.height ?? window.innerHeight);
      const left = Math.max(
        viewportLeft + 8,
        (bounds?.left ?? viewportLeft) + 8,
      );
      const right = Math.min(
        viewportRight - 8,
        (bounds?.right ?? viewportRight) - 8,
      );
      const top = Math.max(viewportTop + 8, (bounds?.top ?? viewportTop) + 8);
      const bottom = Math.min(
        viewportBottom - 8,
        (bounds?.bottom ?? viewportBottom) - 8,
      );
      const controls = trigger.current?.getBoundingClientRect();
      if (!controls) return;
      // Nested options must leave both their parent and the main composer usable.
      const parent = parentPopover?.getBoundingClientRect();
      const composer = parent && home?.getBoundingClientRect();
      const upperEdge = Math.min(
        controls.top,
        parent?.top ?? controls.top,
        composer?.top ?? controls.top,
      );
      const lowerEdge = Math.max(
        controls.bottom,
        parent?.bottom ?? controls.bottom,
        composer?.bottom ?? controls.bottom,
      );
      const above = Math.max(0, Math.min(upperEdge - 8, bottom) - top);
      const below = Math.max(0, bottom - Math.max(lowerEdge + 8, top));
      const scrollTop = popover.scrollTop;
      popover.style.maxWidth = `${Math.max(0, right - left)}px`;
      popover.style.translate = "none";
      popover.style.left = "0px";
      popover.style.right = "auto";
      popover.style.top = "0px";
      popover.style.bottom = "auto";
      popover.style.maxHeight = "";
      const naturalHeight = popover.getBoundingClientRect().height;
      const down = below >= naturalHeight || below > above;
      popover.style.maxHeight = `${down ? below : above}px`;
      // The more shell owns anchored child menus, whose own bounds handle scrolling.
      popover.style.overflowY = popover.classList.contains(
        "start-compact-popover",
      )
        ? "visible"
        : popover.classList.contains("kk-model-resolved-picker")
          ? "hidden"
          : "auto";
      const rect = popover.getBoundingClientRect();
      const x =
        Math.max(left, Math.min(controls.left, right - rect.width)) - rect.left;
      const preferredTop = down ? lowerEdge + 8 : upperEdge - 8 - rect.height;
      const placedTop = Math.max(
        top,
        Math.min(preferredTop, bottom - rect.height),
      );
      popover.style.translate = `${x}px ${placedTop - rect.top}px`;
      popover.scrollTop = scrollTop;
      if (home) {
        // The outer and nested popovers reserve their own space below the composer.
        const end = down ? placedTop + rect.height : 0;
        const reserve = Math.max(
          0,
          Math.ceil(end - home.getBoundingClientRect().bottom),
        );
        const value = `${reserve}px`;
        if (home.style.getPropertyValue(clearance) !== value) {
          home.style.setProperty(clearance, value);
          // Keep the hero's existing centering space when pushing the next section down.
          if (hero)
            hero.style.minHeight = reserve ? `${closedHeight + reserve}px` : "";
        }
      }
    };
    const onScroll = (event: Event) => {
      // Scrolling a limited menu changes its content, not its anchor.
      if (event.target instanceof Node && popover.contains(event.target))
        return;
      place();
    };
    const onViewportResize = () => {
      resetSpace();
      closedHeight = hero?.offsetHeight ?? 0;
      // Keep the active control reachable when pinch zoom or a keyboard shrinks the viewport.
      trigger.current?.scrollIntoView({
        block: "nearest",
        inline: "nearest",
        behavior: "instant",
      });
      place();
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(popover);
    if (boundary.current)
      observer.observe(boundary.current.closest("form") ?? boundary.current);
    if (trigger.current) observer.observe(trigger.current);
    window.addEventListener("resize", onViewportResize);
    window.addEventListener("scroll", onScroll, true);
    viewport?.addEventListener("resize", onViewportResize);
    viewport?.addEventListener("scroll", place);
    return () => {
      observer.disconnect();
      resetSpace();
      window.removeEventListener("resize", onViewportResize);
      window.removeEventListener("scroll", onScroll, true);
      viewport?.removeEventListener("resize", onViewportResize);
      viewport?.removeEventListener("scroll", place);
    };
  }, [boundary, menu, restoreHiddenFocus]);

  useDismissible(menu !== null, anchor, () => setMenu(null), trigger);
  const closeMenus = useCallback(() => setMenu(null), []);

  return {
    addMenuOpen: menu === "add",
    modelMenuOpen: menu === "model",
    skillMenuOpen: menu === "skill",
    pluginMenuOpen: menu === "plugin",
    modeMenuOpen: menu === "mode",
    parameterMenuOpen: menu === "params",
    countMenuOpen: menu === "count",
    moreMenuOpen: menu === "more",
    toggleMenu: (requested: ComposerMenu) =>
      setMenu((current) => (current === requested ? null : requested)),
    openMenu: (requested: ComposerMenu) => setMenu(requested),
    closeMenus,
  };
}
