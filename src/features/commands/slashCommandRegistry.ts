export interface SlashCommandContext {
  prompt: string;
  setPrompt: (text: string) => void;
  openModal?: (modalId: string) => void;
  openDrawer?: (drawerId: string) => void;
  setStatus?: (status: string) => void;
  projectId?: string;
  openPresentation?: () => Promise<void>;
  openDirector?: () => Promise<void>;
  manageCodeProject?: (action: string) => Promise<void>;
  editSequence?: (action: string, values: string[]) => Promise<void>;
  editMedia?: (
    operation: LocalMediaOperation,
    range: number[],
  ) => Promise<void>;
}

const localMediaActions = [
  [
    "sequence",
    "创建剪辑工程",
    "按顺序选取视频，保存含原件的可编辑 KK 剪辑工程。",
  ],
  ["merge", "拼接视频", "按选择顺序拼接两段视频，保留音轨，另存为 MP4。"],
  ["trim", "裁剪视频", "在上一行输入起止秒数，例如 1.5 5，然后选择视频。"],
  [
    "erase-subtitles",
    "自动去除烧录字幕",
    "用 Windows 本机 OCR 检测画面下半部的字幕，按出现时间去除并另存视频。",
  ],
  [
    "erase-text",
    "去除画面文字",
    "输入文字区域的左、上、右、下坐标（0 至 1），例如 0.2 0.8 0.8 0.9。可输入多组，然后选择视频。",
  ],
  ["soundtrack", "替换视频音轨", "选取视频和配音文件，另存含新音轨的 MP4。"],
  ["audio", "提取音轨", "从本地音视频导出 WAV。"],
  [
    "voice-clone",
    "克隆本地音色",
    "依次选择要朗读的文稿和有权使用的参考音频，用本机 Qwen3-TTS 合成 WAV。",
  ],
  [
    "voice-design",
    "按描述设计音色",
    "依次选择要朗读的文稿和描述新音色的文稿，用本机 Qwen3-TTS 合成 WAV。",
  ],
  [
    "isolate-voice",
    "分离人声",
    "从混合音轨中分离人声并另存 WAV，使用本机安装的 TorchAudio 人声模型。",
  ],
  [
    "speak",
    "本地语音合成",
    "用 Windows 本机语音朗读中文或英文文稿，保存为 WAV。",
  ],
  [
    "transcribe",
    "本地语音转字幕",
    "在本机使用 Whisper 把音视频中的语音转为带时间码的 SRT 字幕。",
  ],
  ["srt", "转换为 SRT 字幕", "选择字幕文件，保留时间码并导出 SRT。"],
  ["vtt", "转换为 WebVTT 字幕", "选择字幕文件，保留时间码并导出 WebVTT。"],
] as const;

export type LocalMediaOperation = (typeof localMediaActions)[number][0];

export interface SlashCommand {
  id: string;
  slash: string; // e.g. "/image"
  name: string; // e.g. "图片生成设置"
  aliases: string[]; // e.g. ["/i", "/img", "生图"]
  description: string;
  icon?: string;
  category?: "generation" | "editing" | "model" | "preset" | "utility";
  execute: (ctx: SlashCommandContext, args?: string) => void | Promise<void>;
}

export class SlashCommandRegistry {
  private commands = new Map<string, SlashCommand>();

  constructor(initial: SlashCommand[] = []) {
    for (const cmd of initial) {
      this.register(cmd);
    }
  }

  register(command: SlashCommand): void {
    this.commands.set(command.id, command);
  }

  unregister(id: string): boolean {
    return this.commands.delete(id);
  }

  get(id: string): SlashCommand | undefined {
    return this.commands.get(id);
  }

  list(): SlashCommand[] {
    return [...this.commands.values()];
  }

  /**
   * 前缀与模糊搜索匹配命令。
   * 支持输入前几个字母即可补齐（如 /i、/mod、/e 等）。
   */
  match(query: string): SlashCommand[] {
    const raw = query.trim().toLowerCase();
    // 允许带斜杠或不带斜杠检索（例如 "/im" 或 "im"）
    const clean = raw.startsWith("/") ? raw.slice(1) : raw;

    if (!clean) {
      return this.list();
    }

    const matched: Array<{ cmd: SlashCommand; score: number }> = [];

    for (const cmd of this.commands.values()) {
      const slashWithoutPrefix = cmd.slash.slice(1).toLowerCase();
      let score = -1;

      if (slashWithoutPrefix === clean) {
        score = 100; // 精确匹配
      } else if (slashWithoutPrefix.startsWith(clean)) {
        score = 80 - (slashWithoutPrefix.length - clean.length); // 前缀匹配
      } else {
        // 别名匹配
        for (const alias of cmd.aliases) {
          const aliasClean = alias.startsWith("/")
            ? alias.slice(1).toLowerCase()
            : alias.toLowerCase();
          if (aliasClean === clean) {
            score = Math.max(score, 90);
          } else if (aliasClean.startsWith(clean)) {
            score = Math.max(score, 70);
          } else if (aliasClean.includes(clean)) {
            score = Math.max(score, 50);
          }
        }

        // 描述或名称包含
        if (score < 0) {
          if (cmd.name.toLowerCase().includes(clean)) {
            score = 40;
          } else if (cmd.description.toLowerCase().includes(clean)) {
            score = 20;
          }
        }
      }

      if (score > 0) {
        matched.push({ cmd, score });
      }
    }

    return matched.sort((a, b) => b.score - a.score).map((item) => item.cmd);
  }
}

export const BUILTIN_SLASH_COMMANDS: SlashCommand[] = [
  {
    id: "visual-research",
    slash: "/visual-research",
    name: "视觉调研模板",
    aliases: ["视觉调研", "Astra"],
    category: "preset",
    description: "将光比、色彩、焦段和分镜参考加入当前草稿。",
    execute: ({ prompt, setPrompt, setStatus }) => {
      const template =
        "请作为 Astra 视觉调研助手，围绕当前创作主题归纳：1）主色调与光比参考；2）推荐焦段与机位语言；3）可直接转为画布节点的分镜设定要点。";
      const next = [prompt.trimEnd(), template].filter(Boolean).join("\n\n");
      if (next.length > 7500) {
        setStatus?.("草稿空间不足，请缩短现有内容后再添加模板。");
        return;
      }
      setPrompt(next);
    },
  },
  ...(
    [
      [
        "checkpoint",
        "保存代码检查点",
        "保存工程源码到本机 .kkcode 文件，跳过依赖、构建缓存及常见私钥文件。",
      ],
      [
        "status",
        "比较代码检查点",
        "列出工程相对检查点新增、修改和移除的文件。",
      ],
      ["restore", "恢复代码检查点", "从检查点把源码恢复到所选位置的新目录。"],
      [
        "publish",
        "发布静态网站",
        "选择包含 index.html 的构建目录，将新版本发布到本地或已挂载的网站目录。",
      ],
    ] as const
  ).map(([action, name, description]): SlashCommand => ({
    id: "code-" + action,
    slash: "/code-" + action,
    aliases: [name],
    category: "utility",
    name,
    description,
    execute: (ctx) => {
      if (!ctx.manageCodeProject)
        throw new Error("请在 KK Design 桌面版打开本机代码工程。");
      return ctx.manageCodeProject(action);
    },
  })),
  ...(
    [
      ["split", "分割镜头", "在上一行输入镜头编号与该镜头内的秒数。"],
      ["trim", "裁剪工程镜头", "在上一行输入镜头编号、原件起点和终点秒数。"],
      ["move", "调整镜头顺序", "在上一行输入原镜头编号和新位置，均从 1 开始。"],
      ["soundtrack", "为工程配音", "选择音轨，保存带配音的工程。"],
      [
        "transition",
        "镜头淡入淡出",
        "在上一行输入前一镜头的编号和转场秒数，输入 0 可移除转场。",
      ],
      ["waveform", "导出音轨波形", "从工程当前时间线导出波形 PNG。"],
      [
        "add-track",
        "叠加音轨",
        "输入开始秒数和音量倍率（0 至 2），选择要叠加的音频。",
      ],
      ["remove-track", "移除叠加音轨", "输入音轨添加顺序中的编号，从 1 开始。"],
      ["undo", "撤销剪辑", "恢复上一步并保留后续历史。"],
      ["redo", "重做剪辑", "恢复被撤销的修改。"],
      ["export", "导出剪辑工程", "从内嵌原件与已保存的时间线渲染 MP4。"],
    ] as const
  ).map(([action, name, description]): SlashCommand => ({
    id: "media-sequence-" + action,
    slash: "/sequence-" + action,
    aliases: [name],
    category: "editing",
    name,
    description,
    execute: (ctx) =>
      ctx.editSequence?.(
        action,
        [
          "move",
          "trim",
          "split",
          "transition",
          "add-track",
          "remove-track",
        ].includes(action)
          ? ctx.prompt.trim().split(/\s+/).filter(Boolean)
          : [],
      ),
  })),
  {
    id: "media-director",
    slash: "/director",
    name: "打开三维导演台",
    aliases: ["导演台", "三维预演"],
    category: "editing",
    description: "摆放角色和道具，调整关节，设置机位与关键帧并导出分镜预演图。",
    execute: (ctx) => ctx.openDirector?.(),
  },
  {
    id: "media-slides",
    slash: "/slides",
    name: "预览演示文稿",
    aliases: ["pptx", "幻灯片"],
    category: "utility",
    description: "打开本地 PPTX，或将 Markdown 大纲按标题生成多页演示文稿。",
    execute: (ctx) => ctx.openPresentation?.(),
  },
  ...localMediaActions.map(([operation, name, description]): SlashCommand => ({
    id: "media-" + operation,
    slash: "/" + operation,
    name,
    aliases: [name],
    category: "editing",
    description,
    execute: (ctx) => {
      if (!ctx.editMedia)
        throw new Error("请在 KK Design 桌面版使用本地剪辑。");
      const range =
        operation === "trim" || operation === "erase-text"
          ? ctx.prompt.trim().split(/\s+/).filter(Boolean).map(Number)
          : [];
      return ctx.editMedia(operation, range);
    },
  })),
  {
    id: "cmd-image",
    slash: "/image",
    aliases: ["/i", "/img", "生图", "画图"],
    name: "图片生成配置",
    description: "配置生图数量、尺寸比例与参数，或切换文生图/图生图",
    icon: "image",
    category: "generation",
    execute: (ctx) => {
      ctx.openModal?.("composer/image-settings");
      ctx.setStatus?.("已打开生图参数面板。");
    },
  },
  {
    id: "cmd-edit",
    slash: "/edit",
    aliases: ["/e", "/ed", "重绘", "涂抹", "编辑"],
    name: "局部重绘与涂抹",
    description: "激活当前选中卡片或首张参考图的色块涂抹编辑模式",
    icon: "brush",
    category: "editing",
    execute: (ctx) => {
      ctx.openModal?.("canvas/image-editor");
      ctx.setStatus?.("已激活局部涂抹重绘。");
    },
  },
  {
    id: "cmd-model",
    slash: "/model",
    aliases: ["/m", "/mod", "模型", "切换模型"],
    name: "切换底层模型",
    description:
      "快速切换当前项目使用的 AI 生图或推理模型（Codex/FLUX/Gemini）",
    icon: "cpu",
    category: "model",
    execute: (ctx) => {
      ctx.openModal?.("settings/providers");
      ctx.setStatus?.("已打开模型选择面板。");
    },
  },
  {
    id: "cmd-skill",
    slash: "/skill",
    aliases: ["/s", "/sk", "技能", "提示词"],
    name: "应用提示词技能",
    description: "一键引入电商白底、商用场景、胶片质感等优质预设 Prompt",
    icon: "magicpen",
    category: "preset",
    execute: (ctx) => {
      ctx.openModal?.("skills");
      ctx.setStatus?.("已打开技能库。");
    },
  },
  {
    id: "cmd-clear",
    slash: "/clear",
    aliases: ["/c", "/cl", "清空", "重置"],
    name: "清空输入草稿",
    description: "快速清空当前输入框文字与已附加的临时素材",
    icon: "trash",
    category: "utility",
    execute: (ctx) => {
      ctx.setPrompt("");
      ctx.setStatus?.("草稿已清空。");
    },
  },
];

export const defaultSlashRegistry = new SlashCommandRegistry(
  BUILTIN_SLASH_COMMANDS,
);
