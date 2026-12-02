import { useRef, useState } from "react";
import { Input } from "./ui/Input";
import {
  listProjectPackages,
  transferProjectPackage,
} from "../features/sync/index.ts";

export default function ProjectWebdavActions({
  search,
}: { search?: string } = {}) {
  const [address, setAddress] = useState(
    "https://kkai.plus/project-sync/我的项目.kkproject",
  );
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [version, setVersion] = useState<string | null>(null);
  const [file, setFile] = useState<File>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [listState, setListState] = useState<"idle" | "loading" | "loaded">(
    "idle",
  );
  const [listError, setListError] = useState("");
  const running = useRef(false);
  const [names, setNames] = useState<string[]>([]);
  const [next, setNext] = useState("");
  const inLibrary = search !== undefined;
  const visibleNames = names.filter((name) =>
    name.toLowerCase().includes(search ?? ""),
  );
  async function list(after = "") {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setListError("");
    setListState("loading");
    if (!after) {
      setNames([]);
      setNext("");
    }
    try {
      const page = await listProjectPackages(
        address,
        { username, password },
        after,
      );
      setNames((previous) => (after ? [...previous, ...page] : page));
      setNext(page.length === 50 ? page[49] : "");
      setListState("loaded");
    } catch (error) {
      setListState(after ? "loaded" : "idle");
      setListError(error instanceof Error ? error.message : "读取列表失败。");
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  function resetSelection() {
    setVersion(null);
    setNames([]);
    setNext("");
    setMessage("");
    setListError("");
    setListState("idle");
  }
  async function transfer(upload: boolean) {
    if (running.current || (upload && !file)) return;
    running.current = true;
    setBusy(true);
    setMessage(upload ? "正在上传项目包…" : "正在下载项目包…");
    try {
      const result = await transferProjectPackage(
        address,
        { username, password },
        upload && file ? { file, previousETag: version } : undefined,
      );
      if (result.file) {
        const href = URL.createObjectURL(result.file);
        const link = document.createElement("a");
        link.href = href;
        link.download = result.name;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(href), 60000);
      }
      setVersion(result.etag);
      setMessage(
        upload
          ? "项目包已上传。"
          : "项目包已下载，可从「选择项目包」校验并恢复。",
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "项目包传输失败。");
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  const filePickerRef = useRef<HTMLInputElement>(null);
  return (
    <div
      className={inLibrary ? "project-shared-content" : undefined}
      data-pencil-node={inLibrary ? "V8aJO" : undefined}
    >
      <details
        className="project-webdav-panel"
        open={inLibrary ? true : undefined}
      >
        <summary className="project-webdav-summary">
          通过 WebDAV 传输项目包
        </summary>
        <fieldset className="project-webdav-fieldset" disabled={busy}>
          <p className="project-webdav-hint">
            连接受信任的 WebDAV 云端目录，上传或拉取加密校验的{" "}
            <code>.kkproject</code> 工程包。
          </p>
          <label className="project-webdav-field">
            <span>远端项目包地址</span>
            <Input
              type="url"
              value={address}
              onChange={(e) => {
                setAddress(e.target.value);
                resetSelection();
              }}
            />
          </label>
          <div className="project-webdav-credentials">
            <label className="project-webdav-field">
              <span>WebDAV 用户名</span>
              <Input
                autoComplete="username"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  resetSelection();
                }}
              />
            </label>
            <label className="project-webdav-field">
              <span>WebDAV 密码</span>
              <Input
                type="password"
                autoComplete="off"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  resetSelection();
                }}
              />
            </label>
          </div>
          <div className="project-webdav-file-row">
            <span className="project-webdav-file-label">本地项目包</span>
            <div className="project-webdav-file-control">
              <button
                type="button"
                className="ui-button"
                onClick={() => filePickerRef.current?.click()}
              >
                选择项目包文件
              </button>
              <span className="project-webdav-file-name">
                {file ? file.name : "尚未选择 .kkproject 文件"}
              </span>
              <input
                ref={filePickerRef}
                className="project-webdav-file-input"
                aria-label="本地项目包"
                type="file"
                accept=".kkproject"
                onChange={(e) => setFile(e.target.files?.[0])}
              />
            </div>
          </div>
          <div className="settings-action-group project-webdav-actions">
            <button
              className="primary-button"
              type="button"
              disabled={!address || !file}
              onClick={() => void transfer(true)}
            >
              上传项目包
            </button>
            <button
              className="ui-button"
              type="button"
              disabled={!address}
              onClick={() => void transfer(false)}
            >
              下载项目包
            </button>
          </div>
        </fieldset>
        {message && (
          <p className="project-webdav-status" role="status">
            {message}
          </p>
        )}
      </details>
      {inLibrary && (
        <section
          className="project-webdav-remote"
          aria-label="共享项目包"
          data-pencil-node="ln7h7"
        >
          <header>
            <h2>云端项目包</h2>
            <button
              type="button"
              className="ui-button"
              disabled={busy || !address}
              onClick={() => void list()}
            >
              读取当前账号的项目包
            </button>
          </header>
          {listError && <p role="alert">{listError}</p>}
          {listState !== "loaded" && !listError && (
            <p role="status">
              {listState === "loading"
                ? "正在读取项目包…"
                : "读取 WebDAV 目录后，已加载的项目包会显示在这里。"}
            </p>
          )}
          {listState === "loaded" && !visibleNames.length && !listError && (
            <p role="status">
              {names.length
                ? "没有找到匹配的项目包"
                : "此账号还没有云端项目包。"}
            </p>
          )}
          {visibleNames.length > 0 && (
            <ul className="project-webdav-list" aria-label="云端项目包">
              {visibleNames.map((name) => (
                <li key={name}>
                  <button
                    type="button"
                    className="ui-capsule"
                    disabled={busy}
                    onClick={() => {
                      setAddress(
                        new URL(encodeURIComponent(name), new URL(".", address))
                          .href,
                      );
                      setVersion(null);
                      setMessage("");
                    }}
                  >
                    {name}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {next && (
            <button
              type="button"
              className="ui-button"
              disabled={busy}
              onClick={() => void list(next)}
            >
              加载更多项目包
            </button>
          )}
        </section>
      )}
    </div>
  );
}
