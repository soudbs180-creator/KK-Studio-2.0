import UiIcon from "../UiIcon";
import { useState, type ComponentProps, type RefObject } from "react";
import type { AssetArchiveState } from "../../features/creation/index.ts";
import type { Asset } from "../../domain/assets";
import AssetSelectionActions from "./AssetSelectionActions";
import CreateSubject from "./CreateSubject";

interface AssetActionsProps {
  showImport?: boolean;
  showSubjectActions: boolean;
  busy: boolean;
  onCreate: (subject: Asset) => void;
  input: RefObject<HTMLInputElement>;
  onImportFiles: (files: FileList | null) => Promise<void>;
  message: string;
  archive?: AssetArchiveState;
  selection?: ComponentProps<typeof AssetSelectionActions>;
  onDock?: () => void;
}

export default function AssetActions({
  showSubjectActions,
  showImport = showSubjectActions,
  busy,
  onCreate,
  input,
  onImportFiles,
  message,
  archive,
  selection,
  onDock,
}: AssetActionsProps) {
  const [creating, setCreating] = useState(false);
  return (
    <>
      {(showImport || selection) && (
        <div className="asset-bottom-actions" data-pencil-node="UbQHk">
          {selection && (
            <span className="asset-selection-label">
              {selection.selected.length
                ? `已选 ${selection.selected.length} 项`
                : "未选择资产"}
            </span>
          )}
          {onDock && (
            <button
              type="button"
              aria-label="切回画布资产面板"
              data-kk-action="asset-dock"
              className="kk-button kk-button--tertiary"
              onClick={onDock}
            >
              <UiIcon name="archive" size={16} />
            </button>
          )}
          {showSubjectActions && (
            <button
              className="kk-button kk-button--primary"
              onClick={() => setCreating(true)}
            >
              <UiIcon name="add" size={12} />
              创建主体
            </button>
          )}
          {showImport && (
            <button
              className="kk-button kk-button--secondary"
              data-kk-action="asset-import"
              disabled={busy}
              onClick={() => input.current?.click()}
            >
              <UiIcon name="upload" size={12} />
              {busy ? "正在导入" : showSubjectActions ? "导入资源包" : "导入"}
            </button>
          )}
          {selection && <AssetSelectionActions {...selection} />}
        </div>
      )}
      <input
        className="visually-hidden"
        tabIndex={-1}
        ref={input}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp,image/gif,.json"
        onChange={(e) => void onImportFiles(e.target.files)}
      />
      {creating && (
        <CreateSubject
          onClose={() => setCreating(false)}
          onCreate={(subject) => {
            onCreate(subject);
            setCreating(false);
          }}
        />
      )}
      {(message || archive?.loading || archive?.error) && (
        <p
          className="asset-feedback"
          role={archive?.error ? "alert" : "status"}
        >
          {archive?.loading ? "正在读取本地素材库… " : archive?.error}
          {archive?.error && (
            <button className="ui-button" type="button" onClick={archive.retry}>
              重新读取素材库
            </button>
          )}
          {message}
        </p>
      )}
    </>
  );
}
