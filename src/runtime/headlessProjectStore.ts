import {
  snapshotWriteBlockReason,
  type CreationProject,
  type CreationSnapshot,
} from "../domain/creationModel.ts";

/** Persist must compare expectedRevision against the durable store before writing. */
export function createHeadlessProjectStore(
  initial: CreationSnapshot,
  persist: (
    snapshot: CreationSnapshot,
    expectedRevision: number,
  ) => Promise<void>,
) {
  let snapshot = initial;
  let scopeVersion = 0;
  let scopeController = new AbortController();
  let persistedRevision = initial.revision;
  let failed = false;
  let tail = Promise.resolve();
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());
  const getProject = () =>
    snapshot.projects.find(
      ({ id, trashedAt }) =>
        id === snapshot.activeProjectId && trashedAt === undefined,
    );
  const getBlockReason = () =>
    snapshotWriteBlockReason(snapshot) ??
    (failed ? "项目尚未保存成功，请先重试保存。" : undefined);

  function install(next: CreationSnapshot) {
    const reason = getBlockReason() ?? snapshotWriteBlockReason(next);
    if (reason) throw new Error(reason);
    const scopeChanged = next.activeProjectId !== snapshot.activeProjectId;
    snapshot = { ...next, revision: snapshot.revision + 1 };
    if (scopeChanged) {
      const previous = scopeController;
      scopeController = new AbortController();
      scopeVersion++;
      previous.abort();
    }
    notify();
  }
  return {
    getSnapshot: () => snapshot,
    getScopeVersion: () => scopeVersion,
    getScopeSignal: () => scopeController.signal,
    getProject,
    getBlockReason,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    selectProject(id: string) {
      if (
        !snapshot.projects.some((p) => p.id === id && p.trashedAt === undefined)
      )
        throw new Error("项目不可用。");
      if (id !== snapshot.activeProjectId)
        install({ ...snapshot, activeProjectId: id });
    },
    commit(project: CreationProject) {
      const current = getProject();
      if (
        current?.id !== project.id ||
        current.activeChatId !== project.activeChatId
      )
        throw new Error("项目或聊天已切换。");
      install({
        ...snapshot,
        projects: snapshot.projects.map((p) =>
          p.id === project.id ? project : p,
        ),
      });
    },
    flush(): Promise<void> {
      const save = tail.then(async () => {
        if (snapshot.revision === persistedRevision) return;
        const next = snapshot;
        try {
          await persist(next, persistedRevision);
          persistedRevision = next.revision;
        } catch (error) {
          failed = true;
          notify();
          throw error;
        }
        if (failed) {
          failed = false;
          notify();
        }
      });
      tail = save.catch(() => {});
      return save;
    },
  };
}

export type HeadlessProjectStore = ReturnType<
  typeof createHeadlessProjectStore
>;
