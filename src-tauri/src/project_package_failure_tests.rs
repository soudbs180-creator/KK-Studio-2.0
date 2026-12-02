use super::*;
use serde_json::json;
use std::sync::atomic::{AtomicU64, Ordering};

static NEXT_FIXTURE_ID: AtomicU64 = AtomicU64::new(0);

#[test]
fn locally_edited_text_survives_native_package_restore() {
    let f = Fixture::new();
    let mut value = f.snapshot.clone();
    value["revision"] = json!(2);
    let item = json!({"id":"note", "kind":"text", "title":"标题", "description":"",
        "result":{"id":"note", "kind":"text", "title":"标题", "description":"",
        "source":"local", "text":"原件已离线，中文仍可编辑。"}});
    value["projects"][0]["items"]
        .as_array_mut()
        .unwrap()
        .push(item.clone());
    value["projects"][0]["canvas"]["positions"]["note"] = json!({"x":90,"y":32});
    f.snapshots.write(value, Some(1)).unwrap();
    let target = f.root.join("local-text");
    import_package(&f.package(), &target).unwrap();
    let restored = SnapshotRepository::new(target.join("projects/creation-v2.json"));
    let restored = restored.read().unwrap().snapshot.unwrap();
    let items = restored["projects"][0]["items"].as_array().unwrap();
    assert_eq!(items.iter().find(|item| item["id"] == "note"), Some(&item));
}

#[test]
fn home_image_size_survives_native_package_round_trip() {
    let f = Fixture::new();
    let mut value = f.snapshot.clone();
    value["revision"] = json!(2);
    value["homeDraft"]["imageSize"] = json!("1536x1024");
    value["projects"][0]["composerDraft"] =
        json!({"prompt":"keep", "imageSize":"1536x1024", "outputCount":4});
    snapshot_schema::validate(&value).unwrap();
    f.snapshots.write(value.clone(), Some(1)).unwrap();
    let package = f.package();
    let target = f.root.join("image-size-restored");
    import_package(&package, &target).unwrap();
    let restored = SnapshotRepository::new(target.join("projects/creation-v2.json"))
        .read()
        .unwrap()
        .snapshot
        .unwrap();
    assert_eq!(
        restored,
        crate::native_root_authority::migrated_snapshot(&value)
    );
    for bad in [json!("auto"), json!("0x1024"), json!(1024), Value::Null] {
        let mut corrupt = value.clone();
        corrupt["homeDraft"]["imageSize"] = bad.clone();
        assert!(snapshot_schema::validate(&corrupt).is_err());
        assert!(f.snapshots.write(corrupt, Some(2)).is_err());
    }
}

#[test]
fn creative_execution_fields_survive_native_package_round_trip() {
    let f = Fixture::new();
    let mut value = f.snapshot.clone();
    value["revision"] = json!(2);
    let project = &mut value["projects"][0];
    project["items"][0]["node_rev"] = json!(3);
    project["items"][0]["blueprint"] = json!({"kind":"service","paths":[format!("src/{}", "中".repeat(400))],"summary":"Service topology"});
    project["items"][0]["canvasPresentation"] =
        json!({"width":800,"height":600,"locked":true,"color":"accent"});
    project["items"][0]["parameters"] = json!({"optics":{"lensMm":85,"aperture":"f/1.4","depthOfField":"shallow","cameraBody":"Cinema","shotScale":"CU","cameraAngle":"low-angle","azimuthDeg":-180,"elevationDeg":90}});
    project["items"][0]["comments"] =
        json!([{"id":"comment","text":"Keep costume","resolved":false}]);
    project["tasks"][0]["outputs"][0]["tokenUsage"] =
        json!({"promptTokens":23,"completionTokens":7,"totalTokens":30});
    project["stagePlans"] = json!([{
        "id":"plan", "title":"Review", "projectId":"p1", "createdBy":"user", "revision":3, "createdAt":1,"updatedAt":2,
        "stages":[{"index":0,"name":"Generate","goal":"Create","status":"result_review","createdAt":1,"updatedAt":2,
            "executionMandate":{"id":"mandate","authorizedBy":"User","allowedTools":["stage_generate"],"maxStepCount":1,"issuedAt":"2026-11-05T00:00:00Z"},
            "workItems":[{"id":"w","kind":"image","prompt":"create","dependencies":[],"status":"succeeded","sourceNodeId":"n1","taskId":"t1","createdAt":1,"updatedAt":2}]}]
    }]);
    snapshot_schema::validate(&value).unwrap();
    f.snapshots.write(value.clone(), Some(1)).unwrap();
    let package = f.package();
    let target = f.root.join("creative-restored");
    import_package(&package, &target).unwrap();
    let restored = SnapshotRepository::new(target.join("projects/creation-v2.json"))
        .read()
        .unwrap()
        .snapshot
        .unwrap();
    assert_eq!(
        restored,
        crate::native_root_authority::migrated_snapshot(&value)
    );
    for bad in [
        json!({"lensMm":0,"aperture":"f/1.4"}),
        json!({"lensMm":85,"aperture":"f/0"}),
        json!({"lensMm":85,"aperture":"f/1.4","azimuthDeg":181}),
        json!({"lensMm":85,"aperture":"f/1.4","elevationDeg":-91}),
        json!({"lensMm":85,"aperture":"f/1.4","shotScale":"invalid"}),
    ] {
        let mut corrupt = value.clone();
        corrupt["projects"][0]["items"][0]["parameters"]["optics"] = bad;
        assert!(snapshot_schema::validate(&corrupt).is_err());
    }
}

#[test]
fn image_archive_receipts_survive_v2_export_and_v3_restore() {
    let f = Fixture::new();
    let mut value = f.snapshot.clone();
    value["revision"] = json!(2);
    value["projects"][0]["imageArchiveReceipts"] = json!({
        (format!("chatgpt-{}", "a".repeat(32))): {
            "jobId":"original-job", "sha256":f.sha, "assetId":f.id,
            "chatId":null, "retainedMetadata":{"label":"existing"}
        }
    });
    f.snapshots.write(value.clone(), Some(1)).unwrap();
    let package = f.package();
    let target = f.root.join("receipts-restored");
    import_package(&package, &target).unwrap();
    let restored = SnapshotRepository::new(target.join("projects/creation-v2.json"))
        .read()
        .unwrap()
        .snapshot
        .unwrap();
    assert_eq!(
        restored,
        crate::native_root_authority::migrated_snapshot(&value)
    );
    assert_eq!(
        restored["projects"][0]["imageArchiveReceipts"],
        value["projects"][0]["imageArchiveReceipts"]
    );
}

#[test]
fn trashed_projects_and_persistent_groups_keep_assets_in_native_packages() {
    let f = Fixture::new();
    let mut value = f.snapshot.clone();
    value["revision"] = json!(2);
    value["activeProjectId"] = Value::Null;
    value["projectGroups"] =
        json!([{"id":"g", "name":"客户"}, {"id":"deleted", "name":"空组", "deletedAt":5}]);
    value["projects"][0]["groupId"] = json!("g");
    value["projects"][0]["nameSource"] = json!("manual");
    value["projects"][0]["trashedAt"] = json!(10);
    f.snapshots.write(value.clone(), Some(1)).unwrap();
    let package = f.package();
    let target = f.root.join("trash-restored");
    import_package(&package, &target).unwrap();
    let restored = SnapshotRepository::new(target.join("projects/creation-v2.json"))
        .read()
        .unwrap()
        .snapshot
        .unwrap();
    assert_eq!(
        restored,
        crate::native_root_authority::migrated_snapshot(&value)
    );
    assert!(AssetRepository::new(target.join("assets"))
        .read(&f.id)
        .unwrap()
        .is_some());
}

#[test]
fn codex_generated_image_media_dimensions_survive_native_package_round_trip() {
    let f = Fixture::new();
    let mut value = f.snapshot.clone();
    value["revision"] = json!(2);
    let project = &mut value["projects"][0];
    project["composerDraft"] = json!({
        "prompt":"", "attachments":[], "conversationChannel":"codex",
        "modelSelection":{"source":"codex","model":"","kind":"image"}
    });
    project["tasks"] = json!([]);
    project["agentGeneratedImageIds"] = json!(["n1"]);
    let item = &mut project["items"][0];
    item["model"] = json!("图片模型未报告");
    item["generationStatus"] = json!("ready");
    item["mediaWidth"] = json!(1370);
    item["mediaHeight"] = json!(1148);
    item["result"] = json!({
        "id":"n1", "kind":"image", "title":"图片模型未报告",
        "description":"图片模型未报告 · 来源：Codex 内置生图",
        "model":"图片模型未报告",
        "source":"provider", "src":format!("kk-asset:{}", f.id)
    });
    f.snapshots.write(value.clone(), Some(1)).unwrap();
    let before = f.source_bytes();
    let package = f.package();
    let target = f.root.join("codex-media-restored");
    import_package(&package, &target).unwrap();
    let restored = SnapshotRepository::new(target.join("projects/creation-v2.json"))
        .read()
        .unwrap()
        .snapshot
        .unwrap();
    assert_eq!(
        restored,
        crate::native_root_authority::migrated_snapshot(&value)
    );
    let loaded = AssetRepository::new(target.join("assets"))
        .read(&f.id)
        .unwrap()
        .unwrap();
    assert_eq!(
        asset_validation::hash(&STANDARD.decode(loaded.data_base64).unwrap()),
        f.sha
    );
    assert_eq!(f.source_bytes(), before);
}

#[test]
fn media_dimensions_accept_only_optional_lossless_reader_numbers() {
    let f = Fixture::new();
    for field in ["mediaWidth", "mediaHeight"] {
        for valid in [2, 1370, 100_000] {
            let mut value = f.snapshot.clone();
            value["projects"][0]["items"][0][field] = json!(valid);
            snapshot_schema::validate(&value).unwrap();
        }
        for invalid in [
            json!(null),
            json!("1370"),
            json!(true),
            json!([]),
            json!({}),
            json!(-1),
            json!(0),
            json!(1),
            json!(1.25),
            json!(1370.5),
            json!(100_000.25),
            json!(100_001),
            json!(f64::MAX),
        ] {
            let mut value = f.snapshot.clone();
            value["projects"][0]["items"][0][field] = invalid.clone();
            assert!(
                snapshot_schema::validate(&value).is_err(),
                "accepted {field}={invalid}"
            );
        }
    }
    snapshot_schema::validate(&f.snapshot).unwrap();
    let mut unknown = f.snapshot.clone();
    unknown["projects"][0]["items"][0]["mediaDepth"] = json!(8);
    assert!(snapshot_schema::validate(&unknown).is_err());
}

#[test]
fn image_edit_original_attachment_and_explicit_false_flags_survive_package_validation() {
    let f = Fixture::new();
    let mut snapshot = f.snapshot.clone();
    let original_bytes = b"separate original referenced only by the attachment";
    let original_sha = asset_validation::hash(original_bytes);
    let original_id = format!("asset-{}", &original_sha[..24]);
    f.assets.store(STANDARD.encode(original_bytes), json!({"assetId":original_id,"sha256":original_sha,"mime":"image/png","tags":[],"provenance":{"generatedAt":"2026-11-03T00:00:00Z"}})).unwrap();
    snapshot["projects"][0]["items"][0]["referenceOnly"] = json!(false);
    snapshot["projects"][0]["items"][0]["referenceMode"] = json!(false);
    snapshot["projects"][0]["attachments"] = json!([{ "id":"original", "assetId":f.id, "originalAssetId":original_id, "name":"original.png", "mime":"image/png", "size":24 }]);
    snapshot["projects"][0]["canvas"]["groups"] = json!([]);
    snapshot_schema::validate(&snapshot).unwrap();
    snapshot["projects"][0]["canvas"]["groups"] = json!([{ "id":"group1", "name":"Saved group", "itemIds":["n1","n2"], "borderColor":"#123abc", "collapseMode":"info", "layoutMode":"grid", "createdAt":1,"updatedAt":1 }]);
    snapshot_schema::validate(&snapshot).unwrap();
    snapshot["projects"][0]["canvas"]["groups"][0]["borderColor"] = json!("invalid");
    assert!(snapshot_schema::validate(&snapshot).is_err());
    snapshot["projects"][0]["canvas"]["groups"][0]["borderColor"] = json!("#123abc");
    snapshot["revision"] = json!(2);
    f.snapshots.write(snapshot.clone(), Some(1)).unwrap();
    let package = f.package();
    let target = f.root.join("image-edit-restored");
    import_package(&package, &target).unwrap();
    let restored = SnapshotRepository::new(target.join("projects/creation-v2.json"))
        .read()
        .unwrap()
        .snapshot
        .unwrap();
    assert_eq!(
        restored["projects"][0]["attachments"][0]["originalAssetId"],
        original_id
    );
    let original = AssetRepository::new(target.join("assets"))
        .read(&original_id)
        .unwrap()
        .unwrap();
    assert_eq!(
        STANDARD.decode(original.data_base64).unwrap(),
        original_bytes
    );
    assert_eq!(restored["projects"][0]["items"][0]["referenceOnly"], false);
    assert_eq!(
        restored["projects"][0]["canvas"]["groups"],
        snapshot["projects"][0]["canvas"]["groups"]
    );
    snapshot["projects"][0]["attachments"][0]["originalAssetId"] = json!({"invalid":true});
    assert!(snapshot_schema::validate(&snapshot).is_err());
    snapshot["projects"][0]["attachments"][0]["originalAssetId"] = json!("invalid");
    assert!(collect_references(&snapshot, &mut BTreeSet::new()).is_err());
    snapshot["projects"][0]["attachments"][0]["originalAssetId"] = json!(f.id);
    snapshot["projects"][0]["items"][0]["referenceOnly"] = json!("false");
    assert!(snapshot_schema::validate(&snapshot).is_err());
}

#[test]
fn account_and_api_model_selections_round_trip_without_rewriting_legacy_projects() {
    for selection in [
        None,
        Some(json!({"source":"codex","model":"","kind":"image"})),
        Some(
            json!({"source":"api","model":"image-test","kind":"image","connectionId":"chosen-account"}),
        ),
    ] {
        let f = Fixture::new();
        let mut value = f.snapshot.clone();
        value["revision"] = json!(2);
        value["projects"][0]["composerDraft"] = json!({"prompt":"kept draft","attachments":[]});
        if let Some(selection) = selection {
            value["homeDraft"]["modelSelection"] = selection.clone();
            value["projects"][0]["composerDraft"]["modelSelection"] = selection.clone();
            if selection["source"] == "codex" {
                value["projects"][0]["composerDraft"]["pendingAgent"] = json!(true);
                value["projects"][0]["composerDraft"]["conversationChannel"] = json!("codex");
                value["projects"][0]["items"][0]["generationSource"] = json!("codex");
                value["projects"][0]["agentGeneratedImageIds"] = json!(["codex-fixture-result"]);
            } else {
                value["projects"][0]["composerDraft"]["conversationChannel"] = json!("google");
                value["projects"][0]["composerDraft"]["providerConnectionId"] =
                    json!("chosen-account");
            }
        }
        snapshot_schema::validate(&value).unwrap();
        f.snapshots.write(value.clone(), Some(1)).unwrap();
        let package = f.package();
        let before = f.source_bytes();
        let target = f.root.join("selection-restored");
        import_package(&package, &target).unwrap();
        let restored = SnapshotRepository::new(target.join("projects/creation-v2.json"))
            .read()
            .unwrap()
            .snapshot
            .unwrap();
        assert_eq!(
            restored,
            crate::native_root_authority::migrated_snapshot(&value)
        );
        assert_eq!(f.source_bytes(), before);
    }
}

#[test]
fn malformed_model_selection_and_account_metadata_fail_native_package_validation() {
    let f = Fixture::new();
    for invalid in [
        json!(null),
        json!({"source":"unknown","model":""}),
        json!({"source":"codex","model":7}),
        json!({"source":"codex","model":"","kind":"unknown-kind"}),
        json!({"source":"codex","model":"","connectionId":"api-account"}),
        json!({"source":"api","model":"","connectionId":""}),
        json!({"source":"api","model":"a".repeat(121)}),
        json!({"source":"codex","model":"","displayName":"a".repeat(161)}),
        json!({"source":"codex","model":"","effectiveModel":"a".repeat(121)}),
        json!({"source":"codex","model":"","extra":"must-not-survive"}),
    ] {
        let mut bad = f.snapshot.clone();
        bad["homeDraft"]["modelSelection"] = invalid;
        assert!(snapshot_schema::validate(&bad).is_err());
    }
    for (field, invalid) in [
        ("providerConnectionId", json!(7)),
        ("providerConnectionId", json!("a".repeat(121))),
        ("pendingAgent", json!("true")),
        ("conversationChannel", json!("unknown")),
    ] {
        let mut bad = f.snapshot.clone();
        bad["homeDraft"][field] = invalid;
        assert!(snapshot_schema::validate(&bad).is_err());
    }
    for invalid in [json!("api"), json!(7)] {
        let mut bad = f.snapshot.clone();
        bad["projects"][0]["items"][0]["generationSource"] = invalid;
        assert!(snapshot_schema::validate(&bad).is_err());
    }
    for invalid in [
        json!([7]),
        json!(["a".repeat(251)]),
        json!(vec!["id"; 5001]),
    ] {
        let mut bad = f.snapshot.clone();
        bad["projects"][0]["agentGeneratedImageIds"] = invalid;
        assert!(snapshot_schema::validate(&bad).is_err());
    }
}

#[test]
fn text_protocol_routes_and_plain_outputs_round_trip_through_native_package() {
    let f = Fixture::new();
    let mut value = f.snapshot.clone();
    value["revision"] = json!(2);
    value["projects"][0]["providerBaseUrl"] = json!("http://127.0.0.1:11434/v1");
    value["projects"][0]["providerProtocol"] = json!("ollama");
    value["projects"][0]["providerAuthMode"] = json!("none");
    let tasks: Vec<Value> = ["openai-chat", "openai-responses", "anthropic", "azure-openai", "ollama"].into_iter().enumerate().map(|(index, protocol)| {
        let base = if protocol == "azure-openai" { "https://resource.openai.azure.com/openai/v1" } else { "https://provider.example/v1" };
        json!({"id":format!("text-{index}"),"prompt":"fixture","model":"fixture-deployment","kind":"text","status":"succeeded","submissionState":"terminal","idempotencyKey":format!("original-idem-{index}"),"providerBaseUrl":base,"providerProtocol":protocol,"providerAuthMode":"api-key","providerCredentialRef":"fixture_account","outputs":[{"index":0,"status":"succeeded","text":"正文🌍","model":"fixture-deployment","createdAt":1}]})
    }).collect();
    value["projects"][0]["tasks"] = json!(tasks);
    f.snapshots.write(value.clone(), Some(1)).unwrap();
    let package = f.package();
    let before = f.source_bytes();
    let target = f.root.join("protocol-restored");
    import_package(&package, &target).unwrap();
    let restored = SnapshotRepository::new(target.join("projects/creation-v2.json"))
        .read()
        .unwrap()
        .snapshot
        .unwrap();
    assert_eq!(
        restored,
        crate::native_root_authority::migrated_snapshot(&value)
    );
    assert_eq!(f.source_bytes(), before);
}

#[test]
fn package_protocol_and_text_validation_fail_before_portable_export() {
    let f = Fixture::new();
    for scope in ["project", "task"] {
        for (field, invalid) in [
            ("providerProtocol", json!("unknown")),
            ("providerAuthMode", json!("unknown")),
        ] {
            let mut bad = f.snapshot.clone();
            let target = if scope == "project" {
                &mut bad["projects"][0]
            } else {
                &mut bad["projects"][0]["tasks"][0]
            };
            target[field] = invalid;
            assert!(snapshot_schema::validate(&bad).is_err());
        }
    }
    for base in [
        "https://provider.example/v1",
        "http://127.0.0.2:11434/v1",
        "http://192.168.1.2/v1",
    ] {
        let mut bad = f.snapshot.clone();
        let task = &mut bad["projects"][0]["tasks"][0];
        task["providerBaseUrl"] = json!(base);
        task["providerProtocol"] = json!("ollama");
        task["providerAuthMode"] = json!("none");
        assert!(snapshot_schema::validate(&bad).is_err());
    }
    for invalid in [json!(42), json!("界".repeat(11_000)), json!("")] {
        let mut bad = f.snapshot.clone();
        let output = &mut bad["projects"][0]["tasks"][0]["outputs"][0];
        output.as_object_mut().unwrap().remove("assetId");
        output["text"] = invalid;
        assert!(snapshot_schema::validate(&bad).is_err());
    }
}

thread_local! { pub(super) static FAILURE: std::cell::RefCell<Option<&'static str>> = const { std::cell::RefCell::new(None) }; }
pub(super) fn fail_at(stage: &str) -> Result<(), String> {
    if FAILURE.with(|point| *point.borrow() == Some(stage)) {
        Err(format!("io: injected {stage}"))
    } else {
        Ok(())
    }
}

struct Fixture {
    root: PathBuf,
    snapshots: SnapshotRepository,
    assets: AssetRepository,
    id: String,
    sha: String,
    snapshot: Value,
}
impl Fixture {
    fn new() -> Self {
        let root = std::env::temp_dir().join(format!(
            "kk-package-fault-{}-{}-{}",
            std::process::id(),
            nonce(),
            NEXT_FIXTURE_ID.fetch_add(1, Ordering::Relaxed)
        ));
        fs::create_dir_all(root.join("projects")).unwrap();
        fs::create_dir(root.join("assets")).unwrap();
        let assets = AssetRepository::new(root.join("assets"));
        let bytes = b"complete original";
        let sha = asset_validation::hash(bytes);
        let id = format!("asset-{}", &sha[..24]);
        assets.store(STANDARD.encode(bytes), json!({"assetId":id,"sha256":sha,"mime":"image/png","tags":[],"provenance":{"generatedAt":"2026-09-18T00:00:00Z"}})).unwrap();
        let snapshot = json!({"version":2,"revision":1,"activeProjectId":"p1","homeDraft":{"attachments":[]},"projects":[{
            "id":"p1","name":"Package","items":[{"id":"n1","title":"Image","description":"","kind":"image","assetId":id,"preview":format!("kk-asset:{id}")},{"id":"n2","title":"Edit","description":"","kind":"image","parentAssetId":id}],
            "canvas":{"version":1,"positions":{"n1":{"x":123.5,"y":10},"n2":{"x":420,"y":50}},"edges":[{"id":"e1","source":"n1","target":"n2","kind":"reference"}],"viewport":{"x":24,"y":-16,"scale":0.8}},
            "messages":[{"id":"m1","content":"kk-asset:plain user text","role":"user","createdAt":1}],
            "tasks":[{"id":"t1","prompt":"restore","model":"synthetic","status":"succeeded","outputs":[{"index":0,"status":"succeeded","assetId":id,"model":"synthetic","createdAt":1}]}]
        }]});
        let snapshots = SnapshotRepository::new(root.join("projects/creation-v2.json"));
        snapshots.write(snapshot.clone(), None).unwrap();
        Self {
            root,
            snapshots,
            assets,
            id,
            sha,
            snapshot,
        }
    }
    fn package(&self) -> PathBuf {
        let path = self.root.join("backup.kkproject");
        export_package(&self.snapshots, &self.assets, &path).unwrap();
        path
    }
    fn source_bytes(&self) -> (Vec<u8>, Vec<u8>) {
        (
            fs::read(self.root.join("projects/creation-v2.json")).unwrap(),
            fs::read(self.root.join("assets/blobs").join(&self.sha)).unwrap(),
        )
    }
}
impl Drop for Fixture {
    fn drop(&mut self) {
        FAILURE.with(|point| *point.borrow_mut() = None);
        let _ = fs::remove_dir_all(&self.root);
    }
}

#[test]
fn checksum_matches_shared_utf16_keys_and_ecmascript_numbers() {
    let fixture: Value = serde_json::from_str(include_str!(
        "../../tests/fixtures/project-package/canonical.json"
    ))
    .unwrap();
    let bytes = canonical_bytes(&fixture["input"]).unwrap();
    assert_eq!(
        String::from_utf8(bytes.clone()).unwrap(),
        fixture["canonical"].as_str().unwrap()
    );
    assert_eq!(
        asset_validation::hash(&bytes),
        fixture["sha256"].as_str().unwrap()
    );
}

#[test]
fn duplicate_json_members_and_inflated_zip_directory_fail_closed() {
    assert!(strict_json::parse(br#"{"snapshot":{"x":1,"x":2}}"#).is_err());
    assert!(strict_json::parse(br#"{} {}"#).is_err());
    let mut archive = make_zip(&[("manifest.json".into(), b"{}".to_vec())]).unwrap();
    let end = archive.len() - 22;
    archive[end + 8..end + 12].copy_from_slice(&[255, 255, 255, 255]);
    assert!(read_zip(&archive).unwrap_err().starts_with("quota:"));
}

#[test]
fn raw_zip_traversal_symlink_executable_and_duplicate_are_rejected() {
    fn raw(name: &str, executable: bool, symlink: bool) -> Vec<u8> {
        let mut writer = ZipWriter::new(Cursor::new(Vec::new()));
        let options =
            SimpleFileOptions::default().unix_permissions(if executable { 0o755 } else { 0o644 });
        if symlink {
            writer.add_symlink(name, "outside", options).unwrap();
        } else {
            writer.start_file(name, options).unwrap();
            writer.write_all(b"{}").unwrap();
        }
        writer.finish().unwrap().into_inner()
    }
    assert!(read_zip(&raw("../escape", false, false))
        .unwrap_err()
        .starts_with("path-traversal:"));
    assert!(read_zip(&raw("manifest.json", false, true)).is_err());
    assert!(read_zip(&raw("manifest.json", true, false)).is_err());
    let mut duplicate = make_zip(&[
        ("manifest.json".into(), b"{}".to_vec()),
        ("manifest.jsox".into(), b"{}".to_vec()),
    ])
    .unwrap();
    let matches: Vec<usize> = duplicate
        .windows(13)
        .enumerate()
        .filter_map(|(i, bytes)| (bytes == b"manifest.jsox").then_some(i))
        .collect();
    for start in matches {
        duplicate[start + 12] = b'n';
    }
    assert!(read_zip(&duplicate).is_err());
}

#[test]
fn command_target_guard_blocks_new_files_inside_active_data_root() {
    let f = Fixture::new();
    assert!(require_isolated_target(&f.root.join("assets/new"), &f.root).is_err());
    assert!(require_isolated_target(&f.root.with_extension("new"), &f.root).is_ok());
}

#[test]
fn complete_graph_and_original_survive_independent_repository_reopen() {
    let f = Fixture::new();
    let package = f.package();
    let before = f.source_bytes();
    let target = f.root.join("restored");
    let summary = import_package(&package, &target).unwrap();
    assert_eq!(summary.project_ids, ["p1"]);
    assert_eq!(summary.asset_ids, [f.id.clone()]);
    assert_eq!(
        SnapshotRepository::new(target.join("projects/creation-v2.json"))
            .read()
            .unwrap()
            .snapshot
            .unwrap(),
        crate::native_root_authority::migrated_snapshot(&f.snapshot)
    );
    let loaded = AssetRepository::new(target.join("assets"))
        .read(&f.id)
        .unwrap()
        .unwrap();
    assert_eq!(
        asset_validation::hash(&STANDARD.decode(loaded.data_base64).unwrap()),
        f.sha
    );
    assert_eq!(f.source_bytes(), before);
}

#[test]
fn task_submission_states_and_unknown_outputs_round_trip_without_rewrite() {
    let f = Fixture::new();
    let mut snapshot = f.snapshot.clone();
    snapshot["revision"] = json!(2);
    snapshot["projects"][0]["tasks"] = json!([
        {"id":"intent","prompt":"restore","model":"synthetic","status":"running","submissionState":"intent","submittedAt":0,"idempotencyKey":"stable-intent"},
        {"id":"submitted","prompt":"restore","model":"synthetic","status":"running","submissionState":"submitted","submittedAt":42,"idempotencyKey":"stable-submitted"},
        {"id":"unknown","prompt":"restore","model":"synthetic","status":"unknown","submissionState":"unknown","submittedAt":9007199254740991_u64,"idempotencyKey":"stable-unknown","outputs":[{"index":0,"status":"unknown","model":"synthetic","createdAt":1}]},
        {"id":"terminal","prompt":"restore","model":"synthetic","status":"failed","submissionState":"terminal","idempotencyKey":"stable-terminal"}
    ]);
    f.snapshots.write(snapshot.clone(), Some(1)).unwrap();
    let package = f.package();
    let before = f.source_bytes();
    let target = f.root.join("submission-restored");
    import_package(&package, &target).unwrap();
    let restored = SnapshotRepository::new(target.join("projects/creation-v2.json"))
        .read()
        .unwrap()
        .snapshot
        .unwrap();
    assert_eq!(
        restored,
        crate::native_root_authority::migrated_snapshot(&snapshot)
    );
    assert_eq!(
        restored["projects"][0]["tasks"][0]["submissionState"],
        "intent"
    );
    assert_eq!(
        restored["projects"][0]["tasks"][2]["outputs"][0]["status"],
        "unknown"
    );
    assert_eq!(f.source_bytes(), before);
}

#[test]
fn all_import_faults_preserve_sources_remove_staging_and_allow_retry() {
    for stage in [
        "import-before-assets",
        "import-before-snapshot",
        "import-before-readback",
        "import-before-publish",
    ] {
        let f = Fixture::new();
        let package = f.package();
        let before = f.source_bytes();
        let original = fs::read(&package).unwrap();
        let target = f.root.join("restored");
        FAILURE.with(|point| *point.borrow_mut() = Some(stage));
        assert!(import_package(&package, &target)
            .unwrap_err()
            .contains(stage));
        FAILURE.with(|point| *point.borrow_mut() = None);
        assert!(!target.exists());
        assert_eq!(f.source_bytes(), before);
        assert_eq!(fs::read(&package).unwrap(), original);
        assert!(!fs::read_dir(&f.root).unwrap().flatten().any(|entry| entry
            .file_name()
            .to_string_lossy()
            .contains("kkstudio-import")));
        import_package(&package, &target).unwrap();
    }
}

#[test]
fn all_export_faults_preserve_source_and_leave_no_visible_package() {
    for stage in [
        "export-before-sync",
        "export-before-readback",
        "export-before-publish",
    ] {
        let f = Fixture::new();
        let before = f.source_bytes();
        let target = f.root.join("backup.kkproject");
        FAILURE.with(|point| *point.borrow_mut() = Some(stage));
        assert!(export_package(&f.snapshots, &f.assets, &target)
            .unwrap_err()
            .contains(stage));
        FAILURE.with(|point| *point.borrow_mut() = None);
        assert!(!target.exists());
        assert_eq!(f.source_bytes(), before);
        assert!(!fs::read_dir(&f.root)
            .unwrap()
            .flatten()
            .any(|entry| entry.file_name().to_string_lossy().contains(".tmp.")));
        f.package();
    }
}

#[test]
fn malformed_packages_fail_before_any_destination_write() {
    let f = Fixture::new();
    let source = f.package();
    let before = f.source_bytes();
    let good_entries = read_zip(&fs::read(&source).unwrap()).unwrap();
    for kind in [
        "schema",
        "missing-field",
        "checksum",
        "missing-asset",
        "wrong-hash",
        "secret",
        "unknown-snapshot",
        "mismatch",
        "waiting",
        "bad-output",
        "bad-submission-state",
        "negative-submitted-at",
        "fractional-submitted-at",
        "overflow-submitted-at",
    ] {
        let mut entries = good_entries.clone();
        let index = entries
            .iter()
            .position(|(name, _)| name == "manifest.json")
            .unwrap();
        let mut manifest: Value = serde_json::from_slice(&entries[index].1).unwrap();
        match kind {
            "schema" => manifest["version"] = json!(99),
            "missing-field" => {
                manifest.as_object_mut().unwrap().remove("exportedAt");
            }
            "checksum" => manifest["checksum"] = json!("0".repeat(64)),
            "missing-asset" => {
                entries.retain(|(name, _)| name == "manifest.json");
            }
            "wrong-hash" => {
                let asset = entries
                    .iter_mut()
                    .find(|(name, _)| name.starts_with("assets/"))
                    .unwrap();
                asset.1[0] ^= 1;
            }
            "secret" => manifest["snapshot"]["homeDraft"]["provider-api-key"] = json!("synthetic"),
            "unknown-snapshot" => {
                manifest["snapshot"]["projects"][0]["extra"] = json!("must not disappear")
            }
            "mismatch" => {
                manifest["snapshot"]["projects"][0]["items"][0]["preview"] =
                    json!(format!("kk-asset:asset-{}", "f".repeat(24)))
            }
            "waiting" => {
                manifest["snapshot"]["projects"][0]["tasks"][0]["outputs"][0]["status"] =
                    json!("waiting")
            }
            "bad-output" => {
                manifest["snapshot"]["projects"][0]["tasks"][0]["outputs"][0]["status"] =
                    json!("bogus")
            }
            "bad-submission-state" => {
                manifest["snapshot"]["projects"][0]["tasks"][0]["submissionState"] =
                    json!("accepted")
            }
            "negative-submitted-at" => {
                manifest["snapshot"]["projects"][0]["tasks"][0]["submittedAt"] = json!(-1)
            }
            "fractional-submitted-at" => {
                manifest["snapshot"]["projects"][0]["tasks"][0]["submittedAt"] = json!(0.5)
            }
            "overflow-submitted-at" => {
                manifest["snapshot"]["projects"][0]["tasks"][0]["submittedAt"] =
                    json!(9007199254740992_u64)
            }
            _ => unreachable!(),
        }
        if kind != "checksum" {
            manifest["checksum"] = json!(manifest_checksum(manifest.as_object().unwrap()).unwrap());
        }
        entries
            .iter_mut()
            .find(|(name, _)| name == "manifest.json")
            .unwrap()
            .1 = serde_json::to_vec(&manifest).unwrap();
        let bad = f.root.join(format!("{kind}.kkproject"));
        fs::write(&bad, make_zip(&entries).unwrap()).unwrap();
        let target = f.root.join(format!("restore-{kind}"));
        if kind == "waiting" {
            import_package(&bad, &target).unwrap();
        } else {
            assert!(import_package(&bad, &target).is_err(), "accepted {kind}");
            assert!(!target.exists());
        }
        assert_eq!(f.source_bytes(), before);
    }
}

#[test]
fn existing_targets_and_absolute_dotdot_are_never_replaced() {
    let f = Fixture::new();
    let source = f.package();
    let bytes = fs::read(&source).unwrap();
    assert!(export_package(&f.snapshots, &f.assets, &source)
        .unwrap_err()
        .starts_with("target-not-empty:"));
    let empty = f.root.join("empty");
    fs::create_dir(&empty).unwrap();
    assert!(import_package(&source, &empty)
        .unwrap_err()
        .starts_with("target-not-empty:"));
    assert!(import_package(&source, &f.root.join("..\\escape")).is_err());
    assert_eq!(fs::read(&source).unwrap(), bytes);
    assert!(empty.is_dir());
}

#[test]
fn media_parameters_receipts_and_reference_roles_survive_package_round_trip() {
    for (kind, media) in [
        (
            "video",
            json!({"kind":"video","duration":4,"aspectRatio":"16:9","resolution":"720p","audio":false}),
        ),
        (
            "audio",
            json!({"kind":"audio","voice":"gateway:local-en","format":"mp3","speed":1}),
        ),
    ] {
        let f = Fixture::new();
        let mut value = f.snapshot.clone();
        value["revision"] = json!(2);
        value["homeDraft"]["kind"] = json!(kind);
        value["homeDraft"]["media"] = media.clone();
        let task = &mut value["projects"][0]["tasks"][0];
        task["kind"] = json!(kind);
        task["media"] = media.clone();
        task["attachments"] = json!([{"id":"ref", "name":"frame", "mime":"image/png","size":1,"role":"主体","referenceFrame":"first","assetId":f.id}]);
        task["outputs"] = json!([{"index":0,"status":"unknown","mediaReceipt":{"connectionId":"media","idempotencyKey":"slot-0","acceptance":"accepted","providerJobId":"j".repeat(240)}}]);
        f.snapshots.write(value.clone(), Some(1)).unwrap();
        let package = f.package();
        let target = f.root.join("media-restored");
        import_package(&package, &target).unwrap();
        let restored = SnapshotRepository::new(target.join("projects/creation-v2.json"))
            .read()
            .unwrap()
            .snapshot
            .unwrap();
        assert_eq!(
            restored,
            crate::native_root_authority::migrated_snapshot(&value)
        );
        for bad in [
            json!({"kind":"audio","voice":"invalid/id","format":"mp3","speed":1}),
            json!({"kind":"video","duration":7,"aspectRatio":"16:9","resolution":"720p"}),
        ] {
            let mut corrupt = value.clone();
            corrupt["homeDraft"]["media"] = bad;
            assert!(snapshot_schema::validate(&corrupt).is_err());
        }
        let mut corrupt = value.clone();
        corrupt["projects"][0]["tasks"][0]["outputs"][0]["mediaReceipt"]["providerJobId"] =
            json!("x".repeat(241));
        assert!(snapshot_schema::validate(&corrupt).is_err());
    }
}
