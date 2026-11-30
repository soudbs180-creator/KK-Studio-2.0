import { useEffect, useState } from "react";

export type ResponsiveSurface = "phone" | "tablet" | "desktop";

function currentSurface(): ResponsiveSurface {
  const touch = matchMedia("(pointer: coarse) and (hover: none)").matches;
  return touch && matchMedia("(max-width: 767px)").matches
    ? "phone"
    : matchMedia("(max-width: 1200px)").matches
      ? "tablet"
      : "desktop";
}

/** Desktop preference is independent from either compact surface's drawer. */
export function useSidebarLayout(): {
  collapsed: boolean;
  narrow: boolean;
  compact: boolean;
  surface: ResponsiveSurface;
  toggle: () => void;
} {
  // The desktop workspace opens in the compact rail state used by the Pen
  // frame. Expanding remains a real fixed rail toggle rather than an overlay.
  const [desktopCollapsed, setDesktopCollapsed] = useState(true);
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const [surface, setSurface] = useState(currentSurface);
  const [compact, setCompact] = useState(
    () => matchMedia("(max-width: 767px)").matches,
  );
  useEffect(() => {
    const media = [
      matchMedia("(max-width: 767px)"),
      matchMedia("(max-width: 1200px)"),
      matchMedia("(pointer: coarse) and (hover: none)"),
    ];
    const change = (): void => {
      setSurface(currentSurface());
      setCompact(media[0].matches);
      setMobileExpanded(false);
    };
    media.forEach((query) => query.addEventListener("change", change));
    return () =>
      media.forEach((query) => query.removeEventListener("change", change));
  }, []);
  const narrow = surface !== "desktop";
  return {
    collapsed: narrow ? !mobileExpanded : desktopCollapsed,
    narrow,
    compact,
    surface,
    toggle: () => {
      if (narrow) setMobileExpanded((value) => !value);
      else setDesktopCollapsed((value) => !value);
    },
  };
}
