use super::*;

struct FixtureDirectory(std::path::PathBuf);

impl FixtureDirectory {
    fn new() -> Self {
        let path = std::env::temp_dir().join(format!("kk-minimax-zip-{}", uuid::Uuid::new_v4()));
        fs::create_dir(&path).unwrap();
        Self(dunce::canonicalize(path).unwrap())
    }
}

impl Drop for FixtureDirectory {
    fn drop(&mut self) {
        if dunce::canonicalize(std::env::temp_dir()).ok().as_deref() == self.0.parent()
            && dunce::canonicalize(&self.0).ok().as_ref() == Some(&self.0)
        {
            let _ = fs::remove_dir_all(&self.0);
        }
    }
}

const DATE: &str = "2026-11-19T03:00:00.000Z";
const PNG: &str = "iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEElEQVR4nGPQyp0BRwzEcQDlwxLxIqyqmwAAAABJRU5ErkJggg==";

fn sample(asset_id: &str) -> Exchange {
    serde_json::from_value(json!({
        "name": "测试海报",
        "exportedAt": DATE,
        "nodes": [
            {"id":"img","name":"图","kind":"image","assetId":asset_id,"parentId":"frame","x":15.0,"y":20.0},
            {"id":"note","name":"注","kind":"text","text":"# 商品\n\n编辑中文。","x":530.0,"y":70.0},
            {"id":"frame","name":"素材组","kind":"group","x":-100.0,"y":12.0,"size":{"width":360,"height":360}}
        ],
        "edges":[{"id":"link","source":"img","target":"note"}]
    }))
    .unwrap()
}

fn seed_asset(store: &AssetRepository) -> String {
    let sha = validation::hash(&STANDARD.decode(PNG).unwrap());
    let id = format!("asset-{}", &sha[..24]);
    store
        .store(
            PNG.into(),
            json!({
                "assetId": id, "sha256": sha, "mime":"image/png", "tags":[], "source":"upload",
                "provenance": {"generatedAt":DATE}
            }),
        )
        .unwrap();
    id
}

#[test]
fn preflight_fingerprint_binds_target_revision_and_content() {
    let dir = FixtureDirectory::new();
    let store = AssetRepository::new(dir.0.join("assets"));
    let id = seed_asset(&store);
    let read = |project: &Exchange, version, revision| {
        preflight(project, "page-id", version, revision, &store).unwrap()
    };
    let draft = sample(&id);
    let checked = read(&draft, TargetVersion::Current, 2);
    assert!(checked.blockers.is_empty());
    assert_eq!((checked.objects, checked.edges), (3, 1));
    assert_ne!(
        checked.fingerprint,
        read(&draft, TargetVersion::Previous, 2).fingerprint
    );
    assert_ne!(
        checked.fingerprint,
        read(&draft, TargetVersion::Current, 3).fingerprint
    );
    let mut moved = sample(&id);
    moved.nodes[0].x += 10.;
    assert_ne!(
        checked.fingerprint,
        read(&moved, TargetVersion::Current, 2).fingerprint
    );

    let file = dir.0.join("share.zip");
    write(&file, draft, &store).unwrap();
    let (unpacked, name) = crate::minimax_archive::unpack(&file, &dir.0.join("cache")).unwrap();
    let imported = AssetRepository::new(dir.0.join("imported"));
    let doc = crate::minimax_workspace::read(&unpacked, "test", &name, &imported, DATE)
        .unwrap()
        .remove(0);
    assert_eq!(doc.nodes[0]["parentId"], "frame");
    assert_eq!(doc.nodes[0]["position"]["x"], 15.0);
    assert_eq!(doc.nodes[1]["text"], "# 商品\n\n编辑中文。");
    assert_eq!(doc.groups[0]["position"]["x"], -100.0);
    assert_eq!(doc.edges[0]["target"], "note");
    assert_eq!(imported.read(&id).unwrap().unwrap().data_base64, PNG);
    let original = fs::read(&file).unwrap();
    assert!(write(&file, sample(&id), &store).is_err());
    assert_eq!(fs::read(&file).unwrap(), original);
    assert!(
        write_checked(&dir.0.join("stale.zip"), sample(&id), &store, || Err(
            "stale".into()
        ))
        .is_err()
    );
    assert!(!dir.0.join("stale.zip").exists());
    assert!(fs::read_dir(&dir.0).unwrap().all(|entry| !entry
        .unwrap()
        .file_name()
        .to_string_lossy()
        .starts_with(".kk-export-")));
}

#[test]
fn preflight_reports_missing_assets_invalid_groups_and_edges() {
    let dir = FixtureDirectory::new();
    let store = AssetRepository::new(dir.0.join("assets"));
    let mut draft = sample("asset-aaaaaaaaaaaaaaaaaaaaaaaa");
    draft.nodes[0].parent_id = Some("note".into());
    draft.nodes[2].parent_id = Some("frame".into());
    draft.edges[0].target = "missing".into();
    let checked = preflight(&draft, "page", TargetVersion::Current, 1, &store).unwrap();
    assert!(checked.fingerprint.is_none());
    for id in ["img", "frame", "link"] {
        assert!(checked
            .blockers
            .iter()
            .any(|blocker| blocker.id.as_deref() == Some(id)));
    }
}

#[test]
fn staging_binds_approved_image_and_requires_markdown_body() {
    let dir = FixtureDirectory::new();
    let store = AssetRepository::new(dir.0.join("assets"));
    let id = seed_asset(&store);
    let mut draft = sample(&id);
    let checked = preflight(&draft, "p1", TargetVersion::Current, 1, &store).unwrap();
    assert!(checked.originals.contains_key(&id));
    let wrong_hash = BTreeMap::from([(
        id.clone(),
        ApprovedOriginal {
            sha256: "wrong-sha".into(),
            mime: "image/png".into(),
        },
    )]);
    let output = dir.0.join("no-output.zip");
    let wrong = stage_zip(&output, sample(&id), &store, Some(&wrong_hash));
    assert!(wrong.err().unwrap().contains("原件已变化"));

    draft.nodes[1].text = None;
    draft.nodes[1].prompt = Some("Only a prompt".into());
    let checked = preflight(&draft, "p1", TargetVersion::Current, 1, &store).unwrap();
    assert_eq!(checked.blockers[0].id.as_deref(), Some("note"));
    assert!(stage_zip(&output, draft, &store, None).is_err());
    assert!(!output.exists());
    assert!(fs::read_dir(&dir.0).unwrap().all(|entry| !entry
        .unwrap()
        .file_name()
        .to_string_lossy()
        .starts_with(".kk-export-")));
}

#[test]
fn two_image_nodes_share_one_archived_original_without_losing_titles() {
    let dir = FixtureDirectory::new();
    let store = AssetRepository::new(dir.0.join("assets"));
    let id = seed_asset(&store);
    let mut draft = sample(&id);
    let image = draft.nodes.first().unwrap();
    let mut copy = serde_json::to_value(image).unwrap();
    copy["id"] = json!("second-image");
    copy["name"] = json!("同素材，第二个标题");
    draft.nodes.push(serde_json::from_value(copy).unwrap());
    let output = dir.0.join("dedup.zip");
    write(&output, draft, &store).unwrap();
    let zip = zip::ZipArchive::new(fs::File::open(&output).unwrap()).unwrap();
    assert_eq!(
        zip.file_names()
            .filter(|name| name.starts_with("media/"))
            .count(),
        1
    );
    let (unpacked, name) = crate::minimax_archive::unpack(&output, &dir.0.join("cache")).unwrap();
    let imported = AssetRepository::new(dir.0.join("imported"));
    let canvas = crate::minimax_workspace::read_archive(&unpacked, "test", &name, &imported, DATE)
        .unwrap()
        .remove(0);
    let directory = crate::minimax_workspace::read(&unpacked, "test", &name, &imported, DATE)
        .unwrap()
        .remove(0);
    assert_eq!(canvas.source_id, directory.source_id);
    assert_eq!(canvas.fingerprint, directory.fingerprint);
    assert_eq!(
        directory
            .nodes
            .iter()
            .find(|n| n["id"] == "second-image")
            .unwrap()["name"],
        "图"
    );
    let first = canvas.nodes.iter().find(|n| n["id"] == "img").unwrap();
    let second = canvas
        .nodes
        .iter()
        .find(|n| n["id"] == "second-image")
        .unwrap();
    assert_eq!(first["name"], "图");
    assert_eq!(second["name"], "同素材，第二个标题");
    assert_eq!(first["assetId"], id);
    assert_eq!(second["assetId"], id);
    assert_eq!(imported.read(&id).unwrap().unwrap().data_base64, PNG);
}

#[test]
fn an_in_place_change_to_staged_bytes_prevents_publication() {
    let dir = FixtureDirectory::new();
    let store = AssetRepository::new(dir.0.join("assets"));
    let id = seed_asset(&store);
    let output = dir.0.join("save.zip");
    let staged = stage_zip(&output, sample(&id), &store, None).unwrap();
    let path = staged.path.clone();
    // Leave the exact same file length so a metadata size check is insufficient.
    let mut changed = fs::OpenOptions::new().write(true).open(&path).unwrap();
    changed.write_all(b"x").unwrap();
    changed.sync_all().unwrap();
    drop(changed);
    assert!(staged.publish().unwrap_err().contains("发生变化"));
    assert!(!output.exists());
    assert!(!path.exists());
}

#[test]
fn source_page_must_match_the_exchange_even_at_the_same_revision() {
    let id = "asset-aaaaaaaaaaaaaaaaaaaaaaaa";
    let stored = json!({
        "name": "测试海报",
        "items": [
            {"id":"img","title":"图","kind":"image","assetId":id},
            {"id":"note","title":"注","kind":"text","result":{"text":"# 商品\n\n编辑中文。"}}
        ],
        "canvas": {
            "positions": {"img":{"x":-85.0,"y":32.0},"note":{"x":530.0,"y":70.0}},
            "groups": [{"id":"frame","itemIds":["img"]}],
            "edges": [{"id":"link","source":"img","target":"note"}]
        }
    });
    assert!(matches_saved_canvas(&stored, &sample(id)));
    let mut wrong = sample(id);
    wrong.nodes[0].asset_id = Some("asset-bbbbbbbbbbbbbbbbbbbbbbbb".into());
    assert!(!matches_saved_canvas(&stored, &wrong));
    let mut wrong = sample(id);
    wrong.nodes[0].parent_id = None;
    assert!(!matches_saved_canvas(&stored, &wrong));
    let mut wrong = sample(id);
    wrong.nodes[2].x += 1.0;
    assert!(!matches_saved_canvas(&stored, &wrong));
    let mut wrong = sample(id);
    wrong.nodes[1].text = Some("Incorrect document".into());
    assert!(!matches_saved_canvas(&stored, &wrong));
    let mut wrong = sample(id);
    let edge = &mut wrong.edges[0];
    std::mem::swap(&mut edge.source, &mut edge.target);
    assert!(!matches_saved_canvas(&stored, &wrong));
}

#[test]
fn saved_legacy_page_accepts_only_its_default_editable_canvas() {
    let id = "asset-aaaaaaaaaaaaaaaaaaaaaaaa";
    let stored = json!({
        "name": "测试海报",
        "items": [
            {"id":"img","title":"图","kind":"image","assetId":id,"result":{},
              "canvasPresentation":{"width":326}},
            {"id":"note","title":"注","kind":"text","result":{"text":"# 商品\n\n编辑中文。"}}
        ]
    });
    let mut graph = sample(id);
    graph.nodes.truncate(2);
    graph.edges.clear();
    graph.nodes[0].x = 150.0;
    graph.nodes[0].y = 107.0;
    graph.nodes[0].parent_id = None;
    graph.nodes[1].x = 732.0;
    graph.nodes[1].y = 107.0;
    assert!(matches_saved_canvas(&stored, &graph));
    graph.nodes[0].x += 1.0;
    assert!(!matches_saved_canvas(&stored, &graph));
    graph.nodes[0].x -= 1.0;
    graph.edges.push(Edge {
        id: "extra".into(),
        source: "img".into(),
        target: "note".into(),
    });
    assert!(!matches_saved_canvas(&stored, &graph));
}

#[test]
fn pending_zip_has_no_destination_until_publish_and_drops_on_stale_or_discard() {
    let dir = FixtureDirectory::new();
    let store = AssetRepository::new(dir.0.join("assets"));
    let id = seed_asset(&store);
    let repo = crate::creation_storage::SnapshotRepository::new(dir.0.join("creation.json"));
    let mut snapshot = json!({
        "version": 2,
        "revision": 1,
        "activeProjectId": "p1",
        "homeDraft": {"prompt":"", "model":"", "kind":"image", "attachments":[], "updatedAt":1},
        "projects": [{"id":"p1","name":"Synthetic","items":[],"tasks":[],"messages":[],"attachments":[]}]
    });
    repo.write(snapshot.clone(), None).unwrap();
    let output = dir.0.join("save.zip");
    let stage = |revision| {
        let checked =
            preflight(&sample(&id), "p1", TargetVersion::Current, revision, &store).unwrap();
        let zip = stage_zip(&output, sample(&id), &store, Some(&checked.originals)).unwrap();
        let path = zip.path.clone();
        let ticket = remember_stage(zip, "p1".into(), revision).unwrap();
        assert!(path.exists());
        assert!(!output.exists());
        (path, ticket)
    };
    let (discarded, ticket) = stage(1);
    minimax_discard_exchange(ticket).unwrap();
    assert!(!discarded.exists());
    assert!(take_ticket(ticket).unwrap().is_none());

    let (stale, ticket) = stage(1);
    snapshot["revision"] = json!(2);
    let other_window =
        crate::creation_storage::SnapshotRepository::new(dir.0.join("creation.json"));
    other_window.write(snapshot, Some(1)).unwrap();
    let rejected = publish_exchange(&repo, take_ticket(ticket).unwrap().unwrap());
    assert!(rejected.unwrap_err().contains("工程已变化"));
    assert!(!stale.exists());
    assert!(!output.exists());

    let (published, ticket) = stage(2);
    publish_exchange(&repo, take_ticket(ticket).unwrap().unwrap()).unwrap();
    assert!(output.exists());
    assert!(!published.exists());
    assert!(take_ticket(ticket).unwrap().is_none());
}
