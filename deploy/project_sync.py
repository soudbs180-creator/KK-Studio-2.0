"""Private KK project packages. Production listens on a reverse-proxy-owned Unix socket."""
import hashlib
import json
import os
from pathlib import Path
from contextlib import closing
import sqlite3
import tempfile
import zipfile
from urllib.parse import parse_qs
from published_sites import publish

LIMIT = 512 * 1024 * 1024
CHUNK = 256 * 1024


def app(env, start):
    def respond(status, headers=()):
        start(status, [("Cache-Control", "no-store"), *headers])
        return []

    try:
        path = env.get("PATH_INFO", "").encode("latin1").decode("utf8")
    except UnicodeError:
        return respond("400 Bad Request")
    if path.startswith(("/works/", "/publish/")):
        return publish(env, start, path)
    user = env.get("HTTP_X_KK_ACCOUNT", "")
    if not user:
        return respond("401 Unauthorized")
    prefix = "/project-sync/"
    account = hashlib.sha256(user.encode()).hexdigest()
    database = Path(os.environ["KK_PROJECT_STORE"]) / (account + ".sqlite")
    if path == prefix:
        if env["REQUEST_METHOD"] != "GET":
            return respond("405 Method Not Allowed", [("Allow", "GET")])
        query = parse_qs(env.get("QUERY_STRING", ""))
        after = query.get("after", [""])[0]
        names = []
        if database.exists():
            with closing(sqlite3.connect(database, timeout=30)) as db:
                exists = db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='projects'").fetchone()
                if exists:
                    names = [row[0] for row in db.execute(
                        "SELECT name FROM projects WHERE name > ? ORDER BY name LIMIT 50", (after,))]
        body = json.dumps(names, ensure_ascii=False).encode("utf8")
        respond("200 OK", [("Content-Type", "application/json"), ("Content-Length", str(len(body)))])
        return [body]
    name = path[len(prefix):]
    if (not path.startswith(prefix) or not name.lower().endswith(".kkproject")
            or len(name) > 200 or "/" in name or "\\" in name or any(ord(c) < 32 for c in name)):
        return respond("404 Not Found")
    method = env["REQUEST_METHOD"]
    if method not in ("GET", "HEAD", "PUT"):
        return respond("405 Method Not Allowed", [("Allow", "GET, HEAD, PUT")])

    if method != "PUT" and not database.exists():
        return respond("404 Not Found")
    db = sqlite3.connect(database, timeout=30)
    keep_open = False
    try:
        db.execute("PRAGMA journal_mode=WAL")
        db.execute("CREATE TABLE IF NOT EXISTS projects(name TEXT UNIQUE NOT NULL, tag TEXT NOT NULL, data BLOB NOT NULL)")
        if method == "PUT":
            return put_project(db, env, name, respond)
        db.execute("BEGIN")
        row = db.execute("SELECT rowid,tag,length(data) FROM projects WHERE name=?", (name,)).fetchone()
        if not row:
            return respond("404 Not Found")
        rowid, tag, size = row
        if env.get("HTTP_IF_MATCH") not in (None, tag):
            return respond("412 Precondition Failed")
        headers = [("ETag", tag), ("Content-Length", str(size)), ("Content-Type", "application/octet-stream")]
        if method == "HEAD":
            return respond("200 OK", headers)
        source = db.blobopen("projects", "data", rowid, readonly=True)
        def chunks():
            try:
                while chunk := source.read(CHUNK):
                    yield chunk
            finally:
                source.close()
                db.close()
        respond("200 OK", headers)
        keep_open = True
        return chunks()
    finally:
        if not keep_open:
            db.close()


def put_project(db, env, name, respond):
    try:
        size = int(env.get("CONTENT_LENGTH") or 0)
    except ValueError:
        return respond("400 Bad Request")
    if not 0 < size <= LIMIT:
        return respond("413 Payload Too Large")
    create = env.get("HTTP_IF_NONE_MATCH") == "*"
    previous = env.get("HTTP_IF_MATCH")
    if create == bool(previous):
        return respond("428 Precondition Required")
    digest = hashlib.sha256()
    with tempfile.TemporaryFile() as staging:
        remaining = size
        while remaining:
            chunk = env["wsgi.input"].read(min(CHUNK, remaining))
            if not chunk:
                return respond("400 Bad Request")
            staging.write(chunk)
            digest.update(chunk)
            remaining -= len(chunk)
        try:
            with zipfile.ZipFile(staging) as archive:
                info = archive.getinfo("manifest.json")
                if info.file_size > 16 * 1024 * 1024:
                    return respond("413 Payload Too Large")
                manifest = json.loads(archive.read(info))
                if not isinstance(manifest, dict) or manifest.get("kind") != "kk-studio-project":
                    return respond("422 Unprocessable Entity")
        except (KeyError, ValueError, RuntimeError, UnicodeError, zipfile.BadZipFile, NotImplementedError):
            return respond("422 Unprocessable Entity")
        tag = '"' + digest.hexdigest() + '"'
        db.execute("BEGIN IMMEDIATE")
        current = db.execute("SELECT tag FROM projects WHERE name=?", (name,)).fetchone()
        if (create and current) or (previous and (not current or current[0] != previous)):
            return respond("412 Precondition Failed")
        rowid = db.execute("INSERT INTO projects(name,tag,data) VALUES(?,?,zeroblob(?)) "
                           "ON CONFLICT(name) DO UPDATE SET tag=excluded.tag,data=excluded.data RETURNING rowid",
                           (name, tag, size)).fetchone()[0]
        staging.seek(0)
        with db.blobopen("projects", "data", rowid) as dest:
            while chunk := staging.read(CHUNK):
                dest.write(chunk)
        db.commit()
    return respond("201 Created" if create else "204 No Content", [("ETag", tag)])
