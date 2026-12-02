//! Package-only validation of every field consumed by the current UI reader.
//! Missing additive fields may acquire defaults; supplied fields must survive
//! `normalizeCreationSnapshot` without truncation, replacement or removal.

use serde_json::Value;
use std::collections::{HashMap, HashSet};
#[path = "project_package_creative_fields.rs"]
mod creative_fields;
#[path = "image_edit_schema.rs"]
mod image_edit;

const MAX_SAFE_INTEGER: f64 = 9_007_199_254_740_991.0;
const MEDIA_LIMIT: usize = 16 * 1024 * 1024;
const KINDS: &[&str] = &["image", "video", "audio", "text"];

fn validate_visual_report_archive(visual: &Value, plan_id: &Value) -> Result<(), String> {
    let mut reports = HashMap::new();
    let verdicts = [
        "approved",
        "needs_targeted_repair",
        "rejected_replan",
        "requires_human_review",
    ];
    if visual.get("reviewReports").is_some() {
        let rows = array(visual, "reviewReports")?;
        if rows.len() > 128 {
            return Err(invalid("reviewReports"));
        }
        let fields = [
            "schemaVersion",
            "reportId",
            "planId",
            "candidateAssetId",
            "reviewedAt",
            "verdict",
            "hardChecks",
            "softScores",
            "overallSoftScore",
            "requiresHumanJudgment",
            "summary",
        ];
        for report in rows {
            shape(report, "reviewReports", &fields, &fields)?;
            text(report, "reportId", 1, 120)?;
            text(report, "candidateAssetId", 30, 30)?;
            text(report, "reviewedAt", 1, 64)?;
            text(report, "summary", 1, 500)?;
            number(report, "overallSoftScore", 0.0, 1.0, false)?;
            enumeration(report, "verdict", &verdicts)?;
            if report["schemaVersion"].as_u64() != Some(1)
                || &report["planId"] != plan_id
                || report["requiresHumanJudgment"].as_bool().is_none()
                || reports
                    .insert(report["reportId"].as_str().unwrap(), report)
                    .is_some()
            {
                return Err(invalid("reviewReports.identity"));
            }
            let hard = array(report, "hardChecks")?;
            let soft = array(report, "softScores")?;
            if hard.is_empty() || hard.len() > 32 || soft.is_empty() || soft.len() > 16 {
                return Err(invalid("reviewReports.findings"));
            }
            for check in hard {
                let required = [
                    "id",
                    "category",
                    "status",
                    "violatedRuleId",
                    "evidenceSummary",
                    "confidence",
                    "remediation",
                    "requiresHumanJudgment",
                ];
                shape(
                    check,
                    "hardChecks",
                    &[
                        "id",
                        "category",
                        "status",
                        "violatedRuleId",
                        "evidenceSummary",
                        "confidence",
                        "remediation",
                        "requiresHumanJudgment",
                        "region",
                        "referenceAssetId",
                        "repairInstruction",
                    ],
                    &required,
                )?;
                for field in ["id", "violatedRuleId"] {
                    text(check, field, 1, 120)?;
                }
                for field in ["evidenceSummary", "repairInstruction"] {
                    text(check, field, 1, 400)?;
                }
                enumeration(
                    check,
                    "category",
                    &[
                        "product_identity_consistency",
                        "component_count_and_topology",
                        "product_proportion_geometry",
                        "human_pose_and_product_usage",
                        "requirement_fulfillment",
                        "unmasked_content_preservation",
                        "protected_marking_integrity",
                        "gibberish_text_or_deformation",
                    ],
                )?;
                enumeration(check, "status", &["passed", "failed", "unverified"])?;
                enumeration(
                    check,
                    "remediation",
                    &[
                        "none",
                        "localized_inpaint",
                        "restore_protected_pixels",
                        "outpaint_whitespace",
                        "switch_svg_control",
                        "replace_editable_text_layer",
                        "replan_optics_or_pose",
                        "human_takeover",
                    ],
                )?;
                text(check, "referenceAssetId", 30, 30)?;
                number(check, "confidence", 0.0, 1.0, false)?;
                validate_report_region(check)?;
                if check["requiresHumanJudgment"].as_bool().is_none()
                    || (report["verdict"] == "approved" && check["status"] != "passed")
                    || (check["status"] == "unverified" && report["requiresHumanJudgment"] != true)
                {
                    return Err(invalid("hardChecks.verdict"));
                }
            }
            for score in soft {
                let required = ["category", "score", "status", "rationale", "confidence"];
                shape(
                    score,
                    "softScores",
                    &[
                        "category",
                        "score",
                        "status",
                        "rationale",
                        "confidence",
                        "region",
                        "relatedDnaRuleId",
                        "suggestion",
                    ],
                    &required,
                )?;
                enumeration(
                    score,
                    "category",
                    &[
                        "composition_and_whitespace",
                        "material_and_lighting_realism",
                        "brand_style_consistency",
                        "visual_dna_alignment",
                    ],
                )?;
                enumeration(score, "status", &["passed", "needs_polish", "unverified"])?;
                for field in ["rationale", "suggestion"] {
                    text(score, field, 1, 300)?;
                }
                text(score, "relatedDnaRuleId", 1, 120)?;
                number(score, "score", 0.0, 1.0, false)?;
                number(score, "confidence", 0.0, 1.0, false)?;
                validate_report_region(score)?;
            }
        }
    }
    if let Some(choice) = visual.get("directionSelection") {
        let fields = ["draftStepId", "reportId", "candidateAssetId"];
        shape(choice, "directionSelection", &fields, &fields)?;
        text(choice, "draftStepId", 1, 120)?;
        text(choice, "reportId", 1, 120)?;
        text(choice, "candidateAssetId", 30, 30)?;
        let report = reports
            .get(choice["reportId"].as_str().unwrap())
            .ok_or_else(|| invalid("directionSelection.reportId"))?;
        if report["candidateAssetId"] != choice["candidateAssetId"]
            || report["verdict"] != "approved"
            || report["requiresHumanJudgment"] != false
        {
            return Err(invalid("directionSelection"));
        }
    }
    Ok(())
}

fn validate_report_region(value: &Value) -> Result<(), String> {
    if let Some(region) = value.get("region") {
        let fields = ["x", "y", "width", "height"];
        shape(region, "reviewReports.region", &fields, &fields)?;
        for field in fields {
            number(region, field, 0.0, 1.0, false)?;
        }
        let (x, y, w, h) = (
            region["x"].as_f64().unwrap(),
            region["y"].as_f64().unwrap(),
            region["width"].as_f64().unwrap(),
            region["height"].as_f64().unwrap(),
        );
        if w <= 0.0 || h <= 0.0 || x + w > 1.000001 || y + h > 1.000001 {
            return Err(invalid("reviewReports.region"));
        }
    }
    Ok(())
}

fn validate_visual_plan_execution(visual: &Value, plan_id: &Value) -> Result<(), String> {
    validate_visual_report_archive(visual, plan_id)?;
    if visual.get("referenceNodes").is_some() {
        let nodes = array(visual, "referenceNodes")?;
        if nodes.len() > 32 {
            return Err(invalid("visual.referenceNodes"));
        }
        for node in nodes {
            shape(
                node,
                "visual.referenceNodes",
                &["assetId", "nodeId", "revision"],
                &["assetId", "nodeId"],
            )?;
            text(node, "assetId", 1, 160)?;
            text(node, "nodeId", 1, 160)?;
            number(node, "revision", 0.0, MAX_SAFE_INTEGER, true)?;
        }
    }
    if visual.get("budgetEntries").is_some() {
        let entries = array(visual, "budgetEntries")?;
        if entries.len() > 512 {
            return Err(invalid("visual.budgetEntries"));
        }
        let mut ids = HashSet::new();
        for entry in entries {
            let required = ["id", "stageIndex", "workItemId", "connectionId"];
            shape(
                entry,
                "visual.budgetEntries",
                &[
                    "id",
                    "stageIndex",
                    "workItemId",
                    "connectionId",
                    "taskId",
                    "quotedUsd",
                ],
                &required,
            )?;
            let uuid = entry["id"]
                .as_str()
                .and_then(|id| uuid::Uuid::parse_str(id).ok());
            if uuid.is_none() || !ids.insert(uuid) {
                return Err(invalid("visual.budgetEntries.id"));
            }
            number(entry, "stageIndex", 0.0, 31.0, true)?;
            text(entry, "workItemId", 1, 160)?;
            text(entry, "connectionId", 1, 120)?;
            text(entry, "taskId", 1, 200)?;
            number(entry, "quotedUsd", 0.0, 1_000_000_000.0, false)?;
        }
    }
    Ok(())
}

fn invalid(field: &str) -> String {
    format!("corrupt: 项目包快照字段 {field} 无法完整读取")
}

fn shape(value: &Value, label: &str, allowed: &[&str], required: &[&str]) -> Result<(), String> {
    let map = value.as_object().ok_or_else(|| invalid(label))?;
    if map.keys().any(|key| !allowed.contains(&key.as_str()))
        || required.iter().any(|key| !map.contains_key(*key))
    {
        return Err(invalid(label));
    }
    Ok(())
}

fn text(value: &Value, field: &str, min: usize, max: usize) -> Result<(), String> {
    if let Some(value) = value.get(field) {
        // JavaScript slice/string length count UTF-16 code units, not Unicode scalars.
        let length = value
            .as_str()
            .ok_or_else(|| invalid(field))?
            .encode_utf16()
            .count();
        if length < min || length > max {
            return Err(invalid(field));
        }
    }
    Ok(())
}

fn texts(value: &Value, fields: &[(&str, usize)]) -> Result<(), String> {
    for (field, max) in fields {
        text(value, field, 0, *max)?;
    }
    Ok(())
}

fn enumeration(value: &Value, field: &str, options: &[&str]) -> Result<(), String> {
    if let Some(value) = value.get(field) {
        if !value.as_str().is_some_and(|entry| options.contains(&entry)) {
            return Err(invalid(field));
        }
    }
    Ok(())
}

fn number(value: &Value, field: &str, min: f64, max: f64, integer: bool) -> Result<(), String> {
    if let Some(value) = value.get(field) {
        let number = value.as_f64().ok_or_else(|| invalid(field))?;
        if !number.is_finite() || number < min || number > max || (integer && number.fract() != 0.0)
        {
            return Err(invalid(field));
        }
    }
    Ok(())
}

fn finite(value: &Value, field: &str) -> Result<(), String> {
    number(value, field, -f64::MAX, f64::MAX, false)
}

fn array<'a>(value: &'a Value, field: &str) -> Result<&'a [Value], String> {
    match value.get(field) {
        None => Ok(&[]),
        Some(value) => value
            .as_array()
            .map(Vec::as_slice)
            .ok_or_else(|| invalid(field)),
    }
}

fn routing(value: &Value) -> Result<(), String> {
    text(value, "providerName", 1, 80)?;
    enumeration(
        value,
        "providerProtocol",
        &[
            "openai-chat",
            "openai-responses",
            "anthropic",
            "azure-openai",
            "ollama",
        ],
    )?;
    enumeration(value, "providerAuthMode", &["api-key", "none"])?;
    if value.get("providerAuthMode").and_then(Value::as_str) == Some("none") {
        let base = value
            .get("providerBaseUrl")
            .and_then(Value::as_str)
            .ok_or_else(|| invalid("providerBaseUrl"))?;
        crate::task_host::validate_provider_options(
            base,
            value.get("providerProtocol").and_then(Value::as_str),
            Some("none"),
        )
        .map_err(|_| invalid("providerAuthMode"))?;
    }
    if let Some(credential) = value.get("providerCredentialRef") {
        let credential = credential
            .as_str()
            .ok_or_else(|| invalid("providerCredentialRef"))?;
        if credential.is_empty()
            || credential.len() > 160
            || !credential
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'_' | b'-'))
        {
            return Err(invalid("providerCredentialRef"));
        }
    }
    if let Some(raw) = value.get("providerBaseUrl") {
        let raw = raw.as_str().ok_or_else(|| invalid("providerBaseUrl"))?;
        let url = reqwest::Url::parse(raw).map_err(|_| invalid("providerBaseUrl"))?;
        let normalized = url.as_str().strip_suffix('/').unwrap_or(url.as_str());
        if !matches!(url.scheme(), "http" | "https")
            || !url.username().is_empty()
            || url.password().is_some()
            || url.query().is_some()
            || url.fragment().is_some()
            || raw != normalized
        {
            return Err(invalid("providerBaseUrl"));
        }
    }
    Ok(())
}

fn opaque_id(value: &Value, field: &str, max: usize) -> Result<(), String> {
    text(value, field, 1, max)?;
    if let Some(raw) = value.get(field) {
        let raw = raw.as_str().ok_or_else(|| invalid(field))?;
        if !raw
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'_' | b'-' | b'.' | b':'))
        {
            return Err(invalid(field));
        }
    }
    Ok(())
}

fn cost_receipt(
    value: &Value,
    field: &str,
    task_id: &str,
    idempotency_key: Option<&str>,
) -> Result<(), String> {
    let receipt = match value.get(field) {
        None => return Ok(()),
        Some(value) => value,
    };
    shape(
        receipt,
        field,
        &[
            "kind",
            "amount",
            "currency",
            "source",
            "providerId",
            "receiptId",
            "receivedAt",
            "taskId",
            "idempotencyKey",
        ],
        &[
            "kind",
            "amount",
            "currency",
            "source",
            "providerId",
            "receiptId",
            "receivedAt",
            "taskId",
            "idempotencyKey",
        ],
    )?;
    let expected_kind = if field == "estimatedCostQuote" {
        "estimate"
    } else {
        "actual"
    };
    enumeration(receipt, "kind", &[expected_kind])?;
    number(receipt, "amount", 0.0, 1_000_000_000.0, false)?;
    let currency = receipt
        .get("currency")
        .and_then(Value::as_str)
        .ok_or_else(|| invalid("currency"))?;
    if currency.len() != 3 || !currency.bytes().all(|byte| byte.is_ascii_uppercase()) {
        return Err(invalid("currency"));
    }
    enumeration(receipt, "source", &["provider", "fixture"])?;
    opaque_id(receipt, "providerId", 120)?;
    opaque_id(receipt, "receiptId", 160)?;
    opaque_id(receipt, "taskId", 200)?;
    opaque_id(receipt, "idempotencyKey", 200)?;
    if receipt.get("taskId").and_then(Value::as_str) != Some(task_id)
        || receipt.get("idempotencyKey").and_then(Value::as_str) != idempotency_key
    {
        return Err(invalid(field));
    }
    number(receipt, "receivedAt", 0.0, MAX_SAFE_INTEGER, true)?;
    Ok(())
}

fn media_parameters(value: &Value) -> Result<(), String> {
    let Some(media) = value.get("media") else {
        return Ok(());
    };
    let kind = value.get("kind").and_then(Value::as_str);
    let media_kind = media.get("kind").and_then(Value::as_str);
    if kind != media_kind {
        return Err(invalid("media.kind"));
    }
    match kind {
        Some("video") => {
            shape(
                media,
                "media",
                &["kind", "duration", "aspectRatio", "resolution", "audio"],
                &["kind", "duration", "aspectRatio", "resolution"],
            )?;
            if !media["duration"]
                .as_u64()
                .is_some_and(|n| [4, 6, 8].contains(&n))
            {
                return Err(invalid("media.duration"));
            }
            enumeration(media, "aspectRatio", &["16:9", "9:16"])?;
            enumeration(media, "resolution", &["720p", "1080p"])?;
            if media.get("audio").is_some_and(|v| !v.is_boolean()) {
                return Err(invalid("media.audio"));
            }
        }
        Some("audio") => {
            shape(
                media,
                "media",
                &["kind", "voice", "format", "speed"],
                &["kind", "voice", "format", "speed"],
            )?;
            if !media
                .get("voice")
                .and_then(Value::as_str)
                .is_some_and(crate::task_host_media_voice_id)
            {
                return Err(invalid("voice"));
            }
            enumeration(media, "format", &["mp3", "wav"])?;
            number(media, "speed", 0.25, 4.0, false)?;
        }
        _ => return Err(invalid("media.kind")),
    }
    Ok(())
}

fn media_receipt(output: &Value) -> Result<(), String> {
    let Some(receipt) = output.get("mediaReceipt") else {
        return Ok(());
    };
    shape(
        receipt,
        "mediaReceipt",
        &[
            "connectionId",
            "idempotencyKey",
            "acceptance",
            "providerJobId",
        ],
        &["connectionId", "idempotencyKey", "acceptance"],
    )?;
    text(receipt, "connectionId", 1, 120)?;
    for (field, max) in [("idempotencyKey", 160), ("providerJobId", 240)] {
        text(receipt, field, 1, max)?;
        if receipt.get(field).is_some_and(|v| {
            !v.as_str().is_some_and(|s| {
                s.bytes()
                    .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'_' | b'-'))
            })
        }) {
            return Err(invalid("mediaReceipt.id"));
        }
    }
    enumeration(receipt, "acceptance", &["accepted", "unknown", "rejected"])?;
    if (receipt["acceptance"] == "accepted" && receipt.get("providerJobId").is_none())
        || (receipt["acceptance"] == "rejected" && receipt.get("providerJobId").is_some())
    {
        return Err(invalid("mediaReceipt.acceptance"));
    }
    Ok(())
}

fn attachments(value: &Value) -> Result<(), String> {
    for attachment in array(value, "attachments")? {
        shape(
            attachment,
            "attachments",
            &[
                "id",
                "assetId",
                "originalAssetId",
                "name",
                "mime",
                "size",
                "dataUrl",
                "role",
                "referenceFrame",
            ],
            &["id", "name", "mime", "size"],
        )?;
        enumeration(
            attachment,
            "role",
            &["主体", "风格", "材质", "构图", "Mask"],
        )?;
        enumeration(attachment, "referenceFrame", &["first", "last"])?;
        text(attachment, "id", 1, 160)?;
        text(attachment, "assetId", 1, 160)?;
        text(attachment, "originalAssetId", 1, 160)?;
        texts(attachment, &[("name", usize::MAX), ("mime", usize::MAX)])?;
        number(attachment, "size", 0.0, MAX_SAFE_INTEGER, true)?;
        if let Some(data) = attachment.get("dataUrl") {
            let data = data
                .as_str()
                .ok_or_else(|| invalid("attachments.dataUrl"))?;
            let reference = data.strip_prefix("kk-asset:asset-").is_some_and(|id| {
                id.len() == 24
                    && id
                        .bytes()
                        .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
            });
            let embedded = ["png", "jpeg", "webp", "gif"].iter().any(|mime| {
                let prefix = format!("data:image/{mime};base64,");
                data.get(..prefix.len())
                    .is_some_and(|start| start.eq_ignore_ascii_case(&prefix))
            });
            if !data.is_empty()
                && !reference
                && !(embedded && data.encode_utf16().count() <= MEDIA_LIMIT)
            {
                return Err(invalid("attachments.dataUrl"));
            }
        }
    }
    Ok(())
}

fn stage_plans(project: &Value) -> Result<(), String> {
    let plans = array(project, "stagePlans")?;
    if plans.len() > 64 {
        return Err(invalid("stagePlans"));
    }
    let mut plan_ids = HashSet::new();
    for plan in plans {
        shape(
            plan,
            "stagePlans",
            &[
                "id",
                "title",
                "projectId",
                "createdBy",
                "revision",
                "visual",
                "stages",
                "createdAt",
                "updatedAt",
            ],
            &[
                "id",
                "title",
                "projectId",
                "createdBy",
                "revision",
                "stages",
                "createdAt",
                "updatedAt",
            ],
        )?;
        text(plan, "id", 1, 160)?;
        if !plan_ids.insert(plan["id"].as_str().unwrap()) {
            return Err(invalid("stagePlans.id"));
        }
        text(plan, "title", 1, 120)?;
        text(plan, "projectId", 1, 160)?;
        if plan["projectId"] != project["id"] {
            return Err(invalid("stagePlans.projectId"));
        }
        enumeration(plan, "createdBy", &["agent", "user"])?;
        number(plan, "revision", 0.0, MAX_SAFE_INTEGER, true)?;
        if let Some(visual) = plan.get("visual") {
            shape(
                visual,
                "stagePlans.visual",
                &[
                    "proposal",
                    "chatId",
                    "takenOverAt",
                    "replannedAt",
                    "referenceNodes",
                    "budgetEntries",
                    "reviewReports",
                    "directionSelection",
                ],
                &["proposal", "chatId"],
            )?;
            text(visual, "chatId", 1, 160)?;
            number(visual, "takenOverAt", 0.0, MAX_SAFE_INTEGER, true)?;
            number(visual, "replannedAt", 0.0, MAX_SAFE_INTEGER, true)?;
            validate_visual_plan_execution(visual, &plan["id"])?;
            let proposal = &visual["proposal"];
            if proposal["schemaVersion"].as_u64() != Some(1)
                || proposal["planId"] != plan["id"]
                || proposal["projectId"] != project["id"]
                || proposal.to_string().len() > 256 * 1024
            {
                return Err(invalid("stagePlans.visual.proposal"));
            }
        }
        finite(plan, "createdAt")?;
        finite(plan, "updatedAt")?;
        let stages = array(plan, "stages")?;
        if stages.is_empty() || stages.len() > 32 {
            return Err(invalid("stagePlans.stages"));
        }
        let mut stage_indexes = HashSet::new();
        let mut work_ids = HashSet::new();
        let mut dependencies_by_work: HashMap<&str, Vec<&str>> = HashMap::new();
        for stage in stages {
            shape(
                stage,
                "stagePlans.stages",
                &[
                    "index",
                    "name",
                    "goal",
                    "status",
                    "workItems",
                    "approvalGate",
                    "planApprovedAt",
                    "resultSummary",
                    "executionMandate",
                    "createdAt",
                    "updatedAt",
                ],
                &[
                    "index",
                    "name",
                    "goal",
                    "status",
                    "workItems",
                    "createdAt",
                    "updatedAt",
                ],
            )?;
            number(stage, "index", 0.0, 64.0, true)?;
            if !stage_indexes.insert(stage["index"].as_f64().unwrap() as u64) {
                return Err(invalid("stagePlans.stages.index"));
            }
            texts(
                stage,
                &[("name", 120), ("goal", 400), ("resultSummary", 500)],
            )?;
            enumeration(
                stage,
                "status",
                &["doing", "plan_review", "blocked", "result_review", "done"],
            )?;
            enumeration(stage, "approvalGate", &["plan", "result"])?;
            number(stage, "planApprovedAt", 0.0, MAX_SAFE_INTEGER, true)?;
            if let Some(value) = stage.get("executionMandate") {
                creative_fields::mandate(value)?;
            }
            finite(stage, "createdAt")?;
            finite(stage, "updatedAt")?;
            let work_items = array(stage, "workItems")?;
            if work_items.len() > 128 {
                return Err(invalid("stagePlans.workItems"));
            }
            for work in work_items {
                shape(
                    work,
                    "stagePlans.workItems",
                    &[
                        "id",
                        "kind",
                        "visualStep",
                        "visualReviewReceipts",
                        "prompt",
                        "reworkPrompt",
                        "dependencies",
                        "status",
                        "model",
                        "params",
                        "error",
                        "assetId",
                        "sourceNodeId",
                        "taskId",
                        "createdAt",
                        "updatedAt",
                    ],
                    &[
                        "id",
                        "kind",
                        "prompt",
                        "dependencies",
                        "status",
                        "createdAt",
                        "updatedAt",
                    ],
                )?;
                text(work, "id", 1, 160)?;
                if !work_ids.insert(work["id"].as_str().unwrap()) {
                    return Err(invalid("stagePlans.workItems.id"));
                }
                text(work, "prompt", 1, 4000)?;
                text(work, "reworkPrompt", 1, 4000)?;
                text(work, "sourceNodeId", 1, 160)?;
                text(work, "taskId", 1, 160)?;
                texts(work, &[("model", 120), ("error", 500)])?;
                enumeration(work, "kind", &["image", "video", "audio", "text", "merge"])?;
                if let Some(step) = work.get("visualStep") {
                    let fields = ["id", "kind", "requiresAdapter"];
                    shape(step, "visualStep", &fields, &fields)?;
                    opaque_id(step, "id", 120)?;
                    enumeration(
                        step,
                        "kind",
                        &[
                            "analyze",
                            "plan",
                            "control_prep",
                            "generate",
                            "edit",
                            "review",
                            "compose",
                        ],
                    )?;
                    if !step["requiresAdapter"].is_boolean() {
                        return Err(invalid("visualStep.requiresAdapter"));
                    }
                }
                if let Some(receipts) = work.get("visualReviewReceipts") {
                    let receipts = receipts
                        .as_array()
                        .filter(|rows| rows.len() <= 48)
                        .ok_or_else(|| invalid("visualReviewReceipts"))?;
                    for receipt in receipts {
                        let required = [
                            "reportId",
                            "originalAssetId",
                            "candidateAssetId",
                            "sourceTaskId",
                            "verdict",
                        ];
                        shape(
                            receipt,
                            "visualReviewReceipts",
                            &[
                                "reportId",
                                "originalAssetId",
                                "candidateAssetId",
                                "sourceTaskId",
                                "verdict",
                                "previousAssetId",
                            ],
                            &required,
                        )?;
                        text(receipt, "reportId", 1, 120)?;
                        text(receipt, "sourceTaskId", 1, 160)?;
                        enumeration(
                            receipt,
                            "verdict",
                            &[
                                "approved",
                                "needs_targeted_repair",
                                "rejected_replan",
                                "requires_human_review",
                            ],
                        )?;
                        for field in ["originalAssetId", "candidateAssetId", "previousAssetId"] {
                            if let Some(id) = receipt.get(field) {
                                super::asset_validation::asset_id(
                                    id.as_str().ok_or_else(|| invalid(field))?,
                                )
                                .map_err(|_| invalid(field))?;
                            }
                        }
                    }
                }
                enumeration(
                    work,
                    "status",
                    &[
                        "queued",
                        "running",
                        "partial",
                        "succeeded",
                        "failed",
                        "cancelled",
                    ],
                )?;
                finite(work, "createdAt")?;
                finite(work, "updatedAt")?;
                let dependencies = array(work, "dependencies")?;
                if dependencies.len() > 64
                    || dependencies.iter().any(|id| {
                        !id.as_str()
                            .is_some_and(|id| id.encode_utf16().count() <= 160)
                    })
                {
                    return Err(invalid("stagePlans.dependencies"));
                }
                dependencies_by_work.insert(
                    work["id"].as_str().unwrap(),
                    dependencies.iter().map(|id| id.as_str().unwrap()).collect(),
                );
                if let Some(params) = work.get("params") {
                    let params = params
                        .as_object()
                        .ok_or_else(|| invalid("stagePlans.params"))?;
                    for (key, value) in params {
                        if key.encode_utf16().count() > 40 {
                            return Err(invalid("stagePlans.params"));
                        }
                        match value {
                            Value::String(text) if text.encode_utf16().count() <= 200 => {}
                            Value::Number(number)
                                if number
                                    .as_f64()
                                    .is_some_and(|number| number.is_finite() && number <= 1e9) => {}
                            Value::Bool(_) => {}
                            _ => return Err(invalid("stagePlans.params")),
                        }
                    }
                }
                if let Some(asset_id) = work.get("assetId") {
                    let asset_id = asset_id
                        .as_str()
                        .ok_or_else(|| invalid("stagePlans.assetId"))?;
                    if !asset_id.strip_prefix("asset-").is_some_and(|suffix| {
                        suffix.len() == 24
                            && suffix
                                .bytes()
                                .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
                    }) {
                        return Err(invalid("stagePlans.assetId"));
                    }
                }
            }
            let status = stage["status"].as_str().unwrap();
            let gate = stage.get("approvalGate").and_then(Value::as_str);
            let approved = stage.get("planApprovedAt").is_some();
            if (approved && gate != Some("plan"))
                || (status == "plan_review" && (gate != Some("plan") || approved))
                || (gate == Some("plan")
                    && !approved
                    && work_items.iter().any(|work| {
                        work["status"] != "queued"
                            && !(plan["visual"].get("replannedAt").is_some()
                                && work["status"] == "succeeded")
                    }))
                || (matches!(status, "result_review" | "done")
                    && ((gate == Some("plan") && !approved)
                        || work_items.iter().any(|work| work["status"] != "succeeded")))
            {
                return Err(invalid("stagePlans.stages.status"));
            }
        }
        let mut indegree = HashMap::new();
        let mut dependents: HashMap<&str, Vec<&str>> = HashMap::new();
        for (id, dependencies) in &dependencies_by_work {
            indegree.insert(*id, dependencies.len());
            for dependency in dependencies {
                if *id == *dependency || !work_ids.contains(*dependency) {
                    return Err(invalid("stagePlans.dependencies"));
                }
                dependents.entry(*dependency).or_default().push(*id);
            }
        }
        let mut ready: Vec<&str> = indegree
            .iter()
            .filter_map(|(id, count)| (*count == 0).then_some(*id))
            .collect();
        let mut visited = 0;
        while let Some(id) = ready.pop() {
            visited += 1;
            if let Some(followers) = dependents.get(id) {
                for follower in followers {
                    let count = indegree.get_mut(follower).unwrap();
                    *count -= 1;
                    if *count == 0 {
                        ready.push(follower);
                    }
                }
            }
        }
        if visited != work_ids.len() {
            return Err(invalid("stagePlans.dependencies"));
        }
    }
    Ok(())
}

fn model_selection(value: &Value) -> Result<(), String> {
    shape(
        value,
        "modelSelection",
        &[
            "source",
            "model",
            "connectionId",
            "kind",
            "displayName",
            "effectiveModel",
        ],
        &["source", "model"],
    )?;
    enumeration(value, "source", &["default", "codex", "api"])?;
    text(value, "model", 0, 120)?;
    enumeration(
        value,
        "kind",
        &["text", "image", "video", "audio", "unknown"],
    )?;
    text(value, "displayName", 1, 160)?;
    text(value, "effectiveModel", 1, 120)?;
    text(value, "connectionId", 1, 120)?;
    if value.get("connectionId").is_some() && value["source"] != "api" {
        return Err(invalid("modelSelection.connectionId"));
    }
    Ok(())
}

fn draft(value: &Value) -> Result<(), String> {
    shape(
        value,
        "draft",
        &[
            "prompt",
            "model",
            "modelSelection",
            "providerConnectionId",
            "pendingAgent",
            "conversationChannel",
            "kind",
            "media",
            "attachments",
            "approvalMode",
            "privacyMode",
            "outputCount",
            "imageSize",
            "updatedAt",
        ],
        &[],
    )?;
    draft_fields(value)
}

fn draft_fields(value: &Value) -> Result<(), String> {
    texts(value, &[("prompt", usize::MAX), ("model", usize::MAX)])?;
    text(value, "providerConnectionId", 0, 120)?;
    if let Some(size) = value.get("imageSize") {
        let valid = size.as_str().is_some_and(|size| {
            let parts: Vec<_> = size.split('x').collect();
            parts.len() == 2
                && parts.iter().all(|part| {
                    (2..=5).contains(&part.len())
                        && !part.starts_with('0')
                        && part.bytes().all(|byte| byte.is_ascii_digit())
                })
        });
        if !valid {
            return Err(invalid("imageSize"));
        }
    }
    if let Some(selection) = value.get("modelSelection") {
        model_selection(selection)?;
    }
    if value
        .get("pendingAgent")
        .is_some_and(|flag| !flag.is_boolean())
    {
        return Err(invalid("pendingAgent"));
    }
    enumeration(value, "conversationChannel", &["codex", "direct", "google"])?;
    media_parameters(value)?;
    enumeration(value, "kind", KINDS)?;
    enumeration(value, "approvalMode", &["auto", "ask"])?;
    enumeration(
        value,
        "privacyMode",
        &["local_only", "byok_local", "platform_backed"],
    )?;
    number(value, "outputCount", 1.0, 64.0, true)?;
    finite(value, "updatedAt")?;
    attachments(value)
}

fn commercial_item(value: &Value) -> Result<(), String> {
    if value.get("commercialSlices").is_some() {
        let slices = array(value, "commercialSlices")?;
        if !(2..=12).contains(&slices.len()) {
            return Err(invalid("commercialSlices"));
        }
        for slice in slices {
            let fields = &["title", "y", "width", "height"];
            shape(slice, "commercialSlices", fields, fields)?;
            text(slice, "title", 1, 160)?;
            number(slice, "y", 0.0, 10_000_000.0, true)?;
            for field in ["width", "height"] {
                number(slice, field, 1.0, 10_000_000.0, true)?;
            }
        }
    }
    if value.get("commercialProductAssetIds").is_some() {
        let refs = array(value, "commercialProductAssetIds")?;
        if !(1..=16).contains(&refs.len())
            || refs.iter().any(|id| {
                !id.as_str()
                    .is_some_and(|id| super::asset_validation::asset_id(id).is_ok())
            })
        {
            return Err(invalid("commercialProductAssetIds"));
        }
    }
    if let Some(delivery) = value.get("commercialDelivery") {
        let fields = &["guideAssetId", "status"];
        shape(delivery, "commercialDelivery", fields, fields)?;
        if !delivery["guideAssetId"]
            .as_str()
            .is_some_and(|id| super::asset_validation::asset_id(id).is_ok())
        {
            return Err(invalid("guideAssetId"));
        }
        enumeration(delivery, "status", &["archived", "failed"])?;
    }
    Ok(())
}

fn item(value: &Value) -> Result<(), String> {
    commercial_item(value)?;
    shape(
        value,
        "items",
        &[
            "id",
            "parameters",
            "canvasPresentation",
            "commercialSlices",
            "commercialProductAssetIds",
            "commercialDelivery",
            "blueprint",
            "node_rev",
            "comments",
            "title",
            "description",
            "kind",
            "prompt",
            "model",
            "assetId",
            "parentAssetId",
            "tags",
            "preview",
            "mediaWidth",
            "mediaHeight",
            "updatedAt",
            "referenceMode",
            "referenceOnly",
            "referenceSlot",
            "generationStatus",
            "generationIndex",
            "generationSource",
            "providerConnectionId",
            "imageEditDraft",
            "imageEditContext",
            "imageEditPrompt",
            "imageEditReferenceIds",
            "designComposition",
            "result",
        ],
        &["id", "title", "description", "kind"],
    )?;
    item_fields(value)
}

fn item_fields(value: &Value) -> Result<(), String> {
    if let Some(lineage) = value.get("designComposition") {
        const REQUIRED: &[&str] = &[
            "assetRef",
            "width",
            "height",
            "format",
            "rendererVersion",
            "runId",
            "templateId",
            "templateVersion",
            "sourceAssets",
            "imageSources",
            "textSlots",
        ];
        let allowed = [REQUIRED, &["textModel", "ocr"]].concat();
        shape(lineage, "designComposition", &allowed, REQUIRED)?;
        if value["kind"] != "image" || lineage["assetRef"] != value["assetId"] {
            return Err(invalid("designComposition.assetRef"));
        }
        for name in [
            "assetRef",
            "rendererVersion",
            "runId",
            "templateId",
            "textModel",
        ] {
            text(lineage, name, 1, 160)?;
        }
        number(lineage, "templateVersion", 1.0, MAX_SAFE_INTEGER, true)?;
        number(lineage, "width", 1.0, 8192.0, true)?;
        number(lineage, "height", 1.0, 8192.0, true)?;
        enumeration(lineage, "format", &["png", "webp", "svg"])?;
        let sources = lineage["sourceAssets"]
            .as_array()
            .ok_or_else(|| invalid("designComposition.sourceAssets"))?;
        let receipts = lineage["imageSources"]
            .as_array()
            .ok_or_else(|| invalid("designComposition.imageSources"))?;
        if sources.len() != receipts.len() || sources.len() > 1000 {
            return Err(invalid("designComposition.imageSources"));
        }
        for (source, receipt) in sources.iter().zip(receipts) {
            shape(
                receipt,
                "designComposition.imageSources",
                &["assetId", "sha256", "provider", "model"],
                &["assetId", "sha256"],
            )?;
            if source != &receipt["assetId"]
                || !receipt["sha256"].as_str().is_some_and(|sha| {
                    sha.len() == 64
                        && sha
                            .bytes()
                            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
                })
            {
                return Err(invalid("designComposition.imageSources"));
            }
            text(receipt, "assetId", 1, 160)?;
            text(receipt, "provider", 0, 80)?;
            text(receipt, "model", 0, 120)?;
        }
        let slots = lineage["textSlots"]
            .as_object()
            .ok_or_else(|| invalid("designComposition.textSlots"))?;
        if slots.len() > 500
            || slots.iter().any(|(name, text)| {
                name.is_empty()
                    || name.encode_utf16().count() > 160
                    || matches!(name.as_str(), "__proto__" | "prototype" | "constructor")
                    || !text.as_str().is_some_and(|text| {
                        !text.is_empty() && text.encode_utf16().count() <= 10000
                    })
            })
        {
            return Err(invalid("designComposition.textSlots"));
        }
        if let Some(ocr) = lineage.get("ocr") {
            shape(
                ocr,
                "designComposition.ocr",
                &["checkedSourceAssets", "recognized"],
                &["checkedSourceAssets", "recognized"],
            )?;
            number(ocr, "checkedSourceAssets", 0.0, 1000.0, true)?;
            text(ocr, "recognized", 1, 10000)?;
        }
    }
    if let Some(blueprint) = value.get("blueprint") {
        creative_fields::blueprint(blueprint)?;
    }
    number(value, "node_rev", 0.0, MAX_SAFE_INTEGER, true)?;
    if let Some(comments) = value.get("comments") {
        creative_fields::comments(comments)?;
    }
    if let Some(presentation) = value.get("canvasPresentation") {
        creative_fields::presentation(presentation)?;
    }
    text(value, "id", 1, 160)?;
    text(value, "parentAssetId", 1, 160)?;
    crate::creation_storage::labels(value, "tags")?;
    text(value, "providerConnectionId", 0, 120)?;
    text(value, "imageEditPrompt", 0, 2000)?;
    if let Some(document) = value.get("imageEditDraft") {
        image_edit::mask(document)?;
    }
    if let Some(context) = value.get("imageEditContext") {
        image_edit::context(context)?;
    }
    if let Some(references) = value.get("imageEditReferenceIds") {
        image_edit::references(references)?;
    }
    texts(
        value,
        &[
            ("title", 160),
            ("description", 500),
            ("prompt", 4000),
            ("model", 120),
            ("assetId", 160),
            ("preview", MEDIA_LIMIT),
        ],
    )?;
    enumeration(value, "kind", &["image", "video", "audio", "text", "file"])?;
    enumeration(
        value,
        "referenceSlot",
        &["主体", "风格", "材质", "构图", "Mask"],
    )?;
    enumeration(value, "generationStatus", &["pending", "ready", "error"])?;
    enumeration(value, "generationSource", &["codex"])?;
    number(value, "mediaWidth", 2.0, 100_000.0, true)?;
    number(value, "mediaHeight", 2.0, 100_000.0, true)?;
    finite(value, "updatedAt")?;
    finite(value, "generationIndex")?;
    for field in ["referenceMode", "referenceOnly"] {
        if value.get(field).is_some_and(|flag| !flag.is_boolean()) {
            return Err(invalid(field));
        }
    }
    if let Some(parameters) = value.get("parameters") {
        shape(
            parameters,
            "parameters",
            &[
                "ratio",
                "quality",
                "duration",
                "count",
                "soundEnabled",
                "imageSize",
                "optics",
            ],
            &[],
        )?;
        if let Some(optics) = parameters.get("optics") {
            creative_fields::optics(optics)?;
        }
        texts(
            parameters,
            &[
                ("ratio", 30),
                ("quality", 30),
                ("duration", 10),
                ("count", 10),
            ],
        )?;
        if parameters
            .get("soundEnabled")
            .is_some_and(|flag| !flag.is_boolean())
        {
            return Err(invalid("parameters.soundEnabled"));
        }
    }
    if let Some(result) = value.get("result") {
        shape(
            result,
            "result",
            &[
                "id",
                "kind",
                "title",
                "src",
                "poster",
                "text",
                "description",
                "model",
                "source",
            ],
            &["id", "kind", "title", "description", "source"],
        )?;
        text(result, "id", 1, 160)?;
        texts(
            result,
            &[
                ("title", 160),
                ("src", MEDIA_LIMIT),
                ("poster", MEDIA_LIMIT),
                ("text", 10000),
                ("description", 500),
                ("model", 120),
            ],
        )?;
        enumeration(result, "kind", KINDS)?;
        enumeration(result, "source", &["demo", "provider", "local"])?;
    }
    Ok(())
}

fn task(value: &Value) -> Result<(), String> {
    shape(
        value,
        "tasks",
        &[
            "id",
            "sourceItemId",
            "prompt",
            "model",
            "kind",
            "media",
            "status",
            "submissionState",
            "submittedAt",
            "error",
            "resultItemId",
            "createdAt",
            "updatedAt",
            "attachments",
            "attempt",
            "requestedOutputs",
            "completedOutputs",
            "idempotencyKey",
            "batchId",
            "privacyMode",
            "providerConnectionId",
            "providerCredentialRef",
            "providerBaseUrl",
            "providerProtocol",
            "providerAuthMode",
            "providerName",
            "outputs",
            "estimatedCostUsd",
            "actualCostUsd",
            "estimatedCostQuote",
            "actualCostReceipt",
            "approvedGates",
            "retryOfTaskId",
            "retryOutputIndices",
            "imageSize",
            "imageEdit",
            "imageEditContext",
        ],
        &["id", "prompt", "model", "status"],
    )?;
    task_fields(value)
}

fn task_fields(value: &Value) -> Result<(), String> {
    media_parameters(value)?;
    text(value, "id", 1, 160)?;
    text(value, "sourceItemId", 1, 160)?;
    text(value, "imageSize", 0, 30)?;
    if let Some(edit) = value.get("imageEdit") {
        image_edit::edit(edit)?;
    }
    if let Some(context) = value.get("imageEditContext") {
        image_edit::context(context)?;
    }
    texts(
        value,
        &[
            ("prompt", 4000),
            ("model", 120),
            ("error", 500),
            ("resultItemId", 160),
            ("batchId", 160),
            ("providerConnectionId", 160),
        ],
    )?;
    text(value, "idempotencyKey", 1, 200)?;
    let task_id = value
        .get("id")
        .and_then(Value::as_str)
        .ok_or_else(|| invalid("id"))?;
    let idempotency_key = value.get("idempotencyKey").and_then(Value::as_str);
    text(value, "retryOfTaskId", 1, 160)?;
    enumeration(value, "kind", KINDS)?;
    enumeration(
        value,
        "submissionState",
        &["intent", "submitted", "unknown", "terminal"],
    )?;
    number(value, "submittedAt", 0.0, MAX_SAFE_INTEGER, true)?;
    enumeration(
        value,
        "status",
        &[
            "queued",
            "running",
            "partial",
            "succeeded",
            "failed",
            "cancelled",
            "offline",
            "interrupted",
            "unknown",
        ],
    )?;
    // The current task reader rewrites local_only to byok_local. Fail closed
    // instead of claiming a portable package can preserve that privacy boundary.
    enumeration(value, "privacyMode", &["byok_local", "platform_backed"])?;
    finite(value, "createdAt")?;
    finite(value, "updatedAt")?;
    number(value, "attempt", 1.0, 100.0, true)?;
    number(value, "requestedOutputs", 1.0, 64.0, true)?;
    number(value, "completedOutputs", 0.0, MAX_SAFE_INTEGER, true)?;
    number(value, "estimatedCostUsd", 0.0, 1_000_000_000.0, false)?;
    number(value, "actualCostUsd", 0.0, 1_000_000_000.0, false)?;
    cost_receipt(value, "estimatedCostQuote", task_id, idempotency_key)?;
    cost_receipt(value, "actualCostReceipt", task_id, idempotency_key)?;
    routing(value)?;
    attachments(value)?;
    let outputs = array(value, "outputs")?;
    if outputs.len() > 64 {
        return Err(invalid("outputs"));
    }
    let mut indices = HashSet::new();
    for output in outputs {
        shape(
            output,
            "outputs",
            &[
                "index",
                "status",
                "assetId",
                "text",
                "model",
                "provider",
                "promptHash",
                "error",
                "createdAt",
                "mediaReceipt",
                "tokenUsage",
            ],
            &[],
        )?;
        media_receipt(output)?;
        if let Some(usage) = output.get("tokenUsage") {
            creative_fields::usage(usage)?;
        }
        number(output, "index", 0.0, 63.0, true)?;
        let index = output.get("index").and_then(Value::as_f64).unwrap_or(0.0) as u8;
        if !indices.insert(index) {
            return Err(invalid("outputs.index"));
        }
        enumeration(
            output,
            "status",
            &[
                "waiting",
                "running",
                "unknown",
                "succeeded",
                "failed",
                "cancelled",
            ],
        )?;
        texts(output, &[("assetId", 160), ("model", 120)])?;
        if let Some(raw) = output.get("text") {
            let text = raw
                .as_str()
                .filter(|text| text.len() <= 32768)
                .ok_or_else(|| invalid("outputs.text"))?;
            if output.get("assetId").is_some()
                || (output.get("status").and_then(Value::as_str) == Some("succeeded")
                    && text.trim().is_empty())
            {
                return Err(invalid("outputs.text"));
            }
        }
        text(output, "provider", 1, 80)?;
        text(output, "promptHash", 1, 120)?;
        text(output, "error", 1, 500)?;
        finite(output, "createdAt")?;
    }
    for gate in array(value, "approvedGates")? {
        if !gate.as_str().is_some_and(|gate| {
            [
                "remote_transfer",
                "high_cost_batch",
                "overwrite_original",
                "external_share",
                "account_or_billing_change",
            ]
            .contains(&gate)
        }) {
            return Err(invalid("approvedGates"));
        }
    }
    for index in array(value, "retryOutputIndices")? {
        if !index
            .as_f64()
            .is_some_and(|n| n.is_finite() && n.abs() <= MAX_SAFE_INTEGER && n.fract() == 0.0)
        {
            return Err(invalid("retryOutputIndices"));
        }
    }
    Ok(())
}

fn review_comments(value: &Value) -> Result<(), String> {
    let comments = array(value, "reviewComments")?;
    if comments.len() > 500 {
        return Err(invalid("reviewComments"));
    }
    for comment in comments {
        shape(
            comment,
            "reviewComments",
            &[
                "id",
                "sourceTaskId",
                "assetId",
                "content",
                "region",
                "regionLabel",
                "assignee",
                "reviewTaskId",
                "status",
                "createdAt",
            ],
            &[
                "id",
                "sourceTaskId",
                "content",
                "regionLabel",
                "assignee",
                "status",
                "createdAt",
            ],
        )?;
        texts(
            comment,
            &[
                ("id", 160),
                ("sourceTaskId", 160),
                ("assetId", 160),
                ("regionLabel", 60),
                ("reviewTaskId", 160),
            ],
        )?;
        text(comment, "content", 1, 2000)?;
        enumeration(
            comment,
            "assignee",
            &[
                "planner",
                "prompt_compiler",
                "reference_analyst",
                "generation_worker",
                "asset_tagger",
                "reviewer",
                "compositor_exporter",
            ],
        )?;
        enumeration(comment, "status", &["comment", "open", "done"])?;
        finite(comment, "createdAt")?;
        if let Some(region) = comment.get("region") {
            shape(
                region,
                "reviewComments.region",
                &["x", "y", "width", "height"],
                &["x", "y", "width", "height"],
            )?;
            for field in ["x", "y", "width", "height"] {
                number(region, field, 0.0, 1.0, false)?;
            }
        }
    }
    Ok(())
}

fn canvas(value: &Value) -> Result<(), String> {
    shape(
        value,
        "canvas",
        &["version", "positions", "edges", "viewport", "groups"],
        &["version", "positions", "edges", "viewport"],
    )?;
    let positions = value["positions"]
        .as_object()
        .ok_or_else(|| invalid("canvas.positions"))?;
    for position in positions.values() {
        shape(position, "canvas.positions", &["x", "y"], &["x", "y"])?;
    }
    for edge in array(value, "edges")? {
        shape(
            edge,
            "canvas.edges",
            &["id", "source", "target", "kind", "compareInput"],
            &["id", "source", "target"],
        )?;
        text(edge, "id", 1, 160)?;
        text(edge, "source", 1, 160)?;
        text(edge, "target", 1, 160)?;
        if edge.get("compareInput").is_some()
            && !matches!(edge["compareInput"].as_str(), Some("A" | "B"))
        {
            return Err(invalid("canvas.edges.compareInput"));
        }
    }
    let groups = array(value, "groups")?;
    if groups.len() > 100 {
        return Err(invalid("canvas.groups"));
    }
    for group in groups {
        shape(
            group,
            "canvas.groups",
            &[
                "id",
                "name",
                "itemIds",
                "borderColor",
                "collapseMode",
                "collapsed",
                "layoutMode",
                "tagIds",
                "resourcePackId",
                "createdAt",
                "updatedAt",
            ],
            &[
                "id",
                "name",
                "itemIds",
                "borderColor",
                "collapseMode",
                "layoutMode",
                "createdAt",
                "updatedAt",
            ],
        )?;
        text(group, "id", 1, 160)?;
        text(group, "name", 1, 120)?;
        text(group, "resourcePackId", 1, 160)?;
        let name = group["name"].as_str().unwrap();
        let color = group["borderColor"]
            .as_str()
            .ok_or_else(|| invalid("canvas.groups.borderColor"))?;
        if name.trim() != name
            || color.len() != 7
            || !color.starts_with('#')
            || !color[1..].bytes().all(|c| c.is_ascii_hexdigit())
        {
            return Err(invalid("canvas.groups"));
        }
        if group.get("collapsed").is_some_and(|v| !v.is_boolean()) {
            return Err(invalid("canvas.groups.collapsed"));
        }
        enumeration(group, "collapseMode", &["info", "stack"])?;
        enumeration(
            group,
            "layoutMode",
            &["grid", "horizontal", "vertical", "upstream"],
        )?;
        number(group, "createdAt", 0.0, f64::MAX, false)?;
        number(group, "updatedAt", 0.0, f64::MAX, false)?;
        for (field, min, max) in [("itemIds", 1, 200), ("tagIds", 0, 40)] {
            let ids = array(group, field)?;
            if ids.len() < min
                || ids.len() > max
                || ids.iter().any(|id| {
                    !id.as_str()
                        .is_some_and(|id| !id.is_empty() && id.encode_utf16().count() <= 160)
                })
            {
                return Err(invalid("canvas.groups"));
            }
        }
    }
    shape(
        &value["viewport"],
        "canvas.viewport",
        &["x", "y", "scale"],
        &["x", "y", "scale"],
    )
}

pub(super) fn validate(snapshot: &Value) -> Result<(), String> {
    crate::creation_storage::validate_snapshot_value(snapshot)?;
    if snapshot["version"] == 3 {
        // v3 retains opaque chat recovery metadata; known media fields are validated below at collection.
        return validate_v3(snapshot);
    }
    shape(
        snapshot,
        "snapshot",
        &[
            "version",
            "revision",
            "activeProjectId",
            "projects",
            "homeDraft",
            "projectGroups",
            "sidebarPreferences",
        ],
        &[
            "version",
            "revision",
            "activeProjectId",
            "projects",
            "homeDraft",
        ],
    )?;
    draft(&snapshot["homeDraft"])?;
    for group in array(snapshot, "projectGroups")? {
        shape(
            group,
            "projectGroups",
            &["id", "name", "deletedAt"],
            &["id", "name"],
        )?;
        text(group, "id", 1, 160)?;
        text(group, "name", 1, 120)?;
        finite(group, "deletedAt")?;
    }
    for project in array(snapshot, "projects")? {
        shape(
            project,
            "projects",
            &[
                "canvas",
                "id",
                "name",
                "nameSource",
                "importedWorkspaceId",
                "projectAssetRefs",
                "groupId",
                "trashedAt",
                "kind",
                "media",
                "prompt",
                "model",
                "attachments",
                "providerBaseUrl",
                "providerProtocol",
                "providerAuthMode",
                "providerName",
                "providerCredentialRef",
                "agentThreadId",
                "agentGeneratedImageIds",
                "imageArchiveReceipts",
                "items",
                "messages",
                "tasks",
                "stagePlans",
                "reviewComments",
                "favoriteIds",
                "likedIds",
                "customTags",
                "composerDraft",
                "createdAt",
                "updatedAt",
            ],
            &["id", "items"],
        )?;
        text(project, "id", 1, 160)?;
        text(project, "importedWorkspaceId", 1, 160)?;
        for asset in array(project, "projectAssetRefs")? {
            shape(
                asset,
                "projectAssetRefs",
                &["id", "name", "type"],
                &["id", "name", "type"],
            )?;
            text(asset, "id", 1, 160)?;
            text(asset, "name", 1, 300)?;
            enumeration(asset, "type", &["image", "audio", "video"])?;
        }
        let generated = array(project, "agentGeneratedImageIds")?;
        if generated.len() > 5000
            || generated.iter().any(|id| {
                !id.as_str()
                    .is_some_and(|id| id.encode_utf16().count() <= 250)
            })
        {
            return Err(invalid("agentGeneratedImageIds"));
        }
        crate::creation_storage::labels(project, "customTags")?;
        if let Some(thread_id) = project.get("agentThreadId") {
            if !thread_id.as_str().is_some_and(|id| {
                !id.is_empty()
                    && id.len() <= 160
                    && id.bytes().all(|value| {
                        value.is_ascii_alphanumeric() || value == b'_' || value == b'-'
                    })
            }) {
                return Err(invalid("agentThreadId"));
            }
        }
        texts(project, &[("name", 120), ("prompt", 4000), ("model", 120)])?;
        enumeration(project, "kind", KINDS)?;
        finite(project, "createdAt")?;
        finite(project, "updatedAt")?;
        routing(project)?;
        attachments(project)?;
        for entry in array(project, "items")? {
            item(entry)?;
        }
        for entry in array(project, "tasks")? {
            task(entry)?;
        }
        stage_plans(project)?;
        for message in array(project, "messages")? {
            shape(
                message,
                "messages",
                &["id", "role", "content", "createdAt"],
                &["id", "role", "content"],
            )?;
            text(message, "id", 1, 160)?;
            text(message, "content", 0, 10000)?;
            finite(message, "createdAt")?;
        }
        for field in ["favoriteIds", "likedIds"] {
            for id in array(project, field)? {
                if !id
                    .as_str()
                    .is_some_and(|id| id.encode_utf16().count() <= 160)
                {
                    return Err(invalid(field));
                }
            }
        }
        review_comments(project)?;
        if let Some(value) = project.get("composerDraft") {
            draft(value)?;
        }
        if let Some(value) = project.get("canvas") {
            canvas(value)?;
        }
    }
    Ok(())
}

fn validate_v3(snapshot: &Value) -> Result<(), String> {
    draft_fields(&snapshot["homeDraft"])?;
    for project in array(snapshot, "projects")? {
        texts(project, &[("name", 120), ("prompt", 4000), ("model", 120)])?;
        routing(project)?;
        attachments(project)?;
        for task in array(project, "tasks")? {
            task_fields(task)?;
        }
        for item in array(project, "items")? {
            item_fields(item)?;
        }
        stage_plans(project)?;
        review_comments(project)?;
        if let Some(value) = project.get("canvas") {
            canvas(value)?;
        }
        for chat in project["chats"]
            .as_object()
            .ok_or_else(|| invalid("chats"))?
            .values()
        {
            text(chat, "name", 0, 120)?;
            if let Some(draft) = chat.get("draft") {
                draft_fields(draft)?;
            }
            for message in array(chat, "messages")? {
                text(message, "content", 0, usize::MAX)?;
                attachments(message)?;
            }
        }
    }
    Ok(())
}
