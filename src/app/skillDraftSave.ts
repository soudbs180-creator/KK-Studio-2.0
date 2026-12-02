export async function confirmSkillDraftSave(
  flush: () => Promise<void>,
  location: string,
) {
  try {
    await flush();
    return "Skill 已应用到" + location + "草稿。";
  } catch (error) {
    return (
      "技能已加入草稿，保存失败：" +
      (error instanceof Error ? error.message : "请重试保存。")
    );
  }
}
