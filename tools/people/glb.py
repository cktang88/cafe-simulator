"""glTF 2.0 binary output for skinned avatars and reusable animation tracks."""

import json
import math
import os
import struct
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix

C = Matrix.Rotation(-math.pi / 2, 4, "X")


def load(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=os.path.abspath(path), use_image_search=False, use_custom_props=False)
    return next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")


def clean(name):
    return name.removeprefix("Bip01 ").replace(" ", "")


def xyz(v):
    return [float(round(x, 7)) for x in v]


def quat(q):
    return xyz([q.x, q.y, q.z, q.w])


class Glb:
    def __init__(self):
        self.meta = {
            "asset": {
                "version": "2.0",
                "generator": "Café Days / Blender / Rocketbox",
                "copyright": "Microsoft © 2020, MIT license, see public/people/LICENSE.txt",
            },
            "bufferViews": [],
            "accessors": [],
            "nodes": [],
            "scenes": [{"nodes": []}],
            "scene": 0,
        }
        self.buf = bytearray()

    def append(self, obj, data):
        arr = self.meta.setdefault(obj, [])
        arr.append(data)
        return len(arr) - 1

    def view(self, bits, target=None):
        pad = (-len(self.buf)) % 4
        self.buf.extend(b"\0" * pad)
        v = {"buffer": 0, "byteOffset": len(self.buf), "byteLength": len(bits)}
        self.buf.extend(bits)
        if target:
            v["target"] = target
        return self.append("bufferViews", v)

    def accessor(
        self, data, typestr="VEC3", component=5126, normalized=False, bounds=False, target=None, sparse=False
    ):
        vals = np.array(
            data, dtype={5126: "<f4", 5123: "<u2", 5120: "<i1", 5121: "<u1", 5122: "<i2"}[component]
        )
        obj = {"componentType": component, "count": len(vals), "type": typestr}
        if sparse:
            # Store only vertices actually affected by this facial movement.
            ii = np.where(np.max(np.abs(vals), axis=1) > 0.000006)[0]
            vals[np.max(np.abs(vals), axis=1) <= 0.000006] = 0
            if len(ii):
                obj["sparse"] = {
                    "count": len(ii),
                    "indices": {"bufferView": self.view(ii.astype("<u2").tobytes()), "componentType": 5123},
                    "values": {"bufferView": self.view(vals[ii].tobytes())},
                }
        else:
            obj["bufferView"] = self.view(vals.tobytes(), target)
        if normalized:
            obj["normalized"] = True
        if bounds:
            obj["min"] = np.atleast_1d(np.min(vals, axis=0)).tolist()
            obj["max"] = np.atleast_1d(np.max(vals, axis=0)).tolist()
        return self.append("accessors", obj)

    def texture(self, path):
        self.meta["extensionsUsed"] = ["EXT_texture_webp"]
        self.meta["extensionsRequired"] = ["EXT_texture_webp"]
        source = self.append(
            "images", {"bufferView": self.view(Path(path).read_bytes()), "mimeType": "image/webp"}
        )
        index = self.append("textures", {"extensions": {"EXT_texture_webp": {"source": source}}})
        return {"index": index}

    def write(self, dst):
        self.meta["buffers"] = [{"byteLength": len(self.buf)}]
        s = json.dumps(self.meta, separators=(",", ":"), ensure_ascii=False).encode()
        s += b" " * ((-len(s)) % 4)
        self.buf.extend(b"\0" * ((-len(self.buf)) % 4))
        data = (
            struct.pack("<4sIII4s", b"glTF", 2, 28 + len(s) + len(self.buf), len(s), b"JSON")
            + s
            + struct.pack("<I4s", len(self.buf), b"BIN\0")
            + bytes(self.buf)
        )
        # Replace each output only after the complete file is available.
        temporary = Path(dst).with_suffix(".glb.tmp")
        temporary.write_bytes(data)
        temporary.replace(dst)
        print("WROTE", dst, "total KB", len(data) // 1024, "meta KB", len(s) // 1024, flush=True)
