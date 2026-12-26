"""Pinned Rocketbox source paths shared by the downloader and Blender exporters."""

from pathlib import Path

REVISION = "0943055db6ec570bcef9f2c8b41c9e5467c808f9"
ROSTER = {
    "guest0": "Adults/Female_Adult_11",
    "guest1": "Adults/Female_Adult_04",
    "guest2": "Adults/Female_Party_02",
    "guest3": "Adults/Female_Adult_06",
    "guest4": "Adults/Male_Adult_20",
    "guest5": "Adults/Male_Adult_10",
    "guest6": "Adults/Male_Adult_02",
    "guest7": "Adults/Male_Adult_04",
    "guest8": "Adults/Female_Adult_14",
    "guest9": "Professions/Business_Female_02",
    "guest10": "Adults/Male_Adult_03",
    "guest11": "Professions/Business_Male_02",
    "guest12": "Professions/Business_Female_01",
    "guest13": "Adults/Male_Adult_05",
    "guest14": "Adults/Female_Adult_07",
    "guest15": "Adults/Male_Adult_06",
    "staff0": "Adults/Female_Adult_13",
    "staff1": "Adults/Female_Adult_12",
    "staff2": "Adults/Male_Adult_12",
    "staff3": "Adults/Female_Adult_02",
    "staff4": "Adults/Male_Adult_11",
}
CLIPS = {
    "idle": "idle_neutral_01",
    "breath": "idle_breathe_01",
    "walk": "walk_neutral",
    "talk": "gestic_talk_neutral_01",
    "sit": "sit_table_breathe_01",
    "listen": "sit_chair_idle_relaxed_01",
    "seated": "sit_table_idle_neutral_02",
    "work": "work_table",
    "prepare": "work_mid",
}
FILES = {
    path: digest
    for digest, path in (
        s.split("  ", 1) for s in Path(__file__).with_name("inputs.sha256").read_text().splitlines()
    )
}


def source(key):
    directory = ROSTER[key]
    name = directory.split("/")[-1]
    return f"Assets/Avatars/{directory}/Export/{name}_facial.fbx"


def textures(key):
    prefix = "Assets/Avatars/" + ROSTER[key] + "/Textures/"
    return {Path(path).stem.split("_", 1)[1]: path for path in FILES if path.startswith(prefix)}


def motion(rig, clip):
    folder = "xy" if clip == "walk" else "static"
    return f"Assets/Animations/all_animations_max_motextr_{folder}/{rig}_{CLIPS[clip]}.max.fbx"
