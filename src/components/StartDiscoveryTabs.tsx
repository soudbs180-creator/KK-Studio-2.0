import { useRef, type KeyboardEvent } from "react";
import { SlidingPillIndicator } from "./ui/SlidingPillIndicator";

export function StartDiscoveryTabs({
  activeTab,
  setActiveTab,
}: {
  activeTab: "inspiration" | "skill";
  setActiveTab: (tab: "inspiration" | "skill") => void;
}) {
  const titleTabs = useRef<HTMLDivElement>(null);
  function handleDiscoveryTabKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
  ): void {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const isInsp = event.currentTarget.dataset.tab === "inspiration";
    const toSkill =
      event.key === "End" ||
      (event.key !== "Home" &&
        (isInsp ? event.key === "ArrowRight" : event.key !== "ArrowLeft"));
    const nextTab = toSkill ? "skill" : "inspiration";
    setActiveTab(nextTab);
    document.getElementById(`start-tab-${nextTab}`)?.focus();
  }
  return (
    <div
      ref={titleTabs}
      className="start-tabs"
      role="tablist"
      aria-label="开始创作内容"
    >
      <button
        type="button"
        role="tab"
        id="start-tab-inspiration"
        data-tab="inspiration"
        aria-controls="start-panel-inspiration"
        aria-selected={activeTab === "inspiration"}
        tabIndex={activeTab === "inspiration" ? 0 : -1}
        onKeyDown={handleDiscoveryTabKeyDown}
        onClick={() => setActiveTab("inspiration")}
      >
        创作灵感
      </button>
      <button
        type="button"
        role="tab"
        id="start-tab-skill"
        data-tab="skill"
        aria-controls="start-panel-skill"
        aria-selected={activeTab === "skill"}
        tabIndex={activeTab === "skill" ? 0 : -1}
        onKeyDown={handleDiscoveryTabKeyDown}
        onClick={() => setActiveTab("skill")}
      >
        技能
      </button>
      <SlidingPillIndicator
        containerRef={titleTabs}
        activeKey={activeTab}
        variant="line"
      />
    </div>
  );
}
