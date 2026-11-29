import type { CreationProject } from "../../domain/creationTypes.ts";
export type ResourceVersions = ReadonlyMap<string, ReadonlyMap<string, string>>;

export function projectResourceVersions(p: CreationProject) {
  const versions = new Map<string, Map<string, string>>();
  function add(resource: string, version: string, label: string) {
    const list = versions.get(resource) ?? new Map<string, string>();
    list.set(version, label);
    versions.set(resource, list);
  }
  const items = new Map(p.items.map((item) => [item.id, item]));
  for (const ref of p.projectAssetRefs ?? []) add(ref.id, ref.id, ref.name);
  for (const item of p.items) {
    if (item.assetId) {
      add(item.id, item.assetId, item.title);
      add(item.assetId, item.assetId, item.title);
    }
  }
  for (const task of p.tasks) {
    for (const output of task.outputs ?? []) {
      if (!output.assetId || output.status !== "succeeded") continue;
      for (const owner of [task.sourceItemId, task.resultItemId]) {
        const item = owner && items.get(owner);
        if (!item) continue;
        const label =
          (output.model || task.model) + " · " + output.assetId.slice(-8);
        add(item.id, output.assetId, label);
        if (item.assetId) add(item.assetId, output.assetId, label);
      }
    }
  }
  for (const doc of p.projectRecords?.documents ?? [])
    for (const v of doc.versions) add(doc.id, v.id, "第 " + v.revision + " 版");
  return versions;
}
