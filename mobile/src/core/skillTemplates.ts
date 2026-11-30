export const skillTemplates = [
  {
    id: "animation",
    name: "三维动画短片",
    description: "根据故事创意完成角色、场景、镜头规划与视频整合。",
    instruction:
      "根据我提供的故事，按角色设定、场景和镜头拆出三维动画短片方案。逐镜写出景别、动作、时长和衔接，并标记必须跨镜头一致的元素。",
  },
  {
    id: "brand-film",
    name: "品牌宣传短片生成器",
    description: "基于品牌素材与推广目标，完成脚本、分镜和音画合成。",
    instruction:
      "根据我提供的品牌素材、受众和传播目标，制定宣传短片脚本。逐镜说明内容、时长、画面、旁白及配乐，把还缺的素材单独列出。",
  },
  {
    id: "product-ad",
    name: "极简产品广告生成器",
    description: "从产品图片和广告需求出发，输出可编辑的卖点表达。",
    instruction:
      "根据我的产品图和广告需求，梳理核心卖点，给出可编辑的文案及极简构图、灯光、材质建议。保留产品结构、标识和尺寸比例。",
  },
  {
    id: "video-prompt",
    name: "视频提示词整理",
    description: "把参考素材整理成可控的多模态视频生成指令。",
    instruction:
      "把我提供的参考素材整理为可编辑的逐镜视频提示词。分别写明主体、镜头运动、场景、时间与声音，并注明源素材无法确认的内容。",
  },
] as const;
export type SkillTemplate = (typeof skillTemplates)[number];
