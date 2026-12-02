import {
  codexSelectionLabel,
  type ModelSelection,
} from "../domain/modelSelection";
import { selectedModelLabel } from "../features/models/index.ts";
import BrandLogo from "./BrandLogo";
import ModelPickerMenu from "./ModelPickerMenu";
import UiIcon from "./UiIcon";

export default function StartModelPicker({
  selection,
  open,
  onToggle,
  onSelect,
  onConfigure,
}: {
  selection: ModelSelection;
  open: boolean;
  onToggle: () => void;
  onSelect: (choice: ModelSelection) => void;
  onConfigure: () => void;
}) {
  const label =
    selection.source === "api"
      ? selectedModelLabel(selection, selection.model)
      : codexSelectionLabel(selection);
  return (
    <div className="start-model-picker">
      <button
        type="button"
        className="start-tool-button"
        aria-label="模型"
        aria-haspopup="menu"
        aria-expanded={open}
        title={label}
        onClick={onToggle}
      >
        {selection.source === "api" ? (
          <BrandLogo variant="app" className="start-model-mark" />
        ) : (
          <UiIcon name="package" size={12} />
        )}
        <span>{label || "选模型"}</span>
      </button>
      {open && (
        <ModelPickerMenu
          scope="home"
          current={selection}
          onSelect={onSelect}
          onConfigure={onConfigure}
        />
      )}
    </div>
  );
}
