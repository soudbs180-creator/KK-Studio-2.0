-- Empty MiniMax Design 4.0.15 interchange index. Project data is inserted at export.
CREATE TABLE schema_version (
      version    INTEGER PRIMARY KEY,
      name       TEXT NOT NULL,
      applied_at INTEGER NOT NULL
    );

CREATE TABLE assets (
  id                  TEXT PRIMARY KEY,                  -- UUID, stable for the lifetime of the workspace
  path                TEXT NOT NULL UNIQUE,              -- workspace-relative path (mutable, rebound by reconcile)
  status              TEXT NOT NULL DEFAULT 'active',    -- 'active' | 'missing' (greyed for 30d before GC)
  size                INTEGER NOT NULL,                  -- bytes
  mtime_ms            INTEGER NOT NULL,                  -- epoch ms; ms (not ns) keeps INTEGER -> JS Number safe to ~285000y
  dev_id              INTEGER,                           -- fs.stat().dev   -- Tier 1.5 hashtable key
  inode               INTEGER,                           -- fs.stat().ino   -- Tier 1.5 hashtable key
  birthtime_ms        INTEGER,                           -- fs.stat().birthtimeMs; anti-collision check (Linux old kernels: NULL -> fallback to size+mtime_ms)
  quick_hash          TEXT,                              -- xxh3(first 4MB), Tier 2 candidate matching
  full_hash           TEXT,                              -- xxh3(entire file), lazy on quick_hash conflict / full-disk recovery

  -- Business fields (NULLABLE; semantics see ADR-004 §"Layer 2: Identity & Metadata")
  width               INTEGER,                           -- image / video pixel width
  height              INTEGER,                           -- image / video pixel height
  duration_ms         INTEGER,                           -- video / audio duration in ms
  mime_type           TEXT,                              -- IANA standard (image/png, video/mp4, application/json, ...)

  name                TEXT NOT NULL,                     -- basename (e.g. 'hero.png')
  metadata            TEXT,                              -- JSON: backend-specific params (prompt, seed, sampler, ...)
  created_at          INTEGER NOT NULL,                  -- epoch ms
  updated_at          INTEGER NOT NULL,                  -- epoch ms

  -- Missing-asset candidate columns (ADR-004 Phase 4 row-inline merge UI):
  --   candidate_asset_id -- the active asset whose hash+size matches a
  --                         missing row's previous fingerprint. ON DELETE
  --                         SET NULL keeps the missing row pointing at
  --                         "no candidate" if the candidate is deleted
  --                         between reconcile runs.
  --   candidate_path     -- redundancy field so UI can show the candidate's
  --                         workspace-relative path even when its row was
  --                         concurrently moved.
  -- Both NULL for normal status='active' rows. Only set by reconcile.ts
  -- Phase 4 / AssetsService.markCandidate.
  candidate_asset_id  TEXT REFERENCES assets(id) ON DELETE SET NULL,
  candidate_path      TEXT
, soft_deleted_at INTEGER NULL);

CREATE TABLE workspace_meta (
  key   TEXT PRIMARY KEY,
  value TEXT
);

CREATE TABLE reconcile_lock (
  gateway_id  TEXT NOT NULL PRIMARY KEY,
  started_at  INTEGER NOT NULL
);

CREATE TABLE asset_role_defs (
  role          TEXT PRIMARY KEY,
  display_name  TEXT NOT NULL,
  description   TEXT,
  deprecated    INTEGER NOT NULL DEFAULT 0,        -- 0 = active, 1 = soft-deprecated
  created_at    INTEGER NOT NULL                   -- epoch ms
);

CREATE TABLE "asset_dependencies" (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  child_id              TEXT NOT NULL,
  parent_id             TEXT,                          -- FK assets(id); NULL after vault parent deletion (ON DELETE SET NULL).
  parent_attachment_id  TEXT,                          -- asset-center entity_attachments.id (cross-DB, NO FK; app-layer validated).
  role                  TEXT NOT NULL REFERENCES asset_role_defs(role),
  input_index           INTEGER,                       -- NULL = order-independent; integer = 0-based array index.
  operation             TEXT,                          -- backend op: 'upscale' | 'inpaint' | 'i2i' | ...
  metadata              TEXT,                          -- JSON: weight / mask region / parent_path redundancy / ...
  created_at            INTEGER NOT NULL,              -- epoch ms

  UNIQUE (child_id, role, input_index),

  -- 0001 invariant: no self-loop edges (UNIQUE doesn't catch (X, X, role-A) +
  -- (X, X, role-B) or NULL input_index dups since SQLite treats NULL as distinct).
  CHECK (parent_id IS NULL OR parent_id <> child_id),

  -- v0.6 invariant: parent flavors are mutually exclusive. Both NULL is
  -- the tombstone case (vault parent deleted via FK SET NULL, or the
  -- caller intentionally wrote a "broken parent" row up front).
  CHECK (parent_id IS NULL OR parent_attachment_id IS NULL),

  FOREIGN KEY (child_id)  REFERENCES assets(id) ON DELETE CASCADE,
  FOREIGN KEY (parent_id) REFERENCES assets(id) ON DELETE SET NULL
);

CREATE TABLE plugin_node_storage_scopes (
  node_id     TEXT PRIMARY KEY,
  plugin_id   TEXT NOT NULL,
  revision    INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
  updated_at  INTEGER NOT NULL CHECK (updated_at >= 0),

  CHECK (length(node_id) > 0),
  CHECK (length(plugin_id) > 0)
);

CREATE TABLE plugin_node_storage_entries (
  node_id      TEXT NOT NULL,
  storage_key  TEXT NOT NULL,
  value_json   TEXT NOT NULL CHECK (json_valid(value_json)),
  value_bytes  INTEGER NOT NULL CHECK (value_bytes >= 0),
  updated_at   INTEGER NOT NULL CHECK (updated_at >= 0),

  PRIMARY KEY (node_id, storage_key),
  FOREIGN KEY (node_id)
    REFERENCES plugin_node_storage_scopes(node_id)
    ON DELETE CASCADE,

  CHECK (length(storage_key) > 0)
) WITHOUT ROWID;

CREATE TABLE "text_document_versions" (
  id              TEXT PRIMARY KEY,
  asset_id        TEXT NOT NULL,
  seq             INTEGER NOT NULL CHECK (seq > 0),
  title           TEXT NOT NULL DEFAULT '',
  note            TEXT NOT NULL DEFAULT '',
  note_source     TEXT NOT NULL DEFAULT 'manual'
                    CHECK (note_source IN ('manual', 'ai')),

  content_hash    TEXT NOT NULL CHECK (length(content_hash) = 64),
  content_bytes   INTEGER NOT NULL CHECK (content_bytes >= 0),
  stored_bytes    INTEGER NOT NULL CHECK (stored_bytes >= 0),
  codec           TEXT NOT NULL CHECK (codec IN ('zstd', 'gzip')),
  storage_kind    TEXT NOT NULL DEFAULT 'full'
                    CHECK (storage_kind IN ('full', 'delta')),
  object_state    TEXT NOT NULL DEFAULT 'present'
                    CHECK (object_state IN ('present', 'missing')),

  base_version_id TEXT,
  origin          TEXT NOT NULL DEFAULT 'manual'
                    CHECK (origin IN ('initial', 'manual', 'restore', 'agent')),

  node_id         TEXT,
  rel_path        TEXT,

  pinned          INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1)),
  created_at      INTEGER NOT NULL CHECK (created_at >= 0), restored_from_version_id TEXT,

  UNIQUE (asset_id, seq),
  CHECK (length(id) > 0),
  CHECK (length(asset_id) > 0),

  -- The whole point of this migration. ON DELETE CASCADE rather than a
  -- gateway-side purge because the delete paths are plural and keep
  -- growing; enumerating them in TypeScript is how this table became an
  -- orphan farm in the first place.
  FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE CASCADE
);

CREATE TABLE project_asset_anchors (
  anchor_rel_path TEXT PRIMARY KEY,
  asset_id        TEXT NOT NULL,
  project_folder  TEXT NOT NULL,
  source_rel_path TEXT NOT NULL,
  src_ino         INTEGER,
  src_size        INTEGER,
  src_mtime_ms    INTEGER,
  link_mode       TEXT NOT NULL DEFAULT 'hardlink' CHECK (link_mode IN ('hardlink', 'copy')),
  created_at      INTEGER NOT NULL CHECK (created_at >= 0),
  updated_at      INTEGER NOT NULL CHECK (updated_at >= 0),

  CHECK (length(anchor_rel_path) > 0),
  CHECK (length(asset_id) > 0),
  CHECK (length(project_folder) > 0)
);

CREATE TABLE project_asset_reference_snapshots (
  anchor_rel_path  TEXT NOT NULL,
  source_hash      TEXT NOT NULL,
  asset_id         TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  source_dev_id    INTEGER,
  source_inode     INTEGER,
  source_size      INTEGER NOT NULL CHECK (source_size >= 0),
  source_mtime_ms  INTEGER NOT NULL CHECK (source_mtime_ms >= 0),
  created_at       INTEGER NOT NULL CHECK (created_at >= 0),
  updated_at       INTEGER NOT NULL CHECK (updated_at >= 0),

  PRIMARY KEY (anchor_rel_path, source_hash),
  UNIQUE (asset_id),
  CHECK (length(anchor_rel_path) > 0),
  CHECK (length(source_hash) > 0)
);

CREATE TABLE chat_model_traces (
  call_id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  request_id TEXT NOT NULL,
  trace_id TEXT NOT NULL,
  agent TEXT NOT NULL,
  model_id TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  status_code INTEGER NOT NULL
);

CREATE TABLE project_message_ref_messages (
  message_id TEXT PRIMARY KEY NOT NULL,
  session_id TEXT NOT NULL,
  message_seq INTEGER NOT NULL CHECK (message_seq >= 0),
  source_revision INTEGER NOT NULL CHECK (source_revision >= 0),
  deleted INTEGER NOT NULL CHECK (deleted IN (0, 1))
);

CREATE TABLE project_message_refs (
  message_id TEXT NOT NULL REFERENCES project_message_ref_messages(message_id) ON DELETE CASCADE,
  group_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position > 0),
  session_id TEXT NOT NULL,
  user_message_id TEXT,
  message_seq INTEGER NOT NULL CHECK (message_seq >= 0),
  source_revision INTEGER NOT NULL CHECK (source_revision >= 0),
  source TEXT NOT NULL CHECK (source IN ('user_reference', 'assistant_presentation')),
  target_type TEXT NOT NULL CHECK (target_type IN ('resource', 'composition')),
  target_id TEXT NOT NULL,
  media_kind TEXT CHECK (media_kind IN ('text', 'image', 'video', 'audio')),
  label TEXT NOT NULL,
  selector_json TEXT NOT NULL CHECK (json_valid(selector_json) AND json_type(selector_json) = 'object'),
  task_id TEXT,
  occurred_at INTEGER NOT NULL CHECK (occurred_at >= 0),
  PRIMARY KEY (message_id, group_id, position)
);

CREATE TABLE project_message_ref_cursors (
  session_id TEXT PRIMARY KEY NOT NULL,
  cursor TEXT NOT NULL,
  updated_at INTEGER NOT NULL CHECK (updated_at >= 0)
);

CREATE TABLE tasks (
  id TEXT PRIMARY KEY NOT NULL,
  operation TEXT NOT NULL CHECK (
    operation IN ('generate_image', 'generate_video', 'generate_speech', 'generate_music')
  ),
  idempotency_key TEXT NOT NULL,
  status TEXT NOT NULL CHECK (
    status IN ('accepted', 'running', 'waiting_user', 'materializing', 'committing', 'completed', 'failed', 'cancelled', 'unknown')
  ),
  revision INTEGER NOT NULL CHECK (revision >= 0),
  input_json TEXT NOT NULL CHECK (json_valid(input_json) AND json_type(input_json) = 'object'),
  state_json TEXT NOT NULL CHECK (json_valid(state_json) AND json_type(state_json) = 'object'),
  created_at INTEGER NOT NULL CHECK (created_at >= 0),
  updated_at INTEGER NOT NULL CHECK (updated_at >= 0),
  UNIQUE (operation, idempotency_key)
);

CREATE TABLE "task_outbox" (
  id TEXT PRIMARY KEY NOT NULL,
  task_id TEXT NOT NULL REFERENCES tasks (id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('completed', 'failed', 'cancelled')),
  payload_json TEXT NOT NULL CHECK (json_valid(payload_json) AND json_type(payload_json) = 'object'),
  occurred_at INTEGER NOT NULL CHECK (occurred_at >= 0),
  published_at INTEGER CHECK (published_at IS NULL OR published_at >= 0),
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  last_attempt_at INTEGER CHECK (last_attempt_at IS NULL OR last_attempt_at >= 0),
  last_error TEXT
);

CREATE TABLE project_composition_schema (version INTEGER PRIMARY KEY);

CREATE TABLE composition_types (
        type_id TEXT PRIMARY KEY NOT NULL,
        label TEXT NOT NULL,
        description TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

CREATE TABLE compositions (
        composition_id TEXT PRIMARY KEY NOT NULL,
        type_id TEXT,
        name TEXT NOT NULL,
        lifecycle TEXT NOT NULL CHECK(lifecycle IN ('active','deleted')),
        revision INTEGER NOT NULL DEFAULT 1 CHECK(revision >= 1),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL, position INTEGER
      CHECK(position IS NULL OR typeof(position)='integer'), canvas_id TEXT,
        FOREIGN KEY(type_id) REFERENCES composition_types(type_id) ON DELETE RESTRICT
      );

CREATE TABLE composition_members (
        composition_id TEXT NOT NULL,
        member_id TEXT NOT NULL,
        role TEXT NOT NULL,
        resource_id TEXT,
        position INTEGER NOT NULL CHECK(typeof(position)='integer' AND position >= 0),
        PRIMARY KEY(composition_id,member_id),
        UNIQUE(composition_id,position),
        FOREIGN KEY(composition_id) REFERENCES compositions(composition_id) ON DELETE CASCADE
      );

CREATE TABLE composition_attributes (
        composition_id TEXT NOT NULL,
        key TEXT NOT NULL,
        value TEXT NOT NULL,
        position INTEGER NOT NULL CHECK(typeof(position)='integer' AND position >= 0),
        PRIMARY KEY(composition_id,key),
        FOREIGN KEY(composition_id) REFERENCES compositions(composition_id) ON DELETE CASCADE
      );

CREATE TABLE project_composition_commands (
        command_id TEXT PRIMARY KEY NOT NULL,
        request_json TEXT NOT NULL,
        receipt_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

CREATE TABLE project_editor_compositions (
    composition_id TEXT PRIMARY KEY REFERENCES compositions(composition_id) ON DELETE CASCADE,
    source_resource_id TEXT NOT NULL UNIQUE,
    seed TEXT NOT NULL
  );

CREATE TABLE project_editor_composition_members (
    composition_id TEXT NOT NULL REFERENCES project_editor_compositions(composition_id) ON DELETE CASCADE,
    member_id TEXT NOT NULL,
    resource_id TEXT NOT NULL,
    role TEXT NOT NULL,
    PRIMARY KEY(composition_id,member_id)
  );

CREATE TABLE project_changelog (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      entity_kind TEXT NOT NULL CHECK(entity_kind IN ('resource','composition')),
      entity_id TEXT NOT NULL,
      detail TEXT NOT NULL,
      display_name TEXT,
      actor TEXT NOT NULL,
      created_at TEXT NOT NULL,
      summary TEXT
    , origin_session TEXT, origin_canvas TEXT);

CREATE TABLE canvas_command_journal (
    command_id TEXT PRIMARY KEY, request_hash TEXT NOT NULL, request_json TEXT NOT NULL,
    phase TEXT NOT NULL, result_json TEXT
  , canvas_id TEXT);

CREATE TABLE canvas_command_changes (
    seq INTEGER PRIMARY KEY AUTOINCREMENT, command_id TEXT NOT NULL, table_name TEXT NOT NULL,
    before_json TEXT, after_json TEXT
  );

CREATE TABLE canvas_command_files (
    command_id TEXT NOT NULL, path TEXT NOT NULL, dev INTEGER NOT NULL, ino INTEGER NOT NULL, fingerprint TEXT,
    PRIMARY KEY(command_id,path)
  );

CREATE TABLE canvas_command_file_quarantine (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    command_id TEXT NOT NULL, path TEXT NOT NULL, dev INTEGER NOT NULL, ino INTEGER NOT NULL,
    fingerprint TEXT, reason TEXT NOT NULL, recorded_at INTEGER NOT NULL
  );

CREATE TABLE project_resource_schema (version INTEGER PRIMARY KEY);

CREATE TABLE resource_versions (
        version_id TEXT PRIMARY KEY NOT NULL,
        resource_id TEXT NOT NULL,
        parent_version_id TEXT,
        relative_path TEXT NOT NULL UNIQUE CHECK(length(trim(relative_path)) > 0),
        source TEXT NOT NULL CHECK(source IN ('import','generate','copy')),
        root_runtime_session_id TEXT,
        task_id TEXT,
        status TEXT NOT NULL CHECK(status IN ('ready','deleted')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(resource_id,version_id),
        CHECK(parent_version_id IS NULL OR parent_version_id <> version_id),
        FOREIGN KEY(resource_id) REFERENCES resources(resource_id) ON DELETE RESTRICT,
        FOREIGN KEY(resource_id,parent_version_id) REFERENCES resource_versions(resource_id,version_id) ON DELETE RESTRICT
      );

CREATE TABLE resource_version_dependencies (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        child_version_id TEXT NOT NULL,
        parent_version_id TEXT NOT NULL,
        role TEXT NOT NULL,
        input_index INTEGER CHECK(input_index IS NULL OR (typeof(input_index)='integer' AND input_index >= 0)),
        created_at TEXT NOT NULL,
        CHECK(child_version_id <> parent_version_id),
        FOREIGN KEY(child_version_id) REFERENCES resource_versions(version_id) ON DELETE RESTRICT,
        FOREIGN KEY(parent_version_id) REFERENCES resource_versions(version_id) ON DELETE RESTRICT
      );

CREATE TABLE project_resource_commands (
        command_id TEXT PRIMARY KEY NOT NULL,
        request_json TEXT NOT NULL,
        receipt_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

CREATE TABLE "resources" (
        resource_id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        kind INTEGER NOT NULL CHECK(kind IN (1,2,3,4,5)),
        current_version_id TEXT,
        lifecycle TEXT NOT NULL CHECK(lifecycle IN ('active','missing','deleted')),
        metadata_revision INTEGER NOT NULL DEFAULT 1 CHECK(metadata_revision >= 1),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY(resource_id,current_version_id) REFERENCES resource_versions(resource_id,version_id)
          DEFERRABLE INITIALLY DEFERRED
      );

CREATE TABLE resource_output_reservations (
    resource_id TEXT NOT NULL, ordinal INTEGER NOT NULL CHECK(ordinal>0),
    task_id TEXT NOT NULL, output_key TEXT NOT NULL, version_id TEXT NOT NULL UNIQUE,
    PRIMARY KEY(task_id,output_key), UNIQUE(resource_id,ordinal)
  );

CREATE TABLE resource_version_import (
    version_id TEXT PRIMARY KEY NOT NULL
      REFERENCES resource_versions(version_id) ON DELETE RESTRICT,
    media_json TEXT
      CHECK(media_json IS NULL OR (json_valid(media_json) AND json_type(media_json)='object')),
    provenance_json TEXT
      CHECK(provenance_json IS NULL OR (json_valid(provenance_json) AND json_type(provenance_json)='object')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

CREATE TABLE resource_document_drafts (
      version_id TEXT PRIMARY KEY NOT NULL
    );

CREATE TABLE resource_text_initial_state (
      resource_id TEXT PRIMARY KEY NOT NULL,
      initial INTEGER NOT NULL CHECK(initial IN (0,1))
    );

CREATE TABLE resource_view_projection (
      file_name TEXT PRIMARY KEY NOT NULL CHECK(length(trim(file_name)) > 0),
      version_id TEXT NOT NULL,
      resource_id TEXT NOT NULL,
      relative_path TEXT
    );

CREATE TABLE canvas_resource_rewrites (
    sequence INTEGER PRIMARY KEY AUTOINCREMENT,
    canvas_id TEXT NOT NULL,
    request_json TEXT NOT NULL
  );

CREATE TABLE resource_mutation_revisions (
    resource_id TEXT PRIMARY KEY, revision INTEGER NOT NULL
  );

CREATE TABLE resource_version_deletions (
    command_id TEXT PRIMARY KEY, resource_id TEXT NOT NULL, version_id TEXT NOT NULL,
    snapshot_json TEXT NOT NULL, consumed INTEGER NOT NULL DEFAULT 0
  );

CREATE TABLE resource_document_versions (
      version_id TEXT PRIMARY KEY NOT NULL REFERENCES resource_versions(version_id) ON DELETE RESTRICT,
      authoring_turn_id TEXT,
      root_session_id TEXT,
      content_revision INTEGER NOT NULL CHECK(typeof(content_revision)='integer' AND content_revision>=1)
    );

CREATE TABLE project_resource_tag_registry (
          singleton INTEGER PRIMARY KEY CHECK(singleton=1), registry_json TEXT NOT NULL
        );

CREATE TABLE project_resource_tag_assignments (
          resource_id TEXT PRIMARY KEY REFERENCES resources(resource_id) ON DELETE CASCADE,
          tag_ids_json TEXT NOT NULL
        );

CREATE TABLE project_resource_tag_commands (
          command_id TEXT PRIMARY KEY, request_json TEXT NOT NULL, receipt_json TEXT NOT NULL
        );

CREATE TABLE session_touched (
          session_id TEXT NOT NULL,
          entity_kind TEXT NOT NULL,
          entity_id TEXT NOT NULL,
          last_seen_detail TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          PRIMARY KEY(session_id,entity_kind,entity_id)
        );

CREATE TABLE session_watermark (
          session_id TEXT PRIMARY KEY,
          seq INTEGER NOT NULL,
          updated_at TEXT NOT NULL
        );

CREATE TABLE resource_document_inputs (
      input_id TEXT PRIMARY KEY NOT NULL,
      resource_id TEXT NOT NULL,
      version_id TEXT NOT NULL,
      content_revision INTEGER NOT NULL CHECK(content_revision>=1),
      relative_path TEXT NOT NULL,
      FOREIGN KEY(resource_id,version_id) REFERENCES resource_versions(resource_id,version_id) ON DELETE RESTRICT
    );

CREATE INDEX idx_assets_quick_hash      ON assets(quick_hash);

CREATE INDEX idx_assets_size_quick      ON assets(size, quick_hash);

CREATE INDEX idx_assets_mime_type       ON assets(mime_type);

CREATE INDEX idx_assets_created_at      ON assets(created_at);

CREATE INDEX idx_assets_status          ON assets(status);

CREATE INDEX idx_assets_dev_inode       ON assets(dev_id, inode);

CREATE INDEX idx_assets_status_updated  ON assets(status, updated_at);

CREATE INDEX idx_assets_soft_deleted_at
  ON assets (soft_deleted_at)
  WHERE soft_deleted_at IS NOT NULL;

CREATE INDEX idx_deps_parent ON asset_dependencies(parent_id);

CREATE INDEX idx_deps_role   ON asset_dependencies(role);

CREATE INDEX idx_deps_parent_attachment
  ON asset_dependencies(parent_attachment_id)
  WHERE parent_attachment_id IS NOT NULL;

CREATE INDEX idx_plugin_node_storage_scopes_plugin_id
  ON plugin_node_storage_scopes(plugin_id);

CREATE INDEX idx_plugin_node_storage_scopes_updated_at
  ON plugin_node_storage_scopes(updated_at);

CREATE INDEX idx_tdv_asset_created
  ON text_document_versions(asset_id, created_at DESC);

CREATE INDEX idx_tdv_hash
  ON text_document_versions(content_hash);

CREATE UNIQUE INDEX idx_tdv_one_initial
  ON text_document_versions(asset_id)
  WHERE origin = 'initial';

CREATE UNIQUE INDEX idx_project_asset_anchors_identity
  ON project_asset_anchors(asset_id, project_folder);

CREATE INDEX idx_project_asset_reference_snapshots_anchor_updated
  ON project_asset_reference_snapshots(anchor_rel_path, updated_at DESC);

CREATE INDEX idx_chat_model_traces_turn
  ON chat_model_traces(session_id, request_id, started_at DESC, call_id);

CREATE INDEX idx_project_message_refs_session ON project_message_refs (session_id, message_seq, message_id, group_id, position);

CREATE INDEX idx_project_message_refs_request ON project_message_refs (user_message_id);

CREATE INDEX idx_project_message_refs_target ON project_message_refs (target_type, target_id);

CREATE INDEX idx_tasks_recovery ON tasks (status, updated_at, id);

CREATE INDEX idx_tasks_subject_created
  ON tasks (json_extract(input_json, '$.subjectId'), created_at DESC, id DESC);

CREATE INDEX idx_tasks_subject_source
  ON tasks (json_extract(input_json, '$.subjectId'), json_extract(input_json, '$.origin.source'), created_at DESC, id DESC);

CREATE INDEX idx_tasks_subject_session
  ON tasks (json_extract(input_json, '$.subjectId'), json_extract(input_json, '$.origin.sessionId'), created_at DESC, id DESC);

CREATE INDEX idx_tasks_subject_composition
  ON tasks (json_extract(input_json, '$.subjectId'), json_extract(input_json, '$.output.composition.compositionId'), created_at DESC, id DESC);

CREATE INDEX idx_task_outbox_pending ON task_outbox (published_at, occurred_at, id);

CREATE INDEX idx_task_outbox_task ON task_outbox (task_id);

CREATE UNIQUE INDEX uq_composition_types_label ON composition_types(label);

CREATE INDEX idx_compositions_type ON compositions(type_id,lifecycle);

CREATE INDEX idx_compositions_updated ON compositions(updated_at,composition_id);

CREATE INDEX idx_compositions_created ON compositions(created_at,composition_id);

CREATE INDEX idx_composition_members_role ON composition_members(composition_id,role);

CREATE INDEX idx_composition_members_resource ON composition_members(resource_id);

CREATE INDEX idx_composition_attributes_kv ON composition_attributes(key,value);

CREATE INDEX idx_composition_attributes_order
        ON composition_attributes(composition_id,position);

CREATE INDEX idx_compositions_type_position
      ON compositions(type_id,lifecycle,position,created_at,composition_id);

CREATE UNIQUE INDEX uq_compositions_active_name ON compositions(COALESCE(canvas_id,'default'),type_id,name)
      WHERE lifecycle='active' AND name<>'';

CREATE UNIQUE INDEX uq_compositions_unclassified_name ON compositions(COALESCE(canvas_id,'default'),name)
      WHERE lifecycle='active' AND type_id IS NULL AND name<>'';

CREATE UNIQUE INDEX uq_compositions_type_position ON compositions(COALESCE(canvas_id,'default'),type_id,position)
      WHERE lifecycle='active' AND position IS NOT NULL AND type_id IS NOT NULL;

CREATE UNIQUE INDEX uq_compositions_unclassified_position ON compositions(COALESCE(canvas_id,'default'),position)
      WHERE lifecycle='active' AND position IS NOT NULL AND type_id IS NULL;

CREATE INDEX idx_project_changelog_entity
      ON project_changelog(entity_kind,entity_id,seq);

CREATE INDEX idx_resource_versions_resource ON resource_versions(resource_id,created_at DESC,version_id DESC);

CREATE INDEX idx_resource_versions_status ON resource_versions(status,updated_at);

CREATE UNIQUE INDEX uq_resource_version_dependency ON resource_version_dependencies
        (child_version_id,parent_version_id,role,COALESCE(input_index,-1));

CREATE INDEX idx_resource_version_dependencies_parent ON resource_version_dependencies(parent_version_id);

CREATE INDEX idx_resources_created ON resources(created_at DESC,resource_id DESC);

CREATE INDEX idx_resource_versions_task
    ON resource_versions(task_id,resource_id,version_id) WHERE task_id IS NOT NULL;

CREATE INDEX canvas_resource_rewrites_canvas ON canvas_resource_rewrites(canvas_id,sequence);

CREATE INDEX idx_document_inputs_version ON resource_document_inputs(version_id);

CREATE TRIGGER resource_versions_immutable_delete BEFORE DELETE ON resource_versions
        BEGIN SELECT RAISE(ABORT,'ResourceVersion is immutable'); END;

CREATE TRIGGER resource_dependencies_immutable_update BEFORE UPDATE ON resource_version_dependencies
        BEGIN SELECT RAISE(ABORT,'Resource dependencies are immutable'); END;

CREATE TRIGGER resource_dependencies_immutable_delete BEFORE DELETE ON resource_version_dependencies
        BEGIN SELECT RAISE(ABORT,'Resource dependencies are immutable'); END;

CREATE TRIGGER resource_restore_mutation_revision AFTER UPDATE ON resources BEGIN
    INSERT INTO resource_mutation_revisions(resource_id,revision) VALUES(NEW.resource_id,1)
      ON CONFLICT(resource_id) DO UPDATE SET revision=revision+1;
  END;

CREATE TRIGGER resource_version_reserve_ordinal AFTER INSERT ON resource_versions
    WHEN NOT EXISTS(SELECT 1 FROM resource_output_reservations WHERE version_id=NEW.version_id)
    BEGIN
      INSERT INTO resource_output_reservations
      SELECT NEW.resource_id, COALESCE(MAX(ordinal),0)+1, '@sync:' || NEW.version_id, 'primary', NEW.version_id
      FROM resource_output_reservations WHERE resource_id=NEW.resource_id;
    END;

CREATE TRIGGER resource_versions_immutable_update BEFORE UPDATE ON resource_versions
    WHEN NOT (
      NEW.version_id IS OLD.version_id AND NEW.resource_id IS OLD.resource_id
      AND NEW.parent_version_id IS OLD.parent_version_id AND NEW.source IS OLD.source
      AND NEW.root_runtime_session_id IS OLD.root_runtime_session_id AND NEW.task_id IS OLD.task_id
      AND NEW.created_at IS OLD.created_at AND (
        (OLD.status='ready' AND NEW.status='deleted' AND NEW.relative_path IS OLD.relative_path
          AND NOT EXISTS(SELECT 1 FROM resources WHERE current_version_id=OLD.version_id))
        OR (OLD.status='deleted' AND NEW.status='ready' AND NEW.relative_path IS OLD.relative_path
          AND EXISTS(SELECT 1 FROM resource_version_deletions WHERE resource_id=OLD.resource_id
            AND version_id=OLD.version_id AND consumed=2)
          AND EXISTS(SELECT 1 FROM resources WHERE resource_id=OLD.resource_id AND lifecycle<>'deleted'))
        OR (OLD.status='ready' AND NEW.status='ready'
          AND EXISTS(SELECT 1 FROM resource_document_versions WHERE version_id=OLD.version_id)
          AND EXISTS(SELECT 1 FROM resources WHERE resource_id=OLD.resource_id
            AND current_version_id=OLD.version_id AND lifecycle='active'
            AND (kind=1 OR (kind=5 AND lower(OLD.relative_path) LIKE '%.mg'
              AND lower(NEW.relative_path) LIKE '%.mg'))))
      )
    ) BEGIN SELECT RAISE(ABORT,'ResourceVersion is immutable'); END;

INSERT INTO schema_version VALUES (1,'init',0);

INSERT INTO schema_version VALUES (2,'soft_delete',0);

INSERT INTO schema_version VALUES (3,'entity_parent',0);

INSERT INTO schema_version VALUES (4,'plugin_node_storage',0);

INSERT INTO schema_version VALUES (5,'text_document_versions',0);

INSERT INTO schema_version VALUES (6,'text_version_optional_title',0);

INSERT INTO schema_version VALUES (7,'text_version_single_baseline',0);

INSERT INTO schema_version VALUES (8,'text_version_agent_origin',0);

INSERT INTO schema_version VALUES (9,'text_version_asset_cascade',0);

INSERT INTO schema_version VALUES (10,'text_version_restored_from',0);

INSERT INTO schema_version VALUES (11,'project_asset_anchors',0);

INSERT INTO schema_version VALUES (12,'tasks',0);

INSERT INTO schema_version VALUES (13,'project_asset_reference_snapshots',0);

INSERT INTO schema_version VALUES (14,'chat_model_traces',0);

INSERT INTO schema_version VALUES (15,'project_message_refs',0);

INSERT INTO schema_version VALUES (16,'task_delivery',0);

INSERT INTO schema_version VALUES (17,'task_media_edit_operations',0);

INSERT INTO schema_version VALUES (18,'task_capability_ids',0);

INSERT INTO schema_version VALUES (19,'task_outbox_per_terminal',0);

INSERT INTO project_composition_schema VALUES (7);

INSERT INTO project_resource_schema VALUES (4);
