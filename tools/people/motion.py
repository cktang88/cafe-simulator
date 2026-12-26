"""Compress FBX keyframe data into independent clips shared by each set of proportions."""

import bpy
import numpy as np
from glb import C, Glb, clean, load
from rocketbox import CLIPS, motion


def keyframes(v, tol):
    # Recursively keep the largest residual until the sampled curve stays within tolerance.
    n = len(v)

    def descend(start, end):
        if end - start < 2:
            return [start]
        a, b = v[start], v[end]
        interp = ((b - a) / (end - start))[None, :] * np.arange(1, end - start)[:, None] + a[None, :]
        errors = np.linalg.norm(v[start + 1 : end] - interp, axis=1)
        if errors.max() < tol:
            return [start]
        pivot = start + int(np.argmax(errors)) + 1
        return descend(start, pivot) + descend(pivot, end)

    if np.max(np.abs(v - v[0])) < tol * 0.5:
        return [0]
    return descend(0, n - 1) + [n - 1]


def animation(rig, directory):
    glb = Glb()
    nodes = {}
    for key in CLIPS:
        p = motion(rig, key)
        arm = load(p)
        print("PROCESSING", p, flush=True)
        # Facial bones are controlled independently by the expressions in the game.
        bones = [
            b
            for b in arm.pose.bones
            if not b.name.endswith("Nub")
            and (
                b.name
                in ["Bip01 Pelvis", "Bip01 Spine", "Bip01 Spine1", "Bip01 Spine2", "Bip01 Neck", "Bip01 Head"]
                or b.name.startswith(("Bip01 R ", "Bip01 L "))
            )
        ]
        scene = bpy.context.scene
        fps = scene.render.fps / scene.render.fps_base
        start, end = map(int, arm.animation_data.action.frame_range)
        frames = list(range(start, end, 1 if key == "walk" else 2)) + [end]
        seconds = np.array([(i - start) / fps for i in frames])
        records = {}
        for frame in frames:
            scene.frame_set(frame)
            for b in bones:
                name = clean(b.name)
                if name not in nodes:
                    nodes[name] = glb.append("nodes", {"name": name})
                    glb.meta["scenes"][0]["nodes"].append(nodes[name])
                M = (b.parent.matrix.inverted() @ b.matrix) if b.parent else C @ arm.matrix_world @ b.matrix
                q = M.to_quaternion()
                rec = records.setdefault((name, "rotation"), [])
                xyzw = np.array([q.x, q.y, q.z, q.w])
                # Keep neighboring quaternion samples in the same hemisphere.
                if rec and np.dot(rec[-1], xyzw) < 0:
                    xyzw = -xyzw
                rec.append(xyzw)
                if name in ("Pelvis", "LThigh", "RThigh", "LClavicle", "RClavicle"):
                    tr = M.translation * (0.01 if b.parent else 1)
                    records.setdefault((name, "translation"), []).append(list(tr))
        anim = {"name": key, "samplers": [], "channels": []}
        pos = np.array(records[("Pelvis", "translation")])
        # The world controller moves the root. Preserve sway and remove only forward travel.
        if key == "walk":
            pos[:, 2] -= np.linspace(pos[0, 2], pos[-1, 2], len(pos))
        records[("Pelvis", "translation")] = pos
        inputIds = {}
        for (name, target), values in records.items():
            vals = np.array(values)
            rot = target == "rotation"
            th = 0.0015 if rot else 0.00045
            ids = keyframes(vals, 0.009 if "Finger" in name else th)
            if tuple(ids) not in inputIds:
                inputIds[tuple(ids)] = glb.accessor(seconds[ids], "SCALAR", bounds=True)
            out = (
                glb.accessor(np.rint(32767 * vals[ids]).clip(-32767, 32767), "VEC4", 5122, True)
                if rot
                else glb.accessor(vals[ids])
            )
            anim["channels"].append(
                {"sampler": len(anim["samplers"]), "target": {"node": nodes[name], "path": target}}
            )
            anim["samplers"].append({"input": inputIds[tuple(ids)], "output": out})
        glb.append("animations", anim)
    glb.write(directory / ("motions-" + rig + ".glb"))
