/** Activate the canvas menu row after opening its tool group when needed. */
export async function addNodeChoice(scope, label) {
  const tools = ["漫剧分镜工作流", "架构蓝图映射", "文档与组合"];
  if (tools.includes(label))
    await scope.getByRole("button", { name: "创作工具", exact: true }).click();
  await scope.getByRole("menuitem", { name: label, exact: true }).click();
}
