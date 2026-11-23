import { useLayoutEffect, type RefObject } from "react";

export function useModelPickerPlacement(
  menuRef: RefObject<HTMLDivElement>,
  searchRef: RefObject<HTMLInputElement>,
) {
  useLayoutEffect(() => {
    if (window.matchMedia("(pointer: fine)").matches)
      searchRef.current?.focus({ preventScroll: true });
    const menu = menuRef.current;
    if (!menu || menu.closest(".start-composer, .chat-composer")) return;
    const place = () => {
      const anchor = menu.parentElement?.getBoundingClientRect();
      if (!anchor) return;
      const above = Math.max(0, anchor.top - 16);
      const below = Math.max(0, window.innerHeight - anchor.bottom - 16);
      const downward = below > above;
      menu.style.maxHeight = `${Math.min(480, Math.max(above, below))}px`;
      menu.style.top = downward ? "calc(100% + 8px)" : "auto";
      menu.style.bottom = downward ? "auto" : "calc(100% + 8px)";
      const left = Math.min(
        anchor.left,
        window.innerWidth - menu.offsetWidth - 8,
      );
      menu.style.left = `${Math.max(8, left) - anchor.left}px`;
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [menuRef, searchRef]);
}
