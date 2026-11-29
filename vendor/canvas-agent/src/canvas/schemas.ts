import { z } from "zod";
import { CanvasOpSchema } from "./atomic-schema.js";
import { configToolNames, configToolInputSchemas, configToolDescriptions } from "../config/tools.js";

const recordSchema = z.record(z.string(), z.unknown());
const positionSchema = z.object({ x: z.number(), y: z.number() });
const viewportSchema = z.object({ x: z.number(), y: z.number(), k: z.number() });
const nodeTypeSchema = z.enum(["image", "text", "config", "video", "audio"]);
const generationModeSchema = z.enum(["text", "image", "video", "audio"]);

/** Canvas Agent 对外提供的工具名称。 */
export const toolNames = [
    ...configToolNames,
    "canvas_get_state",
    "canvas_get_selection",
    "canvas_export_snapshot",
    "canvas_apply_ops",
    "canvas_create_node",
    "canvas_create_attachment_nodes",
    "canvas_create_text_node",
    "canvas_create_text_nodes",
    "canvas_create_config_node",
    "canvas_create_image_prompt_flow",
    "canvas_create_reverse_prompt_flow",
    "canvas_get_result",
    "canvas_create_generation_flow",
    "canvas_generate_text",
    "canvas_generate_image",
    "canvas_generate_video",
    "canvas_generate_audio",
    "canvas_update_node",
    "canvas_update_node_text",
    "canvas_move_nodes",
    "canvas_resize_node",
    "canvas_delete_nodes",
    "canvas_connect_nodes",
    "canvas_select_nodes",
    "canvas_set_viewport",
    "canvas_run_generation",
    "generation_get_status",
] as const;
export type ToolName = (typeof toolNames)[number];

export const canvasOpSchema = z.discriminatedUnion("type", [
    z.object({ type: z.literal("canvas_operation"), operation: CanvasOpSchema }).strict(),
    z.object({ type: z.literal("add_node"), nodeType: nodeTypeSchema.optional(), id: z.string().optional(), title: z.string().optional(), x: z.number().optional(), y: z.number().optional(), width: z.number().optional(), height: z.number().optional(), position: positionSchema.optional(), metadata: recordSchema.optional() }).passthrough(),
    z.object({ type: z.literal("update_node"), id: z.string(), patch: recordSchema.optional(), metadata: recordSchema.optional() }).passthrough(),
    z.object({ type: z.literal("delete_node"), id: z.string().optional(), ids: z.array(z.string()).optional() }).passthrough(),
    z.object({ type: z.literal("delete_connections"), id: z.string().optional(), ids: z.array(z.string()).optional(), all: z.boolean().optional() }).passthrough(),
    z.object({ type: z.literal("connect_nodes"), id: z.string().optional(), fromNodeId: z.string(), toNodeId: z.string() }).passthrough(),
    z.object({ type: z.literal("set_viewport"), viewport: viewportSchema }).passthrough(),
    z.object({ type: z.literal("select_nodes"), ids: z.array(z.string()) }).passthrough(),
    z.object({ type: z.literal("run_generation"), nodeId: z.string(), mode: generationModeSchema.optional(), prompt: z.string().optional() }).passthrough(),
]);

const textNodeSchema = z.object({
    text: z.string(),
    title: z.string().optional(),
    x: z.number().optional(),
    y: z.number().optional(),
    width: z.number().optional(),
    height: z.number().optional(),
});

const generationOptionsSchema = z.object({
    model: z.string().optional(),
    size: z.string().optional(),
    quality: z.string().optional(),
    count: z.number().optional(),
    seconds: z.string().optional(),
    vquality: z.string().optional(),
    generateAudio: z.string().optional(),
    watermark: z.string().optional(),
    videoMode: z.string().optional(),
    audioVoice: z.string().optional(),
    audioFormat: z.string().optional(),
    audioSpeed: z.string().optional(),
    audioInstructions: z.string().optional(),
});

const generationFlowSchema = z.object({
    prompt: z.string(),
    title: z.string().optional(),
    x: z.number().optional(),
    y: z.number().optional(),
    referenceNodeIds: z.array(z.string()).optional(),
});

export const mutationFields = {
    expectedRevision: z.number().int().nonnegative(),
    idempotencyKey: z.string().trim().min(1).max(160),
};

export const toolInputSchemas = {
    generation_get_status: z.strictObject({ scope: z.enum(["all", "canvas", "image", "video", "audio", "text"]).optional(),
  status: z.enum(["queued", "running", "unknown", "partial", "succeeded", "failed", "cancelled", "offline", "interrupted"]).optional(),
  sessionId: z.string().min(1).max(160).optional(),
  resourceId: z.string().min(1).max(160).optional(),
  createdFrom: z.number().int().nonnegative().optional(),
  createdTo: z.number().int().nonnegative().optional(),
  cursor: z.strictObject({
    projectId: z.string().min(1).max(160), createdAt: z.number().int().nonnegative(), id: z.string().min(1).max(160)
  }).optional(), taskId: z.string().min(1).max(160).optional(), nodeIds: z.array(z.string().min(1).max(160)).max(500).optional(), limit: z.number().int().min(1).max(100).optional() }),
    ...configToolInputSchemas,
    canvas_get_state: z.object({}).passthrough(),
    canvas_get_selection: z.object({}).passthrough(),
    canvas_export_snapshot: z.object({}).passthrough(),
    canvas_apply_ops: z.strictObject({ ...mutationFields, ops: z.array(canvasOpSchema).min(1).max(500) }),
    canvas_create_node: z.object({ nodeType: nodeTypeSchema, title: z.string().optional(), x: z.number().optional(), y: z.number().optional(), width: z.number().optional(), height: z.number().optional(), metadata: recordSchema.optional() }),
    canvas_create_attachment_nodes: z.object({ attachmentIds: z.array(z.string().min(1).max(160)).min(1).max(6), x: z.number().optional(), y: z.number().optional(), gap: z.number().min(0).max(2048).optional(), direction: z.enum(["row", "column"]).optional() }),
    canvas_create_text_node: z.object({ text: z.string().optional(), x: z.number().optional(), y: z.number().optional(), title: z.string().optional(), width: z.number().optional(), height: z.number().optional() }),
    canvas_create_text_nodes: z.object({ items: z.array(textNodeSchema).min(1), x: z.number().optional(), y: z.number().optional(), gap: z.number().optional(), direction: z.enum(["row", "column"]).optional() }),
    canvas_create_config_node: z.object({ prompt: z.string().optional(), mode: generationModeSchema.optional(), title: z.string().optional(), x: z.number().optional(), y: z.number().optional(), width: z.number().optional(), height: z.number().optional(), autoRun: z.boolean().optional() }).merge(generationOptionsSchema),
    canvas_create_image_prompt_flow: z.object({ prompt: z.string(), x: z.number().optional(), y: z.number().optional(), autoRun: z.boolean().optional() }).merge(generationOptionsSchema),
    canvas_create_reverse_prompt_flow: z.object({ imageNodeId: z.string().optional(), attachmentId: z.string().optional(), prompt: z.string().optional(), autoRun: z.boolean().optional(), x: z.number().optional(), y: z.number().optional() }).merge(generationOptionsSchema),
    canvas_get_result: z.object({ nodeId: z.string(), wait: z.boolean().optional() }),
    canvas_create_generation_flow: generationFlowSchema.extend({ mode: generationModeSchema.optional(), autoRun: z.boolean().optional() }).merge(generationOptionsSchema),
    canvas_generate_text: generationFlowSchema.merge(generationOptionsSchema),
    canvas_generate_image: generationFlowSchema.merge(generationOptionsSchema),
    canvas_generate_video: generationFlowSchema.merge(generationOptionsSchema),
    canvas_generate_audio: generationFlowSchema.merge(generationOptionsSchema),
    canvas_update_node: z.object({ id: z.string(), patch: recordSchema.optional(), metadata: recordSchema.optional() }),
    canvas_update_node_text: z.object({ id: z.string(), text: z.string(), title: z.string().optional() }),
    canvas_move_nodes: z.object({ items: z.array(z.object({ id: z.string(), x: z.number().optional(), y: z.number().optional(), dx: z.number().optional(), dy: z.number().optional() })).min(1) }),
    canvas_resize_node: z.object({ id: z.string(), width: z.number(), height: z.number(), freeResize: z.boolean().optional() }),
    canvas_delete_nodes: z.object({ ids: z.array(z.string()).min(1) }),
    canvas_connect_nodes: z.object({ connections: z.array(z.object({ fromNodeId: z.string(), toNodeId: z.string() })).min(1) }),
    canvas_select_nodes: z.object({ ids: z.array(z.string()) }),
    canvas_set_viewport: z.object({ viewport: viewportSchema }),
    canvas_run_generation: z.object({ nodeId: z.string(), mode: generationModeSchema.optional(), prompt: z.string().optional() }),
} satisfies Record<ToolName, z.ZodObject>;

export const toolDescriptions: Record<ToolName, string> = {
    generation_get_status: "读取当前项目的生成任务状态，可按来源、任务 ID 或画布节点过滤。",
    ...configToolDescriptions,
    canvas_get_state: "读取当前网页画布的节点、连线、选区和视口。",
    canvas_get_selection: "读取当前网页画布选中的节点。",
    canvas_export_snapshot: "导出当前画布快照，用于理解布局。",
    canvas_apply_ops: "批量操作当前网页画布。原子操作格式 {type:canvas_operation,operation:{op,payload}}；全部严格校验，未知字段拒绝。add_card {card:{id,kind,title,description?,prompt?,assetId?,referenceOnly?,referenceSlot?},position:{x,y}} 新建；update_card {id,patch:{title?,description?,prompt?,referenceSlot?}} 更新；delete_card {id} 删除；move_card {id,x,y} 移动；resize_card {id,width,height} 调整尺寸；connect_cards {id,source,target,kind?} 连线；disconnect_cards {id} 断线；group_cards/create_frame {id,ids,name} 分组；ungroup_cards {id} 解组；set_viewport {x,y,zoom} 视口；reset_viewport/fit_view {} 重置/适配；select_nodes {ids,append?}/clear_selection {} 选择/清空；align_nodes_horizontal/align_nodes_vertical {ids} 对齐；distribute_nodes {ids,axis:x|y} 分布；duplicate_node {id,newId} 复制；lock_node/unlock_node {id} 锁定/解锁；set_card_color {id,color:default|accent|warning|success} 语义色；add_asset_attachment {id,sourceId,slot} 参考连接；remove_asset_attachment {id,sourceId} 移除参考；export_canvas_image/export_canvas_json {} 导出；import_canvas_json {document:{version:1,cards,positions,edges}} 导入；undo/redo {} 撤销/重做；set_grid_snap {enabled} 吸附；toggle_mini_map {visible} 小地图；focus_node {id} 聚焦；batch_transform {ids,dx,dy} 批量平移；reorder_z_index {id,index} 层序。id<=160字符且禁原型键，最多500节点、2000连线；引用槽位为主体/风格/材质/构图/Mask。兼容新名称：remove_card/lock_card/unlock_card/focus_card {id}；align_cards/distribute_cards {ids,axis:x|y}（align 的 axis 是需要对齐的坐标轴）；reorder_layer {id,index}；connect_ports {id,source,target,kind?} 与 disconnect_ports {id}；update_edge {id,patch:{source?,target?,kind?}}；select_cards {ids,append?}；duplicate_cards {items:[{id,newId}]}；batch_apply {operations:[{op,payload}]} 原子批量修改（不嵌套，不含 undo/redo/export/auto_layout 宿主副作用）；export_canvas_png {}；add_comment {id,cardId,text} 新增评论；resolve_comment {cardId,id,resolved?} 解决/重开评论；set_grid_mode {mode:dots|grid} 切换网格；set_snap_to_grid {enabled}；auto_layout {ids?,direction:LR|TB} Dagre自动布局；tag_card/untag_card {id,tag} 标签。import_canvas_json 可含 snapshot 供 KK 无损蓝图恢复，使用存储边界校验。compose_design {template,run,cardId,title,position:{x,y}} 使用当前项目素材编排并生成 PNG 节点，须单独提交。旧 add_node/update_node/delete_node/delete_connections/connect_nodes/set_viewport/select_nodes/run_generation 保持兼容。",
    canvas_create_node: "创建任意类型节点：text、image、config、video、audio。适合创建占位图、媒体占位、配置节点或自定义 metadata 节点。",
    canvas_create_attachment_nodes: "把当前对话中用户上传的图片附件创建成真实画布图片节点。attachmentIds 使用本轮附件清单中的 ID；返回的节点 ID 可传给 canvas_create_generation_flow.referenceNodeIds 作为生成参考图。",
    canvas_create_text_node: "在当前画布创建单个文本节点。",
    canvas_create_text_nodes: "批量创建文本节点，适合生成标题、段落、脚本、说明等内容块。",
    canvas_create_config_node: "创建生成配置节点，可指定 text/image/video/audio 模式和生成参数，可选择立即触发生成。",
    canvas_create_image_prompt_flow: "创建提示词文本节点和图片生成配置节点，并自动连线，可选择立即触发生图。",
    canvas_create_reverse_prompt_flow: "反推提示词流程：基于图片节点或上传附件反推提示词，自动创建「反推文本节点」与「图片生成配置节点」，建立「原图 → 反推文本 → 生成配置」连线，可选择 autoRun 立即生成。",
    canvas_get_result: "读取画布生成节点的结果与状态（只读），支持查询 queued/running/ready/error 状态及生成产物。",
    canvas_create_generation_flow: "创建通用生成流程：提示词文本节点、生成配置节点、参考节点连线，可用于文案、生图、视频或音频。",
    canvas_generate_text: "创建通用文本生成流程并立即触发生成。",
    canvas_generate_image: "创建通用图片生成流程并立即触发生成。",
    canvas_generate_video: "创建通用视频生成流程并立即触发生成。",
    canvas_generate_audio: "创建通用音频生成流程并立即触发生成。",
    canvas_update_node: "更新节点基础字段或 metadata。",
    canvas_update_node_text: "更新文本节点内容和标题。",
    canvas_move_nodes: "移动一个或多个节点，支持绝对坐标或 dx/dy 偏移。",
    canvas_resize_node: "调整节点尺寸。",
    canvas_delete_nodes: "删除指定节点及相关连线。",
    canvas_connect_nodes: "批量连接节点。",
    canvas_select_nodes: "设置当前选中节点。",
    canvas_set_viewport: "调整画布视口。",
    canvas_run_generation: "触发指定节点生成，通常用于配置节点或文本/图片/视频/音频节点。",
};
