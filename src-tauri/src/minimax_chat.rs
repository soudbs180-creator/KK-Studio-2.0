use crate::asset_storage::{io, validation};
use rusqlite::{Connection, OpenFlags};
use serde::Serialize;
use std::path::Path;

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Session {
    pub id: String,
    pub name: String,
    pub created_at: i64,
    pub updated_at: i64,
    pub messages: Vec<Message>,
}
#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Message {
    id: String,
    role: String,
    content: String,
    created_at: i64,
}

pub fn read(root: &Path, db: &Path) -> Result<Vec<Session>, String> {
    if !db.is_file() {
        return Ok(vec![]);
    }
    let conn = Connection::open_with_flags(
        db,
        OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX,
    )
    .map_err(io::error)?;
    conn.execute_batch("PRAGMA trusted_schema=OFF;PRAGMA query_only=ON;BEGIN")
        .map_err(io::error)?;
    let path = root.to_string_lossy().replace('\\', "/");
    let mut sessions=conn.prepare("SELECT id,title,time_created,time_updated FROM session WHERE replace(directory,char(92),'/')=? COLLATE NOCASE ORDER BY time_updated DESC LIMIT 101").map_err(io::error)?;
    let mut parts=conn.prepare("SELECT m.id,json_extract(m.data,'$.role'),m.time_created,json_extract(p.data,'$.text') FROM message m JOIN part p ON p.message_id=m.id AND p.session_id=m.session_id WHERE m.session_id=? AND json_extract(m.data,'$.role') IN ('user','assistant') AND json_extract(p.data,'$.type')='text' ORDER BY m.time_created,m.id,p.time_created,p.id").map_err(io::error)?;
    let mut result = vec![];
    let mut bytes = 0;
    for row in sessions
        .query_map([&path], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, i64>(2)?,
                r.get::<_, i64>(3)?,
            ))
        })
        .map_err(io::error)?
    {
        if result.len() >= 100 {
            return Err("对话过多".into());
        }
        let (id, name, created_at, updated_at) = row.map_err(io::error)?;
        let mut messages: Vec<Message> = vec![];
        let mut rows = parts.query([&id]).map_err(io::error)?;
        while let Some(row) = rows.next().map_err(io::error)? {
            let original: String = row.get(0).map_err(io::error)?;
            let content: String = row.get(3).map_err(io::error)?;
            bytes += content.len();
            if bytes > 4 * 1024 * 1024 || messages.len() > 2000 {
                return Err("对话超出导入范围".into());
            }
            let key = format!("mm-msg-{}", &validation::hash(original.as_bytes())[..24]);
            if let Some(last) = messages.last_mut().filter(|m| m.id == key) {
                last.content.push('\n');
                last.content.push_str(&content)
            } else {
                messages.push(Message {
                    id: key,
                    role: row.get(1).map_err(io::error)?,
                    content,
                    created_at: row.get(2).map_err(io::error)?,
                })
            }
        }
        if !messages.is_empty() {
            result.push(Session {
                id: format!("mm-chat-{}", &validation::hash(id.as_bytes())[..24]),
                name,
                created_at,
                updated_at,
                messages,
            });
        }
    }
    Ok(result)
}

pub fn read_archive(root: &Path) -> Result<Vec<Session>, String> {
    use serde_json::Value;
    use std::collections::HashMap;
    let Some(raw) = io::read(&root.join(".hub/opencode-export.json"), 16 * 1024 * 1024)? else {
        return Ok(vec![]);
    };
    let value: Value = serde_json::from_slice(&raw).map_err(io::error)?;
    if value["format"] != "opencode-sessions-v1" {
        return Err("未知的归档对话格式".into());
    }
    let rows = |key: &str, limit| {
        value[key]
            .as_array()
            .filter(|v| v.len() <= limit)
            .ok_or("归档对话表无效")
    };
    fn data(row: &Value) -> Result<std::borrow::Cow<'_, Value>, String> {
        match row.get("data") {
            Some(Value::String(raw)) => serde_json::from_str(raw)
                .map(std::borrow::Cow::Owned)
                .map_err(io::error),
            obj => Ok(std::borrow::Cow::Borrowed(obj.unwrap_or(row))),
        }
    }
    fn date(row: &Value, key: &str, camel: &str) -> i64 {
        row[key]
            .as_i64()
            .or_else(|| row[camel].as_i64())
            .unwrap_or_default()
    }
    let mut parts: HashMap<(&str, &str), Vec<(i64, usize, String)>> = HashMap::new();
    let mut bytes = 0;
    for (i, r) in rows("parts", 40000)?.iter().enumerate() {
        let d = data(r)?;
        if d["type"] != "text" {
            continue;
        }
        let Some(text) = d["text"].as_str() else {
            continue;
        };
        bytes += text.len();
        if bytes > 4 * 1024 * 1024 {
            return Err("归档对话过大".into());
        }
        let session = r["session_id"]
            .as_str()
            .or(r["sessionID"].as_str())
            .or(r["sessionId"].as_str())
            .ok_or("文本片段缺少对话")?;
        let msg = r["message_id"]
            .as_str()
            .or(r["messageID"].as_str())
            .or(r["messageId"].as_str())
            .ok_or("文本片段缺少消息")?;
        parts.entry((session, msg)).or_default().push((
            date(r, "time_created", "timeCreated"),
            i,
            text.to_owned(),
        ));
    }
    let mut messages: HashMap<&str, Vec<Message>> = HashMap::new();
    for r in rows("messages", 20000)? {
        let d = data(r)?;
        let Some(role @ ("user" | "assistant")) = d["role"].as_str() else {
            continue;
        };
        let session = r["session_id"]
            .as_str()
            .or(r["sessionID"].as_str())
            .or(r["sessionId"].as_str())
            .ok_or("消息缺少对话")?;
        let id = r["id"].as_str().ok_or("消息缺少编号")?;
        let Some(mut fragments) = parts.remove(&(session, id)) else {
            continue;
        };
        fragments.sort_by_key(|p| (p.0, p.1));
        let group = messages.entry(session).or_default();
        if group.len() >= 2000 {
            return Err("对话消息过多".into());
        }
        group.push(Message {
            id: format!("mm-msg-{}", &validation::hash(id.as_bytes())[..24]),
            role: role.into(),
            content: fragments
                .into_iter()
                .map(|p| p.2)
                .collect::<Vec<_>>()
                .join("\n"),
            created_at: date(r, "time_created", "timeCreated"),
        });
    }
    let mut sessions = vec![];
    for r in rows("sessions", 100)? {
        let id = r["id"].as_str().ok_or("对话缺少编号")?;
        if let Some(mut messages) = messages.remove(id) {
            messages.sort_by_key(|m| m.created_at);
            sessions.push(Session {
                id: format!("mm-chat-{}", &validation::hash(id.as_bytes())[..24]),
                name: r["title"].as_str().unwrap_or("导入的对话").to_owned(),
                created_at: date(r, "time_created", "timeCreated"),
                updated_at: date(r, "time_updated", "timeUpdated"),
                messages,
            });
        }
    }
    Ok(sessions)
}

#[cfg(test)]
mod archive_tests {
    use super::*;
    use serde_json::json;
    #[test]
    fn archive_reads_ordered_text_and_ignores_tool_parts() {
        let temp = std::env::temp_dir().join(format!("kk-chat-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(temp.join(".hub")).unwrap();
        let v = json!({"format":"opencode-sessions-v1","sessions":[{"id":"s","title":"chat","time_created":10}],
          "messages":[{"id":"m","session_id":"s","data":{"role":"assistant"}}],
          "parts":[{"session_id":"s","message_id":"m","time_created":3,"data":{"type":"text","text":"second"}},
          {"session_id":"s","message_id":"m","time_created":1,"data":{"type":"text","text":"first"}},
          {"session_id":"s","message_id":"m","data":{"type":"tool","text":"private tool output"}}]});
        std::fs::write(temp.join(".hub/opencode-export.json"), v.to_string()).unwrap();
        let sessions = read_archive(&temp).unwrap();
        assert_eq!(sessions.len(), 1);
        assert_eq!(sessions[0].messages[0].content, "first\nsecond");
        std::fs::remove_dir_all(temp).unwrap();
    }
}
