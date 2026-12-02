import { useEffect, useRef, useState } from "react";
import type { CreationProject } from "../features/creation/index.ts";
import {
  paginateProjectTrash,
  type ProjectLibraryActions,
} from "../features/projects/index.ts";
import UiIcon from "./UiIcon";

export default function ProjectTrashList({
  projects,
  actions,
  search,
}: {
  projects: readonly CreationProject[];
  actions?: ProjectLibraryActions;
  search: string;
}) {
  const [requestedPage, setPage] = useState(1);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => setPage(1), [search]);

  const matching = projects.filter((project) =>
    `${project.name} ${project.prompt}`.toLowerCase().includes(search),
  );
  const page = paginateProjectTrash(matching, { page: requestedPage });
  useEffect(() => {
    if (requestedPage > page.page) setPage(page.page);
  }, [requestedPage, page.page]);
  const groups =
    actions?.groups.filter(
      (group) =>
        group.deletedAt !== undefined &&
        group.name.toLowerCase().includes(search),
    ) ?? [];

  return (
    <section className="project-trash-content" data-pencil-node="qEn4d">
      <h2 ref={heading} tabIndex={-1}>
        回收站
      </h2>
      <p>可以恢复移入回收站的项目和项目文件夹。</p>
      {groups.map((group) => (
        <article className="project-trash-row" key={group.id}>
          <UiIcon name="folder" size={20} />
          <strong>{group.name}</strong>
          <button
            className="ui-capsule"
            type="button"
            aria-label={`恢复项目文件夹 ${group.name}`}
            disabled={!actions?.canEdit}
            onClick={() => {
              heading.current?.focus({ preventScroll: true });
              actions?.onRestoreGroup(group.id);
            }}
          >
            恢复项目文件夹
          </button>
        </article>
      ))}
      {page.items.map((project) => (
        <article
          className="project-trash-row"
          key={project.id}
          data-project-id={project.id}
          data-pencil-node="AvkQe"
        >
          <UiIcon name="file-text" size={20} />
          <div>
            <strong>{project.name}</strong>
            <small>
              移入于 {new Date(project.trashedAt!).toLocaleDateString("zh-CN")}
            </small>
          </div>
          <button
            className="ui-capsule"
            type="button"
            aria-label={`恢复项目 ${project.name}`}
            disabled={!actions?.canEdit}
            onClick={() => {
              heading.current?.focus({ preventScroll: true });
              actions?.onRestore(project.id);
            }}
          >
            恢复项目
          </button>
        </article>
      ))}
      {page.pageCount > 1 && (
        <nav className="project-library-actions" aria-label="回收站分页">
          <button
            type="button"
            className="ui-capsule"
            disabled={page.page === 1}
            onClick={() => setPage(page.page - 1)}
          >
            上一页
          </button>
          <span aria-live="polite">
            第 {page.page} / {page.pageCount} 页
          </span>
          <button
            type="button"
            className="ui-capsule"
            disabled={page.page === page.pageCount}
            onClick={() => setPage(page.page + 1)}
          >
            下一页
          </button>
        </nav>
      )}
      {!page.total && !groups.length && (
        <div className="catalog-empty" role="status" data-pencil-node="miIsU">
          <span className="catalog-empty-mark" aria-hidden="true">
            <UiIcon name="trash-2" size={24} />
          </span>
          <p>
            {search
              ? "没有找到匹配的项目"
              : "回收站为空，移入的项目会在这里显示。"}
          </p>
        </div>
      )}
    </section>
  );
}
