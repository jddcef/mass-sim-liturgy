#!/usr/bin/env python3
"""
Exports all 124 Archdiocese of Cape Town church models from adct_archive/v2_archive
into game-ready multi-node GLBs under assets/parishes/glb/, assets/parishes/manifest.json,
and the compact classic-script catalog parishes-adct.js.

`--reseat-crosses` needs no archive: it only repairs hovering roof crosses in the
GLBs already under assets/parishes/glb/ (a normal export applies the same repair).
"""

from __future__ import annotations

import json
import math
import os
import shutil
import struct
import sys

SOURCE_ARCHIVE_ROOT = os.environ.get("ADCT_ARCHIVE_ROOT") or r"C:\Users\DellUser\OneDrive - Archdiocese of Cape Town\Archdiocese of Cape Town\Parishes and Priests\adct_archive"
SOURCE_MANIFEST = os.path.join(SOURCE_ARCHIVE_ROOT, "v2_archive", "game_manifest.json")
SOURCE_TEX_DIR = os.path.join(SOURCE_ARCHIVE_ROOT, "v2_archive", "textures_procedural")

REPO_ROOT = os.path.dirname(os.path.abspath(__file__))
OUT_ASSETS_DIR = os.path.join(REPO_ROOT, "assets", "parishes")
OUT_GLB_DIR = os.path.join(OUT_ASSETS_DIR, "glb")
OUT_TEX_DIR = os.path.join(OUT_ASSETS_DIR, "textures")
OUT_MANIFEST = os.path.join(OUT_ASSETS_DIR, "manifest.json")
OUT_JS = os.path.join(REPO_ROOT, "parishes-adct.js")
SHARED_BUILDINGS = os.path.join(REPO_ROOT, "parishes", "shared-buildings.json")

# What a parish's own inside looks like, by slug (written from public photos and videos).
SOURCE_INTERIORS = os.path.join("v2_archive", "interior_details.json")

# The game places its own altar, ambo, tabernacle, cross and benches, which can be moved. Rails, columns, statues and the
# arch would stand where people walk or sit, and beams would hide the view from above.
STRIP_CUTAWAY_MATS = {
    "Mat_Wood", "Mat_Marble", "Mat_Altar", "Mat_AltarTop", "Mat_Cloth", "Mat_Ambo", "Mat_Tabernacle", "Mat_TabernacleStand",
    "Mat_Gold", "Mat_Cross", "Mat_InsideCross", "Mat_Corpus", "Mat_Statue", "Mat_SanctuaryFloor",
    "Mat_Rail", "Mat_Column", "Mat_Arch", "Mat_Beams",
}
CUTAWAY_FLOOR_MATS = {"Mat_Floor", "Mat_Foundation", "Mat_Carpet"}
CUTAWAY_WALL_MATS = {"Mat_Walls", "Mat_Trim", "Mat_Inside", "Mat_SanctuaryWall"}
CUTAWAY_GLASS_MATS = {"Mat_StainedGlass"}
FLAT_BACKDROPS = {"panel", "curtain"}  # a reredos or canopy would stand in the tabernacle

# Texture of each finish; None is a plain colour. The same table is in the archive's interior_details.py.
FINISH_TEXTURES = {
    "plaster": "wall_stucco", "brick": "wall_brick", "timber": "wood_grain", "stone": "wall_sandstone",
    "tile": "floor_tile", "marble": "marble_vein", "carpet": None,
}

EXTERIOR_WALL_MATS = {"Mat_Walls", "Mat_Trim", "Mat_Glass", "Mat_Entrance", "Mat_Foundation"}
EXTERIOR_ROOF_MATS = {"Mat_Roof"}
EXTERIOR_TOWER_MATS = {"Mat_Tower", "Mat_Cross", "Mat_Gold"}

COMPONENT_FMT = {
    5120: ("<b", 1),
    5121: ("<B", 1),
    5122: ("<h", 2),
    5123: ("<H", 2),
    5125: ("<I", 4),
    5126: ("<f", 4),
}
TYPE_COUNTS = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}

# Roof crosses: gap that counts as hovering, how deep a reseated foot sinks into
# the roof, and the hill climb that finds the nearest ridge or roof peak.
CROSS_MAX_GAP = 0.1
CROSS_SINK = 0.05
CROSS_SPLIT = 1.0  # points further apart than this on plan are different crosses
CLIMB_STEP = 0.1
CLIMB_MAX_TRAVEL = 15.0
CLIMB_MAX_RISE = 0.3  # per step; steeper is a wall or clerestory, not a roof slope


def read_glb(path: str) -> tuple[dict, bytes]:
    with open(path, "rb") as f:
        data = f.read()
    magic, version, total_len = struct.unpack_from("<III", data, 0)
    if magic != 0x46546C67 or version != 2:
        raise ValueError(f"Invalid GLB header in {path}")
    offset = 12
    gltf_json = None
    bin_chunk = b""
    while offset < total_len:
        chunk_len, chunk_type = struct.unpack_from("<II", data, offset)
        chunk_data = data[offset + 8 : offset + 8 + chunk_len]
        if chunk_type == 0x4E4F534A:
            gltf_json = json.loads(chunk_data.decode("utf-8"))
        elif chunk_type == 0x004E4942:
            bin_chunk = chunk_data
        offset += 8 + chunk_len
    if gltf_json is None:
        raise ValueError(f"Missing JSON chunk in {path}")
    return gltf_json, bin_chunk


def read_accessor(gltf: dict, bin_chunk: bytes, acc_idx: int) -> list:
    acc = gltf["accessors"][acc_idx]
    bv = gltf["bufferViews"][acc["bufferView"]]
    base_off = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    fmt_char, comp_size = COMPONENT_FMT[acc["componentType"]]
    n_comp = TYPE_COUNTS[acc["type"]]
    stride = bv.get("byteStride") or (comp_size * n_comp)
    unpack = struct.Struct("<" + fmt_char[1] * n_comp).unpack_from
    out = []
    for i in range(acc["count"]):
        vals = unpack(bin_chunk, base_off + i * stride)
        out.append(vals[0] if n_comp == 1 else vals)
    return out


def extract_primitives(glb_path: str) -> list[dict]:
    gltf, bin_chunk = read_glb(glb_path)
    out = []
    for mesh in gltf.get("meshes", []):
        for prim in mesh.get("primitives", []):
            mat_idx = prim.get("material", 0)
            mat_def = gltf["materials"][mat_idx] if gltf.get("materials") else {"name": "Mat_Default"}
            attrs = prim["attributes"]
            pos = read_accessor(gltf, bin_chunk, attrs["POSITION"])
            nrm = read_accessor(gltf, bin_chunk, attrs["NORMAL"]) if "NORMAL" in attrs else [(0.0, 1.0, 0.0)] * len(pos)
            uv = read_accessor(gltf, bin_chunk, attrs["TEXCOORD_0"]) if "TEXCOORD_0" in attrs else [(0.0, 0.0)] * len(pos)
            idx = read_accessor(gltf, bin_chunk, prim["indices"]) if "indices" in prim else list(range(len(pos)))
            out.append(
                {
                    "mat_name": mat_def.get("name", f"Mat_{mat_idx}"),
                    "mat_def": mat_def,
                    "pos": pos,
                    "nrm": nrm,
                    "uv": uv,
                    "idx": idx,
                }
            )
    return out


def find_floor_offset(cut_prims: list[dict]) -> float:
    for p in cut_prims:
        if p["mat_name"] == "Mat_Floor" and p["pos"]:
            ys = [v[1] for v in p["pos"]]
            return max(ys)
    return 0.47


def transform_prim(prim: dict, floor_y: float) -> dict:
    # 180 deg Y rotation aligns entrance (-Z -> +Z) and sanctuary (+Z -> -Z);
    # vertical shift places interior floor at Y = 0.0.
    pos = [(-x, y - floor_y, -z) for (x, y, z) in prim["pos"]]
    nrm = [(-nx, ny, -nz) for (nx, ny, nz) in prim["nrm"]]
    return {
        "mat_name": prim["mat_name"],
        "mat_def": prim["mat_def"],
        "pos": pos,
        "nrm": nrm,
        "uv": prim["uv"],
        "idx": prim["idx"],
    }


def wall_bucket_for_tri(p0, p1, p2, cx_mid: float, cz_mid: float, half_w: float, half_l: float) -> str:
    cx = (p0[0] + p1[0] + p2[0]) / 3.0
    cz = (p0[2] + p1[2] + p2[2]) / 3.0
    u = (cx - cx_mid) / max(1.0, half_w)
    v = (cz - cz_mid) / max(1.0, half_l)
    if v < -0.45 and abs(v) >= abs(u) * 0.85:
        return "Wall_Back"
    if v > 0.45 and abs(v) >= abs(u) * 0.85:
        return "Wall_Front"
    return "Wall_Left" if cx < cx_mid else "Wall_Right"


def split_prim_by_wall(prim: dict, prefix: str, cx_mid: float, cz_mid: float, half_w: float, half_l: float) -> dict[str, dict]:
    buckets: dict[str, dict] = {}
    pos, nrm, uv, idx = prim["pos"], prim["nrm"], prim["uv"], prim["idx"]
    for t in range(0, len(idx) - 2, 3):
        i0, i1, i2 = idx[t], idx[t + 1], idx[t + 2]
        side = wall_bucket_for_tri(pos[i0], pos[i1], pos[i2], cx_mid, cz_mid, half_w, half_l)
        node_name = f"{prefix}_{side}"
        b = buckets.get(node_name)
        if b is None:
            b = {
                "mat_name": prim["mat_name"],
                "mat_def": prim["mat_def"],
                "pos": [],
                "nrm": [],
                "uv": [],
                "idx": [],
                "_vmap": {},
            }
            buckets[node_name] = b
        vmap = b["_vmap"]
        for orig_i in (i0, i1, i2):
            mapped = vmap.get(orig_i)
            if mapped is None:
                mapped = len(b["pos"])
                vmap[orig_i] = mapped
                b["pos"].append(pos[orig_i])
                b["nrm"].append(nrm[orig_i])
                b["uv"].append(uv[orig_i])
            b["idx"].append(mapped)
    for b in buckets.values():
        b.pop("_vmap", None)
    return buckets


def triangles(prims: list[dict]) -> list[tuple]:
    out = []
    for prim in prims:
        pos, idx = prim["pos"], prim["idx"]
        for t in range(0, len(idx) - 2, 3):
            a, b, c = pos[idx[t]], pos[idx[t + 1]], pos[idx[t + 2]]
            det = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])
            if abs(det) > 1e-9:  # vertical faces cannot support anything
                out.append((a, b, c, det))
    return out


def surface_height(tris: list[tuple], x: float, z: float, below: float = math.inf) -> float | None:
    """Highest surface at (x, z) that is not above `below`; None when nothing is there."""
    best = None
    for a, b, c, det in tris:
        v = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2])) / det
        w = ((b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2])) / det
        if v < -1e-4 or w < -1e-4 or v + w > 1 + 1e-4:
            continue
        y = a[1] + v * (b[1] - a[1]) + w * (c[1] - a[1])
        if y <= below and (best is None or y > best):
            best = y
    return best


def climb_to_ridge(roof_tris: list[tuple], x: float, z: float) -> tuple[float, float]:
    """Walk up the roof slope from (x, z) to the nearest ridge or peak."""
    y = surface_height(roof_tris, x, z)
    if y is None:
        return x, z
    dirs = [(math.cos(k * math.pi / 4), math.sin(k * math.pi / 4)) for k in range(8)]
    for _ in range(int(CLIMB_MAX_TRAVEL / CLIMB_STEP)):
        best = None
        for dx, dz in dirs:
            nx, nz = x + dx * CLIMB_STEP, z + dz * CLIMB_STEP
            ny = surface_height(roof_tris, nx, nz)
            if ny is None or not 1e-3 < ny - y <= CLIMB_MAX_RISE:
                continue
            if best is None or ny > best[0]:
                best = (ny, nx, nz)
        if best is None:
            break
        y, x, z = best
    return x, z


def nearest_at_height(roof_tris: list[tuple], x: float, z: float, min_y: float) -> tuple[float, float] | None:
    """Closest point on the roof edges that is at least `min_y` high, within the climb range."""
    best = None
    for a, b, c, _ in roof_tris:
        for p, q in ((a, b), (b, c), (c, a)):
            steps = max(1, int(math.dist(p, q) / CLIMB_STEP))
            for i in range(steps + 1):
                t = i / steps
                if p[1] + t * (q[1] - p[1]) < min_y:
                    continue
                px, pz = p[0] + t * (q[0] - p[0]), p[2] + t * (q[2] - p[2])
                dist = math.hypot(px - x, pz - z)
                if dist <= CLIMB_MAX_TRAVEL and (best is None or dist < best[0]):
                    best = (dist, px, pz)
    return best and best[1:]


def split_crosses(pos: list[tuple]) -> list[list[int]]:
    """Vertex indices of each cross: a church with two towers has both in one primitive."""
    groups: list[list[int]] = []
    for i, (x, _, z) in enumerate(pos):
        near = [g for g in groups if any(math.hypot(x - pos[j][0], z - pos[j][2]) <= CROSS_SPLIT for j in g)]
        groups = [g for g in groups if g not in near] + [sum(near, []) + [i]]
    return sorted(groups)


def reseat_crosses(node_prims: dict[str, list[dict]]) -> list[dict]:
    """Move crosses that hover over the roof onto the nearest ridge, in place.

    The source generator sets every roof cross at ridge height near the front wall.
    On hip, stepped and multi-wing roofs the surface there is lower, so it hovers.
    """
    exterior = [(n, p) for n, ps in node_prims.items() if n.startswith("Exterior_") for p in ps]
    crosses = [p for _, p in exterior if p["mat_name"] == "Mat_Cross"]
    support = triangles([p for _, p in exterior if p["mat_name"] not in ("Mat_Cross", "Mat_Gold")])
    roof = triangles([p for n, p in exterior if n == "Exterior_Roof"])
    moved = []
    for prim, members in [(p, g) for p in crosses for g in split_crosses(p["pos"])]:
        xs, ys, zs = zip(*(prim["pos"][i] for i in members))
        x, z, foot = (min(xs) + max(xs)) / 2, (min(zs) + max(zs)) / 2, min(ys)
        under = surface_height(support, x, z, foot + 0.6)
        if under is not None and foot - under <= CROSS_MAX_GAP:
            continue
        # A cross above a tower or gable wall belongs there: only lower it.
        roof_y = surface_height(roof, x, z)
        on_roof = roof_y is not None and (under is None or under - roof_y <= CROSS_MAX_GAP)
        nx, nz = climb_to_ridge(roof, x, z) if on_roof else (x, z)
        seat = surface_height(support, nx, nz)
        if on_roof and seat is not None and foot - seat > 1.0:
            # Stuck on a lower wing: use the ridge the cross was made for, if one is near.
            ridge = nearest_at_height(roof, x, z, foot - CROSS_MAX_GAP)
            if ridge:
                nx, nz = ridge
                seat = surface_height(support, nx, nz)
        if seat is None:
            # Nothing at all below it (a notch or courtyard): the nearest ridge, or else the nearest roof.
            edge = nearest_at_height(roof, x, z, foot - CROSS_MAX_GAP) or nearest_at_height(roof, x, z, -math.inf)
            if edge is None:
                continue
            nx, nz = climb_to_ridge(roof, *edge)
            seat = surface_height(support, nx, nz)
            if seat is None:
                continue
        dx, dy, dz = nx - x, seat - CROSS_SINK - foot, nz - z
        for i in members:
            px, py, pz = prim["pos"][i]
            prim["pos"][i] = (px + dx, py + dy, pz + dz)
        moved.append({"gap": None if under is None else foot - under, "dx": dx, "dy": dy, "dz": dz})
    return moved


def reseat_existing_glbs() -> int:
    """Apply reseat_crosses to the exported GLBs, leaving every other byte of geometry alone."""
    with open(OUT_MANIFEST, "r", encoding="utf-8") as f:
        manifest = json.load(f)
    changed = 0
    for entry in manifest["churches"]:
        path = os.path.join(REPO_ROOT, entry["glb"])
        gltf, bin_chunk = read_glb(path)
        node_prims: dict[str, list[dict]] = {}
        for node in gltf["nodes"]:
            for prim in gltf["meshes"][node["mesh"]]["primitives"]:
                node_prims.setdefault(node["name"], []).append(
                    {
                        "mat_name": gltf["materials"][prim["material"]]["name"],
                        "pos": read_accessor(gltf, bin_chunk, prim["attributes"]["POSITION"]),
                        "idx": read_accessor(gltf, bin_chunk, prim["indices"]),
                        "acc": prim["attributes"]["POSITION"],
                    }
                )
        moves = reseat_crosses(node_prims)
        if not moves:
            continue
        data = bytearray(bin_chunk)
        for prim in (p for ps in node_prims.values() for p in ps if p["mat_name"] == "Mat_Cross"):
            acc = gltf["accessors"][prim["acc"]]
            view = gltf["bufferViews"][acc["bufferView"]]
            raw = b"".join(struct.pack("<fff", *v) for v in prim["pos"])
            off = view.get("byteOffset", 0) + acc.get("byteOffset", 0)
            data[off : off + len(raw)] = raw
            acc["min"] = [round(min(v[k] for v in prim["pos"]), 5) for k in range(3)]
            acc["max"] = [round(max(v[k] for v in prim["pos"]), 5) for k in range(3)]
        entry["bytes"] = write_glb(gltf, bytes(data), path)
        boxes = [gltf["accessors"][p["acc"]] for ps in node_prims.values() for p in ps]
        entry["bbox"] = {
            "min": [round(min(b["min"][k] for b in boxes), 3) for k in range(3)],
            "max": [round(max(b["max"][k] for b in boxes), 3) for k in range(3)],
        }
        changed += 1
        for m in moves:
            gap = "off roof" if m["gap"] is None else f"{m['gap']:.2f} m"
            print(f"{entry['slug']}: hovered {gap}; moved x {m['dx']:+.2f}, y {m['dy']:+.2f}, z {m['dz']:+.2f}")
    write_manifest(manifest)
    print(f"Reseated crosses in {changed} of {len(manifest['churches'])} GLBs")
    return 0


def write_glb(gltf_doc: dict, bin_chunk: bytes, out_path: str) -> int:
    json_bytes = json.dumps(gltf_doc, separators=(",", ":")).encode("utf-8")
    while len(json_bytes) % 4 != 0:
        json_bytes += b" "

    total_bytes = 12 + 8 + len(json_bytes) + 8 + len(bin_chunk)
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with open(out_path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total_bytes))
        f.write(struct.pack("<II", len(json_bytes), 0x4E4F534A))
        f.write(json_bytes)
        f.write(struct.pack("<II", len(bin_chunk), 0x004E4942))
        f.write(bin_chunk)
    return total_bytes


def write_manifest(doc: dict) -> None:
    with open(OUT_MANIFEST, "w", encoding="utf-8", newline="\n") as f:
        json.dump(doc, f, indent=2)
        f.write("\n")


def write_multi_node_glb(node_prims: dict[str, list[dict]], out_path: str) -> tuple[int, list[str], dict]:
    bin_chunks = bytearray()
    buffer_views = []
    accessors = []
    materials = []
    mat_index_map: dict[str, int] = {}
    meshes = []
    nodes = []
    root_children = []

    g_min = [math.inf, math.inf, math.inf]
    g_max = [-math.inf, -math.inf, -math.inf]

    def append_bytes(raw: bytes, target: int) -> int:
        while len(bin_chunks) % 4 != 0:
            bin_chunks.append(0)
        off = len(bin_chunks)
        bin_chunks.extend(raw)
        bv_idx = len(buffer_views)
        buffer_views.append(
            {
                "buffer": 0,
                "byteOffset": off,
                "byteLength": len(raw),
                "target": target,
            }
        )
        return bv_idx

    def get_material_idx(prim: dict) -> int:
        key = prim["mat_name"]
        mdef = prim["mat_def"]
        # Differentiate exterior/cutaway materials only if their baseColorFactor differs
        pbr = mdef.get("pbrMetallicRoughness", {})
        bcf = tuple(round(float(c), 4) for c in pbr.get("baseColorFactor", [0.8, 0.8, 0.8, 1.0]))
        full_key = f"{key}:{bcf}"
        if full_key in mat_index_map:
            return mat_index_map[full_key]
        idx = len(materials)
        mat_copy = json.loads(json.dumps(mdef))
        mat_copy["name"] = key
        materials.append(mat_copy)
        mat_index_map[full_key] = idx
        return idx

    node_order = [
        "Cutaway_Floor",
        "Cutaway_Wall_Back",
        "Cutaway_Wall_Front",
        "Cutaway_Wall_Left",
        "Cutaway_Wall_Right",
        "Cutaway_StainedGlass",
        "Exterior_Wall_Back",
        "Exterior_Wall_Front",
        "Exterior_Wall_Left",
        "Exterior_Wall_Right",
        "Exterior_Roof",
        "Exterior_Tower",
    ]
    ordered_names = [n for n in node_order if node_prims.get(n)]
    for n in node_prims:
        if n not in ordered_names and node_prims[n]:
            ordered_names.append(n)

    for node_name in ordered_names:
        prims_out = []
        for prim in node_prims[node_name]:
            if not prim["pos"] or not prim["idx"]:
                continue
            n_verts = len(prim["pos"])
            use_u32 = n_verts > 65535

            pos_bytes = b"".join(struct.pack("<fff", *v) for v in prim["pos"])
            nrm_bytes = b"".join(struct.pack("<fff", *v) for v in prim["nrm"])
            uv_bytes = b"".join(struct.pack("<ff", *v) for v in prim["uv"])
            idx_fmt = "<I" if use_u32 else "<H"
            idx_bytes = b"".join(struct.pack(idx_fmt, i) for i in prim["idx"])

            bv_pos = append_bytes(pos_bytes, 34962)
            bv_nrm = append_bytes(nrm_bytes, 34962)
            bv_uv = append_bytes(uv_bytes, 34962)
            bv_idx = append_bytes(idx_bytes, 34963)

            xs = [v[0] for v in prim["pos"]]
            ys = [v[1] for v in prim["pos"]]
            zs = [v[2] for v in prim["pos"]]
            pmin = [round(min(xs), 5), round(min(ys), 5), round(min(zs), 5)]
            pmax = [round(max(xs), 5), round(max(ys), 5), round(max(zs), 5)]
            for k in range(3):
                g_min[k] = min(g_min[k], pmin[k])
                g_max[k] = max(g_max[k], pmax[k])

            acc_pos = len(accessors)
            accessors.append(
                {
                    "bufferView": bv_pos,
                    "componentType": 5126,
                    "count": n_verts,
                    "type": "VEC3",
                    "min": pmin,
                    "max": pmax,
                }
            )
            acc_nrm = len(accessors)
            accessors.append(
                {
                    "bufferView": bv_nrm,
                    "componentType": 5126,
                    "count": n_verts,
                    "type": "VEC3",
                }
            )
            acc_uv = len(accessors)
            accessors.append(
                {
                    "bufferView": bv_uv,
                    "componentType": 5126,
                    "count": n_verts,
                    "type": "VEC2",
                }
            )
            acc_idx = len(accessors)
            accessors.append(
                {
                    "bufferView": bv_idx,
                    "componentType": 5125 if use_u32 else 5123,
                    "count": len(prim["idx"]),
                    "type": "SCALAR",
                }
            )

            prims_out.append(
                {
                    "attributes": {"POSITION": acc_pos, "NORMAL": acc_nrm, "TEXCOORD_0": acc_uv},
                    "indices": acc_idx,
                    "material": get_material_idx(prim),
                    "mode": 4,
                }
            )

        if prims_out:
            mesh_idx = len(meshes)
            meshes.append({"name": node_name, "primitives": prims_out})
            node_idx = len(nodes)
            nodes.append({"name": node_name, "mesh": mesh_idx})
            root_children.append(node_idx)

    while len(bin_chunks) % 4 != 0:
        bin_chunks.append(0)

    gltf_doc = {
        "asset": {"version": "2.0", "generator": "mass-sim-liturgy export-adct-parishes.py"},
        "scene": 0,
        "scenes": [{"nodes": root_children}],
        "nodes": nodes,
        "meshes": meshes,
        "materials": materials,
        "accessors": accessors,
        "bufferViews": buffer_views,
        "buffers": [{"byteLength": len(bin_chunks)}],
    }

    total_bytes = write_glb(gltf_doc, bytes(bin_chunks), out_path)

    bbox = {
        "min": [round(v, 3) for v in g_min],
        "max": [round(v, 3) for v in g_max],
    }
    return total_bytes, ordered_names, bbox


def extract_colors(pbr_by_cat: dict) -> dict:
    cats = pbr_by_cat or {}
    def first_hex(key: str) -> str | None:
        arr = cats.get(key)
        if arr and isinstance(arr, list) and arr[0].get("dominant_color_hex"):
            return arr[0]["dominant_color_hex"]
        return None
    out = {}
    for field, cat in (
        ("wood", "Pews & Woodwork"),
        ("altar", "Altar & Sanctuary"),
        ("glass", "Stained Glass"),
        ("floor", "Flooring & Tiles"),
        ("ceiling", "Ceiling & Timber Trusses"),
    ):
        val = first_hex(cat)
        if val:
            out[field] = val
    return out


def interior_colors(colors: dict, detail: dict) -> dict:
    """Colours seen in the church itself go before those guessed from its pictures."""
    seen = {"wood": detail.get("pews"), "floor": detail.get("floor"), "sanctuary": detail.get("sanctuary_floor")}
    return {**colors, **{k: part["color"] for k, part in seen.items() if part and part.get("color")}}


def interior_textures(detail: dict) -> dict:
    parts = {"wall": "walls", "sanctuaryWall": "sanctuary_wall", "floor": "floor", "sanctuaryFloor": "sanctuary_floor"}
    return {k: FINISH_TEXTURES[detail[part]["finish"]] for k, part in parts.items() if detail.get(part, {}).get("finish")}


def main() -> int:
    if not os.path.exists(SOURCE_MANIFEST):
        print(f"Missing source manifest: {SOURCE_MANIFEST}", file=sys.stderr)
        return 1

    with open(SOURCE_MANIFEST, "r", encoding="utf-8") as f:
        src = json.load(f)
    with open(SHARED_BUILDINGS, "r", encoding="utf-8") as f:
        shared_buildings = json.load(f)["parishes"]
    with open(os.path.join(SOURCE_ARCHIVE_ROOT, SOURCE_INTERIORS), "r", encoding="utf-8") as f:
        interiors = json.load(f)["churches"]

    os.makedirs(OUT_GLB_DIR, exist_ok=True)
    os.makedirs(OUT_TEX_DIR, exist_ok=True)
    tex_files = []
    if os.path.isdir(SOURCE_TEX_DIR):
        for fname in sorted(os.listdir(SOURCE_TEX_DIR)):
            if fname.lower().endswith((".jpg", ".jpeg", ".png")):
                shutil.copy2(os.path.join(SOURCE_TEX_DIR, fname), os.path.join(OUT_TEX_DIR, fname))
                tex_files.append(fname)
    churches = sorted(src["churches"], key=lambda c: (c.get("name", "").lower(), c.get("deanery", "").lower()))

    parishes_js = []
    manifest_entries = []
    total_glb_bytes = 0

    for c in churches:
        slug = c["slug"]
        placement = c["placement"]
        specs_src = c.get("arch_specs", {})
        interior = interiors.get(slug, {})
        flat_backdrop = interior.get("backdrop", {}).get("form") in FLAT_BACKDROPS

        # Pre-rotate polygon 180 deg around Y so -Z is sanctuary and +Z is main entrance
        raw_poly = placement["local_polygon_m"]
        poly = [[round(-float(p[0]), 2), round(-float(p[1]), 2)] for p in raw_poly]
        xs = [p[0] for p in poly]
        zs = [p[1] for p in poly]
        cx_mid = (min(xs) + max(xs)) * 0.5
        cz_mid = (min(zs) + max(zs)) * 0.5
        half_w = (max(xs) - min(xs)) * 0.5
        half_l = (max(zs) - min(zs)) * 0.5

        ext_path = os.path.join(SOURCE_ARCHIVE_ROOT, c["models"]["exterior_glb"])
        cut_path = os.path.join(SOURCE_ARCHIVE_ROOT, c["models"]["cutaway_glb"])
        ext_prims_raw = extract_primitives(ext_path)
        cut_prims_raw = extract_primitives(cut_path)

        floor_y = find_floor_offset(cut_prims_raw)
        node_prims: dict[str, list[dict]] = {}

        for p in cut_prims_raw:
            mname = p["mat_name"]
            if mname in STRIP_CUTAWAY_MATS or (mname == "Mat_Backdrop" and not flat_backdrop):
                continue
            tp = transform_prim(p, floor_y)
            if mname in CUTAWAY_FLOOR_MATS:
                node_prims.setdefault("Cutaway_Floor", []).append(tp)
            elif mname in CUTAWAY_GLASS_MATS:
                node_prims.setdefault("Cutaway_StainedGlass", []).append(tp)
            elif mname == "Mat_Backdrop":
                node_prims.setdefault("Cutaway_Wall_Back", []).append(tp)
            elif mname not in CUTAWAY_WALL_MATS:
                raise ValueError(f"{slug}: no rule for {mname} inside the church")
            else:
                for nname, bucket in split_prim_by_wall(tp, "Cutaway", cx_mid, cz_mid, half_w, half_l).items():
                    node_prims.setdefault(nname, []).append(bucket)

        for p in ext_prims_raw:
            mname = p["mat_name"]
            tp = transform_prim(p, floor_y)
            if mname in EXTERIOR_ROOF_MATS:
                node_prims.setdefault("Exterior_Roof", []).append(tp)
            elif mname in EXTERIOR_TOWER_MATS:
                node_prims.setdefault("Exterior_Tower", []).append(tp)
            elif mname in EXTERIOR_WALL_MATS:
                for nname, bucket in split_prim_by_wall(tp, "Exterior", cx_mid, cz_mid, half_w, half_l).items():
                    node_prims.setdefault(nname, []).append(bucket)
            else:
                node_prims.setdefault("Exterior_Roof", []).append(tp)

        reseat_crosses(node_prims)

        glb_rel = f"assets/parishes/glb/{slug}.glb"
        glb_abs = os.path.join(REPO_ROOT, glb_rel)
        glb_bytes, node_names, bbox = write_multi_node_glb(node_prims, glb_abs)
        total_glb_bytes += glb_bytes

        specs = {
            "roofType": specs_src.get("roof_type", "gable"),
            "pitch": round(float(specs_src.get("roof_pitch_deg", 28.0)), 1),
            "eaveH": round(float(specs_src.get("eave_height_m", 5.0)), 2),
            "ridgeH": round(float(specs_src.get("ridge_height_m", 9.0)), 2),
            "wall": specs_src.get("wall_color_hex", "#dfd6c5"),
            "roof": specs_src.get("roof_color_hex", "#70564c"),
            "trim": specs_src.get("trim_color_hex", "#6e6254"),
            "wallMat": specs_src.get("wall_material", ""),
            "roofMat": specs_src.get("roof_material", ""),
            "tower": bool(specs_src.get("has_tower", False)),
            "towerShape": specs_src.get("tower_shape", "none"),
            "towerPos": specs_src.get("tower_position", "front_center"),
            "towerH": round(float(specs_src.get("tower_height_m") or 0), 1),
            "parapet": bool(specs_src.get("has_parapet_battlements", False)),
            "winStyle": specs_src.get("window_style", "rectangular"),
            "porch": bool(specs_src.get("has_front_porch", False)),
            "buttresses": bool(specs_src.get("has_buttresses", False)),
            "roseWin": bool(specs_src.get("has_rose_window", False)),
            "apse": bool(specs_src.get("has_apse", False)),
            "capeDutch": bool(specs_src.get("has_cape_dutch_gable", False)),
            "transept": bool(specs_src.get("has_transept_cross_gable", False)),
            "summary": specs_src.get("architectural_summary", ""),
        }
        tp = c.get("texture_profile") or {}
        tex_profile = {
            "wall": tp.get("wall", "wall_stucco"),
            "roof": tp.get("roof", "roof_tiles"),
        }
        inside_tex = interior_textures(interior)
        if inside_tex:
            tex_profile["inside"] = inside_tex
        colors = interior_colors(extract_colors(c.get("pbr_textures_by_category")), interior)

        parishes_js.append(
            {
                "slug": slug,
                "name": c["name"],
                "deanery": c.get("deanery", "Archdiocese of Cape Town"),
                "lat": round(float(placement["centroid_lat"]), 6),
                "lon": round(float(placement["centroid_lon"]), 6),
                "source": placement.get("footprint_source", "osm_building"),
                "w": round(float(placement["obb_width_m"]), 2),
                "l": round(float(placement["obb_length_m"]), 2),
                "area": round(float(placement["polygon_area_m2"]), 1),
                "bearing": round(float(placement["axis_bearing_deg"]), 1),
                "polygon": poly,
                "specs": specs,
                "tex": tex_profile,
                "colors": colors,
                "glb": glb_rel,
                **({"venue": shared_buildings[slug]} if slug in shared_buildings else {}),
            }
        )

        manifest_entries.append(
            {
                "slug": slug,
                "name": c["name"],
                "deanery": c.get("deanery", "Archdiocese of Cape Town"),
                "glb": glb_rel,
                "bytes": glb_bytes,
                "nodes": node_names,
                "bbox": bbox,
            }
        )

    manifest_doc = {
        "schemaVersion": 2,
        "texturesDir": "assets/parishes/textures",
        "textures": tex_files,
        "conventions": {
            "units": "1 unit = 1 meter",
            "sanctuary": "-Z",
            "entrance": "+Z",
            "floorY": 0.0,
            "bakedInteractiveFurnitureStripped": True,
        },
        "totalChurches": len(manifest_entries),
        "churches": manifest_entries,
    }
    write_manifest(manifest_doc)

    js_payload = json.dumps(parishes_js, separators=(",", ":"))
    js_content = (
        "'use strict';\n"
        "// Archdiocese of Cape Town (ADCT) parish catalog exported by export-adct-parishes.py.\n"
        "// Footprints derived from OpenStreetMap (ODbL) / satellite footprints in adct_archive/v2_archive.\n"
        f"const ADCT_PARISHES={js_payload};\n"
        "if(typeof module!=='undefined')module.exports={ADCT_PARISHES};\n"
    )
    with open(OUT_JS, "w", encoding="utf-8", newline="\n") as f:
        f.write(js_content)

    print(
        f"Exported {len(parishes_js)} parishes: "
        f"parishes-adct.js={os.path.getsize(OUT_JS)/1024:.1f} KB, "
        f"GLBs={total_glb_bytes/1048576:.2f} MB (avg {total_glb_bytes/len(parishes_js)/1024:.1f} KB)"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(reseat_existing_glbs() if sys.argv[1:] == ["--reseat-crosses"] else main())
