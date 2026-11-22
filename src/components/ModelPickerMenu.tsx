import UiIcon from "./UiIcon";
import { useModelPickerPlacement } from "./useModelPickerPlacement";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { agentConnection } from "../features/agent/index.ts";
import { readProviderConnections } from "../features/creation/index.ts";
import type { ModelKind } from "../domain/modelSelection";
import { providerChannel, type PickerChannel } from "../domain/modelChannels";
import {
  readPickerMemory,
  resolvePickerPins,
  writePickerMemory,
  type ModelSelection,
  searchModels,
  apiMenuEntries,
  aggregateCapabilityEntries,
  resolvePickerAutoSelection,
  subscribeCatalogPreferences,
  type UserCapability,
} from "../features/models/index.ts";
import ModelPickerRows from "./ModelPickerRows";
import {
  ModelPickerChannels,
  ModelPickerCapabilities,
} from "./ModelPickerFilters";

export default function ModelPickerMenu({
  scope,
  kind,
  current,
  onSelect,
  onConfigure,
  apiOnly = false,
}: {
  scope:
    | "home"
    | "conversation"
    | "canvas-image"
    | "canvas-video"
    | "canvas-text"
    | "canvas-audio";
  kind?: ModelKind;
  apiOnly?: boolean;
  current?: ModelSelection;
  onSelect: (selection: ModelSelection) => void;
  onConfigure: () => void;
}) {
  const connections = readProviderConnections();
  const [capabilityPreference, setCapability] = useState<UserCapability>(() =>
    current?.kind === "image" || scope === "canvas-image"
      ? "image"
      : (readPickerMemory(scope).capability ?? "chat"),
  );
  const capability =
    kind === "text"
      ? "chat"
      : kind === "image"
        ? "image"
        : capabilityPreference;

  const [memory, setMemory] = useState(() => readPickerMemory(scope));
  const [query, setQuery] = useState("");
  const [channel, setChannel] = useState<PickerChannel | "all">("all");
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 768px) and (pointer: fine)");
    const showAll = () => {
      if (desktop.matches) setChannel("all");
    };
    desktop.addEventListener("change", showAll);
    return () => desktop.removeEventListener("change", showAll);
  }, []);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [, setRevision] = useState(0);

  const agent = useSyncExternalStore(
    agentConnection.subscribe,
    agentConnection.getState,
  );

  useModelPickerPlacement(menuRef, searchRef);

  useEffect(() => {
    const listener = () => setRevision((value) => value + 1);
    window.addEventListener("kk:model-provider-changed", listener);
    const unsubscribe = subscribeCatalogPreferences(listener);
    window.addEventListener("storage", listener);
    return () => {
      window.removeEventListener("kk:model-provider-changed", listener);
      window.removeEventListener("storage", listener);
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    writePickerMemory(scope, { ...memory, capability });
  }, [scope, memory, capability]);

  // Aggregate models by user capability rather than technical channel
  const aggregated = aggregateCapabilityEntries({
    capability,
    connections,
    agentModels: apiOnly ? [] : agent.models,
    agentStatus: apiOnly ? "disconnected" : agent.status,
    current,
    includeAutoRouting: true,
    query: "",
  });
  // Explicit account choices retain their connection identity; auto routing stays separate.
  const apiEntries = apiMenuEntries(connections, current, kind, "");
  const autoChoice = resolvePickerAutoSelection(
    capability,
    connections,
    !apiOnly && agent.status === "connected",
    apiEntries,
  );
  const entries = [
    ...aggregated
      .map((entry) =>
        entry.metadata?.isAutoRouting && !autoChoice
          ? {
              ...entry,
              detail: "请在模型设置中启用对应能力的模型，或登录 CLI 账号",
              disabled:
                scope === "home"
                  ? undefined
                  : "请先启用对应能力的模型或登录 CLI 账号",
            }
          : entry,
      )
      .filter(
        (entry) =>
          !entry.selection?.connectionId &&
          kind !== "video" &&
          kind !== "audio",
      ),
    ...apiEntries.filter((entry) => {
      const modelKind = entry.selection?.kind;
      if (kind && modelKind !== kind) return false;
      return modelKind === "image"
        ? capability === "image"
        : modelKind === "text"
          ? capability === "chat"
          : true;
    }),
  ];

  const storedPins = Array.isArray(memory.pins.all)
    ? memory.pins.all
    : [
        ...new Set(
          Object.values(memory.pins).flatMap((ids) =>
            Array.isArray(ids)
              ? ids.filter((id) => typeof id === "string")
              : [],
          ),
        ),
      ];
  const pins = resolvePickerPins([...entries, ...apiEntries], storedPins);

  const visible =
    channel === "all"
      ? entries
      : entries.filter(({ selection }) => {
          if (selection?.source === "codex") return channel === "cli";
          const connection = connections.find(
            ({ id }) => id === selection?.connectionId,
          );
          return connection != null && providerChannel(connection) === channel;
        });
  // Present concrete models before the automatic selection policy.
  const ordered = searchModels(visible, query).sort((a, b) => {
    if (a.item.metadata?.isAutoRouting) return 1;
    if (b.item.metadata?.isAutoRouting) return -1;

    const aPinned = pins.includes(a.item.id);
    const bPinned = pins.includes(b.item.id);
    if (aPinned !== bPinned) return aPinned ? -1 : 1;

    return 0;
  });

  return (
    <div
      ref={menuRef}
      className="kk-model-menu kk-model-resolved-picker"
      role="menu"
      data-pencil-node="drHgD"
      aria-label="选择模型"
    >
      <ModelPickerChannels channel={channel} onChannel={setChannel} />

      {kind ? (
        <span className="kk-model-scope">
          {
            {
              text: "文本",
              image: "图片",
              video: "视频",
              audio: "音频",
              unknown: "用途待确认",
            }[kind]
          }
        </span>
      ) : (
        <ModelPickerCapabilities value={capability} onChange={setCapability} />
      )}

      <div className="kk-model-menu-top">
        <UiIcon name="search" size={14} />
        <input
          ref={searchRef}
          type="search"
          className="kk-model-search ui-input"
          aria-label="搜索模型、推理能力或厂商"
          placeholder="搜索模型…"
          maxLength={120}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.preventDefault();
            if (event.key !== "Escape") event.stopPropagation();
            if (
              event.nativeEvent.isComposing ||
              event.nativeEvent.keyCode === 229
            )
              return;
            if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
            const rows = [
              ...(menuRef.current?.querySelectorAll<HTMLButtonElement>(
                '.kk-model-menu-row > button:first-child:not([aria-disabled="true"])',
              ) ?? []),
            ];
            const target =
              rows.find((row) => row.getAttribute("aria-checked") === "true") ??
              (event.key === "ArrowUp" ? rows.at(-1) : rows[0]);
            if (target) {
              event.preventDefault();
              target.focus();
            }
          }}
        />
      </div>

      <ModelPickerRows
        ordered={ordered}
        current={current}
        kind={kind}
        pins={pins}
        emptyMessage={
          query.trim()
            ? "没有匹配的模型"
            : capability === "chat"
              ? "暂无可用的对话或推理模型，请在模型接入中配置。"
              : "暂无可用的图像生成模型，请在模型接入中配置。"
        }
        onClearSearch={
          query.trim()
            ? () => {
                setQuery("");
                searchRef.current?.focus({ preventScroll: true });
              }
            : undefined
        }
        onChoose={(item) => {
          if (!item.selection) return;
          const trigger = menuRef.current?.previousElementSibling;
          const choice = item.metadata?.isAutoRouting
            ? (autoChoice ?? item.selection)
            : item.selection;
          if (!choice || item.disabled) return;
          onSelect(choice);
          if (trigger instanceof HTMLButtonElement)
            trigger.focus({ preventScroll: true });
        }}
        onTogglePin={(id) =>
          setMemory({
            ...memory,
            pins: {
              ...memory.pins,
              all: pins.includes(id)
                ? pins.filter((value) => value !== id)
                : [...pins, id],
            },
          })
        }
      />

      <button
        type="button"
        className="kk-model-configure"
        onClick={onConfigure}
      >
        模型接入…
      </button>
    </div>
  );
}
