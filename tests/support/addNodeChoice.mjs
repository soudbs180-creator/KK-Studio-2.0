/** Use the same select, inspect, and confirm flow as the desktop canvas. */
export async function addNodeChoice(scope, label) {
  const tools = ["漫剧分镜工作流", "架构蓝图映射", "文档与组合"];
  if (tools.includes(label))
    await scope.getByRole("button", { name: "创作工具", exact: true }).click();
  await scope.getByRole("menuitem", { name: label, exact: true }).click();
  const verb =
    tools.includes(label) || label === "3D 导演镜头台" ? "打开" : "添加";
  await scope.getByRole("button", { name: verb + label, exact: true }).click();
}
