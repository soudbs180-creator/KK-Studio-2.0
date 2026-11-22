import type { ResourceVersions } from "./projectResourceVersions.ts";
import MemberForm from "./MemberForm";
import CompositionProperties from "./CompositionProperties";
import { useState } from "react";
import type { Composition } from "../../domain/projectRecords.ts";
import type { RecordAction } from "./DocumentEditor";
export default function CompositionEditor({
  compositions,
  resources,
  versions,
  run,
}: {
  compositions: Composition[];
  resources: Map<string, string>;
  versions: ResourceVersions;
  run: RecordAction;
}) {
  const [id, setId] = useState(""),
    [base, setBase] = useState(0),
    [revision, setRevision] = useState(0),
    [name, setName] = useState(""),
    [type, setType] = useState("分镜"),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState("");
  const ordered = compositions
    .map((c) => ({ c, v: c.versions.at(-1)! }))
    .sort((a, b) => a.v.position - b.v.position)
    .filter(
      ({ c, v }) =>
        c.id === id ||
        [
          v.name,
          v.typeId,
          ...Object.values(v.attributes),
          ...v.members.map((m) => resources.get(m.resourceId ?? "") ?? ""),
        ].some((x) => x.toLowerCase().includes(query.toLowerCase())),
    );
  const current = compositions.find((c) => c.id === id);
  const displayed = current?.versions.find((v) => v.revision === revision);
  function load(c?: Composition, rev = c?.versions.at(-1)?.revision) {
    const v = c?.versions.find((v) => v.revision === rev);
    setId(c?.id ?? "");
    setBase(c?.versions.at(-1)?.revision ?? 0);
    setRevision(rev ?? 0);
    setName(v?.name ?? "");
    setType(v?.typeId ?? "分镜");
    setNotice("");
    setAdding(false);
  }
  async function edit(action: string, fields: Record<string, unknown> = {}) {
    if (busy) return false;
    setBusy(true);
    try {
      const result = (await run("kk_composition_edit", {
        action,
        ...(id ? { compositionId: id, expectedRevision: base } : {}),
        ...fields,
      })) as { id: string; revision: number; name: string; typeId: string };
      setId(result.id);
      setRevision(result.revision);
      setBase(result.revision);
      setName(result.name);
      setType(result.typeId);
      setNotice("组合已保存");
      return true;
    } catch (e) {
      setNotice(String(e));
      return false;
    } finally {
      setBusy(false);
    }
  }
  const historical = revision !== current?.versions.at(-1)?.revision;
  const change = (op: Record<string, unknown>) =>
    void edit("update", { operations: [op] });
  const saveMembers = (operations: Record<string, unknown>[]) =>
    edit("update", { operations });
  const nameFields = (
    <>
      <label>
        组合名称
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label>
        组合类型
        <input
          value={type}
          disabled={Boolean(id)}
          onChange={(e) => setType(e.target.value)}
        />
      </label>
      <button
        disabled={!name.trim() || !type.trim() || Boolean(id && historical)}
        onClick={() =>
          void edit(id ? "rename" : "ensure", { name, typeId: type })
        }
      >
        {id ? "保存组合名称" : "创建组合"}
      </button>
    </>
  );
  return (
    <fieldset aria-label="组合与修订" disabled={busy}>
      <legend className="sr-only">组合与修订</legend>
      <label>
        项目组合
        <select
          value={id}
          onChange={(e) =>
            load(compositions.find((c) => c.id === e.target.value))
          }
        >
          <option value="">新组合</option>
          {ordered.map(({ c }) => (
            <option value={c.id} key={c.id}>
              {c.versions.at(-1)?.name}
            </option>
          ))}
        </select>
      </label>
      {!current && (
        <>
          {compositions.length > 0 && (
            <details>
              <summary>查找组合</summary>{" "}
              <label>
                查找组合
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
            </details>
          )}
          {nameFields}
        </>
      )}
      {current && displayed && (
        <>
          <fieldset disabled={historical}>
            <legend className="sr-only">组合成员</legend>
            <div className="record-member-heading">
              <h3>组合成员</h3>
              <button
                className="record-primary"
                aria-expanded={adding}
                onClick={() => setAdding(!adding)}
              >
                添加成员
              </button>
            </div>
            {adding && (
              <MemberForm
                key={id}
                resources={resources}
                versions={versions}
                change={saveMembers}
              />
            )}
            <ol>
              {displayed.members.map((m, i) => (
                <li key={m.id}>
                  <span>
                    {m.role} · {resources.get(m.resourceId ?? "") ?? "空成员"}
                    {m.versionId &&
                      " · " +
                        (versions.get(m.resourceId ?? "")?.get(m.versionId) ??
                          m.versionId)}
                  </span>
                  <details>
                    <summary>成员操作</summary>
                    <button
                      disabled={i === 0}
                      onClick={() =>
                        change({
                          action: "move_member",
                          memberId: m.id,
                          position: i - 1,
                        })
                      }
                    >
                      上移
                    </button>
                    <button
                      disabled={i === displayed.members.length - 1}
                      onClick={() =>
                        change({
                          action: "move_member",
                          memberId: m.id,
                          position: i + 1,
                        })
                      }
                    >
                      下移
                    </button>
                    <MemberForm
                      key={[m.id, m.role, m.resourceId, m.versionId].join(":")}
                      member={m}
                      resources={resources}
                      versions={versions}
                      change={saveMembers}
                    />
                    <button
                      onClick={() =>
                        change({ action: "remove_member", memberId: m.id })
                      }
                    >
                      移除成员
                    </button>
                  </details>
                </li>
              ))}
            </ol>
          </fieldset>
          <details>
            <summary>组合设置</summary>
            <label>
              查找组合
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            {nameFields}
            <fieldset disabled={historical}>
              {" "}
              <CompositionProperties
                version={displayed}
                count={compositions.length}
                edit={edit}
              />
              <button
                onClick={() => void edit("duplicate", { name: name + " 副本" })}
              >
                复制组合
              </button>
              <button
                onClick={() =>
                  void edit("set_lifecycle", {
                    lifecycle:
                      displayed.lifecycle === "archived"
                        ? "active"
                        : "archived",
                  })
                }
              >
                {displayed.lifecycle === "archived" ? "取消归档" : "归档组合"}
              </button>
            </fieldset>
          </details>
          <details>
            <summary>修订历史</summary>{" "}
            <label>
              组合修订
              <select
                value={revision}
                onChange={(e) => load(current, Number(e.target.value))}
              >
                {current.versions.map((v) => (
                  <option key={v.revision} value={v.revision}>
                    修订 {v.revision}
                  </option>
                ))}
              </select>
            </label>
            <button onClick={() => load(current)}>重新读取最新修订</button>
            <button
              disabled={!historical}
              onClick={() => void edit("restore", { revision })}
            >
              恢复此修订
            </button>
          </details>
        </>
      )}
      <p role="status">{notice}</p>
    </fieldset>
  );
}
