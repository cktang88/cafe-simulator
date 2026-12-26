"""Blender entry point called by bake.py from inside the private asset cache."""

import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from avatar import avatar
from motion import animation

directory, *targets = sys.argv[sys.argv.index("--") + 1 :]
for key in targets:
    if key.startswith("motions-"):
        animation(key[-1], Path(directory))
    else:
        avatar(key, Path(directory))
