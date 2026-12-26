import json
import math
import os
import random
import bpy
import bmesh
from mathutils import Vector, Matrix

WORKSPACE = "/Users/harshad19081998/Antigravity_workspace/Audambar Plotting 3d Website"
LAYOUT_PATH = os.path.join(WORKSPACE, "blender", "site_layout.json")
TEX_DIR = os.path.join(WORKSPACE, "blender", "textures")
BLEND_PATH = os.path.join(WORKSPACE, "blender", "audambar_site.blend")
GLB_PATH = os.path.join(WORKSPACE, "apps", "explorer", "public", "models", "audambar_site.glb")
RENDER_OVERVIEW = os.path.join(WORKSPACE, "blender", "renders", "audambar_overview.png")
RENDER_TEMPLE = os.path.join(WORKSPACE, "blender", "renders", "audambar_temple.png")
RENDER_ARCH = os.path.join(WORKSPACE, "blender", "renders", "audambar_arch.png")
RENDER_SOUTH = os.path.join(WORKSPACE, "blender", "renders", "audambar_south_river.png")

os.makedirs(os.path.dirname(RENDER_OVERVIEW), exist_ok=True)
os.makedirs(os.path.dirname(GLB_PATH), exist_ok=True)

# Three.js (x, y_up, z) -> Blender (x, -z, y_up); glTF export_yup=True maps back to (x, y, z)
def bpt(x, y_up, z):
    return Vector((float(x), float(-z), float(y_up)))

def clear_scene():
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

def load_img(filename):
    path = os.path.join(TEX_DIR, filename)
    img = bpy.data.images.load(path, check_existing=True)
    img.pack()
    return img

def make_mat(name, color, roughness=0.78, metallic=0.0, emission=None, emission_strength=0.0, tex_file=None, tint=None):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if tex_file:
            tex = nt.nodes.new("ShaderNodeTexImage")
            tex.image = load_img(tex_file)
            if tint:
                mix = nt.nodes.new("ShaderNodeMix")
                mix.data_type = 'RGBA'
                mix.blend_type = 'MULTIPLY'
                mix.inputs["Factor"].default_value = 0.85
                mix.inputs["B"].default_value = (tint[0], tint[1], tint[2], 1.0)
                nt.links.new(tex.outputs["Color"], mix.inputs["A"])
                nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
            else:
                nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        else:
            bsdf.inputs["Base Color"].default_value = (color[0], color[1], color[2], 1.0)
        if emission and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (emission[0], emission[1], emission[2], 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat

def new_col(name):
    c = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(c)
    return c

def link_obj(obj, col):
    col.objects.link(obj)
    return obj

def apply_box_uv(bm, scale=0.08):
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in f.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                loop[uv_layer].uv = (co.x * scale, co.y * scale)
            elif ax >= ay:
                loop[uv_layer].uv = (co.y * scale, co.z * scale)
            else:
                loop[uv_layer].uv = (co.x * scale, co.z * scale)

def add_box(name, center_three, size_xyz_three, rot_y_rad=0.0, mat=None, col=None, uv_scale=0.08):
    sx, sy, sz = size_xyz_three
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sz, sy), verts=bm.verts)
    apply_box_uv(bm, scale=uv_scale)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = bpt(*center_three)
    obj.rotation_euler = (0.0, 0.0, -rot_y_rad)
    if mat:
        obj.data.materials.append(mat)
    return link_obj(obj, col)

def add_ribbon(name, spine_pts, half_width, y_base, thickness, mat, col, uv_u=1.0, uv_v_scale=0.06):
    """Smooth solid ribbon with continuous road-aligned UVs along a 2D polyline in Three.js XZ."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()
    n = len(spine_pts)
    top_l, top_r, bot_l, bot_r = [], [], [], []
    cum_s = [0.0]
    for i in range(1, n):
        cum_s.append(cum_s[-1] + math.hypot(spine_pts[i]["x"] - spine_pts[i-1]["x"], spine_pts[i]["z"] - spine_pts[i-1]["z"]))
    for i in range(n):
        p = spine_pts[i]
        p_prev = spine_pts[max(0, i - 1)]
        p_next = spine_pts[min(n - 1, i + 1)]
        tx = p_next["x"] - p_prev["x"]
        tz = p_next["z"] - p_prev["z"]
        l = math.hypot(tx, tz) or 1.0
        tx, tz = tx / l, tz / l
        nx, nz = tz, -tx
        pl = bpt(p["x"] - nx * half_width, y_base + thickness, p["z"] - nz * half_width)
        pr = bpt(p["x"] + nx * half_width, y_base + thickness, p["z"] + nz * half_width)
        bl = bpt(p["x"] - nx * half_width, y_base, p["z"] - nz * half_width)
        br = bpt(p["x"] + nx * half_width, y_base, p["z"] + nz * half_width)
        top_l.append(bm.verts.new(pl))
        top_r.append(bm.verts.new(pr))
        bot_l.append(bm.verts.new(bl))
        bot_r.append(bm.verts.new(br))
    for i in range(n - 1):
        v0 = cum_s[i] * uv_v_scale
        v1 = cum_s[i + 1] * uv_v_scale
        ft = bm.faces.new((top_l[i], top_r[i], top_r[i + 1], top_l[i + 1]))
        uvs = [(0.0, v0), (uv_u, v0), (uv_u, v1), (0.0, v1)]
        for lp, uv in zip(ft.loops, uvs):
            lp[uv_layer].uv = uv
        fl = bm.faces.new((bot_l[i], top_l[i], top_l[i + 1], bot_l[i + 1]))
        fr = bm.faces.new((top_r[i], bot_r[i], bot_r[i + 1], top_r[i + 1]))
        for fside in (fl, fr):
            for lp in fside.loops:
                lp[uv_layer].uv = (0.2, v0)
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

    col_env = new_col("Environment")
    col_roads = new_col("Roads")
    col_plots = new_col("PlotBordersAndPegs")
    col_arch = new_col("EntranceArch")
    col_temple = new_col("Temple")
    col_lights = new_col("StreetLights")
    col_trees = new_col("Trees")
    col_ctx = new_col("NeighboringContext")

    # Textured PBR Materials
    mat_ground = make_mat("GroundEarth", (0.48, 0.42, 0.30), roughness=0.95, tex_file="tex_ground.jpg")
    mat_farm_a = make_mat("FarmGreenA", (0.28, 0.38, 0.19), roughness=0.94, tex_file="tex_farm_green.jpg")
    mat_meadow = make_mat("MeadowGrass", (0.32, 0.40, 0.21), roughness=0.95, tex_file="tex_meadow.jpg")
    mat_farm_b = make_mat("FarmGreenB", (0.36, 0.42, 0.21), roughness=0.94, tex_file="tex_farm_green.jpg", tint=(1.12, 1.05, 0.86))
    mat_farm_dry = make_mat("FarmDryEarth", (0.50, 0.38, 0.25), roughness=0.96, tex_file="tex_farm_dry.jpg")
    mat_river = make_mat("RiverWater", (0.12, 0.33, 0.44), roughness=0.14, metallic=0.18, tex_file="tex_water.jpg")
    mat_river_bank = make_mat("RiverBank", (0.35, 0.38, 0.22), roughness=0.96, tex_file="tex_ground.jpg", tint=(0.76, 0.86, 0.62))
    mat_boulder = make_mat("RiverBoulder", (0.44, 0.41, 0.37), roughness=0.9)

    mat_asphalt = make_mat("MainRoadAsphalt", (0.14, 0.15, 0.16), roughness=0.84, tex_file="tex_asphalt.jpg")
    mat_shoulder = make_mat("RoadShoulder", (0.48, 0.38, 0.27), roughness=0.96, tex_file="tex_ground.jpg", tint=(1.05, 0.90, 0.74))
    mat_road_mark = make_mat("RoadWhiteMark", (0.94, 0.92, 0.86), roughness=0.62)
    mat_road_yellow = make_mat("RoadYellowMark", (0.90, 0.70, 0.16), roughness=0.6)
    mat_concrete = make_mat("ConcreteRoad", (0.65, 0.66, 0.64), roughness=0.80, tex_file="tex_concrete.jpg")
    mat_kerb = make_mat("ConcreteKerb", (0.78, 0.76, 0.72), roughness=0.82)

    mat_border_white = make_mat("PlotBorderWhite", (0.96, 0.93, 0.88), roughness=0.58)
    mat_peg_white = make_mat("PegWhite", (0.93, 0.91, 0.87), roughness=0.72)
    mat_peg_red = make_mat("PegRed", (0.80, 0.18, 0.11), roughness=0.62)

    mat_sandstone = make_mat("SandstoneCream", (0.89, 0.81, 0.67), roughness=0.72, tex_file="tex_sandstone.jpg")
    mat_sandstone_dark = make_mat("SandstoneTrim", (0.68, 0.45, 0.24), roughness=0.68, tex_file="tex_sandstone.jpg", tint=(0.82, 0.62, 0.44))
    mat_terracotta = make_mat("Terracotta", (0.70, 0.32, 0.20), roughness=0.76)
    mat_gold = make_mat("AudambarGold", (0.86, 0.62, 0.19), roughness=0.22, metallic=0.88)
    mat_saffron = make_mat("TempleSaffron", (0.92, 0.38, 0.08), roughness=0.52)
    mat_plinth = make_mat("TemplePlinth", (0.64, 0.56, 0.45), roughness=0.84, tex_file="tex_sandstone.jpg", tint=(0.76, 0.72, 0.66))
    mat_walkway = make_mat("StoneWalkway", (0.76, 0.71, 0.62), roughness=0.82, tex_file="tex_concrete.jpg", tint=(1.08, 0.98, 0.84))
    mat_bronze = make_mat("ArchSignBronze", (0.19, 0.11, 0.06), roughness=0.38, metallic=0.25)

    mat_pole = make_mat("LightPole", (0.17, 0.19, 0.22), roughness=0.38, metallic=0.78)
    mat_lamp_glow = make_mat("StreetLampGlow", (1.0, 0.88, 0.58), roughness=0.1, emission=(1.0, 0.80, 0.42), emission_strength=5.0)
    mat_diya_glow = make_mat("TempleDiyaGlow", (1.0, 0.76, 0.32), roughness=0.1, emission=(1.0, 0.65, 0.20), emission_strength=5.5)

    mat_trunk = make_mat("TreeTrunk", (0.28, 0.19, 0.12), roughness=0.92)
    mat_leaf_a = make_mat("FoliageGreenA", (0.16, 0.36, 0.13), roughness=0.84)
    mat_leaf_b = make_mat("FoliageGreenB", (0.24, 0.42, 0.16), roughness=0.84)
    mat_leaf_c = make_mat("FoliageGreenC", (0.13, 0.29, 0.12), roughness=0.85)
    mat_shrub = make_mat("ShrubGreen", (0.19, 0.41, 0.15), roughness=0.84)

    # Authentic Pune / Maan / Hinjawadi stucco building palette
    mat_bldg_cream = make_mat("BldgCream", (0.88, 0.84, 0.76), roughness=0.85, tex_file="tex_plaster.jpg")
    mat_bldg_white = make_mat("BldgWhite", (0.94, 0.94, 0.92), roughness=0.82, tex_file="tex_plaster.jpg", tint=(1.05, 1.05, 1.04))
    mat_bldg_peach = make_mat("BldgPeach", (0.87, 0.68, 0.56), roughness=0.84, tex_file="tex_plaster.jpg", tint=(1.02, 0.80, 0.66))
    mat_bldg_terracotta = make_mat("BldgTerracotta", (0.76, 0.36, 0.24), roughness=0.82, tex_file="tex_plaster.jpg", tint=(0.90, 0.44, 0.30))
    mat_bldg_teal = make_mat("BldgTealBlue", (0.14, 0.30, 0.38), roughness=0.72)
    mat_bldg_slate = make_mat("BldgSlateBlue", (0.28, 0.34, 0.42), roughness=0.76)
    mat_bldg_grey = make_mat("BldgGrey", (0.64, 0.65, 0.66), roughness=0.86, tex_file="tex_plaster.jpg", tint=(0.76, 0.78, 0.80))
    mat_bldg_sage = make_mat("BldgSage", (0.68, 0.77, 0.66), roughness=0.85, tex_file="tex_plaster.jpg", tint=(0.80, 0.90, 0.78))
    mat_bldg_rcc = make_mat("BldgRawRCC", (0.48, 0.47, 0.45), roughness=0.92)
    mat_bldg_trim_y = make_mat("BldgTrimYellow", (0.90, 0.72, 0.20), roughness=0.68)
    mat_bldg_trim_t = make_mat("BldgTrimTerracotta", (0.68, 0.30, 0.20), roughness=0.72)
    mat_bldg_win = make_mat("BldgWindow", (0.12, 0.17, 0.23), roughness=0.18, metallic=0.45)
    mat_bldg_win_lit = make_mat("BldgWindowLit", (1.0, 0.85, 0.56), roughness=0.2, emission=(1.0, 0.78, 0.40), emission_strength=2.2)
    mat_tank_black = make_mat("WaterTankBlack", (0.09, 0.10, 0.11), roughness=0.45)
    mat_tank_white = make_mat("WaterTankWhite", (0.92, 0.92, 0.90), roughness=0.42)
    mat_tower = make_mat("DistantTower", (0.76, 0.78, 0.82), roughness=0.76, tex_file="tex_plaster.jpg")
    mat_hill = make_mat("SahyadriHill", (0.28, 0.34, 0.24), roughness=0.98)
    mat_hill_far = make_mat("SahyadriHillFar", (0.35, 0.40, 0.32), roughness=0.99)

    south = data["south"]
    north = data["north"]
    spine = data["spine"]
    max_plot_z = max(c["z"] for p in data["plots"] for c in p["corners"])

    # 1. Ground Terrain & Agricultural Patchwork
    add_box("BaseGround", (0, -0.35, 20), (1600, 0.7, 1600), mat=mat_ground, col=col_env, uv_scale=0.018)

    farm_specs = [
        ((-145, -0.01, -55), (150, 0.06, 210), mat_farm_a, 0.29),
        ((-105, -0.01, 145), (140, 0.06, 175), mat_farm_b, 0.29),
        ((155, -0.01, -85), (160, 0.06, 225), mat_farm_b, 0.29),
        ((195, -0.01, 130), (150, 0.06, 185), mat_farm_a, 0.29),
        ((-255, -0.01, 55), (130, 0.06, 320), mat_farm_dry, 0.29),
        ((290, -0.01, 35), (150, 0.06, 340), mat_farm_dry, 0.29),
        # Lush open natural grass meadow buffer clearly separating plots+temple from the river!
        ((60, -0.005, max_plot_z + 30.0), (520, 0.05, 58), mat_meadow, 0.04),
    ]
    for idx, (pos, sz, m, ang) in enumerate(farm_specs):
        add_box(f"FarmField_{idx}", pos, sz, rot_y_rad=ang, mat=m, col=col_env, uv_scale=0.03)

    # 2. Southern River (Mula River, gentle SW->NE angle from Image 3, safely >=42m south of plots+temple!)
    river_pts = []
    for i in range(28):
        t = (i - 13.5) / 13.5  # -1..+1
        rx = south["x"] + t * 620.0
        # Slight natural SW->NE slope keeping the closest meander strictly south of the 45m buffer
        rz = max_plot_z + 102.0 + math.sin(t * 2.0 + 0.5) * 14.0 - t * 52.0
        river_pts.append({"x": rx, "z": rz})
    add_ribbon("SouthernRiverBank", river_pts, 46.0, -0.14, 0.20, mat_river_bank, col_env, uv_u=2.0, uv_v_scale=0.025)
    add_ribbon("SouthernRiverWater", river_pts, 30.0, -0.01, 0.14, mat_river, col_env, uv_u=1.0, uv_v_scale=0.03)

    # Precompute main 18m Thakar Nagar Rd geometry (used by both road and Mahalunge-Maan connector)
    mrc = data["mainRoadCenter"]
    mra = data["mainRoadAngleRad"]
    mr_dx, mr_dz = math.sin(mra), -math.cos(mra)

    # Time Square Bridge + Mahalunge-Maan connecting road (seen on Image 3 east of plotting!)
    bridge_x = south["x"] + 210.0
    bridge_idx = min(range(len(river_pts)), key=lambda idx: abs(river_pts[idx]["x"] - bridge_x))
    br = river_pts[bridge_idx]
    bridge_pts = [
        {"x": br["x"] + 24, "z": br["z"] + 62},
        {"x": br["x"] + 12, "z": br["z"] + 2},
        {"x": br["x"] + 4, "z": br["z"] - 95},
        {"x": br["x"] + 20, "z": br["z"] - 290},
        {"x": mrc["x"] + mr_dx * 210, "z": mrc["z"] + mr_dz * 210},
    ]
    add_ribbon("MahalungeMaanRoad", bridge_pts, 7.5, 0.02, 0.16, mat_asphalt, col_roads, uv_u=1.0, uv_v_scale=0.04)
    # Elevated bridge deck parapet rails across the water
    add_box("TimeSquareBridgeDeck", (br["x"] + 12, 1.35, br["z"]), (16.5, 0.65, 86.0), rot_y_rad=-0.12, mat=mat_concrete, col=col_roads, uv_scale=0.08)
    for sx in (-7.9, 7.9):
        add_box(f"BridgeRail_{sx}", (br["x"] + 12 + sx, 2.15, br["z"]), (0.55, 1.0, 86.0), rot_y_rad=-0.12, mat=mat_border_white, col=col_roads)

    # Distant Rolling Sahyadri / Mulshi Hills rising behind the southern river (from Image 1!)
    bm_h1, bm_h2 = bmesh.new(), bmesh.new()
    for hx, hz, rx, ry, rz, target_bm in [
        (-280, max_plot_z + 390, 260, 82, 150, bm_h1),
        (45, max_plot_z + 410, 310, 108, 165, bm_h1),
        (360, max_plot_z + 380, 240, 74, 145, bm_h1),
        (-130, max_plot_z + 520, 340, 128, 185, bm_h2),
        (260, max_plot_z + 510, 320, 118, 180, bm_h2),
    ]:
        g = bmesh.ops.create_icosphere(target_bm, subdivisions=3, radius=1.0)
        bmesh.ops.scale(target_bm, vec=(rx, rz, ry), verts=g["verts"])
        bmesh.ops.transform(target_bm, matrix=Matrix.Translation(bpt(hx, -12, hz)), verts=g["verts"])
    for bm_h, nm, mt in [(bm_h1, "SahyadriHillsNear", mat_hill), (bm_h2, "SahyadriHillsFar", mat_hill_far)]:
        mesh = bpy.data.meshes.new(nm)
        bm_h.to_mesh(mesh)
        bm_h.free()
        for poly in mesh.polygons:
            poly.use_smooth = True
        o_h = bpy.data.objects.new(nm, mesh)
        o_h.data.materials.append(mt)
        link_obj(o_h, col_env)

    # Scattered riverbank boulders on northern embankment for realism
    bm_boulders = bmesh.new()
    for rp in river_pts[4:-4]:
        for _ in range(3):
            bx = rp["x"] + random.uniform(-16, 16)
            bz = rp["z"] - 31.5 + random.uniform(-3.0, 2.0)
            rad = random.uniform(0.55, 1.35)
            g = bmesh.ops.create_icosphere(bm_boulders, subdivisions=1, radius=rad)
            bmesh.ops.scale(bm_boulders, vec=(random.uniform(1.0, 1.5), random.uniform(0.9, 1.4), random.uniform(0.45, 0.72)), verts=g["verts"])
            bmesh.ops.transform(bm_boulders, matrix=Matrix.Translation(bpt(bx, 0.18, bz)), verts=g["verts"])
    m_b = bpy.data.meshes.new("RiverBoulders")
    bm_boulders.to_mesh(m_b)
    bm_boulders.free()
    for poly in m_b.polygons:
        poly.use_smooth = True
    ob_b = bpy.data.objects.new("RiverBoulders", m_b)
    ob_b.data.materials.append(mat_boulder)
    link_obj(ob_b, col_env)

    # 3. Main 18m Black Asphalt Road (North) + dusty shoulders + lane markings
    mrc = data["mainRoadCenter"]
    mra = data["mainRoadAngleRad"]
    mr_dx, mr_dz = math.sin(mra), -math.cos(mra)
    main_pts = [
        {"x": mrc["x"] - mr_dx * 440, "z": mrc["z"] - mr_dz * 440},
        {"x": mrc["x"] + mr_dx * 440, "z": mrc["z"] + mr_dz * 440},
    ]
    add_ribbon("MainRoad_Shoulder", main_pts, 11.4, 0.0, 0.08, mat_shoulder, col_roads, uv_u=1.0, uv_v_scale=0.05)
    add_ribbon("MainRoad_18m_Black", main_pts, 9.0, 0.0, 0.16, mat_asphalt, col_roads, uv_u=1.0, uv_v_scale=0.04)
    add_ribbon("MainRoad_Kerb_N", [{"x": p["x"] + mr_dz * 9.3, "z": p["z"] - mr_dx * 9.3} for p in main_pts], 0.36, 0.0, 0.25, mat_kerb, col_roads)
    add_ribbon("MainRoad_Kerb_S", [{"x": p["x"] - mr_dz * 9.3, "z": p["z"] + mr_dx * 9.3} for p in main_pts], 0.36, 0.0, 0.25, mat_kerb, col_roads)

    bm_dash = bmesh.new()
    for d in range(-400, 401, 14):
        cx = mrc["x"] + mr_dx * d
        cz = mrc["z"] + mr_dz * d
        m = Matrix.Translation(bpt(cx, 0.18, cz)) @ Matrix.Rotation(-mra + math.pi / 2, 4, 'Z')
        g = bmesh.ops.create_cube(bm_dash, size=1.0)
        bmesh.ops.scale(bm_dash, vec=(6.2, 0.26, 0.03), verts=g["verts"])
        bmesh.ops.transform(bm_dash, matrix=m, verts=g["verts"])
    m_dash = bpy.data.meshes.new("MainRoad_LaneDashes")
    bm_dash.to_mesh(m_dash)
    bm_dash.free()
    o_dash = bpy.data.objects.new("MainRoad_LaneDashes", m_dash)
    o_dash.data.materials.append(mat_road_mark)
    link_obj(o_dash, col_roads)

    # 4. Internal Exact 20 FT (6.096 m) Concrete Spine Road stopping cleanly at south edge of 18m black road
    rw_half = float(data["roadWidth"]) / 2.0  # 3.048 m
    extended_spine = [
        {"x": north["x"] - north["tx"] * 2.1, "z": north["z"] - north["tz"] * 2.1}
    ] + spine + [
        {"x": south["x"] + south["tx"] * 12.0, "z": south["z"] + south["tz"] * 12.0}
    ]
    add_ribbon("ConcreteSpineRoad_20ft", extended_spine, rw_half, 0.0, 0.14, mat_concrete, col_roads, uv_u=1.0, uv_v_scale=0.055)

    left_kerb, right_kerb = [], []
    for i, p in enumerate(extended_spine):
        pp = extended_spine[max(0, i - 1)]
        pn = extended_spine[min(len(extended_spine) - 1, i + 1)]
        tx, tz = pn["x"] - pp["x"], pn["z"] - pp["z"]
        l = math.hypot(tx, tz) or 1.0
        nx, nz = tz / l, -tx / l
        left_kerb.append({"x": p["x"] - nx * (rw_half + 0.17), "z": p["z"] - nz * (rw_half + 0.17)})
        right_kerb.append({"x": p["x"] + nx * (rw_half + 0.17), "z": p["z"] + nz * (rw_half + 0.17)})
    add_ribbon("ConcreteRoad_Kerb_W", left_kerb, 0.17, 0.0, 0.22, mat_kerb, col_roads)
    add_ribbon("ConcreteRoad_Kerb_E", right_kerb, 0.17, 0.0, 0.22, mat_kerb, col_roads)

    # Junction flare + yellow speed breaker inside entrance gate
    add_box("EntranceApron", (north["x"] - north["tx"] * 2.8, 0.075, north["z"] - north["tz"] * 2.8), (11.2, 0.14, 7.6), rot_y_rad=north["angleRad"] - math.pi, mat=mat_concrete, col=col_roads, uv_scale=0.1)
    add_box("SpeedBreaker", (north["x"] + north["tx"] * 5.2, 0.16, north["z"] + north["tz"] * 5.2), (rw_half * 1.9, 0.11, 0.55), rot_y_rad=north["angleRad"] - math.pi, mat=mat_road_yellow, col=col_roads)

    # Curved stone walkway connecting end of concrete road directly to Temple plaza!
    tp = data["templePos"]
    end_sp = extended_spine[-1]
    walk_pts = [
        {"x": end_sp["x"], "z": end_sp["z"] - 3.5},
        {"x": (end_sp["x"] + tp["x"]) * 0.5, "z": (end_sp["z"] + tp["z"]) * 0.5 - 3.8},
        {"x": tp["x"] - 2.0, "z": tp["z"] - 6.0},
    ]
    add_ribbon("TempleStoneWalkway", walk_pts, 1.8, 0.02, 0.11, mat_walkway, col_roads, uv_u=1.0, uv_v_scale=0.18)

    # 5. Graceful white lining borders + red-and-white survey demarcation pegs for all 84 exact plots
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
        bmesh.ops.transform(bm_borders, matrix=Matrix.Translation(bpt(mx, y + height * 0.5, mz)) @ Matrix.Rotation(ang, 4, 'Z'), verts=g["verts"])

    for plot in data["plots"]:
        c = plot["corners"]
        for k in range(4):
            add_line_bar(c[k], c[(k + 1) % 4], width=0.13, height=0.09, y=0.07)
            px, pz = c[k]["x"], c[k]["z"]
            key = (round(px, 1), round(pz, 1))
            if key not in placed_pegs:
                placed_pegs.add(key)
                gw = bmesh.ops.create_cube(bm_peg_w, size=1.0)
                bmesh.ops.scale(bm_peg_w, vec=(0.18, 0.18, 0.42), verts=gw["verts"])
                bmesh.ops.transform(bm_peg_w, matrix=Matrix.Translation(bpt(px, 0.21, pz)), verts=gw["verts"])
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

    # 6. Grand Audambar Entrance Arch & Detailed Security Cabin
    arch_p = data["archPos"]
    arch_ang = north["angleRad"] - math.pi
    arch_root = bpy.data.objects.new("AudambarEntranceArch", None)
    arch_root.location = bpt(arch_p["x"], 0.0, arch_p["z"])
    arch_root.rotation_euler = (0.0, 0.0, -arch_ang)
    link_obj(arch_root, col_arch)

    def arch_part(name, local_xyz, size_xyz, mat):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=(size_xyz[0], size_xyz[2], size_xyz[1]), verts=bm.verts)
        apply_box_uv(bm, scale=0.22)
        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        o = bpy.data.objects.new(name, mesh)
        o.location = (local_xyz[0], -local_xyz[2], local_xyz[1])
        o.data.materials.append(mat)
        o.parent = arch_root
        return link_obj(o, col_arch)

    for side in (-1, 1):
        px = side * 4.55
        arch_part(f"ArchPillarPlinth_{side}", (px, 0.48, 0), (2.05, 0.96, 2.05), mat_sandstone_dark)
        arch_part(f"ArchPillarBody_{side}", (px, 3.6, 0), (1.48, 5.4, 1.48), mat_sandstone)
        # Fluted vertical accent pilasters
        for fx in (-0.52, 0.52):
            arch_part(f"ArchFlute_{side}_{fx}", (px + fx, 3.6, -0.76), (0.18, 5.0, 0.14), mat_sandstone_dark)
            arch_part(f"ArchFluteS_{side}_{fx}", (px + fx, 3.6, 0.76), (0.18, 5.0, 0.14), mat_sandstone_dark)
        arch_part(f"ArchPillarGoldBand_{side}", (px, 5.48, 0), (1.72, 0.28, 1.72), mat_gold)
        arch_part(f"ArchPillarCap_{side}", (px, 6.52, 0), (2.05, 0.46, 2.05), mat_sandstone_dark)
        # Decorative planter box with greenery beside pillar base
        arch_part(f"ArchPlanter_{side}", (px + side * 1.4, 0.28, -0.8), (1.3, 0.56, 1.2), mat_terracotta)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=0.52, location=(0, 0, 0))
        bush = bpy.context.active_object
        bush.name = f"ArchPlanterBush_{side}"
        bush.location = (px + side * 1.4, 0.8, 0.78)
        bush.scale = (1.1, 0.9, 0.75)
        bush.data.materials.append(mat_shrub)
        for c in list(bush.users_collection):
            c.objects.unlink(bush)
        bush.parent = arch_root
        link_obj(bush, col_arch)
        # Pillar lantern sphere
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.36, location=(0, 0, 0))
        lt = bpy.context.active_object
        lt.name = f"ArchLantern_{side}"
        lt.location = (px, 0, 7.12)
        lt.data.materials.append(mat_lamp_glow)
        for c in list(lt.users_collection):
            c.objects.unlink(lt)
        lt.parent = arch_root
        link_obj(lt, col_arch)

    arch_part("ArchMainBeam", (0, 6.55, 0), (11.2, 1.32, 1.48), mat_sandstone)
    arch_part("ArchGoldTop", (0, 7.30, 0), (11.5, 0.20, 1.62), mat_gold)
    arch_part("ArchGoldBot", (0, 5.84, 0), (11.3, 0.18, 1.56), mat_gold)
    arch_part("ArchSignPlate_N", (0, 6.55, -0.78), (6.45, 0.90, 0.08), mat_bronze)
    arch_part("ArchSignPlate_S", (0, 6.55, 0.78), (6.45, 0.90, 0.08), mat_bronze)

    bpy.ops.mesh.primitive_torus_add(major_radius=3.05, minor_radius=0.16, major_segments=32, minor_segments=12, location=(0, 0, 0))
    crest = bpy.context.active_object
    crest.name = "ArchGoldenCrest"
    crest.rotation_euler = (math.pi / 2, 0, 0)
    crest.scale = (1.0, 0.56, 1.0)
    crest.location = (0, 0, 7.2)
    bm_c = bmesh.new()
    bm_c.from_mesh(crest.data)
    bmesh.ops.delete(bm_c, geom=[v for v in bm_c.verts if v.co.y < -0.1], context='VERTS')
    bm_c.to_mesh(crest.data)
    bm_c.free()
    crest.data.materials.append(mat_gold)
    for c in list(crest.users_collection):
        c.objects.unlink(crest)
    crest.parent = arch_root
    link_obj(crest, col_arch)

    # Detailed security cabin on east flank
    arch_part("SecCabinBase", (6.95, 0.18, 1.15), (3.1, 0.36, 3.0), mat_plinth)
    arch_part("SecCabinBody", (6.95, 1.65, 1.15), (2.7, 2.6, 2.6), mat_sandstone)
    arch_part("SecCabinOverhang", (6.95, 3.08, 1.15), (3.5, 0.28, 3.4), mat_sandstone_dark)
    arch_part("SecCabinGoldTrim", (6.95, 2.92, 1.15), (2.9, 0.10, 2.8), mat_gold)
    arch_part("SecCabinWin_N", (6.95, 1.92, -0.17), (1.8, 1.05, 0.08), mat_bldg_win)
    arch_part("SecCabinWin_W", (5.58, 1.92, 1.15), (0.08, 1.05, 1.65), mat_bldg_win)
    arch_part("SecCabinDoor", (6.15, 1.12, 2.47), (0.95, 2.0, 0.08), mat_sandstone_dark)

    # 7. Upgraded Traditional Nagara Shikhara Temple (curved convex spire + diya bollards + bell!)
    temple_root = bpy.data.objects.new("AudambarTemple", None)
    temple_root.location = bpt(tp["x"], 0.0, tp["z"])
    temple_root.rotation_euler = (0.0, 0.0, -(south["angleRad"] - math.pi))
    link_obj(temple_root, col_temple)

    def tpart(name, local_xyz, size_xyz, mat):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=(size_xyz[0], size_xyz[2], size_xyz[1]), verts=bm.verts)
        apply_box_uv(bm, scale=0.25)
        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        o = bpy.data.objects.new(name, mesh)
        o.location = (local_xyz[0], -local_xyz[2], local_xyz[1])
        o.data.materials.append(mat)
        o.parent = temple_root
        return link_obj(o, col_temple)

    # Courtyard paving & low stone coping border
    tpart("TemplePlaza", (0, 0.14, 0), (15.6, 0.28, 15.6), mat_plinth)
    for sx in (-7.65, 7.65):
        tpart(f"TempleWallSide_{sx}", (sx, 0.45, 0), (0.35, 0.6, 15.6), mat_sandstone_dark)
    tpart("TempleWallBack", (0, 0.45, 7.65), (15.6, 0.6, 0.35), mat_sandstone_dark)
    # Corner glowing diya bollards
    for bx in (-7.2, 7.2):
        for bz in (-7.2, 7.2):
            tpart(f"DiyaPillar_{bx}_{bz}", (bx, 0.72, bz), (0.48, 1.15, 0.48), mat_sandstone_dark)
            bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=0.20, location=(0, 0, 0))
            d = bpy.context.active_object
            d.name = f"DiyaLamp_{bx}_{bz}"
            d.location = (bx, -bz, 1.48)
            d.data.materials.append(mat_diya_glow)
            for c in list(d.users_collection):
                c.objects.unlink(d)
            d.parent = temple_root
            link_obj(d, col_temple)

    # Stepped jagati plinth & grand entrance steps
    tpart("TemplePlinth1", (0, 0.48, 0), (10.6, 0.48, 11.4), mat_sandstone_dark)
    tpart("TemplePlinth2", (0, 0.96, 0), (9.2, 0.48, 10.0), mat_sandstone)
    for st in range(5):
        tpart(f"TempleStep_{st}", (0, 0.22 + st * 0.21, -6.3 + st * 0.46), (3.8, 0.21, 0.56), mat_sandstone)
    # Sanctum (Garbhagriha) with projecting corner ratha pilasters
    tpart("Garbhagriha", (0, 3.25, 1.4), (5.8, 4.1, 5.8), mat_sandstone)
    for px in (-2.95, 2.95):
        tpart(f"SanctumRatha_{px}", (px, 3.25, 1.4), (0.35, 4.1, 2.8), mat_sandstone_dark)
    tpart("SanctumRathaBack", (0, 3.25, 4.35), (2.8, 4.1, 0.35), mat_sandstone_dark)
    tpart("GarbhagrihaCornice", (0, 5.38, 1.4), (6.5, 0.36, 6.5), mat_sandstone_dark)
    tpart("GarbhagrihaDoorFrame", (0, 2.48, -1.52), (2.3, 2.9, 0.16), mat_sandstone_dark)
    tpart("GarbhagrihaDoor", (0, 2.35, -1.58), (1.75, 2.55, 0.12), mat_gold)
    # Hanging brass bell inside mandap
    bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=0.22, radius2=0.06, depth=0.38, location=(0, 3.05, 3.4))
    bell = bpy.context.active_object
    bell.name = "TempleBell"
    bell.data.materials.append(mat_gold)
    for c in list(bell.users_collection):
        c.objects.unlink(bell)
    bell.parent = temple_root
    link_obj(bell, col_temple)

    # Pillared Mandap porch with octagonal capitals
    for sx in (-2.7, 2.7):
        for sz in (-4.1, -1.9):
            tpart(f"MandapBase_{sx}_{sz}", (sx, 1.38, sz), (0.72, 0.42, 0.72), mat_sandstone_dark)
            tpart(f"MandapPillar_{sx}_{sz}", (sx, 2.95, sz), (0.48, 2.85, 0.48), mat_sandstone)
            tpart(f"MandapCap_{sx}_{sz}", (sx, 4.42, sz), (0.76, 0.32, 0.76), mat_gold)
    tpart("MandapRoof", (0, 4.78, -3.0), (6.5, 0.44, 3.8), mat_sandstone)
    # Stepped pyramidal Mandap dome (samvarana)
    for i, (my, mw, mh) in enumerate([(5.22, 5.2, 0.44), (5.66, 3.9, 0.44), (6.08, 2.5, 0.40), (6.46, 1.2, 0.34)]):
        tpart(f"MandapDome_{i}", (0, my, -3.0), (mw, mh, mw * 0.72), mat_sandstone_dark if i % 2 == 0 else mat_sandstone)

    # Smoothly curved convex Nagara Shikhara spire (14 lofted rings — realistic silhouette!)
    bm_sh = bmesh.new()
    rings = []
    segs = 16
    for ri in range(15):
        u = ri / 14.0
        # Classic rekha-prasada parabolic curve tapering inward smoothly
        rad = 2.85 * (1.0 - 0.78 * (u ** 1.55))
        ry = 5.45 + u * 5.25
        ring = []
        for si in range(segs):
            a = (si / segs) * math.pi * 2 + math.pi / segs
            # Subtle square-star scalloped ratha modulation!
            r_mod = rad * (1.0 + 0.08 * math.cos(4 * a))
            vx = r_mod * math.cos(a)
            vy = -1.4 + r_mod * math.sin(a)
            ring.append(bm_sh.verts.new((vx, vy, ry)))
        rings.append(ring)
    for ri in range(14):
        for si in range(segs):
            sj = (si + 1) % segs
            bm_sh.faces.new((rings[ri][si], rings[ri][sj], rings[ri + 1][sj], rings[ri + 1][si]))
    bm_sh.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm_sh, faces=bm_sh.faces)
    apply_box_uv(bm_sh, scale=0.28)
    m_sh = bpy.data.meshes.new("TempleShikhara")
    bm_sh.to_mesh(m_sh)
    bm_sh.free()
    o_sh = bpy.data.objects.new("TempleShikhara", m_sh)
    o_sh.data.materials.append(mat_sandstone)
    o_sh.parent = temple_root
    link_obj(o_sh, col_temple)

    # Ribbed Amalaka + Golden Kalash + Flag
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=1.08, depth=0.40, location=(0, -1.4, 10.85))
    ama = bpy.context.active_object
    ama.name = "TempleAmalaka"
    ama.data.materials.append(mat_sandstone_dark)
    for c in list(ama.users_collection):
        c.objects.unlink(ama)
    ama.parent = temple_root
    link_obj(ama, col_temple)

    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=0.46, location=(0, -1.4, 11.45))
    kal = bpy.context.active_object
    kal.name = "TempleKalash"
    kal.scale = (1.0, 1.0, 1.42)
    kal.data.materials.append(mat_gold)
    for c in list(kal.users_collection):
        c.objects.unlink(kal)
    kal.parent = temple_root
    link_obj(kal, col_temple)

    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.055, depth=2.8, location=(0, -1.4, 13.05))
    pf = bpy.context.active_object
    pf.name = "TempleFlagPole"
    pf.data.materials.append(mat_gold)
    for c in list(pf.users_collection):
        c.objects.unlink(pf)
    pf.parent = temple_root
    link_obj(pf, col_temple)
    tpart("TempleFlag", (0.85, 13.85, 1.4), (1.65, 0.92, 0.06), mat_saffron)

    # 8. Street Lights along the entire 20 ft concrete spine road
    bm_poles = bmesh.new()
    bm_lamps = bmesh.new()
    for lt in data["lights"]:
        lx, lz = lt["x"], lt["z"]
        side_sign = -1.0 if lt["side"] == "east" else 1.0
        nx, nz = lt["nx"], lt["nz"]
        gp = bmesh.ops.create_cone(bm_poles, cap_ends=True, cap_tris=False, segments=8, radius1=0.11, radius2=0.065, depth=6.4)
        bmesh.ops.transform(bm_poles, matrix=Matrix.Translation(bpt(lx, 3.2, lz)), verts=gp["verts"])
        gb = bmesh.ops.create_cone(bm_poles, cap_ends=True, cap_tris=False, segments=8, radius1=0.23, radius2=0.15, depth=0.58)
        bmesh.ops.transform(bm_poles, matrix=Matrix.Translation(bpt(lx, 0.29, lz)), verts=gb["verts"])
        arm_ang = math.atan2(-nz, nx)
        ax, az = lx + nx * side_sign * 0.95, lz + nz * side_sign * 0.95
        ga = bmesh.ops.create_cube(bm_poles, size=1.0)
        bmesh.ops.scale(bm_poles, vec=(2.0, 0.09, 0.09), verts=ga["verts"])
        bmesh.ops.transform(bm_poles, matrix=Matrix.Translation(bpt(ax, 6.28, az)) @ Matrix.Rotation(arm_ang, 4, 'Z'), verts=ga["verts"])
        hx, hz = lx + nx * side_sign * 1.72, lz + nz * side_sign * 1.72
        gl = bmesh.ops.create_cube(bm_lamps, size=1.0)
        bmesh.ops.scale(bm_lamps, vec=(0.62, 0.30, 0.14), verts=gl["verts"])
        bmesh.ops.transform(bm_lamps, matrix=Matrix.Translation(bpt(hx, 6.18, hz)) @ Matrix.Rotation(arm_ang, 4, 'Z'), verts=gl["verts"])

    for b, name, mat in [(bm_poles, "StreetLightPoles", mat_pole), (bm_lamps, "StreetLightBulbs", mat_lamp_glow)]:
        mesh = bpy.data.meshes.new(name)
        b.to_mesh(mesh)
        b.free()
        obj = bpy.data.objects.new(name, mesh)
        obj.data.materials.append(mat)
        link_obj(obj, col_lights)

    # 9. Lush Organic Branching Trees (clearly outside all plot pads + riverbank + temple!)
    bm_trunks = bmesh.new()
    bm_la, bm_lb, bm_lc = bmesh.new(), bmesh.new(), bmesh.new()

    def add_tree(x, z, scale=1.0, hero=False):
        h_trunk = (3.8 if hero else random.uniform(2.5, 4.0)) * scale
        r_base = (0.52 if hero else random.uniform(0.22, 0.34)) * scale
        gt = bmesh.ops.create_cone(bm_trunks, cap_ends=True, cap_tris=False, segments=7, radius1=r_base, radius2=r_base * 0.50, depth=h_trunk)
        bmesh.ops.transform(bm_trunks, matrix=Matrix.Translation(bpt(x, h_trunk * 0.5, z)), verts=gt["verts"])
        # Forked branches for hero & medium trees
        n_br = 4 if hero else 2
        for bi in range(n_br):
            ba = (bi / n_br) * math.pi * 2 + random.uniform(-0.3, 0.3)
            blen = random.uniform(1.4, 2.2) * scale
            br_mat = Matrix.Translation(bpt(x + math.cos(ba) * blen * 0.32, h_trunk + blen * 0.25, z + math.sin(ba) * blen * 0.32)) @ Matrix.Rotation(ba, 4, 'Z') @ Matrix.Rotation(0.55, 4, 'Y')
            gbr = bmesh.ops.create_cone(bm_trunks, cap_ends=True, cap_tris=False, segments=5, radius1=r_base * 0.34, radius2=r_base * 0.14, depth=blen)
            bmesh.ops.transform(bm_trunks, matrix=br_mat, verts=gbr["verts"])
        # Multi-lobed organic canopies
        target = bm_la if hero else random.choice([bm_la, bm_lb, bm_lc])
        blobs = 9 if hero else 5
        for b_i in range(blobs):
            ox = (0.0 if b_i == 0 else random.uniform(-2.1, 2.1)) * scale
            oz = (0.0 if b_i == 0 else random.uniform(-2.1, 2.1)) * scale
            oy = h_trunk + (1.55 if b_i == 0 else random.uniform(0.35, 1.85)) * scale
            rad = (2.5 if hero and b_i == 0 else random.uniform(1.15, 2.0)) * scale
            gs = bmesh.ops.create_icosphere(target, subdivisions=2 if hero else 1, radius=rad)
            bmesh.ops.scale(target, vec=(random.uniform(0.95, 1.25), random.uniform(0.95, 1.20), random.uniform(0.68, 0.88)), verts=gs["verts"])
            bmesh.ops.transform(target, matrix=Matrix.Translation(bpt(x + ox, oy, z + oz)), verts=gs["verts"])

    # Sacred Audambar hero tree framing temple cleanly (never blocking front!)
    add_tree(tp["x"] + 10.8, tp["z"] - 2.5, scale=1.55, hero=True)
    add_tree(tp["x"] + 9.2, tp["z"] + 8.5, scale=1.20, hero=False)
    add_tree(tp["x"] - 10.5, tp["z"] + 7.5, scale=1.15, hero=False)

    # Framing entrance trees along 18m black road
    add_tree(north["x"] - north["nx"] * 16.5 - north["tx"] * 4.5, north["z"] - north["nz"] * 16.5 - north["tz"] * 4.5, scale=1.25)
    add_tree(north["x"] + north["nx"] * 16.5 - north["tx"] * 4.5, north["z"] + north["nz"] * 16.5 - north["tz"] * 4.5, scale=1.20)

    # Natural outer-boundary trees (generously beyond max plot depth!)
    for idx in range(4, len(spine), 5):
        sp = spine[idx]
        pp = spine[max(0, idx - 1)]
        pn = spine[min(len(spine) - 1, idx + 1)]
        tx, tz = pn["x"] - pp["x"], pn["z"] - pp["z"]
        l = math.hypot(tx, tz) or 1.0
        nx, nz = tz / l, -tx / l
        if random.random() < 0.82:
            lat = 23.0 + random.uniform(0.5, 14.0)
            add_tree(sp["x"] + nx * lat, sp["z"] + nz * lat, scale=random.uniform(0.85, 1.45))
        if random.random() < 0.82:
            lat = -(23.0 + random.uniform(0.5, 15.0))
            add_tree(sp["x"] + nx * lat, sp["z"] + nz * lat, scale=random.uniform(0.85, 1.45))

    # Riverbank trees lining both sides of the river buffer (keeping river + buffer clearly framed!)
    for rp in river_pts[3:-3:2]:
        add_tree(rp["x"] + random.uniform(-8, 8), rp["z"] - 38.0 + random.uniform(-6, 4), scale=random.uniform(1.05, 1.55))
        add_tree(rp["x"] + random.uniform(-12, 12), rp["z"] + 38.0 + random.uniform(-4, 8), scale=random.uniform(1.0, 1.45))

    for b, name, mat in [
        (bm_trunks, "TreeTrunks", mat_trunk),
        (bm_la, "TreeCanopies_A", mat_leaf_a),
        (bm_lb, "TreeCanopies_B", mat_leaf_b),
        (bm_lc, "TreeCanopies_C", mat_leaf_c),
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

    # 10. Realistic Colorful Neighboring Buildings (faithfully matching Images 1, 2 & 3!)
    bm_bc, bm_bw_wall, bm_bp, bm_bg, bm_bs = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    bm_bteal, bm_bslate, bm_bterra, bm_brcc = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    bm_bty, bm_btt, bm_bw, bm_bw_lit, bm_btk, bm_btkw, bm_tw = (
        bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    )

    def add_box_bm(bm_target, x, y, z, w, d, h, ang):
        g = bmesh.ops.create_cube(bm_target, size=1.0)
        bmesh.ops.scale(bm_target, vec=(w, d, h), verts=g["verts"])
        bmesh.ops.transform(bm_target, matrix=Matrix.Translation(bpt(x, y, z)) @ Matrix.Rotation(-ang, 4, 'Z'), verts=g["verts"])

    def add_building(x, z, w, d, h, ang, target_bm, accent_bm=None, trim_bm=None, white_tank=False, lit_chance=0.5):
        # Main stucco mass
        add_box_bm(target_bm, x, h * 0.5, z, w, d, h, ang)
        # Parapet wall coping
        add_box_bm(accent_bm or target_bm, x, h + 0.45, z, w + 0.35, d + 0.35, 0.85, ang)
        # Vertical modern accent band (just like Image 1 white+teal & Image 2 white+slate apartments!)
        if accent_bm:
            add_box_bm(accent_bm, x, h * 0.5, z, w * 0.28, d + 0.26, h + 0.3, ang)
            add_box_bm(accent_bm, x, h * 0.5, z, w + 0.26, d * 0.24, h + 0.3, ang)
        # Stair headroom cabin + rooftop water tank (black or white!)
        add_box_bm(target_bm, x + w * 0.16, h + 1.8, z, 3.2, 3.4, 2.4, ang)
        tank_bm = bm_btkw if white_tank else bm_btk
        gt = bmesh.ops.create_cone(tank_bm, cap_ends=True, cap_tris=False, segments=10, radius1=0.72, radius2=0.72, depth=1.5)
        bmesh.ops.transform(tank_bm, matrix=Matrix.Translation(bpt(x - w * 0.2, h + 1.55, z)), verts=gt["verts"])
        # Floor balcony ledges + crisp windows (mix of dark glass & warm glowing Night windows!)
        floors = max(2, int(h // 3.15))
        for fl in range(floors):
            fy = 2.0 + fl * 3.1
            if fy > h - 1.0:
                continue
            add_box_bm(target_bm, x, fy - 0.72, z, w + 0.6, d + 0.6, 0.22, ang)
            win_bm = bm_bw_lit if (random.random() < lit_chance) else bm_bw
            for sx_f, sz_f in [(w + 0.18, d * 0.56), (w * 0.56, d + 0.18)]:
                add_box_bm(win_bm, x, fy, z, sx_f, sz_f, 1.15, ang)
            if trim_bm:
                for sx_f, sz_f in [(w + 0.30, d * 0.64), (w * 0.64, d + 0.30)]:
                    add_box_bm(trim_bm, x, fy + 0.08, z, sx_f, sz_f, 1.38, ang)

    def add_rcc_building(x, z, w, d, floors, ang):
        """Exposed RCC concrete slab/column under-construction building matching Image 1!"""
        fh = 3.1
        for fl in range(floors + 1):
            add_box_bm(bm_brcc, x, 0.25 + fl * fh, z, w, d, 0.32, ang)
        # Perimeter structural columns
        for sx in (-w * 0.46, 0, w * 0.46):
            for sz in (-d * 0.46, d * 0.46):
                cx = x + sx * math.cos(ang) - sz * math.sin(ang)
                cz = z + sx * math.sin(ang) + sz * math.cos(ang)
                add_box_bm(bm_brcc, cx, (floors * fh) * 0.5 + 0.25, cz, 0.48, 0.48, floors * fh + 0.4, ang)
        # Partial interior brick/masonry walls on lower floors
        add_box_bm(bm_bterra, x, 2.2, z, w * 0.72, d * 0.62, 3.2, ang)

    # North across Thakar Nagar Road (18m black road — Image 2 gate backdrop!)
    for idx, off_x in enumerate([-60, -24, 22, 54, -96, 92]):
        bx = mrc["x"] + mr_dx * off_x - north["tx"] * 34.0
        bz = mrc["z"] + mr_dz * off_x - north["tz"] * 34.0
        specs = [
            (bm_bp, bm_bterra, bm_bty, False),
            (bm_bw_wall, bm_bslate, None, True),
            (bm_bc, bm_bteal, None, True),
            (bm_bs, bm_bg, None, False),
        ][idx % 4]
        add_building(bx, bz, random.uniform(11, 15), random.uniform(9.5, 13.5), random.uniform(10.8, 16.2), mra, specs[0], specs[1], specs[2], specs[3], lit_chance=0.6)

    # Flanking colorful Maan residential apartments & under-construction RCC frames (Images 1 & 2!)
    east_defs = [
        (6, 30.0, 12.0, 11.0, 15.8, bm_bc, bm_bterra, bm_btt, False, "bldg"),       # Terracotta & cream apt near gate
        (16, 29.0, 11.5, 10.5, 10.5, bm_bw_wall, bm_bg, None, True, "bldg"),        # White 3-storey villa + white tank
        (28, 30.0, 12.0, 10.0, 9.8, bm_bp, bm_bty, bm_bty, False, "bldg"),          # KrushnaSeema warm peach/yellow villa
        (42, 29.5, 12.5, 11.5, 15.2, bm_bw_wall, bm_bteal, None, True, "bldg"),     # Striking White + Teal-Blue apt (Image 1!)
        (56, 31.0, 11.5, 10.5, 12.0, bm_bg, bm_bslate, None, False, "rcc"),         # Exposed RCC under construction
        (72, 32.0, 12.0, 11.0, 13.0, bm_bc, bm_bslate, None, False, "bldg"),
    ]
    west_defs = [
        (8, -32.0, 13.0, 11.5, 16.8, bm_bw_wall, bm_bslate, None, True, "bldg"),    # White + Slate-Blue 5-storey apt (Image 2!)
        (22, -33.0, 11.5, 10.5, 11.0, bm_bp, bm_bterra, None, False, "bldg"),
        (38, -31.0, 13.5, 11.5, 13.0, bm_bg, bm_bslate, None, False, "rcc"),        # Iconic 4-storey RCC frame (Image 1!)
        (54, -32.0, 14.0, 11.5, 14.2, bm_bw_wall, bm_bg, bm_bslate, True, "bldg"),  # Modern Grey + White apt (Image 1!)
        (70, -34.0, 12.0, 11.0, 10.5, bm_bs, bm_bteal, None, False, "bldg"),
    ]
    for s_idx, lat, w, d, h, m_main, m_acc, m_tr, wtank, kind in (east_defs + west_defs):
        sp = spine[s_idx]
        pp = spine[max(0, s_idx - 1)]
        pn = spine[min(len(spine) - 1, s_idx + 1)]
        tx, tz = pn["x"] - pp["x"], pn["z"] - pp["z"]
        l = math.hypot(tx, tz) or 1.0
        nx, nz = tz / l, -tx / l
        ang = math.atan2(tx, -tz)
        bx, bz = sp["x"] + nx * lat, sp["z"] + nz * lat
        if kind == "rcc":
            add_rcc_building(bx, bz, w, d, 4, ang)
        else:
            add_building(bx, bz, w, d, h, ang, m_main, m_acc, m_tr, white_tank=wtank, lit_chance=0.55)

    # VTP Monarque luxury high-rise township cluster to the North-East (Image 3!) + distant towers
    vtp_towers = [
        (170, -235, 24, 18, 68),
        (215, -210, 22, 18, 74),
        (250, -165, 24, 18, 64),
        (195, -150, 20, 18, 56),
        (135, -195, 18, 16, 48),
        (-285, -315, 22, 18, 52),
        (-225, -340, 20, 18, 46),
        (305, -260, 22, 18, 44),
    ]
    for tx, tz, tw, td, th in vtp_towers:
        add_box_bm(bm_tw, tx, th * 0.5, tz, tw, td, th, 0.22)
        add_box_bm(bm_bslate, tx, th * 0.5, tz, tw * 0.24, td + 0.3, th + 0.4, 0.22)
        for fy in range(5, int(th) - 2, 5):
            win_bm = bm_bw_lit if (random.random() < 0.58) else bm_bw
            add_box_bm(win_bm, tx, fy, tz, tw + 0.25, td + 0.25, 1.5, 0.22)

    for b, name, mat in [
        (bm_bc, "NeighborBuildings_Cream", mat_bldg_cream),
        (bm_bw_wall, "NeighborBuildings_White", mat_bldg_white),
        (bm_bp, "NeighborBuildings_Peach", mat_bldg_peach),
        (bm_bterra, "NeighborBuildings_Terracotta", mat_bldg_terracotta),
        (bm_bteal, "NeighborBuildings_TealBlue", mat_bldg_teal),
        (bm_bslate, "NeighborBuildings_SlateBlue", mat_bldg_slate),
        (bm_bg, "NeighborBuildings_Grey", mat_bldg_grey),
        (bm_bs, "NeighborBuildings_Sage", mat_bldg_sage),
        (bm_brcc, "NeighborBuildings_RawRCC", mat_bldg_rcc),
        (bm_bty, "NeighborBuildings_YellowTrim", mat_bldg_trim_y),
        (bm_btt, "NeighborBuildings_TerracottaTrim", mat_bldg_trim_t),
        (bm_bw, "NeighborBuildings_Windows", mat_bldg_win),
        (bm_bw_lit, "NeighborBuildings_WindowsLit", mat_bldg_win_lit),
        (bm_btk, "NeighborBuildings_WaterTanks", mat_tank_black),
        (bm_btkw, "NeighborBuildings_WaterTanksWhite", mat_tank_white),
        (bm_tw, "DistantHinjawadiTowers", mat_tower),
    ]:
        apply_box_uv(b, scale=0.14)
        mesh = bpy.data.meshes.new(name)
        b.to_mesh(mesh)
        b.free()
        obj = bpy.data.objects.new(name, mesh)
        obj.data.materials.append(mat)
        link_obj(obj, col_ctx)

    # Preview lighting & cameras (not exported to GLB)
    world = bpy.data.worlds.new("AudambarWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.72, 0.83, 0.95, 1.0)
        bg.inputs["Strength"].default_value = 0.88

    sun_data = bpy.data.lights.new("SunKey", type='SUN')
    sun_data.energy = 3.2
    sun_data.color = (1.0, 0.94, 0.84)
    sun_obj = bpy.data.objects.new("SunKey", sun_data)
    sun_obj.rotation_euler = (math.radians(46), math.radians(16), math.radians(36))
    scene.collection.objects.link(sun_obj)

    def make_cam(name, loc_three, look_three, lens=32):
        cam_data = bpy.data.cameras.new(name)
        cam_data.lens = lens
        cam_data.clip_end = 2600
        cam_obj = bpy.data.objects.new(name, cam_data)
        cam_obj.location = bpt(*loc_three)
        direction = bpt(*look_three) - cam_obj.location
        cam_obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
        scene.collection.objects.link(cam_obj)
        return cam_obj

    cam_overview = make_cam("OverviewCam", (-145, 140, -335), (25, 0, 50), lens=32)
    cam_arch = make_cam("ArchCam", (arch_p["x"] - north["tx"] * 25 - north["nx"] * 8, 7.8, arch_p["z"] - north["tz"] * 25 - north["nz"] * 8), (arch_p["x"], 4.2, arch_p["z"]), lens=34)
    cam_temple = make_cam("TempleCam", (tp["x"] - 26, 12.0, tp["z"] - 26), (tp["x"], 5.2, tp["z"]), lens=35)
    cam_south = make_cam("SouthRiverCam", (south["x"] + 95, 78, south["z"] + 15), (south["x"] + 10, 0, south["z"] + 45), lens=30)
    scene.camera = cam_overview

    bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)

    # Export meshes cleanly to GLB with embedded JPEG textures
    bpy.ops.object.select_all(action='DESELECT')
    for col in [col_env, col_roads, col_plots, col_arch, col_temple, col_lights, col_trees, col_ctx]:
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
        export_image_format='JPEG',
        export_jpeg_quality=82,
    )

    scene.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in [e.identifier for e in scene.render.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE'
    scene.render.resolution_x = 960
    scene.render.resolution_y = 540
    scene.render.image_settings.file_format = 'PNG'

    for cam, out in [(cam_overview, RENDER_OVERVIEW), (cam_arch, RENDER_ARCH), (cam_temple, RENDER_TEMPLE), (cam_south, RENDER_SOUTH)]:
        scene.camera = cam
        scene.render.filepath = out
        bpy.ops.render.render(write_still=True)

    return {"status": "ok", "glb_kb": round(os.path.getsize(GLB_PATH) / 1024, 1), "max_plot_z": round(max_plot_z, 2)}

result = main()
