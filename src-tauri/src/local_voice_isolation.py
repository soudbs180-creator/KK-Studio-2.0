"""Render the vocal stem with the user's installed, offline TorchAudio model."""
import sys
import wave

import numpy as np
import torch
from torchaudio.models import hdemucs_high


def isolate(model_path, source, target):
    device = "cuda" if torch.cuda.is_available() else "cpu"
    torch.set_num_threads(min(4, torch.get_num_threads()))
    stems = ["drums", "bass", "other", "vocals"]
    model = hdemucs_high(sources=stems)
    model.load_state_dict(torch.load(model_path, map_location="cpu", weights_only=True))
    model.eval().to(device)
    with wave.open(source, "rb") as audio, wave.open(target, "wb") as result:
        rate = audio.getframerate()
        if (rate, audio.getnchannels(), audio.getsampwidth()) != (44100, 2, 2):
            raise ValueError("Expected 44.1 kHz stereo PCM16")
        total = audio.getnframes()
        if not total:
            raise ValueError("Empty audio track")
        result.setparams((2, 2, rate, 0, "NONE", ""))
        # Discard inferred edges at internal cuts, keeping a second of context on each side.
        for start in range(0, total, rate * 6):
            left = max(0, start - rate)
            end = min(total, start + rate * 6)
            audio.setpos(left)
            samples = audio.readframes(min(total, end + rate) - left)
            frame = np.frombuffer(samples, dtype="<i2").reshape(-1, 2)
            mix = torch.from_numpy(frame.T.astype(np.float32) / 32768).to(device)
            mono = mix.mean(dim=0)
            mean = mono.mean()
            scale = mono.std(unbiased=False).clamp_min(1e-8)
            with torch.inference_mode():
                estimate = model(((mix - mean) / scale).unsqueeze(0))[0, stems.index("vocals")]
            voice = estimate[:, start - left:end - left] * scale + mean
            pcm = (voice.T * 32768).round().clamp(-32768, 32767).to(torch.int16)
            result.writeframes(pcm.cpu().numpy().astype("<i2", copy=False).tobytes())


if __name__ == "__main__":
    isolate(*sys.argv[1:])
