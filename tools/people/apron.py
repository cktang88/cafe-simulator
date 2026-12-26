# Parametric uniform for the Rocketbox A pose.
from collections import defaultdict
from math import cos, pi, sin

import numpy as np
from glb import C
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def apron(glb, key, o, weights, joints):
    M = C @ o.matrix_world
    points = [M @ v.co for v in o.data.vertices]
    faceids = []
    for tri in o.data.loop_triangles:
        if "body" not in o.data.materials[tri.material_index].name:
            continue
        xyz = sum([points[i] for i in tri.vertices], Vector()) / 3
        if xyz.y > 0.49 and abs(xyz.x) < 0.235:
            faceids.append(tuple(tri.vertices))
    tree = BVHTree.FromPolygons(points, faceids, all_triangles=True)
    male = key in ("staff2", "staff4")
    ytop = 1.375 if male else 1.314
    ybottom = 0.642 if male else 0.661
    ywaist = 1.05 if male else 1.042

    def smoothstep(a, b, x):
        t = min(1, max(0, (x - a) / (b - a)))
        return t * t * (3 - 2 * t)

    def silhouette(y):
        if male:
            wr = np.interp(
                y,
                [ybottom, 0.976, 1.05, 1.135, 1.23, 1.31, ytop],
                [0.212, 0.199, 0.199, 0.196, 0.195, 0.2, 0.199],
            )
            f = np.interp(
                y,
                [ybottom, 0.98, 1.10, 1.17, 1.24, 1.3, ytop],
                [0.154, 0.172, 0.17, 0.163, 0.171, 0.163, 0.143],
            )
            b = np.interp(y, [ybottom, 0.98, 1.10, ytop], [-0.109, -0.14, -0.158, -0.149])
        else:
            plus = 0.008 if key == "staff3" else 0
            wr = (
                np.interp(
                    y,
                    [ybottom, 0.93, 1.05, 1.13, 1.23, 1.28, ytop],
                    [0.199, 0.193, 0.165, 0.147, 0.149, 0.15, 0.15],
                )
                + plus
            )
            f = np.interp(
                y,
                [ybottom, 0.97, 1.05, 1.13, 1.20, 1.27, ytop],
                [0.128, 0.129, 0.124, 0.115, 0.11, 0.124, 0.119],
            )
            b = np.interp(y, [ybottom, 0.97, 1.07, 1.15, ytop], [-0.16, -0.161, -0.154, -0.136, -0.15]) - plus
        return wr, f, b

    def pt(u, y, extra=0, angle=None):
        wr, f, b = silhouette(y)
        if angle is None:
            angle = u * (
                0.785
                + 0.81 * (1 - smoothstep(ywaist, ytop - 0.065, y))
                + 0.45 * (1 - smoothstep(ybottom, 0.961, y))
            )
        co = cos(angle)
        s = sin(angle)
        drop = smoothstep(0.971, 0.65, y)
        depth = (
            extra + 0.0031 * sin(angle * 13 - y * 3) * (0.18 + drop) + 0.0023 * cos(angle * 21 + y * 6) * drop
        )
        # The bib hangs between the two highest points of the shirt.
        x = s * (wr + depth)
        off = (f + b) / 2
        z = off + co * ((f - b) / 2 + depth)
        if co > 0.15 and y > 1.07:
            z += 0.026 * sin(angle) ** 2 * smoothstep(1.066, 1.21, y)
            hit, _, _, _ = tree.ray_cast(Vector((x, y, 0.36)), Vector((0, 0, -1)), 0.405)
            if hit and abs(x) < (0.158 if male else 0.129):
                z = max(z, hit.z + 0.010 + extra)
        yy = y - 0.0055 * co + 0.005 * cos(angle * 5) * drop
        return Vector((x, yy, z))

    def wts(v):
        hit, _, idx, _ = tree.find_nearest(v)
        ids = faceids[idx]
        ratios = [1 / (0.001 + (points[i] - hit).length_squared) for i in ids]
        s = sum(ratios)
        result = defaultdict(float)
        for i, r in zip(ids, ratios):
            for bone, w in weights[i].items():
                result[bone] += r * w / s
        if v.y < 0.965 and abs(v.x) < 0.063:
            # Fabric spans the gap between thighs rather than following one leg.
            t = smoothstep(0.955, 0.72, v.y)
            result = defaultdict(float)
            result[joints["Bip01 Pelvis"]] = 1 - t
            left = smoothstep(-0.063, 0.063, v.x)
            result[joints["Bip01 L Thigh"]] = t * left
            result[joints["Bip01 R Thigh"]] = t * (1 - left)
        values = sorted(result.items(), key=lambda p: -p[1])[:4]
        s = sum(w for i, w in values)
        if s < 0.0001:
            values = [(0, 1)]
            s = 1.0
        values += [(0, 0.0)] * (4 - len(values))
        j = [int(i) for i, w in values]
        ws = [round(255 * w / s) for i, w in values]
        ws[0] += 255 - sum(ws)
        return [idx if w else 0 for idx, w in zip(j, ws)], ws

    fabric = (0.015, 0.098, 0.072)
    shadow = (0.008, 0.049, 0.036)
    stitch = (0.063, 0.169, 0.128)
    tan = (0.25, 0.099, 0.037)
    brass = (0.71, 0.418, 0.161)
    label = (0.68, 0.568, 0.373)
    P = []
    NO = []
    JS = []
    WS = []
    CO = []
    IX = []

    def patch(fn, nx, ny, color, variation=0.0):
        start = len(P)
        for j in range(ny + 1):
            t = j / ny
            for i in range(nx + 1):
                u = i / nx
                v = fn(u, t)
                vx = fn(min(1, u + 0.001), t) - fn(max(0, u - 0.001), t)
                vy = fn(u, min(1, t + 0.001)) - fn(u, max(0, t - 0.001))
                n = vx.cross(vy).normalized()
                if n.length < 0.95:
                    n = Vector((0, 0, 1))
                tint = 1 + variation * (
                    cos(32 * u - 6 * t) * 0.51 + sin(71 * u + t) * 0.35 + sin(23 * t) * 0.27
                )
                js, ws = wts(v)
                P.append(list(v))
                NO.append(list(n))
                JS.append(js)
                WS.append(ws)
                CO.append([max(0, min(255, round(c * tint * 255))) for c in color] + [255])
                if j and i:
                    k = start + j * (nx + 1) + i
                    IX.extend([k - nx - 2, k - nx - 1, k, k - nx - 2, k, k - 1])

    def rect(x0, x1, y0, y1, d, c, n=5, m=3):
        patch(lambda u, t: pt(x0 + (x1 - x0) * u, y0 + (y1 - y0) * t, d), n, m, c, 0.06)

    patch(lambda u, t: pt(u * 2 - 1, ybottom + (ytop - ybottom) * t), 30, 35, fabric, 0.13)
    for y in [ybottom + 0.004, ytop - 0.012]:
        rect(-1, 1, y, y + 0.009, 0.0026, shadow, 30, 1)
        rect(-1, 1, y + 0.006, y + 0.0076, 0.0035, stitch, 30, 1)
    for s in [-1, 1]:
        rect(s * 0.967, s * 0.991, ybottom + 0.008, ytop - 0.008, 0.002, shadow, 1, 30)
        rect(s * 0.963, s * 0.969, ybottom + 0.009, ytop - 0.009, 0.003, stitch, 1, 30)
    # waist tape and trim
    patch(lambda u, t: pt(0, ywaist - 0.018 + 0.031 * t, 0.004, angle=(u * 2 - 1) * pi), 42, 3, shadow)
    patch(lambda u, t: pt(0, ywaist - 0.011 + 0.017 * t, 0.006, angle=(u * 2 - 1) * pi), 42, 2, fabric)
    # topstitched hip pocket
    rect(-0.49, 0.49, 0.788, 0.939, 0.0055, shadow, 14, 7)
    rect(-0.47, 0.47, 0.797, 0.935, 0.0075, fabric, 14, 7)
    rect(-0.49, 0.49, 0.927, 0.942, 0.010, shadow, 15, 2)
    rect(-0.48, 0.48, 0.938, 0.94, 0.012, stitch, 15, 1)
    rect(-0.015, 0.015, 0.791, 0.94, 0.013, stitch, 1, 5)
    # straps over the shoulders
    for s in [-1, 1]:
        start = pt(s * 0.824, ytop - 0.02, 0.007)
        path = [start, pt(s * 0.824, ytop, 0.007)]
        arr = (
            [
                (0.105, 1.407, 0.119),
                (0.108, 1.445, 0.095),
                (0.112, 1.477, 0.056),
                (0.117, 1.495, 0.011),
                (0.12, 1.504, -0.027),
                (0.126, 1.489, -0.074),
                (0.128, 1.458, -0.103),
                (0.126, 1.41, -0.133),
                (0.142, 1.32, -0.129),
                (0.16, 1.18, -0.114),
                (0.163, 1.05, -0.087),
            ]
            if male
            else [
                (0.095, 1.35, 0.082),
                (0.094, 1.39, 0.045),
                (0.093, 1.424, 0.018),
                (0.093, 1.445, -0.018),
                (0.093, 1.456, -0.062),
                (0.098, 1.443, -0.105),
                (0.107, 1.402, -0.134),
                (0.11, 1.33, -0.146),
                (0.118, 1.23, -0.121),
                (0.13, 1.13, -0.092),
                (0.154, 1.05, -0.071),
            ]
        )
        path.extend(Vector((s * x, y, z)) for x, y, z in arr)

        def strap(u, t, path=path):
            j = min(len(path) - 2, int(t * (len(path) - 1)))
            f = t * (len(path) - 1) - j
            return path[j].lerp(path[j + 1], f) + Vector(((u - 0.5) * 0.026, 0, 0))

        patch(strap, 3, len(path) - 1, fabric)
        rect(s * 0.686, s * 0.961, ytop - 0.048, ytop - 0.009, 0.009, tan, 4, 4)
        rect(s * 0.684, s * 0.963, ytop - 0.020, ytop - 0.014, 0.011, brass, 4, 1)
        rect(s * 0.796, s * 0.859, ytop - 0.038, ytop - 0.031, 0.011, brass, 1, 1)
    rect(0.10, 0.53, ytop - 0.088, ytop - 0.067, 0.006, label, 4, 2)
    rect(0.151, 0.456, ytop - 0.079, ytop - 0.076, 0.008, tan, 4, 1)
    attrs = {
        "POSITION": glb.accessor(P, bounds=True, target=34962),
        "NORMAL": glb.accessor(NO, target=34962),
        "COLOR_0": glb.accessor(CO, "VEC4", 5121, True, target=34962),
        "JOINTS_0": glb.accessor(JS, "VEC4", 5121, target=34962),
        "WEIGHTS_0": glb.accessor(WS, "VEC4", 5121, True, target=34962),
    }
    mat = glb.append(
        "materials",
        {
            "name": "apron",
            "pbrMetallicRoughness": {"metallicFactor": 0, "roughnessFactor": 0.84},
            "doubleSided": True,
        },
    )
    mesh = glb.append(
        "meshes",
        {
            "name": "uniform",
            "primitives": [
                {
                    "attributes": attrs,
                    "indices": glb.accessor(IX, "SCALAR", 5123, target=34963),
                    "material": mat,
                }
            ],
        },
    )
    glb.meta["scenes"][0]["nodes"].append(glb.append("nodes", {"name": "uniform", "mesh": mesh, "skin": 0}))
