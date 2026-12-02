import { useState } from "react";
import type { Asset } from "../../domain/assets";
import Modal from "../Modal";
export default function CreateSubject({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (subject: Asset) => void;
}) {
  const [name, setName] = useState("");
  function submit(event: React.FormEvent) {
    event.preventDefault();
    const title = name.trim();
    if (title)
      onCreate({
        id: crypto.randomUUID(),
        name: title,
        type: "subject",
        tag: "人物",
        createdAt: new Date().toISOString(),
      });
  }
  return (
    <Modal title="创建主体" onClose={onClose} className="create-modal">
      <div className="asset-create">
        <form onSubmit={submit}>
          <h3>创建主体</h3>
          <p>将角色、产品或场景整理为可复用的主体。</p>
          <label>
            主体名称
            <input
              className="ui-input"
              autoFocus
              maxLength={60}
              placeholder="例如：品牌代言人"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <p className="muted">保存在本次会话中，可继续添加参考图片。</p>
          <div>
            <button
              className="kk-button kk-button--secondary"
              type="button"
              onClick={onClose}
            >
              取消
            </button>
            <button
              className="kk-button kk-button--primary"
              disabled={!name.trim()}
              type="submit"
            >
              创建主体
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
