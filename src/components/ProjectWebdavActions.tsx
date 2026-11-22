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
  const running = useRef(false);
  const [names, setNames] = useState<string[]>([]);
  const [next, setNext] = useState("");
  async function list(after = "") {
    if (running.current) return;
    running.current = true;
    setBusy(true);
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
      setMessage(page.length || after ? "" : "此账号还没有云端项目包。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "读取列表失败。");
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
  return (
    <details open={search !== undefined ? true : undefined}>
      <summary>通过 WebDAV 传输项目包</summary>
      <fieldset disabled={busy}>
        <label>
          远端项目包地址
          <Input
            type="url"
            value={address}
            onChange={(e) => {
              setAddress(e.target.value);
              resetSelection();
            }}
          />
        </label>
        <label>
          WebDAV 用户名
          <Input
            autoComplete="username"
            value={username}
            onChange={(e) => {
              setUsername(e.target.value);
              resetSelection();
            }}
          />
        </label>
        <label>
          WebDAV 密码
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
        {search !== undefined && (
          <>
            <button
              type="button"
              className="settings-action"
              onClick={() => void list()}
            >
              读取当前账号的项目包
            </button>
            <ul aria-label="云端项目包">
              {names
                .filter((name) =>
                  name.toLowerCase().includes(search.toLowerCase()),
                )
                .map((name) => (
                  <li key={name}>
                    <button
                      type="button"
                      onClick={() => {
                        setAddress(
                          new URL(
                            encodeURIComponent(name),
                            new URL(".", address),
                          ).href,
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
            {next && (
              <button type="button" onClick={() => void list(next)}>
                加载更多项目包
              </button>
            )}
          </>
        )}
        <label>
          本地项目包
          <input
            type="file"
            accept=".kkproject"
            onChange={(e) => setFile(e.target.files?.[0])}
          />
        </label>
        <div className="settings-action-group">
          <button
            className="settings-action"
            type="button"
            disabled={!address || !file}
            onClick={() => void transfer(true)}
          >
            上传项目包
          </button>
          <button
            className="settings-action secondary"
            type="button"
            disabled={!address}
            onClick={() => void transfer(false)}
          >
            下载项目包
          </button>
        </div>
      </fieldset>
      {message && <p role="status">{message}</p>}
    </details>
  );
}
