"""Build the optional Rocketbox source assets. The game already includes the resulting GLBs."""

import argparse
import hashlib
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlopen

sys.dont_write_bytecode = True
from rocketbox import CLIPS, FILES, REVISION, ROSTER, motion, source, textures

HERE = Path(__file__).resolve().parent
DESTINATION = HERE.parents[1] / "public" / "people"
RIGS = ("motions-f", "motions-m")
TARGETS = [*ROSTER, *RIGS]


def sources(key):
    if key in RIGS:
        return [motion(key[-1], clip) for clip in CLIPS]
    return [source(key), *textures(key).values()]


def verified(path, expected):
    if not path.is_file():
        return False
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest() == expected


def get_file(cache, name, fetch):
    expected = FILES[name]
    local = cache / name
    if verified(local, expected):
        return
    if local.exists():
        raise ValueError(f"{local} does not match the source manifest. Move it before retrying.")
    if not fetch:
        raise FileNotFoundError(f"{local} is missing. Use --fetch to populate the source cache.")
    local.parent.mkdir(exist_ok=True, parents=True)
    url = f"https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/{REVISION}/{name}"
    temporary = local.with_suffix(".partial")
    try:
        with urlopen(url, timeout=120) as response, temporary.open("wb") as output:
            shutil.copyfileobj(response, output)
        if not verified(temporary, expected):
            raise ValueError(f"Unexpected source file {name}")
        temporary.replace(local)
    finally:
        temporary.unlink(missing_ok=True)


def convert_texture(cache, key, slot, name):
    # Retain denser detail on hair and faces, reserving only one low resolution
    # channel for the broad specular variation on fabric and skin.
    texture = cache / name
    kind = slot.split("_")[-1]
    settings = {
        "body_color": (896, 86),
        "head_color": (1280, 91),
        "body_normal": (512, 88),
        "head_normal": (768, 89),
        "opacity_color": (768, 86),
        "glasses_opacity_color": (256, 86),
    }
    size, quality = settings.get(slot, (256, 76))
    dst = cache / "converted" / key / (slot + ".webp")
    dst.parent.mkdir(parents=True, exist_ok=True)
    # Blender exports a right-handed tangent space. The FBX maps use DirectX Y.
    command = [
        shutil.which("magick") or "convert",
        "-limit",
        "thread",
        "1",
        str(texture),
        "-auto-orient",
        "-resize",
        f"{size}x{size}>",
    ]
    if kind == "normal":
        command += ["-channel", "G", "-negate", "+channel"]
    elif kind == "specular":
        command += [
            "-colorspace",
            "Gray",
            "-evaluate",
            "multiply",
            ".63",
            "-negate",
            "-evaluate",
            "subtract",
            "13%",
            "-clamp",
            "-colorspace",
            "sRGB",
        ]
    command += ["-strip", "-define", "webp:method=4", "-quality", str(quality), str(dst)]
    subprocess.run(command, check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--cache", type=Path, required=True, help="Rocketbox source directory"
    )
    parser.add_argument("--out", type=Path, default=DESTINATION, help="GLB output folder")
    parser.add_argument("--only", nargs="+", choices=TARGETS, help="Subset of models or motion libraries")
    parser.add_argument(
        "--fetch", action="store_true", help="Download missing inputs, around 1.95 GB for the entire roster"
    )
    parser.add_argument(
        "--verify", action="store_true", help="Verify the selected source files without converting"
    )
    args = parser.parse_args()
    targets = args.only or TARGETS
    cache = args.cache.expanduser().resolve()
    cache.mkdir(parents=True, exist_ok=True)
    names = sorted({name for key in targets for name in sources(key)})
    print(f"Checking {len(names)} source files for {len(targets)} outputs", flush=True)
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(lambda name: get_file(cache, name, args.fetch), names))
    if args.verify:
        return
    out = args.out.expanduser().resolve()
    out.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(2) as pool:
        work = [
            pool.submit(convert_texture, cache, key, slot, name)
            for key in targets
            if key in ROSTER
            for slot, name in textures(key).items()
        ]
        for job in work:
            job.result()
    for notice in ["LICENSE.txt", "CREDITS.txt"]:
        if out != DESTINATION:
            shutil.copyfile(DESTINATION / notice, out / notice)
    subprocess.run(
        [
            "blender",
            "-b",
            "--factory-startup",
            "-t",
            "2",
            "--python-exit-code",
            "1",
            "-P",
            str(HERE / "export.py"),
            "--",
            str(out),
            *targets,
        ],
        cwd=cache,
        check=True,
    )


if __name__ == "__main__":
    main()
