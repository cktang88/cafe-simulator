"""Convert the highest-detail skinned Rocketbox FBX meshes and their facial controls."""

from pathlib import Path

import bpy
import numpy as np
from glb import C, Glb, clean, load, quat, xyz
from mathutils import Matrix, Vector
from rocketbox import source

from apron import apron

morphs = {
    "blink": ("AK_09_", "AK_10_"),
    "smile": ("AK_44_", "AK_45_"),
    "bigSmile": ("HB_07_",),
    "squint": ("AU_07_",),
    "cheeks": ("AU_06_CheekRaiser",),
    "brow": ("AK_03_",),
    "cheek": ("AK_07_", "AK_08_"),
    "aa": ("AA_VI_10_",),
    "ee": ("AA_VI_11_",),
    "oh": ("AA_VI_13_",),
}


def grouped(keys):
    blocks = keys.key_blocks
    return [
        [block for block in blocks if any(t in block.name for t in prefixes)] for prefixes in morphs.values()
    ]


def morph_positions(mesh, keys, mat):
    out = np.zeros((len(keys), len(mesh.vertices), 3), np.float32)
    for i, blocks in enumerate(keys):
        for block in blocks:
            for v in mesh.vertices:
                d = block.data[v.index].co - v.co
                if d.length_squared > 1e-8:
                    out[i, v.index] += mat @ d
    return out


def rig(glb, arm):
    world = {}
    idx = {}
    inverse = []
    # FBX uses centimeters. Strip the uniform scale after moving each bind pose to world space.
    for b in arm.data.bones:
        X = C @ arm.matrix_world @ b.matrix_local
        W = Matrix.LocRotScale(X.translation, X.to_quaternion(), None)
        local = world[b.parent.name].inverted() @ W if b.parent else W
        world[b.name] = W
        name = clean(b.name)
        obj = {"name": name, "translation": xyz(local.translation), "rotation": quat(local.to_quaternion())}
        i = glb.append("nodes", obj)
        if b.parent:
            glb.meta["nodes"][idx[b.parent.name]].setdefault("children", []).append(i)
        else:
            glb.meta["scenes"][0]["nodes"].append(i)
        idx[b.name] = i
        inverse.append(list(np.array(W.inverted()).T.flatten()))
    glb.append(
        "skins",
        {"inverseBindMatrices": glb.accessor(inverse, "MAT4"), "joints": list(idx.values()), "skeleton": 0},
    )
    return idx


def add_mesh(glb, name, attrs, indices, material, shapes=None):
    prim = {
        "attributes": attrs,
        "indices": glb.accessor(indices, "SCALAR", 5123, target=34963),
        "material": material,
    }
    mesh = {"name": name, "primitives": [prim]}
    if shapes is not None:
        prim["targets"] = [{"POSITION": glb.accessor(s, bounds=True, sparse=True)} for s in shapes.values()]
        mesh["weights"] = [0] * len(shapes)
        mesh["extras"] = {"targetNames": list(shapes)}
    obj = {"name": name, "mesh": glb.append("meshes", mesh), "skin": 0}
    glb.meta["scenes"][0]["nodes"].append(glb.append("nodes", obj))


def pack_weights(d):
    s = sorted(d.items(), key=lambda t: -t[1])[:4]
    if not len(s):
        s = [(0, 1)]
    total = sum(w for i, w in s)
    s += [(0, 0)] * (4 - len(s))
    joints = [int(i) for i, _ in s]
    ws = [round(255 * w / total) for _, w in s]
    ws[0] += 255 - sum(ws)
    return [j if w else 0 for j, w in zip(joints, ws)], ws


def material(glb, key, kind, cache):
    def get(tex):
        if tex not in cache:
            cache[tex] = glb.texture(Path("converted") / key / (tex + ".webp"))
        return cache[tex]

    typ = "head" if kind == "eyes" else kind
    base = get(typ + "_color" if kind != "glasses" else "glasses_opacity_color")
    pbr = {
        "baseColorTexture": base,
        "metallicFactor": 0.0,
        "roughnessFactor": {"head": 0.67, "eyes": 0.19, "body": 0.9, "opacity": 0.74, "glasses": 0.32}[kind],
    }
    mat = {"name": kind, "pbrMetallicRoughness": pbr}
    if kind in ["head", "body"]:
        mat["normalTexture"] = {**get(typ + "_normal"), "scale": 0.44 if kind == "head" else 0.71}
        pbr["metallicRoughnessTexture"] = get(typ + "_specular")
    if kind == "opacity":
        mat.update(alphaMode="MASK", alphaCutoff=0.36, doubleSided=True)
    if kind == "glasses":
        mat.update(alphaMode="BLEND", doubleSided=True)
    return glb.append("materials", mat)


def avatar(key, directory):
    arm = load(source(key))
    glb = Glb()
    joints = rig(glb, arm)
    eye = {i for bn, i in joints.items() if clean(bn) in ("LEye", "REye")}
    o = max((o for o in bpy.context.scene.objects if o.type == "MESH"), key=lambda o: len(o.data.vertices))
    M = C @ o.matrix_world
    N = M.to_3x3().inverted().transposed()
    mesh = o.data
    mesh.calc_loop_triangles()
    mesh.calc_tangents()
    parts = {}
    weights = [
        {
            joints[o.vertex_groups[inf.group].name]: inf.weight
            for inf in v.groups
            if inf.weight > 1e-5 and o.vertex_groups[inf.group].name in joints
        }
        for v in mesh.vertices
    ]
    packed = [pack_weights(w) for w in weights]
    for tri in mesh.loop_triangles:
        # A few source FBXs contain degenerate triangles with undefined normals.
        if tri.area < 1e-9:
            continue
        name = mesh.materials[tri.material_index].name.lower()
        kind = next((s for s in ["glasses", "opacity", "body", "head"] if s in name), None)
        if kind is None:
            raise RuntimeError((key, name))
        if kind == "head" and all(packed[i][0][0] in eye for i in tri.vertices):
            kind = "eyes"
        parts.setdefault(kind, []).extend(tri.loops)
    if not {"body", "head", "eyes"} <= set(parts):
        raise ValueError(f"{key}: missing material group")
    cache = {}
    uvs = mesh.uv_layers.active.data
    norms = mesh.corner_normals
    keys = grouped(mesh.shape_keys)
    offsets = morph_positions(mesh, keys, M.to_3x3())
    if not all(keys):
        raise ValueError(f"{key}: missing face target")
    for kind, loops in parts.items():
        P = []
        UV = []
        NO = []
        TA = []
        ids = []
        JS = []
        WS = []
        IX = []
        lookup = {}
        for li in loops:
            vi = mesh.loops[li].vertex_index
            v = mesh.vertices[vi]
            uv = uvs[li].uv
            norm = (N @ norms[li].vector).normalized()
            if norm.length < 0.9:
                norm = (N @ v.normal).normalized()
            if norm.length < 0.9:
                norm = Vector((0, 0, 1))
            tangent = (M.to_3x3() @ mesh.loops[li].tangent).normalized()
            tangent = (tangent - norm * tangent.dot(norm)).normalized()
            if tangent.length < 0.9:
                tangent = norm.orthogonal().normalized()
            sign = 1.0 if mesh.loops[li].bitangent_sign > 0 else -1.0
            # Split vertices on UV boundaries, sharp edges and mirrored tangent seams.
            signature = (vi, sign, *[round(c, 5) for c in uv], *[round(c, 4) for c in norm])
            if signature not in lookup:
                lookup[signature] = len(P)
                P.append(tuple(M @ v.co))
                NO.append(tuple(norm))
                TA.append((*tangent, sign))
                UV.append((uv.x, 1 - uv.y))
                ids.append(vi)
                js, ws = packed[vi]
                JS.append(js)
                WS.append(ws)
            IX.append(lookup[signature])
        attrs = {
            "POSITION": glb.accessor(P, bounds=True, target=34962),
            "NORMAL": glb.accessor(NO, target=34962),
            "TEXCOORD_0": glb.accessor(UV, "VEC2", target=34962),
            "JOINTS_0": glb.accessor(JS, "VEC4", 5121, target=34962),
            "WEIGHTS_0": glb.accessor(WS, "VEC4", 5121, True, target=34962),
        }
        if kind in ("body", "head"):
            attrs["TANGENT"] = glb.accessor(TA, "VEC4", target=34962)
        shapes = None
        if kind == "head":
            shapes = dict(zip(morphs, offsets[:, ids]))
        elif kind == "opacity":
            # Rocketbox cuts out eyelashes on the same material as hair. The
            # lashes have their own authored deformation, separate from the
            # eyelid itself. Keep just the three affected sparse targets.
            lash = {
                name: offset[ids]
                for name, offset in zip(morphs, offsets)
                if name in ("blink", "squint", "cheeks")
            }
            if np.any(lash["blink"]):
                shapes = lash
        add_mesh(glb, "actor_" + kind, attrs, IX, material(glb, key, kind, cache), shapes)
    if key.startswith("staff"):
        apron(glb, key, o, weights, joints)
    glb.write(directory / (key + ".glb"))
