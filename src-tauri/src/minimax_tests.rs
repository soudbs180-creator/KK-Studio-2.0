use crate::{asset_storage::AssetRepository, minimax_archive, minimax_workspace};
use serde_json::json;
use std::{fs, path::PathBuf};

struct Temp(PathBuf);
impl Temp {
    fn new() -> Self {
        let p = std::env::temp_dir().join(format!("kk-design-test-{}", uuid::Uuid::new_v4()));
        fs::create_dir(&p).unwrap();
        Self(p)
    }
}
impl Drop for Temp {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}
const DATE: &str = "2026-11-18T03:00:00.000Z";

#[test]
fn portable_exchange_can_be_read_without_the_source_workspace() {
    let t = Temp::new();
    let store = AssetRepository::new(t.0.join("media"));
    use base64::{engine::general_purpose::STANDARD, Engine};
    let png="iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEElEQVR4nGPQyp0BRwzEcQDlwxLxIqyqmwAAAABJRU5ErkJggg==";
    let bytes = STANDARD.decode(png).unwrap();
    let hash = crate::asset_storage::validation::hash(&bytes);
    let id = format!("asset-{}", &hash[..24]);
    store.store(png.into(),json!({"assetId":id,"sha256":hash,"mime":"image/png","tags":[],"source":"upload","provenance":{"generatedAt":DATE}})).unwrap();
    let published = t.0.join("published");
    fs::create_dir(&published).unwrap();
    assert!(crate::minimax_export::publish_original(&published, &id, &store).unwrap());
    assert!(!crate::minimax_export::publish_original(&published, &id, &store).unwrap());
    let output = published.join(format!("{id}.png"));
    assert_eq!(fs::read(&output).unwrap(), bytes);
    fs::write(&output, b"someone else's file").unwrap();
    assert!(crate::minimax_export::publish_original(&published, &id, &store).is_err());
    assert_eq!(fs::read(&output).unwrap(), b"someone else's file");
    let destination = std::env::var_os("KK_DESIGN_FIXTURE_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|| t.0.clone())
        .join("KK-Design-Exchange-Test.zip");
    let project = json!({"name":"KK Design Exchange Test","exportedAt":DATE,"nodes":[{"id":"image-a","name":"Sample","kind":"image","assetId":id,"x":40.0,"y":40.0},
        {"id":"note-b","name":"Note","kind":"text","text":"Local example","x":480.0,"y":40.0}],"edges":[{"id":"a-b","source":"image-a","target":"note-b"}]});
    crate::minimax_export::write(
        &destination,
        serde_json::from_value(project).unwrap(),
        &store,
    )
    .unwrap();
    let (root, name) = minimax_archive::unpack(&destination, &t.0.join("unpacked")).unwrap();
    let reopened = AssetRepository::new(t.0.join("reopened"));
    let doc = minimax_workspace::read(&root, "portable", &name, &reopened, DATE)
        .unwrap()
        .remove(0);
    assert_eq!((doc.nodes.len(), doc.edges.len()), (2, 1));
    assert_eq!(doc.nodes[0]["assetId"], id);
    assert_eq!(doc.nodes[1]["text"], "Local example");
    assert_eq!(reopened.read(&id).unwrap().unwrap().data_base64, png);
}

#[test]
fn discovers_recent_workspaces_outside_the_project_list_once() {
    let t = Temp::new();
    let project = t.0.join("Recently imported");
    fs::create_dir_all(project.join(".hilo")).unwrap();
    fs::write(project.join(".hilo/canvas.json"), "{}").unwrap();
    let config = t.0.join("index.json");
    fs::write(&config, json!({"recentWorkspaces":[{"path":project},{"path":project},{"path":t.0.join("missing")}]}).to_string()).unwrap();
    let list = minimax_workspace::discover(&config).unwrap();
    assert_eq!(list.len(), 1);
    assert_eq!(list[0].name, "Recently imported");
    assert!(list[0].updated_at.is_some());
}

#[test]
fn directory_links_original_reopens_and_detects_changed_content() {
    let t = Temp::new();
    let root = t.0.join("source");
    fs::create_dir_all(root.join(".hilo")).unwrap();
    fs::write(root.join("sample.png"), b"original picture").unwrap();
    let doc = json!({"mode":"workflow","nodes":[{"id":"a","type":"image","positions":{"workflow":{"x":75,"y":18}},"data":{"name":"Sample","path":"sample.png"}},{"id":"b","type":"image","data":{"path":"../outside.png"}}],"edges":[{"id":"ab","source":"a","target":"b"}]});
    fs::write(
        root.join(".hilo/canvas.json"),
        serde_json::to_vec(&doc).unwrap(),
    )
    .unwrap();
    let data = t.0.join("kk-assets");
    let store = AssetRepository::new(data.clone());
    let a = minimax_workspace::read(&root, "source", "Demo", &store, DATE)
        .unwrap()
        .remove(0);
    assert_eq!(a.nodes[0]["position"]["x"], 75);
    assert_eq!(a.edges.len(), 1);
    assert_eq!(a.warnings.len(), 1);
    let id = a.nodes[0]["assetId"].as_str().unwrap();
    assert!(store.read(id).unwrap().is_some());
    assert_eq!(fs::read_dir(data.join("blobs")).unwrap().count(), 0);
    let other = t.0.join("another-source");
    fs::create_dir(&other).unwrap();
    fs::write(other.join("same.png"), b"original picture").unwrap();
    let other_id = store
        .link_original(
            crate::asset_storage::shared::SharedOriginal {
                root: other.clone(),
                relative: "same.png".into(),
            },
            "image/png",
            DATE,
        )
        .unwrap();
    assert_eq!(other_id, id);
    fs::remove_file(other.join("same.png")).unwrap();
    assert!(store.read(id).unwrap().is_some());
    drop(store);
    let store = AssetRepository::new(data);
    let b = minimax_workspace::read(&root, "source", "Demo", &store, DATE)
        .unwrap()
        .remove(0);
    assert_eq!((a.source_id, a.fingerprint), (b.source_id, b.fingerprint));
    fs::write(root.join("sample.png"), b"changed").unwrap();
    assert!(store.read(id).is_err());
}

#[test]
#[ignore = "reads the opt-in local MiniMax installation and writes only to a test directory"]
fn installed_minimax_compatibility() {
    let t = Temp::new();
    let store = AssetRepository::new(t.0.join("assets"));
    let config = dirs::data_dir()
        .unwrap()
        .join("@hilo/desktop/hub-config.json");
    let catalog = minimax_workspace::discover(&config).unwrap();
    assert!(!catalog.is_empty());
    let mut total = 0;
    let mut linked = 0;
    for w in catalog {
        let docs = minimax_workspace::read(
            &w.path,
            &minimax_archive::key(&w.path),
            &w.name,
            &store,
            DATE,
        )
        .unwrap();
        for doc in docs {
            total += doc.nodes.len();
            for node in doc.nodes {
                if let Some(id) = node["assetId"].as_str() {
                    assert!(store.read(id).unwrap().is_some());
                    linked += 1
                }
            }
        }
    }
    let installed = dirs::data_local_dir()
        .unwrap()
        .join("Programs/MiniMax Design/current/resources/project-templates/sample-project.zip");
    let (root, name) = minimax_archive::unpack(&installed, &t.0.join("packages")).unwrap();
    let sample = minimax_workspace::read(&root, "sample", &name, &store, DATE).unwrap();
    assert_eq!((sample[0].nodes.len(), sample[0].edges.len()), (2, 1));
    assert!(linked > 0);
    println!("real workspaces: {total} nodes, {linked} readable shared media, plus packaged sample 2 nodes/1 edge");
}
