"""Renders every voice pack in src/voices.ts to assets/sounds/<voice>_<mins>.wav.

Usage (from the repo root):
  node scripts/dump-voices.ts > /tmp/voices.json
  python scripts/generate-voices.py /tmp/voices.json <kokoro-model-dir> assets/sounds [voice,ids]

Needs: pip install kokoro-onnx soundfile; ffmpeg on PATH; kokoro-v1.0.int8.onnx and voices-v1.0.bin from
https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0
"""
import json, os, subprocess, sys, tempfile
import soundfile as sf
from kokoro_onnx import Kokoro

voices_json, model_dir, out_dir = sys.argv[1:4]
kokoro = Kokoro(os.path.join(model_dir, "kokoro-v1.0.int8.onnx"), os.path.join(model_dir, "voices-v1.0.bin"))
tmp = tempfile.mkdtemp()
os.makedirs(out_dir, exist_ok=True)

def chime(path):
    # Short airport-style three-note chime (C5, E5, G5), each note decaying: 0.9s in all.
    notes = "".join(
        f"sine=f={f}:d=0.5,afade=t=out:st=0.03:d=0.47,volume=0.6,adelay={int(i*200)}|{int(i*200)}[n{i}];"
        for i, f in enumerate((523.25, 659.25, 783.99))
    )
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-filter_complex",
                    notes + "[n0][n1][n2]amix=inputs=3:normalize=0,apad=pad_dur=0.1", "-t", "0.9", "-ar", "24000", path], check=True)

# Per-voice post-processing.
FX = {
    "british": "anull",
    "prospector": "aecho=0.8:0.6:40:0.25,equalizer=f=3000:t=q:w=1:g=-3",
    "airport": "highpass=f=300,lowpass=f=4000,aecho=0.8:0.7:90|160:0.3|0.2",
}

MAX_SECONDS = 5.0  # Mike's rule: anything longer is annoying (iOS's own hard limit is 30s)

chime_path = os.path.join(tmp, "chime.wav")
chime(chime_path)

only = set(sys.argv[4].split(",")) if len(sys.argv) > 4 else None  # optional: comma-separated voice ids

for v in json.load(open(voices_json)):
    if (only and v["id"] not in only) or v.get("recorded"):
        continue
    t = v["tts"]
    for mins, text in v["lines"].items():
        raw = os.path.join(tmp, f"{v['id']}_{mins}.wav")
        samples, sr = kokoro.create(text, voice=t["voice"], speed=t["speed"], lang=t["lang"])
        sf.write(raw, samples, sr)
        out = os.path.join(out_dir, f"{v['id']}_{mins}.wav")
        chain = f"adelay=150,{FX[v['id']]},loudnorm=I=-12:TP=-1:LRA=7,aresample=44100"
        if v["id"] == "airport":
            cmd = ["ffmpeg", "-loglevel", "error", "-y", "-i", chime_path, "-i", raw, "-filter_complex",
                   f"[1:a]{FX['airport']}[s];[0:a][s]concat=n=2:v=0:a=1,loudnorm=I=-12:TP=-1:LRA=7,aresample=44100",
                   "-ac", "1", "-c:a", "pcm_s16le", out]
        else:
            cmd = ["ffmpeg", "-loglevel", "error", "-y", "-i", raw, "-af", chain, "-ac", "1", "-c:a", "pcm_s16le", out]
        subprocess.run(cmd, check=True)
        dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out],
                                   capture_output=True, text=True).stdout)
        assert dur <= MAX_SECONDS, f"{out} is {dur:.2f}s; clips must be {MAX_SECONDS}s or less (shorten the line)"
        print(f"{out}  {dur:.1f}s")
