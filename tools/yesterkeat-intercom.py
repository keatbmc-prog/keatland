#!/usr/bin/env python3
"""Render a dry Yesterkeat take with Keatland's intercom sound.

Requires FFmpeg and FFprobe. Supply an original, unprocessed take.
Use the result in a dry playback chain. Keatland's live PA bandpass in
StoryAudio.dialogue already colors legacy clips.

References: Yesterkeat's recorded Backrooms announcement and Sales Rep 101 PA
cues, measured with the existing 1700 Hz, Q=.6 playback bandpass applied.
"""

import argparse
import json
from pathlib import Path
import subprocess

PRESET = "yesterkeat-intercom-v1"
SUFFIX = ".yesterkeat-intercom"
TAG_PREFIX = "keatland_audio_preset=yesterkeat-intercom-"
FILTERS = ",".join([
    "highpass=f=310:p=2",
    "highpass=f=300:p=2",
    "lowpass=f=4000:p=2",
    "equalizer=f=1450:t=q:w=0.9:g=4",
    "equalizer=f=2800:t=q:w=1:g=2",
    "asoftclip=type=tanh:threshold=0.28:oversample=4",
    "acrusher=bits=9:samples=2:mix=0.07",
    "lowpass=f=4300:p=2",
    "volume=4dB",
    "alimiter=limit=0.79:level=0:latency=1",
])


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("dry_source", type=Path, help="original recording before any intercom effects")
    parser.add_argument("output", type=Path, nargs="?", help="new MP3 output path")
    args = parser.parse_args()
    source = args.dry_source.resolve()
    default_name = source.stem.removesuffix(".mp3") + SUFFIX + ".mp3"
    output = (args.output or source.with_name(default_name)).resolve()
    if output.suffix.lower() != ".mp3":
        parser.error("The output path must end in .mp3.")
    if output.exists():
        parser.error(f"The output already exists: {output}")

    try:
        probe = subprocess.run([
            "ffprobe", "-v", "error", "-show_entries", "format_tags:stream_tags",
            "-of", "json", str(source),
        ], check=True, capture_output=True, text=True)
        metadata = json.loads(probe.stdout)
        tags = [metadata.get("format", {}), *metadata.get("streams", [])]
        comments = (str(value).lower() for entry in tags for value in entry.get("tags", {}).values())
        if SUFFIX in source.stem.lower() or any(TAG_PREFIX in value for value in comments):
            parser.error("This file already has the Yesterkeat intercom preset. Use the original dry take.")
        subprocess.run([
            "ffmpeg", "-hide_banner", "-loglevel", "error", "-nostdin", "-n", "-i", str(source),
            "-map", "0:a:0", "-map_metadata", "-1", "-ac", "1", "-ar", "44100",
            "-af", "aformat=sample_rates=44100:channel_layouts=mono," + FILTERS,
            "-c:a", "libmp3lame", "-b:a", "128k", "-metadata", f"comment=keatland_audio_preset={PRESET}",
            str(output),
        ], check=True)
    except FileNotFoundError as error:
        parser.exit(1, f"Missing required executable: {error.filename}\n")
    except subprocess.CalledProcessError as error:
        parser.exit(1, (error.stderr or f"{error.cmd[0]} could not process the recording.") + "\n")
    print(output)


if __name__ == "__main__":
    main()
