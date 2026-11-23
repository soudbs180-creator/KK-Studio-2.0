import { useState } from "react";
import type { CompositionVersion } from "../../domain/projectRecords.ts";
import type { ResourceVersions } from "./projectResourceVersions.ts";
type Entry = {
  action: "add_member";
  role: string;
  resourceId?: string;
  versionId?: string;
  clientMemberKey: string;
};

export default function MemberForm({
  resources,
  versions,
  member,
  change,
}: {
  resources: Map<string, string>;
  versions: ResourceVersions;
  member?: CompositionVersion["members"][number];
  change: (ops: Record<string, unknown>[]) => Promise<boolean>;
}) {
  const [role, setRole] = useState(member?.role ?? "镜头");
  const [resource, setResource] = useState(member?.resourceId ?? "");
  const [version, setVersion] = useState(member?.versionId ?? "");
  const [pending, setPending] = useState<Entry[]>([]);
  const choices = versions.get(resource);
  const entry = (): Entry => ({
    action: "add_member",
    clientMemberKey: crypto.randomUUID(),
    role: role.trim(),
    ...(resource ? { resourceId: resource } : {}),
    ...(version ? { versionId: version } : {}),
  });
  return (
    <div className="record-form">
      <label>
        {member ? "替换后的角色" : "成员角色"}
        <input value={role} onChange={(e) => setRole(e.target.value)} />
      </label>
      <label>
        {member ? "替换为资源" : "项目资源"}
        <select
          value={resource}
          onChange={(e) => {
            setResource(e.target.value);
            setVersion("");
          }}
        >
          {(!member || !member.resourceId) && <option value="">空成员</option>}
          {[...resources].map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {choices?.size ? (
        <label>
          使用版本
          <select value={version} onChange={(e) => setVersion(e.target.value)}>
            <option value="">跟随当前版本</option>
            {[...choices].map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {pending.length > 0 && (
        <ul aria-label="待加入的成员">
          {pending.map((e) => (
            <li key={e.clientMemberKey}>
              <span>
                {e.role} · {resources.get(e.resourceId ?? "")}
                {e.versionId &&
                  " · " + versions.get(e.resourceId!)?.get(e.versionId)}
              </span>
              <button
                type="button"
                aria-label={"移除待加入项 " + e.role}
                onClick={() => setPending(pending.filter((i) => i !== e))}
              >
                移除
              </button>
            </li>
          ))}
        </ul>
      )}
      {!member && (
        <button
          type="button"
          disabled={!role.trim() || !resource || pending.length >= 1999}
          onClick={() => {
            setPending([...pending, entry()]);
            setResource("");
            setVersion("");
          }}
        >
          再选一项
        </button>
      )}
      <button
        type="button"
        disabled={!role.trim()}
        onClick={async () => {
          const ops = member
            ? [
                {
                  action: "update_member",
                  memberId: member.id,
                  role: role.trim(),
                  ...(resource ? { resourceId: resource } : {}),
                  versionId: version || null,
                },
              ]
            : [...pending, ...(resource || !pending.length ? [entry()] : [])];
          if (await change(ops)) setPending([]);
        }}
      >
        {member ? "替换成员" : "确认添加"}
      </button>
    </div>
  );
}
