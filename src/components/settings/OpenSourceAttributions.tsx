import { useState } from "react";
import catalog from "../../../config/oss-attributions.json" with { type: "json" };
import { Button } from "../ui/Button.tsx";
import Modal from "../ui/ModalDialog.tsx";
import { SettingRow } from "./SettingsControls";
import SettingsExternalLink from "./SettingsExternalLink";

const integrationLabels: Record<string, string> = {
  inspired: "设计参考或既有 API 复用",
  adapter: "适配器集成",
  vendored: "随应用分发源码",
};

export default function OpenSourceAttributions() {
  const [open, setOpen] = useState(false);
  const { attributions } = catalog;
  const close = () => setOpen(false);
  return (
    <>
      <div data-pencil-node="o1Wyrn">
        <SettingRow
          id="open-source-attributions"
          title="开源致谢"
          description="查看本版本使用的开源项目与许可"
        >
          <Button variant="secondary" onClick={() => setOpen(true)}>
            查看开源致谢
          </Button>
        </SettingRow>
      </div>
      <Modal
        isOpen={open}
        title="开源致谢"
        onClose={close}
        className="oss-attributions"
        footer={<Button onClick={close}>完成</Button>}
      >
        <section data-pencil-node="T0onf" aria-label="许可与使用说明">
          <p>感谢开源社区。</p>
          <p>{attributions.length} 项开源致谢 · 许可与使用说明</p>
          <ul className="oss-attribution-list">
            {attributions.map((entry) => (
              <li key={entry.repoUrl}>
                <h3>{entry.name}</h3>
                <p>
                  {entry.author} · {entry.license} ·{" "}
                  {integrationLabels[entry.integrationType]}
                </p>
                <SettingsExternalLink href={entry.repoUrl}>
                  查看源仓库 ↗
                </SettingsExternalLink>
                <details>
                  <summary>展开使用说明</summary>
                  <p>{entry.note}</p>
                  <ul>
                    {entry.usedInModules.map((location) => (
                      <li key={location}>{location}</li>
                    ))}
                  </ul>
                </details>
              </li>
            ))}
          </ul>
        </section>
      </Modal>
    </>
  );
}
