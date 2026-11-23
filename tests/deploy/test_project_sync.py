import io
import json
import os
import sys
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import quote, unquote_to_bytes
from unittest.mock import patch
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "deploy"))
from project_sync import app


def project(text):
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        archive.writestr("manifest.json", json.dumps({"kind": "kk-studio-project", "label": text}))
    return buffer.getvalue()


class ProjectSync(unittest.TestCase):
    def test_publication_and_withdrawal(self):
        with tempfile.TemporaryDirectory() as root, patch.dict(os.environ, KK_PROJECT_STORE=root):
            def call(path, user="", method="GET", body=b"", **headers):
                env = dict(PATH_INFO=path, REQUEST_METHOD=method, HTTP_X_KK_ACCOUNT=user,
                           CONTENT_TYPE="application/zip", CONTENT_LENGTH=str(len(body)),
                           **{"wsgi.input": io.BytesIO(body)})
                env.update(headers)
                receipt = []
                chunks = app(env, lambda status, hdr: receipt.extend([int(status[:3]), dict(hdr)]))
                try:
                    return (*receipt, b"".join(chunks))
                finally:
                    if hasattr(chunks, "close"):
                        chunks.close()

            def publish(name, text=b"page", **headers):
                data = io.BytesIO()
                with zipfile.ZipFile(data, "w") as z:
                    z.writestr("output/index.html", text)
                    z.writestr(name, b"body{}")
                return call("/publish/", "alice", "POST", data.getvalue(), **headers)

            trusted = {"HTTP_X_KK_PUBLISH": "1"}
            self.assertEqual(call("/publish/")[0], 401)
            self.assertEqual(publish("output/main.css")[0], 403)
            status, _, first = publish("output/main.css", **trusted)
            self.assertEqual(status, 201)
            _, _, second = publish("output/main.css", b"updated", **trusted)
            self.assertNotEqual(first, second)
            first = first.decode()
            private = first.replace("/works/", "/publish/") + "source"
            data = io.BytesIO()
            with zipfile.ZipFile(data, "w") as archive:
                archive.comment = b"KK Design code checkpoint v1"
                archive.writestr("src/design.txt", "editable")
            checkpoint = data.getvalue()
            upload = {**trusted, "CONTENT_TYPE": "application/octet-stream"}
            self.assertEqual(call(private, "alice", "PUT", checkpoint, **upload)[0], 201)
            self.assertEqual(call(private, "alice", "PUT", checkpoint, **upload)[0], 204)
            revised = io.BytesIO()
            with zipfile.ZipFile(revised, "w") as archive:
                archive.comment = b"KK Design code checkpoint v1"
                archive.writestr("src/design.txt", "another revision")
            self.assertEqual(call(private, "alice", "PUT", revised.getvalue(), **upload)[0], 409)
            self.assertEqual(call(private, "alice")[2], checkpoint)
            self.assertEqual(call(private, "bob")[0], 404)
            self.assertEqual(call(private)[0], 401)
            self.assertEqual(call(first + "source.kkcode")[0], 404)
            self.assertEqual(call(private, "alice", "PUT", b"incomplete", **upload)[0], 422)
            self.assertEqual(call(first)[2], b"page")
            self.assertIn("sandbox", call(first)[1]["Content-Security-Policy"])
            self.assertEqual(call(first + "main.css")[2], b"body{}")
            self.assertEqual(publish("output/.env", **trusted)[0], 422)
            self.assertEqual(publish("output/../private.css", **trusted)[0], 422)
            self.assertEqual(call(first + "../owner")[0], 404)
            delete = first.rstrip("/").replace("/works/", "/publish/")
            self.assertEqual(call(delete, "bob", "DELETE", **trusted)[0], 404)
            self.assertEqual(call(delete, "alice", "DELETE", **trusted)[0], 204)
            self.assertEqual(call(first)[0], 404)
            self.assertEqual(call(second.decode())[2], b"updated")

    def test_accounts_conflicts_and_failed_uploads(self):
        with tempfile.TemporaryDirectory() as root, patch.dict(os.environ, KK_PROJECT_STORE=root):
            def call(user="alice", method="GET", body=b"", **headers):
                env = dict(HTTP_X_KK_ACCOUNT=user, REQUEST_METHOD=method,
                           PATH_INFO=unquote_to_bytes(quote("/project-sync/作品.kkproject")).decode("latin1"),
                           CONTENT_LENGTH=str(len(body)), **{"wsgi.input": io.BytesIO(body)})
                env.update(headers)
                response = []
                chunks = app(env, lambda status, hdr: response.extend([int(status[:3]), dict(hdr)]))
                return (*response, b"".join(chunks))

            original = project("first")
            code, hdr, _ = call(method="PUT", body=original, HTTP_IF_NONE_MATCH="*")
            self.assertEqual(code, 201)
            tag = hdr["ETag"]
            self.assertEqual(call(user="")[0], 401)
            self.assertEqual(call(user="bob")[0], 404)
            collection = dict(PATH_INFO="/project-sync/")
            self.assertEqual(call(user="", **collection)[0], 401)
            self.assertEqual(json.loads(call(user="bob", **collection)[2]), [])
            self.assertEqual(json.loads(call(**collection)[2]), ["作品.kkproject"])
            self.assertEqual(json.loads(call(QUERY_STRING="after="+quote("作品.kkproject"), **collection)[2]), [])
            self.assertEqual(call(method="PUT", **collection)[0], 405)
            self.assertEqual(call(method="PUT", body=project("new"), HTTP_IF_NONE_MATCH="*")[0], 412)
            self.assertEqual(call(method="PUT", body=original, HTTP_IF_MATCH=tag, CONTENT_LENGTH=str(len(original)+1))[0], 400)
            self.assertEqual(call(method="PUT", body=b"invalid", HTTP_IF_MATCH=tag)[0], 422)
            self.assertEqual(call()[2], original)
            versions = [project("second"), project("third")]
            with ThreadPoolExecutor(max_workers=2) as pool:
                results = list(pool.map(lambda data: call(method="PUT", body=data, HTTP_IF_MATCH=tag)[0], versions))
            self.assertEqual(sorted(results), [204, 412])
            self.assertEqual(call()[2], versions[results.index(204)])


if __name__ == "__main__":
    unittest.main()
