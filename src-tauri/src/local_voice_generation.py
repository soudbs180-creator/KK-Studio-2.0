"""Synthesize locally from an authorized voice sample or a voice description."""
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
import torch
from qwen_tts import Qwen3TTSModel


def read_text(path):
    with Path(path).open("rb") as source:
        data = source.read(8193)
    if len(data) > 8192:
        raise ValueError("单段文稿请控制在 8192 字节以内")
    text = data.decode("utf-8-sig").strip()
    if not text:
        raise ValueError("请选择有文字的 UTF-8 文稿")
    return text


def generate(model_path, script, mode, reference, destination):
    text = read_text(script)
    if mode == "design":
        args = {"instruct": read_text(reference)}
    else:
        samples, rate = sf.read(reference, dtype="float32")
        if len(samples) < rate * 3:
            raise ValueError("参考音频至少需要三秒")
        args = {"ref_audio": (samples, rate), "x_vector_only_mode": True}
    gpu = torch.cuda.is_available()
    model = Qwen3TTSModel.from_pretrained(
        model_path, device_map="cuda:0" if gpu else "cpu",
        dtype=torch.bfloat16 if gpu and torch.cuda.is_bf16_supported() else torch.float32,
        attn_implementation="sdpa", local_files_only=True,
    )
    synthesize = model.generate_voice_design if mode == "design" else model.generate_voice_clone
    with torch.inference_mode():
        waves, rate = synthesize(text=text, language="Auto", **args)
    audio = np.asarray(waves[0])
    if not audio.size or not np.isfinite(audio).all() or np.max(np.abs(audio)) < 0.001:
        raise ValueError("模型未生成可用音频")
    sf.write(destination, audio, rate, format="WAV", subtype="PCM_16")


if __name__ == "__main__":
    sys.stderr.reconfigure(encoding="utf-8")
    generate(*sys.argv[1:])
