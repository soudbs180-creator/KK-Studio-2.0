"""Publish immutable static sites from authenticated uploads on the KK host."""
import hashlib
import mimetypes
import os
from pathlib import Path, PurePosixPath
import re
import secrets
import shutil
import stat
import tempfile
from wsgiref.util import FileWrapper
import zipfile
import zlib

UPLOAD_LIMIT = 64 * 1024 * 1024
FILE_LIMIT = 32 * 1024 * 1024
TOTAL_LIMIT = 128 * 1024 * 1024
EXTENSIONS = set("html htm css js mjs json webmanifest wasm ico png jpg jpeg webp gif svg avif woff woff2 ttf otf mp4 webm mp3 ogg wav txt pdf xml".split())
PRIVATE_FILES = {"package.json", "package-lock.json", "credentials.json", "secrets.json"}
ID = re.compile(r"[0-9a-f]{32}")
PUBLIC_HEADERS = [
    ("Content-Security-Policy", "sandbox allow-scripts; default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' blob:; connect-src 'self'; worker-src 'none'; frame-src 'none'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'"),
    ("X-Content-Type-Options", "nosniff"), ("Referrer-Policy", "no-referrer"),
    ("Access-Control-Allow-Origin", "*"), ("Cache-Control", "no-store"),
]


def parts_for(name):
    parts = name.split("/")
    if len(name) > 512 or any(
        not part or part.startswith(".") or part.endswith((" ", ".")) or len(part) > 150
        or part.casefold() in PRIVATE_FILES or any(ord(c) < 32 or c in '\\:<>"|?*' for c in part)
        for part in parts
    ):
        raise ValueError("作品含有未支持的路径或私有文件")
    return parts


def unpack(archive, target):
    infos = archive.infolist()
    if len(infos) > 8192 or sum(i.file_size for i in infos) > TOTAL_LIMIT:
        raise ValueError("文件数量或解压体积超过上限")
    files = []
    seen = set()
    for item in infos:
        parts = parts_for(item.filename.rstrip("/"))
        mode = stat.S_IFMT(item.external_attr >> 16)
        if mode not in (0, stat.S_IFREG, stat.S_IFDIR) or item.flag_bits & 1:
            raise ValueError("作品包不能含有链接、特殊文件或加密项")
        key = "/".join(parts).casefold()
        if key in seen:
            raise ValueError("作品包内有重名文件")
        seen.add(key)
        if item.is_dir():
            continue
        ext = PurePosixPath(parts[-1]).suffix.lower().lstrip(".")
        if ext not in EXTENSIONS or item.file_size > FILE_LIMIT:
            raise ValueError("作品包含未支持的静态文件或单个文件过大")
        files.append((parts, item))
    parents = {parts[0] for parts, _ in files}
    wrapped = len(parents) == 1 and all(len(parts) > 1 for parts, _ in files)
    for parts, item in files:
        output = target.joinpath(*(parts[1:] if wrapped else parts))
        output.parent.mkdir(parents=True, exist_ok=True)
        with archive.open(item) as src, output.open("xb") as dest:
            shutil.copyfileobj(src, dest, 256 * 1024)
    if not (target / "index.html").is_file():
        raise ValueError("构建目录需要包含 index.html")


def response(start, status, data=b"", mime="text/plain; charset=utf-8", headers=()):
    start(status, [("Content-Type", mime), ("Content-Length", str(len(data))),
                   ("Cache-Control", "no-store"), *headers])
    return [data]


def source_checkpoint(env, start, folder, owner):
    try:
        if (folder / "owner").read_text(encoding="ascii") != owner:
            return response(start, "404 Not Found")
        source = folder / "source.kkcode"
        method = env["REQUEST_METHOD"]
        if method in ("GET", "HEAD"):
            archive = source.open("rb")
            start("200 OK", [("Content-Type", "application/octet-stream"),
                  ("Content-Disposition", 'attachment; filename="KK-Design-' + folder.name + '.kkcode"'),
                  ("Cache-Control", "private, no-store"), ("X-Content-Type-Options", "nosniff"),
                  ("Content-Length", str(os.fstat(archive.fileno()).st_size))])
            if method == "HEAD":
                archive.close()
                return []
            return FileWrapper(archive, 256 * 1024)
        if method != "PUT":
            return response(start, "405 Method Not Allowed")
        if env.get("HTTP_X_KK_PUBLISH") != "1":
            return response(start, "403 Forbidden")
        if env.get("CONTENT_TYPE") != "application/octet-stream":
            return response(start, "415 Unsupported Media Type")
        try:
            size = int(env.get("CONTENT_LENGTH") or 0)
        except ValueError:
            return response(start, "400 Bad Request")
        if not 0 < size <= UPLOAD_LIMIT:
            return response(start, "413 Payload Too Large")
        with tempfile.TemporaryDirectory(prefix=".source-", dir=folder.parent) as tmp:
            candidate = Path(tmp) / "upload"
            digest = hashlib.sha256()
            with candidate.open("xb") as out:
                while size:
                    chunk = env["wsgi.input"].read(min(size, 256 * 1024))
                    if not chunk:
                        return response(start, "400 Bad Request")
                    out.write(chunk)
                    digest.update(chunk)
                    size -= len(chunk)
            try:
                with zipfile.ZipFile(candidate) as archive:
                    entries = archive.infolist()
                    if (archive.comment != b"KK Design code checkpoint v1" or len(entries) > 8192
                            or sum(item.file_size for item in entries) > 256 * 1024 * 1024
                            or any(item.file_size > FILE_LIMIT or item.flag_bits & 1 for item in entries)
                            or archive.testzip() is not None):
                        raise ValueError("invalid checkpoint")
            except (ValueError, RuntimeError, zipfile.BadZipFile, NotImplementedError, EOFError, zlib.error):
                return response(start, "422 Unprocessable Entity", "请选择 KK Design 导出的源码检查点。".encode())
            try:
                os.link(candidate, source)
            except FileExistsError:
                with source.open("rb") as old:
                    stored = hashlib.sha256()
                    for block in iter(lambda: old.read(256 * 1024), b""):
                        stored.update(block)
                    if stored.digest() == digest.digest():
                        return response(start, "204 No Content")
                return response(start, "409 Conflict", "本版本已有源码，请为新修改发布新版本。".encode())
        return response(start, "201 Created")
    except FileNotFoundError:
        return response(start, "404 Not Found")


def publish(env, start, path):
    store = Path(os.environ["KK_PROJECT_STORE"]) / "sites"
    if path.startswith("/works/"):
        return serve(env, start, path, store)
    user = env.get("HTTP_X_KK_ACCOUNT")
    if not user:
        return response(start, "401 Unauthorized")
    method = env["REQUEST_METHOD"]
    if method == "GET" and path == "/publish/":
        page = Path(__file__).with_name("publish.html").read_bytes()
        return response(start, "200 OK", page, "text/html; charset=utf-8",
                        [("Content-Security-Policy", "default-src 'none'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'")])
    owner = hashlib.sha256(user.encode()).hexdigest()
    source_route = re.fullmatch(r"/publish/([0-9a-f]{32})/source", path)
    if source_route:
        return source_checkpoint(env, start, store / source_route.group(1), owner)
    if env.get("HTTP_X_KK_PUBLISH") != "1":
        return response(start, "403 Forbidden")
    if method == "DELETE" and ID.fullmatch(path.removeprefix("/publish/")):
        folder = store / path.rsplit("/", 1)[-1]
        try:
            if (folder / "owner").read_text() != owner:
                return response(start, "404 Not Found")
            retired = store / (".removed-" + secrets.token_hex(16))
            folder.rename(retired)
        except FileNotFoundError:
            return response(start, "404 Not Found")
        shutil.rmtree(retired)
        return response(start, "204 No Content")
    if method != "POST" or path != "/publish/":
        return response(start, "405 Method Not Allowed")
    if env.get("CONTENT_TYPE") != "application/zip":
        return response(start, "415 Unsupported Media Type")
    try:
        size = int(env.get("CONTENT_LENGTH") or 0)
    except ValueError:
        return response(start, "400 Bad Request")
    if not 0 < size <= UPLOAD_LIMIT:
        return response(start, "413 Payload Too Large")
    store.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".pending-", dir=store) as staging:
        stage = Path(staging)
        with tempfile.TemporaryFile() as upload:
            while size:
                chunk = env["wsgi.input"].read(min(size, 256 * 1024))
                if not chunk:
                    return response(start, "400 Bad Request")
                upload.write(chunk)
                size -= len(chunk)
            try:
                with zipfile.ZipFile(upload) as archive:
                    unpack(archive, stage / "public")
            except (ValueError, RuntimeError, zipfile.BadZipFile, NotImplementedError, EOFError,
                    FileExistsError, IsADirectoryError, NotADirectoryError, zlib.error):
                return response(start, "422 Unprocessable Entity", "请检查 ZIP 内的首页、文件类型及大小。".encode())
        (stage / "owner").write_text(owner, encoding="ascii")
        site = secrets.token_hex(16)
        stage.rename(store / site)
    return response(start, "201 Created", ("/works/" + site + "/").encode())


def serve(env, start, path, store):
    if env["REQUEST_METHOD"] not in ("GET", "HEAD"):
        return response(start, "405 Method Not Allowed")
    site, slash, name = path[len("/works/"):].partition("/")
    if not slash or not ID.fullmatch(site):
        return response(start, "404 Not Found", "找不到这个作品。".encode())
    try:
        parts = parts_for(name + "index.html" if not name or name.endswith("/") else name)
        source = (store / site / "public").joinpath(*parts).open("rb")
    except (FileNotFoundError, IsADirectoryError, NotADirectoryError, ValueError):
        return response(start, "404 Not Found", "作品已撤下，或页面不存在。".encode())
    ext = Path(parts[-1]).suffix.lower()
    mime = "text/javascript" if ext in (".js", ".mjs") else mimetypes.guess_type(parts[-1])[0]
    start("200 OK", [("Content-Type", mime or "application/octet-stream"),
                     ("Content-Length", str(os.fstat(source.fileno()).st_size)), *PUBLIC_HEADERS])
    if env["REQUEST_METHOD"] == "HEAD":
        source.close()
        return []
    return FileWrapper(source, 256 * 1024)
