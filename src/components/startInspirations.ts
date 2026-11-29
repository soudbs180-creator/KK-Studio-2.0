export const INSPIRATION_CATEGORIES = [
  "精选",
  "品牌广告",
  "产品视觉",
  "影视分镜",
  "二次元 PV",
] as const;

export const INSPIRATIONS = [
  {
    id: "blue-hour",
    title: "城市蓝调夜景 · 广角建筑",
    description: "用一张参考图规划镜头、节奏和配乐，适合快速验证画面方向。",
    image: "/design/pen/inspiration-city",
    category: "精选",
    metadata: "建筑摄影 · 16:9 · 2K",
  },
  {
    id: "product-story",
    title: "奢华暗调香水 · 产品视觉",
    description: "把产品卖点拆成可编辑的画面节点，再交给模型继续完善。",
    image: "/design/pen/inspiration-product",
    category: "品牌广告",
    metadata: "品牌广告 · 4:5 · 2K",
  },
  {
    id: "mv-board",
    title: "赛博舞台激光 · 演唱会片头",
    description: "从一句歌词开始，生成镜头草稿与视觉参考，保持创作方向可控。",
    image: "/design/pen/inspiration-concert",
    category: "影视分镜",
    metadata: "影视片头 · 16:9 · 4K",
  },
  {
    id: "studio-camera",
    title: "极简工业相机 · 棚拍布光",
    description:
      "还原金属皮革微距质感与侧逆轮廓光，一键衔接高清精修与图层拆分。",
    image: "/design/pen/inspiration-camera",
    category: "产品视觉",
    metadata: "产品视觉 · 16:9 · 2K",
  },
];
