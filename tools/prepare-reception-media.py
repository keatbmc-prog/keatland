"""Rebuild the approved reception assets from the three original attachments."""
import argparse
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "src/story/live/dialogueManifest.json"
PUBLIC = ROOT / "public/story"
RATE = 24_000


def run(*args, **kwargs):
    return subprocess.run(args, check=True, **kwargs)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manuscript", type=Path)
    parser.add_argument("keaten_hr", type=Path)
    parser.add_argument("moss_block_1", type=Path)
    args = parser.parse_args()
    for source in (args.manuscript, args.keaten_hr, args.moss_block_1):
        if not source.is_file():
            parser.error(f"Missing attachment {source}")

    manifest = json.loads(MANIFEST.read_text())
    pcm = bytearray()
    for cue in manifest["cues"].values():
        if cue["status"] != "machine-aligned":
            continue
        source = args.keaten_hr if cue["speaker"] == "Keaten" else args.moss_block_1
        start, end = cue["clip"]["start"], cue["clip"]["end"]
        clip = run(
            "ffmpeg", "-v", "error", "-ss", str(start), "-i", str(source),
            "-t", str(end - start), "-af", "loudnorm=I=-20:TP=-2:LRA=7",
            "-ac", "1", "-ar", str(RATE), "-f", "s16le", "-",
            stdout=subprocess.PIPE,
        ).stdout
        if len(clip) / (RATE * 2) < end - start - .1:
            raise ValueError(f"Incomplete cue from {source} at {start}s")
        offset = len(pcm) / (RATE * 2)
        pcm.extend(clip)
        cue["media"] = {
            "file": "story/audio/reception.mp3",
            "start": round(offset, 5),
            "end": round(len(pcm) / (RATE * 2), 5),
        }
        pcm.extend(bytes(2 * int(.14 * RATE)))

    with TemporaryDirectory() as temporary:
        work = Path(temporary)
        text = run("pdftotext", "-f", "5", "-l", "5", str(args.manuscript), "-", stdout=subprocess.PIPE)
        if "BEFORE KEATLAND / CONTINUATION" not in text.stdout.decode():
            raise ValueError("The fifth leaf does not match the Revised Hybrid dossier")
        run("pdftoppm", "-f", "1", "-l", "5", "-scale-to", "1840", "-png",
            str(args.manuscript), str(work / "release"))
        for leaf in range(1, 6):
            source = next(work.glob(f"release-*{leaf}.png"))
            run("ffmpeg", "-v", "error", "-i", str(source), "-c:v", "libwebp",
                "-quality", "86", str(work / f"leaf-{leaf}.webp"))
        run("ffmpeg", "-v", "error", "-f", "s16le", "-ar", str(RATE), "-ac", "1",
            "-i", "-", "-c:a", "libmp3lame", "-b:a", "64k", str(work / "reception.mp3"), input=pcm)
        for directory, files in (("dossier", work.glob("*.webp")), ("audio", work.glob("*.mp3"))):
            destination = PUBLIC / directory
            destination.mkdir(parents=True, exist_ok=True)
            for source in files:
                (destination / source.name).write_bytes(source.read_bytes())

    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
