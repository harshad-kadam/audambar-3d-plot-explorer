import json
import math
import os
import random
import bpy
import bmesh
from mathutils import Vector, Matrix

# Paths
WORKSPACE = "/Users/harshad19081998/Antigravity_workspace/Audambar Plotting 3d Website"
LAYOUT_PATH = os.path.join(WORKSPACE, "blender", "site_layout.json")
BLEND_PATH = os.path.join(WORKSPACE, "blender", "audambar_site.blend")
GLB_PATH = os.path.join(WORKSPACE, "apps", "explorer", "public", "models", "audambar_site.glb")
RENDER_PATH = os.path.join(WORKSPACE, "blender", "renders", "audambar_overview.png")
TEMPLE_RENDER = os.path.join(WORKSPACE, "blender", "renders", "audambar_temple.png")
ARCH_RENDER = os.path.join(WORKSPACE, "blender", "renders", "audambar_arch.png")

os.makedirs(os.path.dirname(RENDER_PATH), exist_ok=True)
os.makedirs(os.path.dirname(GLB_PATH), exist_ok=True)

# Coordinate mapping: Three.js (x, y_up, z) -> Blender (x, -z, y_up)
# When exported as glTF with export_yup=True, Blender (x, -z, y) becomes glTF (x, y, z)!
def bpt(x, y_up, z):
    return Vector((float(x), float(-z), float(y_up)))

def clear_scene():
    # Keep MCP addon alive — do NOT call read_factory_settings()
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for col in list(bpy.data.collections):
        bpy.data.collections.remove(col, do_unlink=True)
    for mesh in list(bpy.data.meshes):
        bpy.data.meshes.remove(mesh, do_unlink=True)
    for mat in list(bpy.data.materials):
        bpy.data.materials.remove(mat, do_unlink=True)
    for img in list(bpy.data.images):
        bpy.data.images.remove(img, do_unlink=True)

def make_mat(name, color, roughness=0.75, metallic=0.0, emission=None, emission_strength=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (color[0], color[1], color[2], 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if "Alpha" in bsdf.inputs and alpha < 1.0:
            bsdf.inputs["Alpha"].default_value = alpha
        if emission and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (emission[0], emission[1], emission[2], 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    if alpha < 1.0:
        mat.blend_method = 'BLEND' if hasattr(mat, 'blend_method') else 'HASHED'
    return mat

def link_obj(obj, col):
    col.objects.link(obj)
    return obj

def new_col(name):
    c = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(c)
    return c

def add_box(name, center_three, size_xyz_three, rot_y_rad=0.0, mat=None, col=None):
    # size_xyz_three = (width_x, height_y, depth_z)
    sx, sy, sz = size_xyz_three
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sz, sy), verts=bm.verts)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = bpt(*center_three)
    obj.rotation_euler = (0.0, 0.0, -rot_y_rad)
    if mat:
        obj.data.materials.append(mat)
    return link_obj(obj, col)

def add_ribbon(name, spine_pts, half_width, y_base, thickness, mat, col):
    """Create a smooth solid ribbon along a 2D polyline in Three.js XZ coordinates."""
    bm = bmesh.new()
    n = len(spine_pts)
    top_l, top_r, bot_l, bot_r = [], [], [], []
    for i in range(n):
        p = spine_pts[i]
        p_prev = spine_pts[max(0, i - 1)]
        p_next = spine_pts[min(n - 1, i + 1)]
        tx = p_next["x"] - p_prev["x"]
        tz = p_next["z"] - p_prev["z"]
        l = math.hypot(tx, tz) or 1.0
        tx, tz = tx / l, tz / l
        nx, nz = tz, -tx  # East normal
        pl = bpt(p["x"] - nx * half_width, y_base + thickness, p["z"] - nz * half_width)
        pr = bpt(p["x"] + nx * half_width, y_base + thickness, p["z"] + nz * half_width)
        bl = bpt(p["x"] - nx * half_width, y_base, p["z"] - nz * half_width)
        br = bpt(p["x"] + nx * half_width, y_base, p["z"] + nz * half_width)
        top_l.append(bm.verts.new(pl))
        top_r.append(bm.verts.new(pr))
        bot_l.append(bm.verts.new(bl))
        bot_r.append(bm.verts.new(br))
    for i in range(n - 1):
        bm.faces.new((top_l[i], top_r[i], top_r[i + 1], top_l[i + 1]))
        bm.faces.new((bot_l[i], top_l[i], top_l[i + 1], bot_l[i + 1]))
        bm.faces.new((top_r[i], bot_r[i], bot_r[i + 1], top_r[i + 1]))
    bm.faces.new((bot_l[0], bot_r[0], top_r[0], top_l[0]))
    bm.faces.new((top_l[-1], top_r[-1], bot_r[-1], bot_l[-1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    if mat:
        obj.data.materials.append(mat)
    return link_obj(obj, col)

def main():
    random.seed(42)
    with open(LAYOUT_PATH, "r") as f:
        data = json.load(f)

    clear_scene()
    scene = bpy.context.scene

    # Collections
    col_env = new_col("Environment")
    col_roads = new_col("Roads")
    col_plots = new_col("PlotBordersAndPegs")
    col_arch = new_col("EntranceArch")
    col_temple = new_col("Temple")
    col_lights = new_col("StreetLights")
    col_trees = new_col("Trees")
    col_ctx = new_col("NeighboringContext")

    # Materials (warm earthy Maharashtra / Audambar palette)
    mat_ground = make_mat("GroundEarth", (0.34, 0.28, 0.19), roughness=0.96)
    mat_farm_a = make_mat("FarmGreenA", (0.23, 0.31, 0.15), roughness=0.95)
    mat_farm_b = make_mat("FarmGreenB", (0.31, 0.35, 0.17), roughness=0.95)
    mat_farm_dry = make_mat("FarmDryEarth", (0.43, 0.32, 0.21), roughness=0.96)
    mat_river = make_mat("RiverWater", (0.12, 0.32, 0.42), roughness=0.14, metallic=0.15)
    mat_river_bank = make_mat("RiverBank", (0.39, 0.32, 0.22), roughness=0.95)

    mat_asphalt = make_mat("MainRoadAsphalt", (0.09, 0.095, 0.105), roughness=0.82)
    mat_road_mark = make_mat("RoadWhiteMark", (0.92, 0.90, 0.85), roughness=0.6)
    mat_road_yellow = make_mat("RoadYellowMark", (0.88, 0.68, 0.18), roughness=0.6)
    mat_concrete = make_mat("ConcreteRoad", (0.58, 0.59, 0.58), roughness=0.78)
    mat_kerb = make_mat("ConcreteKerb", (0.76, 0.74, 0.70), roughness=0.8)

    mat_border_white = make_mat("PlotBorderWhite", (0.95, 0.92, 0.87), roughness=0.55)
    mat_peg_white = make_mat("PegWhite", (0.92, 0.90, 0.86), roughness=0.7)
    mat_peg_red = make_mat("PegRed", (0.76, 0.18, 0.12), roughness=0.65)

    mat_sandstone = make_mat("SandstoneCream", (0.88, 0.79, 0.64), roughness=0.68)
    mat_sandstone_dark = make_mat("SandstoneTrim", (0.68, 0.44, 0.22), roughness=0.65)
    mat_gold = make_mat("AudambarGold", (0.83, 0.58, 0.18), roughness=0.25, metallic=0.85)
    mat_saffron = make_mat("TempleSaffron", (0.86, 0.36, 0.08), roughness=0.55)
    mat_plinth = make_mat("TemplePlinth", (0.62, 0.53, 0.42), roughness=0.82)

    mat_pole = make_mat("LightPole", (0.16, 0.18, 0.20), roughness=0.42, metallic=0.75)
    mat_lamp_glow = make_mat("StreetLampGlow", (1.0, 0.86, 0.56), roughness=0.1, emission=(1.0, 0.78, 0.40), emission_strength=4.5)

    mat_trunk = make_mat("TreeTrunk", (0.28, 0.19, 0.12), roughness=0.92)
    mat_leaf_a = make_mat("FoliageGreenA", (0.16, 0.34, 0.14), roughness=0.82)
    mat_leaf_b = make_mat("FoliageGreenB", (0.22, 0.40, 0.16), roughness=0.82)
    mat_leaf_audambar = make_mat("AudambarFoliage", (0.20, 0.38, 0.14), roughness=0.78)

    # Neighboring Pune/Hinjawadi building palettes (from real site videos!)
    mat_bldg_cream = make_mat("BldgCream", (0.84, 0.80, 0.72), roughness=0.82)
    mat_bldg_peach = make_mat("BldgPeach", (0.82, 0.65, 0.54), roughness=0.82)
    mat_bldg_grey = make_mat("BldgGrey", (0.72, 0.73, 0.74), roughness=0.84)
    mat_bldg_trim_y = make_mat("BldgTrimYellow", (0.85, 0.68, 0.24), roughness=0.7)
    mat_bldg_win = make_mat("BldgWindow", (0.14, 0.18, 0.22), roughness=0.22, metallic=0.35)
    mat_tower = make_mat("DistantTower", (0.64, 0.67, 0.70), roughness=0.78)

    # 1. Ground Terrain & Agricultural Patchwork + Southern River
    add_box("BaseGround", (0, -0.35, 0), (1400, 0.7, 1400), mat=mat_ground, col=col_env)

    # Surrounding farm fields (subtle earthy-green patchwork matching satellite map)
    farm_specs = [
        ((-145, -0.02, -40), (140, 0.08, 190), mat_farm_a, 0.29),
        ((-115, -0.02, 130), (130, 0.08, 150), mat_farm_b, 0.29),
        ((150, -0.02, -90), (150, 0.08, 220), mat_farm_b, 0.29),
        ((185, -0.02, 125), (140, 0.08, 180), mat_farm_a, 0.29),
        ((-235, -0.02, 60), (110, 0.08, 280), mat_farm_dry, 0.29),
        ((270, -0.02, 20), (140, 0.08, 320), mat_farm_dry, 0.29),
    ]
    for idx, (pos, sz, m, ang) in enumerate(farm_specs):
        add_box(f"FarmField_{idx}", pos, sz, rot_y_rad=ang, mat=m, col=col_env)

    # Southern water body (river/nala from PMRDA certificate ZC-PU-03A-62B)
    south = data["south"]
    river_pts = []
    for i in range(18):
        t = (i - 8.5) / 8.5
        rx = south["x"] + t * 440.0 + math.sin(t * 2.5) * 28.0
        rz = south["z"] + 88.0 - t * 65.0 + math.cos(t * 2.2) * 18.0
        river_pts.append({"x": rx, "z": rz})
    add_ribbon("SouthernRiverBank", river_pts, 44.0, -0.15, 0.22, mat_river_bank, col_env)
    add_ribbon("SouthernRiverWater", river_pts, 33.0, -0.02, 0.16, mat_river, col_env)

    # 2. Main 18m Black Road (North) — bearing ~79.9°
    mrc = data["mainRoadCenter"]
    mra = data["mainRoadAngleRad"]
    mr_dx, mr_dz = math.sin(mra), -math.cos(mra)
    main_pts = [
        {"x": mrc["x"] - mr_dx * 380, "z": mrc["z"] - mr_dz * 380},
        {"x": mrc["x"] + mr_dx * 380, "z": mrc["z"] + mr_dz * 380},
    ]
    add_ribbon("MainRoad_18m_Black", main_pts, 9.0, 0.0, 0.16, mat_asphalt, col_roads)
    add_ribbon("MainRoad_Kerb_N", [{"x": p["x"] + mr_dz * 9.3, "z": p["z"] - mr_dx * 9.3} for p in main_pts], 0.4, 0.0, 0.26, mat_kerb, col_roads)
    add_ribbon("MainRoad_Kerb_S", [{"x": p["x"] - mr_dz * 9.3, "z": p["z"] + mr_dx * 9.3} for p in main_pts], 0.4, 0.0, 0.26, mat_kerb, col_roads)
    # Center dashed white lines on 18m road
    bm_dash = bmesh.new()
    for d in range(-340, 341, 14):
        cx = mrc["x"] + mr_dx * d
        cz = mrc["z"] + mr_dz * d
        m = Matrix.Translation(bpt(cx, 0.18, cz)) @ Matrix.Rotation(-mra + math.pi / 2, 4, 'Z')
        g = bmesh.ops.create_cube(bm_dash, size=1.0)
        bmesh.ops.scale(bm_dash, vec=(6.5, 0.28, 0.04), verts=g["verts"])
        bmesh.ops.transform(bm_dash, matrix=m, verts=g["verts"])
    mesh_dash = bpy.data.meshes.new("MainRoad_LaneDashes")
    bm_dash.to_mesh(mesh_dash)
    bm_dash.free()
    obj_dash = bpy.data.objects.new("MainRoad_LaneDashes", mesh_dash)
    obj_dash.data.materials.append(mat_road_mark)
    link_obj(obj_dash, col_roads)

    # 3. Internal 6m Light-Grey Concrete Spine Road connecting cleanly to south edge of 18m black road
    spine = data["spine"]
    north = data["north"]
    extended_spine = [
        {"x": north["x"] - north["tx"] * 2.2, "z": north["z"] - north["tz"] * 2.2}
    ] + spine + [
        {"x": south["x"] + south["tx"] * 18.0, "z": south["z"] + south["tz"] * 18.0}
    ]
    add_ribbon("ConcreteSpineRoad_6m", extended_spine, 3.0, 0.0, 0.14, mat_concrete, col_roads)
    # Subtle side kerbs flanking the concrete road
    left_kerb = []
    right_kerb = []
    for i, p in enumerate(extended_spine):
        pp = extended_spine[max(0, i - 1)]
        pn = extended_spine[min(len(extended_spine) - 1, i + 1)]
        tx, tz = pn["x"] - pp["x"], pn["z"] - pp["z"]
        l = math.hypot(tx, tz) or 1.0
        nx, nz = tz / l, -tx / l
        left_kerb.append({"x": p["x"] - nx * 3.16, "z": p["z"] - nz * 3.16})
        right_kerb.append({"x": p["x"] + nx * 3.16, "z": p["z"] + nz * 3.16})
    add_ribbon("ConcreteRoad_Kerb_W", left_kerb, 0.18, 0.0, 0.22, mat_kerb, col_roads)
    add_ribbon("ConcreteRoad_Kerb_E", right_kerb, 0.18, 0.0, 0.22, mat_kerb, col_roads)
    # Subtle turning apron flare connecting spine smoothly into 18m black road
    add_box("EntranceApron", (north["x"] - north["tx"] * 3.5, 0.075, north["z"] - north["tz"] * 3.5), (10.5, 0.14, 9.0), rot_y_rad=north["angleRad"] - math.pi, mat=mat_concrete, col=col_roads)

    # 4. Graceful white lining borders + red-and-white survey demarcation pegs for all 84 plots
    bm_borders = bmesh.new()
    bm_peg_w = bmesh.new()
    bm_peg_r = bmesh.new()
    placed_pegs = set()

    def add_line_bar(p0, p1, width=0.14, height=0.10, y=0.06):
        dx, dz = p1["x"] - p0["x"], p1["z"] - p0["z"]
        length = math.hypot(dx, dz)
        if length < 0.01:
            return
        mx, mz = (p0["x"] + p1["x"]) * 0.5, (p0["z"] + p1["z"]) * 0.5
        ang = math.atan2(-dz, dx)
        g = bmesh.ops.create_cube(bm_borders, size=1.0)
        bmesh.ops.scale(bm_borders, vec=(length + width * 0.5, width, height), verts=g["verts"])
        m = Matrix.Translation(bpt(mx, y + height * 0.5, mz)) @ Matrix.Rotation(ang, 4, 'Z')
        bmesh.ops.transform(bm_borders, matrix=m, verts=g["verts"])

    for plot in data["plots"]:
        c = plot["corners"]
        for k in range(4):
            add_line_bar(c[k], c[(k + 1) % 4], width=0.13, height=0.09, y=0.07)
            px, pz = c[k]["x"], c[k]["z"]
            key = (round(px, 1), round(pz, 1))
            if key not in placed_pegs:
                placed_pegs.add(key)
                # White lower concrete peg
                gw = bmesh.ops.create_cube(bm_peg_w, size=1.0)
                bmesh.ops.scale(bm_peg_w, vec=(0.18, 0.18, 0.42), verts=gw["verts"])
                bmesh.ops.transform(bm_peg_w, matrix=Matrix.Translation(bpt(px, 0.21, pz)), verts=gw["verts"])
                # Red painted top tip (exact match to site videos!)
                gr = bmesh.ops.create_cube(bm_peg_r, size=1.0)
                bmesh.ops.scale(bm_peg_r, vec=(0.19, 0.19, 0.20), verts=gr["verts"])
                bmesh.ops.transform(bm_peg_r, matrix=Matrix.Translation(bpt(px, 0.50, pz)), verts=gr["verts"])

    for b, name, mat in [
        (bm_borders, "PlotWhiteLinings", mat_border_white),
        (bm_peg_w, "SurveyPegs_White", mat_peg_white),
        (bm_peg_r, "SurveyPegs_RedTips", mat_peg_red),
    ]:
        mesh = bpy.data.meshes.new(name)
        b.to_mesh(mesh)
        b.free()
        obj = bpy.data.objects.new(name, mesh)
        obj.data.materials.append(mat)
        link_obj(obj, col_plots)

    # 5. Grand Audambar Entrance Arch & Security Cabin at the 18m main road
    arch_p = data["archPos"]
    arch_ang = north["angleRad"] - math.pi  # align portal perpendicular to spine
    arch_root = bpy.data.objects.new("AudambarEntranceArch", None)
    arch_root.location = bpt(arch_p["x"], 0.0, arch_p["z"])
    arch_root.rotation_euler = (0.0, 0.0, -arch_ang)
    link_obj(arch_root, col_arch)

    def arch_part(name, local_xyz, size_xyz, mat):
        # local_xyz in Three.js-style local space (x=across road, y=up, z=along road)
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=(size_xyz[0], size_xyz[2], size_xyz[1]), verts=bm.verts)
        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        o = bpy.data.objects.new(name, mesh)
        o.location = (local_xyz[0], -local_xyz[2], local_xyz[1])
        o.data.materials.append(mat)
        o.parent = arch_root
        return link_obj(o, col_arch)

    # Left & Right monumental pillars
    for side in (-1, 1):
        px = side * 4.4
        arch_part(f"ArchPillarBase_{side}", (px, 0.45, 0), (1.85, 0.9, 1.85), mat_sandstone_dark)
        arch_part(f"ArchPillar_{side}", (px, 3.6, 0), (1.45, 5.5, 1.45), mat_sandstone)
        arch_part(f"ArchPillarBand_{side}", (px, 5.5, 0), (1.68, 0.32, 1.68), mat_gold)
        arch_part(f"ArchPillarCap_{side}", (px, 6.55, 0), (1.9, 0.45, 1.9), mat_sandstone_dark)
        # Decorative lantern dome atop pillar
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.35, location=(0, 0, 0))
        lantern = bpy.context.active_object
        lantern.name = f"ArchLantern_{side}"
        lantern.location = (px, 0, 7.1)
        lantern.data.materials.append(mat_lamp_glow)
        for c in list(lantern.users_collection):
            c.objects.unlink(lantern)
        lantern.parent = arch_root
        link_obj(lantern, col_arch)

    # Grand overhead beam + arched gold pediment
    arch_part("ArchMainBeam", (0, 6.55, 0), (10.6, 1.25, 1.35), mat_sandstone)
    arch_part("ArchGoldTrimTop", (0, 7.25, 0), (10.9, 0.22, 1.5), mat_gold)
    arch_part("ArchGoldTrimBot", (0, 5.88, 0), (10.7, 0.2, 1.48), mat_gold)
    arch_part("ArchSignPlate_N", (0, 6.55, -0.72), (6.4, 0.85, 0.08), mat_bronze := make_mat("ArchSignBronze", (0.20, 0.12, 0.07), roughness=0.4))
    arch_part("ArchSignPlate_S", (0, 6.55, 0.72), (6.4, 0.85, 0.08), mat_bronze)

    # Curved golden arch crest spanning the signboard
    bpy.ops.mesh.primitive_torus_add(major_radius=2.9, minor_radius=0.14, major_segments=28, minor_segments=10, location=(0, 0, 0))
    crest = bpy.context.active_object
    crest.name = "ArchGoldenCrest"
    crest.rotation_euler = (math.pi / 2, 0, 0)
    crest.scale = (1.0, 0.55, 1.0)
    crest.location = (0, 0, 7.15)
    # Remove lower half vertices for clean arch
    bm_c = bmesh.new()
    bm_c.from_mesh(crest.data)
    to_del = [v for v in bm_c.verts if v.co.y < -0.1]
    bmesh.ops.delete(bm_c, geom=to_del, context='VERTS')
    bm_c.to_mesh(crest.data)
    bm_c.free()
    crest.data.materials.append(mat_gold)
    for c in list(crest.users_collection):
        c.objects.unlink(crest)
    crest.parent = arch_root
    link_obj(crest, col_arch)

    # Security cabin tucked neatly on east flank of arch
    arch_part("SecurityCabinBase", (6.5, 0.15, 1.0), (2.8, 0.3, 2.8), mat_plinth)
    arch_part("SecurityCabinBody", (6.5, 1.55, 1.0), (2.5, 2.5, 2.5), mat_sandstone)
    arch_part("SecurityCabinRoof", (6.5, 2.95, 1.0), (3.1, 0.32, 3.1), mat_sandstone_dark)
    arch_part("SecurityCabinWin_N", (6.5, 1.85, -0.26), (1.7, 1.0, 0.08), mat_bldg_win)
    arch_part("SecurityCabinWin_W", (5.24, 1.85, 1.0), (0.08, 1.0, 1.6), mat_bldg_win)
    arch_part("SecurityCabinGoldTrim", (6.5, 2.75, 1.0), (2.68, 0.12, 2.68), mat_gold)

    # 6. Traditional Indian Temple (Shikhara + Mandap + Kalash + Flag) at SE corner (user pin)
    tp = data["templePos"]
    temple_root = bpy.data.objects.new("AudambarTemple", None)
    temple_root.location = bpt(tp["x"], 0.0, tp["z"])
    temple_root.rotation_euler = (0.0, 0.0, -(south["angleRad"] - math.pi))
    link_obj(temple_root, col_temple)

    def tpart(name, local_xyz, size_xyz, mat):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=(size_xyz[0], size_xyz[2], size_xyz[1]), verts=bm.verts)
        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        o = bpy.data.objects.new(name, mesh)
        o.location = (local_xyz[0], -local_xyz[2], local_xyz[1])
        o.data.materials.append(mat)
        o.parent = temple_root
        return link_obj(o, col_temple)

    # Landscaped octagonal/square stone plaza & stepped plinth
    tpart("TemplePlaza", (0, 0.12, 0), (14.0, 0.24, 14.0), mat_plinth)
    tpart("TemplePlinth1", (0, 0.45, 0), (9.8, 0.46, 10.6), mat_sandstone_dark)
    tpart("TemplePlinth2", (0, 0.90, 0), (8.6, 0.46, 9.4), mat_sandstone)
    # Front entrance steps facing NW/road
    for st in range(4):
        tpart(f"TempleStep_{st}", (0, 0.22 + st * 0.22, -5.8 + st * 0.45), (3.4, 0.22, 0.55), mat_sandstone)
    # Sanctum (Garbhagriha)
    tpart("Garbhagriha", (0, 3.1, 1.4), (5.6, 4.0, 5.6), mat_sandstone)
    tpart("GarbhagrihaCornice", (0, 5.2, 1.4), (6.3, 0.35, 6.3), mat_sandstone_dark)
    tpart("GarbhagrihaDoor", (0, 2.3, -1.42), (1.8, 2.5, 0.12), mat_gold)
    # Mandap (pillared porch)
    for sx in (-2.5, 2.5):
        for sz in (-4.0, -1.8):
            tpart(f"MandapPillar_{sx}_{sz}", (sx, 2.75, sz), (0.48, 3.3, 0.48), mat_sandstone_dark)
            tpart(f"MandapPillarBand_{sx}_{sz}", (sx, 4.15, sz), (0.62, 0.28, 0.62), mat_gold)
    tpart("MandapRoof", (0, 4.55, -2.9), (6.0, 0.42, 3.5), mat_sandstone)
    tpart("MandapDomeBase", (0, 4.95, -2.9), (4.4, 0.4, 2.6), mat_sandstone_dark)
    # Tiered Nagara Shikhara spire (tapered stacked tiers -> iconic silhouette!)
    tiers = [
        (5.45, 5.2, 0.9),
        (6.35, 4.5, 0.95),
        (7.30, 3.8, 0.95),
        (8.25, 3.0, 0.95),
        (9.15, 2.2, 0.9),
        (10.0, 1.4, 0.8),
    ]
    for i, (ty, w, h) in enumerate(tiers):
        tpart(f"ShikharaTier_{i}", (0, ty, 1.4), (w, h, w), mat_sandstone if i % 2 == 0 else mat_sandstone_dark)
    # Amalaka disc + Golden Kalash + Saffron Flag
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=1.05, depth=0.38, location=(0, -1.4, 10.6))
    ama = bpy.context.active_object
    ama.name = "TempleAmalaka"
    ama.data.materials.append(mat_sandstone_dark)
    for c in list(ama.users_collection):
        c.objects.unlink(ama)
    ama.parent = temple_root
    link_obj(ama, col_temple)

    bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=10, radius=0.45, location=(0, -1.4, 11.2))
    kal = bpy.context.active_object
    kal.name = "TempleKalash"
    kal.scale = (1.0, 1.0, 1.35)
    kal.data.materials.append(mat_gold)
    for c in list(kal.users_collection):
        c.objects.unlink(kal)
    kal.parent = temple_root
    link_obj(kal, col_temple)

    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.05, depth=2.6, location=(0, -1.4, 12.7))
    pole_f = bpy.context.active_object
    pole_f.name = "TempleFlagPole"
    pole_f.data.materials.append(mat_gold)
    for c in list(pole_f.users_collection):
        c.objects.unlink(pole_f)
    pole_f.parent = temple_root
    link_obj(pole_f, col_temple)

    tpart("TempleFlag", (0.75, 13.45, 1.4), (1.45, 0.85, 0.06), mat_saffron)

    # 7. Street Lights along the concrete spine road (merged geometry + glowing lamps)
    bm_poles = bmesh.new()
    bm_lamps = bmesh.new()
    for lt in data["lights"]:
        lx, lz = lt["x"], lt["z"]
        side_sign = -1.0 if lt["side"] == "east" else 1.0  # arm leans inward over concrete road
        nx, nz = lt["nx"], lt["nz"]
        # Vertical pole
        gp = bmesh.ops.create_cone(bm_poles, cap_ends=True, cap_tris=False, segments=8, radius1=0.11, radius2=0.07, depth=6.2)
        bmesh.ops.transform(bm_poles, matrix=Matrix.Translation(bpt(lx, 3.1, lz)), verts=gp["verts"])
        # Base plinth
        gb = bmesh.ops.create_cone(bm_poles, cap_ends=True, cap_tris=False, segments=8, radius1=0.22, radius2=0.16, depth=0.55)
        bmesh.ops.transform(bm_poles, matrix=Matrix.Translation(bpt(lx, 0.275, lz)), verts=gb["verts"])
        # Arm reaching over road
        ax = lx + nx * side_sign * 0.9
        az = lz + nz * side_sign * 0.9
        arm_ang = math.atan2(-nz, nx)
        ga = bmesh.ops.create_cube(bm_poles, size=1.0)
        bmesh.ops.scale(bm_poles, vec=(1.9, 0.09, 0.09), verts=ga["verts"])
        bmesh.ops.transform(bm_poles, matrix=Matrix.Translation(bpt(ax, 6.1, az)) @ Matrix.Rotation(arm_ang, 4, 'Z'), verts=ga["verts"])
        # Warm glowing LED luminaire head
        hx = lx + nx * side_sign * 1.65
        hz = lz + nz * side_sign * 1.65
        gl = bmesh.ops.create_cube(bm_lamps, size=1.0)
        bmesh.ops.scale(bm_lamps, vec=(0.55, 0.28, 0.14), verts=gl["verts"])
        bmesh.ops.transform(bm_lamps, matrix=Matrix.Translation(bpt(hx, 6.02, hz)) @ Matrix.Rotation(arm_ang, 4, 'Z'), verts=gl["verts"])

    for b, name, mat in [
        (bm_poles, "StreetLightPoles", mat_pole),
        (bm_lamps, "StreetLightBulbs", mat_lamp_glow),
    ]:
        mesh = bpy.data.meshes.new(name)
        b.to_mesh(mesh)
        b.free()
        obj = bpy.data.objects.new(name, mesh)
        obj.data.materials.append(mat)
        link_obj(obj, col_lights)

    # 8. Trees (Sacred Audambar tree beside temple + natural roadside & surrounding trees)
    bm_trunks = bmesh.new()
    bm_leaves_a = bmesh.new()
    bm_leaves_b = bmesh.new()

    def add_tree(x, z, scale=1.0, hero=False):
        h_trunk = (3.6 if hero else random.uniform(2.3, 3.8)) * scale
        r_base = (0.52 if hero else random.uniform(0.20, 0.34)) * scale
        gt = bmesh.ops.create_cone(bm_trunks, cap_ends=True, cap_tris=False, segments=7, radius1=r_base, radius2=r_base * 0.55, depth=h_trunk)
        bmesh.ops.transform(bm_trunks, matrix=Matrix.Translation(bpt(x, h_trunk * 0.5, z)), verts=gt["verts"])
        # Multi-lobed organic canopy
        blobs = 7 if hero else 3
        target = bm_leaves_a if (hero or random.random() < 0.55) else bm_leaves_b
        for b_i in range(blobs):
            ox = (0.0 if b_i == 0 else random.uniform(-1.9, 1.9)) * scale
            oz = (0.0 if b_i == 0 else random.uniform(-1.9, 1.9)) * scale
            oy = h_trunk + (1.3 if b_i == 0 else random.uniform(0.1, 1.5)) * scale
            rad = (2.6 if hero and b_i == 0 else random.uniform(1.3, 2.2)) * scale
            gs = bmesh.ops.create_icosphere(target, subdivisions=2 if hero else 1, radius=rad)
            bmesh.ops.scale(target, vec=(1.12, 1.05, 0.78), verts=gs["verts"])
            bmesh.ops.transform(target, matrix=Matrix.Translation(bpt(x + ox, oy, z + oz)), verts=gs["verts"])

    # Hero sacred Audambar tree framing the east/back flank of the temple plaza (never blocking front facade!)
    add_tree(tp["x"] + 9.5, tp["z"] - 3.5, scale=1.55, hero=True)
    add_tree(tp["x"] + 8.5, tp["z"] + 7.0, scale=1.15, hero=False)
    add_tree(tp["x"] - 8.5, tp["z"] + 6.5, scale=1.1, hero=False)

    # Entrance framing trees flanking the 18m main road
    add_tree(north["x"] - north["nx"] * 12.5 - north["tx"] * 4.5, north["z"] - north["nz"] * 12.5 - north["tz"] * 4.5, scale=1.25)
    add_tree(north["x"] + north["nx"] * 12.5 - north["tx"] * 4.5, north["z"] + north["nz"] * 12.5 - north["tz"] * 4.5, scale=1.2)

    # Lush roadside trees softly behind plot outer boundaries & surrounding fields (keeping plot pads completely clear!)
    for idx in range(0, len(spine), 4):
        sp = spine[idx]
        if idx < 3:
            continue
        p_next = spine[min(len(spine) - 1, idx + 1)]
        p_prev = spine[max(0, idx - 1)]
        tx, tz = p_next["x"] - p_prev["x"], p_next["z"] - p_prev["z"]
        l = math.hypot(tx, tz) or 1.0
        nx, nz = tz / l, -tx / l
        # East side behind plot boundary
        if random.random() < 0.7:
            lat = 23.5 + random.uniform(0.0, 12.0)
            add_tree(sp["x"] + nx * lat, sp["z"] + nz * lat, scale=random.uniform(0.85, 1.35))
        # West side behind plot boundary
        if random.random() < 0.7:
            lat = -(23.5 + random.uniform(0.0, 14.0))
            add_tree(sp["x"] + nx * lat, sp["z"] + nz * lat, scale=random.uniform(0.85, 1.35))

    # Extra riverbank greenery south of corridor
    for rp in river_pts[2:-2]:
        add_tree(rp["x"] + random.uniform(-10, 10), rp["z"] - 40 + random.uniform(-8, 8), scale=random.uniform(1.0, 1.5))

    for b, name, mat in [
        (bm_trunks, "TreeTrunks", mat_trunk),
        (bm_leaves_a, "TreeCanopies_A", mat_leaf_a),
        (bm_leaves_b, "TreeCanopies_B", mat_leaf_b),
    ]:
        mesh = bpy.data.meshes.new(name)
        b.to_mesh(mesh)
        b.free()
        if "Canopies" in name:
            for poly in mesh.polygons:
                poly.use_smooth = True
        obj = bpy.data.objects.new(name, mesh)
        obj.data.materials.append(mat)
        link_obj(obj, col_trees)

    # 9. Neighboring Maan / Hinjawadi 3–4 storey buildings (subtle context matching site videos!)
    bm_bc = bmesh.new()
    bm_bp = bmesh.new()
    bm_bg = bmesh.new()
    bm_bt = bmesh.new()
    bm_bw = bmesh.new()
    bm_tw = bmesh.new()

    def add_local_building(x, z, w, d, h, ang, target_bm, add_yellow_trim=False):
        m = Matrix.Translation(bpt(x, h * 0.5, z)) @ Matrix.Rotation(-ang, 4, 'Z')
        g = bmesh.ops.create_cube(target_bm, size=1.0)
        bmesh.ops.scale(target_bm, vec=(w, d, h), verts=g["verts"])
        bmesh.ops.transform(target_bm, matrix=m, verts=g["verts"])
        # Rooftop parapet slab
        gp = bmesh.ops.create_cube(target_bm, size=1.0)
        bmesh.ops.scale(target_bm, vec=(w + 0.4, d + 0.4, 0.45), verts=gp["verts"])
        bmesh.ops.transform(target_bm, matrix=Matrix.Translation(bpt(x, h + 0.2, z)) @ Matrix.Rotation(-ang, 4, 'Z'), verts=gp["verts"])
        # Crisp window strips on BOTH front/back AND left/right facades
        floors = max(2, int(h // 3.2))
        for fl in range(floors):
            fy = 2.1 + fl * 3.1
            if fy > h - 1.1:
                continue
            for sx_f, sz_f in [(w + 0.14, d * 0.62), (w * 0.62, d + 0.14)]:
                gw = bmesh.ops.create_cube(bm_bw, size=1.0)
                bmesh.ops.scale(bm_bw, vec=(sx_f, sz_f, 1.05), verts=gw["verts"])
                bmesh.ops.transform(bm_bw, matrix=Matrix.Translation(bpt(x, fy, z)) @ Matrix.Rotation(-ang, 4, 'Z'), verts=gw["verts"])
            if add_yellow_trim:
                for sx_f, sz_f in [(w + 0.24, d * 0.68), (w * 0.68, d + 0.24)]:
                    gy = bmesh.ops.create_cube(bm_bt, size=1.0)
                    bmesh.ops.scale(bm_bt, vec=(sx_f, sz_f, 1.28), verts=gy["verts"])
                    bmesh.ops.transform(bm_bt, matrix=Matrix.Translation(bpt(x, fy, z)) @ Matrix.Rotation(-ang, 4, 'Z'), verts=gy["verts"])

    # North across the 18m black road (set cleanly behind the road so the Entrance Arch has an open view!)
    for idx, off_x in enumerate([-46, -18, 22, 52, -78, 84]):
        bx = mrc["x"] + mr_dx * off_x - north["tx"] * 30.0
        bz = mrc["z"] + mr_dz * off_x - north["tz"] * 30.0
        bm_pick = [bm_bp, bm_bc, bm_bg, bm_bc][idx % 4]
        add_local_building(bx, bz, random.uniform(11, 15), random.uniform(9.5, 13), random.uniform(10.5, 15.5), mra, bm_pick, add_yellow_trim=(idx == 1))

    # Flanking Maan residential houses along East & West corridors (set generously back!)
    for s_idx in [5, 14, 24, 34, 48, 58, 68]:
        sp = spine[s_idx]
        p_next = spine[min(len(spine) - 1, s_idx + 1)]
        p_prev = spine[max(0, s_idx - 1)]
        tx, tz = p_next["x"] - p_prev["x"], p_next["z"] - p_prev["z"]
        l = math.hypot(tx, tz) or 1.0
        nx, nz = tz / l, -tx / l
        ang = math.atan2(tx, -tz)
        if s_idx % 2 == 1 or s_idx in (14, 34, 58):
            lat = 36.0 + random.uniform(6, 20)
            add_local_building(sp["x"] + nx * lat, sp["z"] + nz * lat, random.uniform(10, 15), random.uniform(10, 14), random.uniform(9.5, 13.5), ang, random.choice([bm_bc, bm_bp, bm_bg]), add_yellow_trim=(s_idx == 14))
        if s_idx in (5, 24, 48, 68):
            lat = -(38.0 + random.uniform(8, 22))
            add_local_building(sp["x"] + nx * lat, sp["z"] + nz * lat, random.uniform(10, 15), random.uniform(10, 14), random.uniform(8.5, 14.0), ang, random.choice([bm_bc, bm_bg]), add_yellow_trim=(s_idx == 24))

    # Subtle distant Hinjawadi skyline towers far on the horizon
    for tx, tz, th in [(-240, -290, 52), (-185, -310, 44), (210, -275, 48), (275, -240, 38), (-290, 180, 40)]:
        gt = bmesh.ops.create_cube(bm_tw, size=1.0)
        bmesh.ops.scale(bm_tw, vec=(24, 20, th), verts=gt["verts"])
        bmesh.ops.transform(bm_tw, matrix=Matrix.Translation(bpt(tx, th * 0.5, tz)), verts=gt["verts"])

    for b, name, mat in [
        (bm_bc, "NeighborBuildings_Cream", mat_bldg_cream),
        (bm_bp, "NeighborBuildings_Peach", mat_bldg_peach),
        (bm_bg, "NeighborBuildings_Grey", mat_bldg_grey),
        (bm_bt, "NeighborBuildings_YellowTrim", mat_bldg_trim_y),
        (bm_bw, "NeighborBuildings_Windows", mat_bldg_win),
        (bm_tw, "DistantHinjawadiTowers", mat_tower),
    ]:
        mesh = bpy.data.meshes.new(name)
        b.to_mesh(mesh)
        b.free()
        obj = bpy.data.objects.new(name, mesh)
        obj.data.materials.append(mat)
        link_obj(obj, col_ctx)

    # Preview Lighting & Cameras (not exported to GLB)
    world = bpy.data.worlds.new("AudambarWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.76, 0.84, 0.94, 1.0)
        bg.inputs["Strength"].default_value = 0.85

    sun_data = bpy.data.lights.new("SunKey", type='SUN')
    sun_data.energy = 3.2
    sun_data.color = (1.0, 0.94, 0.84)
    sun_obj = bpy.data.objects.new("SunKey", sun_data)
    sun_obj.rotation_euler = (math.radians(48), math.radians(15), math.radians(38))
    scene.collection.objects.link(sun_obj)

    def make_cam(name, loc_three, look_three, lens=32):
        cam_data = bpy.data.cameras.new(name)
        cam_data.lens = lens
        cam_data.clip_end = 2500
        cam_obj = bpy.data.objects.new(name, cam_data)
        cam_obj.location = bpt(*loc_three)
        direction = bpt(*look_three) - cam_obj.location
        cam_obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
        scene.collection.objects.link(cam_obj)
        return cam_obj

    cam_overview = make_cam("OverviewCam", (-145, 130, -345), (20, 0, 35), lens=32)
    cam_arch = make_cam("ArchCam", (arch_p["x"] - north["tx"] * 24 - north["nx"] * 8, 7.5, arch_p["z"] - north["tz"] * 24 - north["nz"] * 8), (arch_p["x"], 4.0, arch_p["z"]), lens=34)
    cam_temple = make_cam("TempleCam", (tp["x"] - 22, 10, tp["z"] - 24), (tp["x"], 5.2, tp["z"]), lens=36)
    scene.camera = cam_overview

    # Save .blend file
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)

    # Export ONLY mesh geometry collections to optimized GLB (no lights/cameras)
    bpy.ops.object.select_all(action='DESELECT')
    export_cols = [col_env, col_roads, col_plots, col_arch, col_temple, col_lights, col_trees, col_ctx]
    for col in export_cols:
        for obj in col.objects:
            if obj.type == 'MESH':
                obj.select_set(True)

    bpy.ops.export_scene.gltf(
        filepath=GLB_PATH,
        use_selection=True,
        export_format='GLB',
        export_yup=True,
        export_apply=False,
        export_materials='EXPORT',
    )

    # Render fast EEVEE preview stills for visual verification
    scene.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in [e.identifier for e in scene.render.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE'
    scene.render.resolution_x = 960
    scene.render.resolution_y = 540
    scene.render.image_settings.file_format = 'PNG'

    for cam, out in [(cam_overview, RENDER_PATH), (cam_arch, ARCH_RENDER), (cam_temple, TEMPLE_RENDER)]:
        scene.camera = cam
        scene.render.filepath = out
        bpy.ops.render.render(write_still=True)

    glb_kb = round(os.path.getsize(GLB_PATH) / 1024, 1)
    return {"status": "ok", "glb_kb": glb_kb, "blend": BLEND_PATH, "renders": [RENDER_PATH, ARCH_RENDER, TEMPLE_RENDER]}

result = main()
