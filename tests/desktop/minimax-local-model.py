"""Opt-in Windows smoke test. Uses a supplied ComfyUI installation and existing SD1.5 weight."""
import argparse
import ipaddress
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request

def request(base, path, payload=None):
    data = None if payload is None else json.dumps(payload).encode()
    req = urllib.request.Request(base + path, data=data, headers={"Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(req, timeout=8))

def run(root, model):
    model_path = root / "userdata/models/checkpoints" / model
    before = model_path.stat()
    directory = json.loads((root/"backend/current.json").read_text(encoding="utf-8-sig"))["directory"]
    assert directory and Path(directory).name == directory and directory not in (".", "..")
    entry = root/"backend"/directory/"ComfyUI/main.py"
    python = Path.home()/".hub-c"/directory/"Scripts/python.exe"
    assert entry.is_file() and python.is_file()
    with tempfile.TemporaryDirectory(prefix="kk-design-comfy-") as tmp:
        workspace = Path(tmp)
        (workspace/"sitecustomize.py").write_text(
            "import sys, ipaddress\n"
            "def offline(event,args):\n"
            " if event=='socket.connect' and isinstance(args[1],tuple):\n"
            "  host=str(args[1][0])\n"
            "  if host != 'localhost' and not ipaddress.ip_address(host).is_loopback: raise PermissionError('offline verification')\n"
            "sys.addaudithook(offline)\n", encoding="utf8")
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0))
            port = s.getsockname()[1]
        config = workspace/"paths.yaml"
        config.write_text("existing:\n  base_path: "+json.dumps(str(root/"userdata/models"))+"\n  checkpoints: checkpoints\n", encoding="utf8")
        env = {**os.environ, "HF_HUB_OFFLINE":"1", "TRANSFORMERS_OFFLINE":"1","PYTHONDONTWRITEBYTECODE":"1","PYTHONPATH":tmp+os.pathsep+os.environ.get("PYTHONPATH","")}
        base = "http://127.0.0.1:"+str(port)
        with (workspace/"runtime.log").open("w+b") as log:
            proc=subprocess.Popen([str(python),str(entry),"--listen","127.0.0.1","--port",str(port),"--base-directory",tmp,
                                   "--extra-model-paths-config",str(config),"--disable-all-custom-nodes","--disable-auto-launch","--cpu"],
                                  cwd=entry.parent,stdout=log,stderr=subprocess.STDOUT,env=env,
                                  creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0)|getattr(subprocess,"BELOW_NORMAL_PRIORITY_CLASS",0))
            try:
                for _ in range(90):
                    if proc.poll() is not None: raise RuntimeError("ComfyUI could not start")
                    try:
                        available=request(base,"/object_info/CheckpointLoaderSimple");break
                    except OSError:time.sleep(1)
                else: raise RuntimeError("Runtime readiness timeout")
                assert model in available["CheckpointLoaderSimple"]["input"]["required"]["ckpt_name"][0]
                graph={
                    "1":{"class_type":"CheckpointLoaderSimple","inputs":{"ckpt_name":model}},
                    "2":{"class_type":"CLIPTextEncode","inputs":{"clip":["1",1],"text":"a blue square"}},
                    "3":{"class_type":"CLIPTextEncode","inputs":{"clip":["1",1],"text":""}},
                    "4":{"class_type":"EmptyLatentImage","inputs":{"width":128,"height":128,"batch_size":1}},
                    "5":{"class_type":"KSampler","inputs":{"seed":1,"steps":1,"cfg":1,"sampler_name":"euler","scheduler":"normal","denoise":1,"model":["1",0],"positive":["2",0],"negative":["3",0],"latent_image":["4",0]}},
                    "6":{"class_type":"VAEDecode","inputs":{"samples":["5",0],"vae":["1",2]}},
                    "7":{"class_type":"SaveImage","inputs":{"images":["6",0],"filename_prefix":"kk-design-verification"}}
                }
                job=request(base,"/prompt",{"prompt":graph})["prompt_id"]
                for _ in range(180):
                    h=request(base,"/history/"+job).get(job)
                    if h:
                        if not h.get("outputs",{}).get("7",{}).get("images"): raise RuntimeError("No image in local task receipt")
                        break
                    time.sleep(1)
                else:raise RuntimeError("Local task timed out")
                assert any(p.read_bytes().startswith(b"\x89PNG\r\n\x1a\n") for p in (workspace/"output").rglob("*.png"))
                after=model_path.stat()
                assert (before.st_size,before.st_mtime_ns,before.st_ino)==(after.st_size,after.st_mtime_ns,after.st_ino)
                print(json.dumps({"output":"PNG","dimensions":[128,128],"modelBytes":before.st_size,"weightUnchanged":True,"source":"existing-directory","pythonExternalConnections":"blocked"}))
            except Exception:
                log.flush();log.seek(max(log.tell()-1800,0));print(log.read().decode(errors="replace"),file=sys.stderr);raise
            finally:
                if os.name == "nt" and proc.poll() is None:
                    subprocess.run(["taskkill", "/PID", str(proc.pid), "/T", "/F"], capture_output=True, creationflags=subprocess.CREATE_NO_WINDOW)
                elif proc.poll() is None:
                    proc.terminate()
                try:proc.wait(timeout=12)
                except subprocess.TimeoutExpired:proc.kill();proc.wait()
if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("root",type=Path)
    parser.add_argument("model")
    args=parser.parse_args();run(args.root,args.model)

