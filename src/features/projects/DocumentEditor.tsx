import { useState } from "react";
import type { ProjectDocument } from "../../domain/projectRecords.ts";
export type RecordAction = (
  name: string,
  input: Record<string, unknown>,
) => Promise<unknown>;
export default function DocumentEditor({
  documents,
  run,
}: {
  documents: ProjectDocument[];
  run: RecordAction;
}) {
  const [id, select] = useState(""),
    [versionId, setVersion] = useState(""),
    [revision, setRevision] = useState(0);
  const [name, setName] = useState(""),
    [format, setFormat] = useState("md"),
    [content, setContent] = useState(""),
    [exact, setExact] = useState(""),
    [replacement, setReplacement] = useState(""),
    [occurrence, setOccurrence] = useState(""),
    [candidate, setCandidate] = useState(false),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const [pending, setPending] = useState<
    { exact: string; replacement: string; occurrence?: number }[]
  >([]);
  const anchor = () => ({
    exact,
    replacement,
    ...(occurrence !== "" ? { occurrence: Number(occurrence) } : {}),
  });
  const document = documents.find((d) => d.id === id);
  function load(d?: ProjectDocument, ver = d?.currentVersionId) {
    select(d?.id ?? "");
    setVersion(ver ?? "");
    setRevision(d?.revision ?? 0);
    setName(d?.name ?? "");
    const v = d?.versions.find((v) => v.id === ver);
    setFormat(v?.format ?? "md");
    setContent(v?.content ?? "");
    setExact("");
    setPending([]);
    setReplacement("");
    setOccurrence("");
    setCandidate(false);
    setNotice("");
  }
  async function submit(
    mode: "create" | "replace" | "patch" | "adopt",
    asCandidate = mode === "patch" && candidate,
  ) {
    if (busy) return;
    setBusy(true);
    try {
      if (mode === "adopt") {
        const r = (await run("kk_document_adopt", {
          resourceId: id,
          versionId,
          expectedRevision: revision,
        })) as { contentRevision: number };
        setRevision(r.contentRevision);
        setNotice("已采纳此版本");
        return;
      }
      const input = {
        mode,
        requestId: crypto.randomUUID(),
        name,
        ...(mode === "create"
          ? {}
          : {
              resourceId: id,
              baseVersionId: document?.currentVersionId,
              baseRevision: revision,
              disposition: asCandidate ? "candidate" : "adopted",
            }),
        ...(mode === "patch"
          ? {
              edits: [...pending, ...(exact ? [anchor()] : [])],
              sourceVersionId: versionId,
            }
          : { format, content }),
      };
      const result = (await run("kk_document_write", input)) as {
        resourceId: string;
        versionId: string;
        contentRevision: number;
      };
      const read = (await run("kk_document_get", {
        resourceId: result.resourceId,
        versionId: result.versionId,
      })) as { content: string };
      select(result.resourceId);
      setVersion(result.versionId);
      setRevision(result.contentRevision);
      setContent(read.content);
      setExact("");
      setPending([]);
      setReplacement("");
      setNotice(asCandidate ? "已保存候选版本" : "文档已保存");
      setCandidate(false);
    } catch (e) {
      setNotice(String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <fieldset aria-label="文档与历史" disabled={busy}>
      <legend className="sr-only">文档与历史</legend>
      <label>
        项目文档
        <select
          aria-label="项目文档"
          value={id}
          onChange={(e) => load(documents.find((d) => d.id === e.target.value))}
        >
          <option value="">新文档</option>
          {documents.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </label>
      {!document && (
        <>
          <label>
            文档名称
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            文本格式
            <input
              value={format}
              disabled={Boolean(id)}
              onChange={(e) => setFormat(e.target.value)}
            />
          </label>
        </>
      )}
      <label>
        文档正文
        <textarea
          aria-label="文档正文"
          value={content}
          rows={6}
          onChange={(e) => setContent(e.target.value)}
        />
      </label>
      <button
        className="record-primary"
        disabled={
          !name.trim() ||
          Boolean(id && versionId !== document?.currentVersionId)
        }
        onClick={() => void submit(id ? "replace" : "create")}
      >
        {id ? "保存新版本" : "创建文档"}
      </button>
      {document && (
        <details>
          <summary>局部补丁</summary>{" "}
          {document && (
            <label>
              <input
                type="checkbox"
                checked={candidate}
                onChange={(e) => setCandidate(e.target.checked)}
              />
              另存为候选版本
            </label>
          )}
          <label>
            精确原文
            <textarea
              aria-label="精确原文"
              value={exact}
              onChange={(e) => setExact(e.target.value)}
            />
          </label>
          <label>
            替换成
            <textarea
              aria-label="替换成"
              value={replacement}
              onChange={(e) => setReplacement(e.target.value)}
            />
          </label>
          <label>
            匹配序号（从 0 开始）
            <input
              type="number"
              min="0"
              value={occurrence}
              onChange={(e) => setOccurrence(e.target.value)}
            />
          </label>
          <button
            disabled={!exact}
            onClick={() => {
              setPending([...pending, anchor()]);
              setExact("");
              setReplacement("");
              setOccurrence("");
            }}
          >
            加入补丁
          </button>
          {pending.length > 0 && (
            <ol>
              {pending.map((edit, i) => (
                <li key={i}>
                  {edit.exact} → {edit.replacement}
                  <button
                    onClick={() =>
                      setPending(pending.filter((_, n) => n !== i))
                    }
                  >
                    移除此处补丁
                  </button>
                </li>
              ))}
            </ol>
          )}
          <button
            disabled={!exact && !pending.length}
            onClick={() => void submit("patch")}
          >
            应用补丁
          </button>
        </details>
      )}
      {document && (
        <details>
          <summary>版本历史</summary>
          <button
            disabled={versionId !== document.currentVersionId}
            onClick={() => void submit("replace", true)}
          >
            保存全文候选版本
          </button>
          <label>
            文档版本
            <select
              aria-label="文档版本"
              value={versionId}
              onChange={(e) => load(document, e.target.value)}
            >
              {document.versions.map((v) => (
                <option key={v.id} value={v.id}>
                  版本 {v.revision}
                  {v.id === document.currentVersionId ? " · 当前" : ""}
                </option>
              ))}
            </select>
          </label>
          <label>
            文档名称
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            文本格式
            <input
              value={format}
              readOnly
              onChange={(e) => setFormat(e.target.value)}
            />
          </label>
          <button onClick={() => load(document)}>重新读取当前版本</button>
          <button
            disabled={versionId === document.currentVersionId}
            onClick={() => void submit("adopt")}
          >
            采纳所选版本
          </button>
        </details>
      )}
      <p role="status">{notice}</p>
    </fieldset>
  );
}
