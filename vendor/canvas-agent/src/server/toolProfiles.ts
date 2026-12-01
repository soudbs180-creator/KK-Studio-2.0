import { toolNames } from "../canvas/schemas.js";
import { configToolNames } from "../config/tools.js";

const inspect = [
    "canvas_get_state", "canvas_get_selection", "canvas_export_snapshot",
    "kk_get_capabilities", "kk_get_runtime_context",
    "kk_modules_list", "kk_modules_describe", "kk_modules_graph", "kk_projects_trash_page", "kk_creation_task_status",
] as const;

const generation = [
    "canvas_generate_image", "canvas_generate_video", "canvas_generate_audio", "canvas_generate_text",
    "canvas_get_result", "generation_get_status",
] as const;

const commercialVisual = [
  "kk_visual_requirement_sheet_parse",
  "kk_visual_product_identity_guard",
  "kk_visual_continuous_aplus_plan",
  "kk_visual_aesthetic_distill",
  "kk_visual_svg_composition_control",
] as const;

const archiveAplus = "kk_visual_archive_aplus_slices";
const projectRecords = ["kk_document_write","kk_document_get","kk_document_list","kk_document_adopt","kk_composition_edit","kk_composition_get","kk_composition_search","kk_composition_type_list"] as const;

// Profiles select mounted declarations and authorize the same names at dispatch.
export const toolProfiles = {
    inspect,
    canvas: [...inspect, archiveAplus, ...commercialVisual, ...projectRecords, ...generation, "canvas_apply_ops", "canvas_create_attachment_nodes", "canvas_create_reverse_prompt_flow", "kk_visual_archive_guide", "kk_agent_run_solo", "kk_agent_run_team", "kk_agent_get_team"],
    generation: [...inspect, ...generation, "canvas_create_generation_flow", "canvas_create_attachment_nodes"],
    plan: [...inspect, ...commercialVisual, "plan_get_stage_status", "plan_update_stage_state", "plan_patch_stage", "plan_replan", "kk_agent_run_solo", "kk_agent_run_team", "kk_agent_get_team"],
    assets: [...inspect, archiveAplus, ...commercialVisual, ...projectRecords, "canvas_create_attachment_nodes", "canvas_create_reverse_prompt_flow", "kk_canvas_decompose_image", "kk_archive_grid_split", "kk_vision_caption", "kk_visual_archive_guide", "kk_agent_grade_references"],
    config: [...inspect, ...configToolNames, "kk_settings_shortcuts", "kk_memory_list", "kk_memory_edit", "kk_memory_delete", "kk_memory_restore"],
    delegate: ["codebuddy_consult"],
} as const;

export type ToolProfile = keyof typeof toolProfiles;

export function parseToolProfile(value: unknown): ToolProfile {
    if (value === undefined || value === null) return "canvas";
    if (typeof value === "string" && Object.hasOwn(toolProfiles, value)) return value as ToolProfile;
    throw new Error("Tool Profile 无效。");
}

const classified = new Set<string>([...toolNames, ...Object.values(toolProfiles).flat()]);

export function profileAllows(profile: ToolProfile, name: unknown, projected = false): boolean {
    return typeof name === "string" && (
        (toolProfiles[profile] as readonly string[]).includes(name) ||
        (profile === "assets" && projected && !classified.has(name))
    );
}
