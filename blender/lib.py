"""Shared tools for building the characters in Blender (run with the `bpy` module, see README.md).

Everything is written in the game's own coordinates: metres, y up, the character facing -z. V() turns them into Blender's.
Shapes start as distance fields, because those blend like clay; cloth is then simulated, and the folds are baked into pictures.
"""
import json, math, struct
import numpy as np
import bpy
from mathutils import Vector
from skimage.measure import marching_cubes

V = lambda x, y, z: Vector((x, -z, y))
A = lambda *v: np.array(v, dtype=np.float32)
sstep = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

# --- Distance fields. P is an array (..., 3) ---------------------------------------------------
def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)
def sphere(P, c, r): return np.linalg.norm(P - A(*c), axis=-1) - r
def ellipsoid(P, c, r):
    q = P - A(*c); r = A(*r); k0 = np.linalg.norm(q / r, axis=-1); k1 = np.linalg.norm(q / (r * r), axis=-1); return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
def cone(P, a, b, r1, r2):
    """A limb: round at both ends."""
    a, b = A(*a), A(*b); ab = b - a; t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1); return np.linalg.norm(P - a - t[..., None] * ab, axis=-1) - (r1 + (r2 - r1) * t)
def box(P, c, h, r, rot=None):
    q = P - A(*c)
    if rot is not None: q = q @ rot
    q = np.abs(q) - (A(*h) - r); return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r
def rotx(a): c, s = math.cos(a), math.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]], dtype=np.float32)
def rotz(a): c, s = math.cos(a), math.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]], dtype=np.float32)
def trunk(P, rows):
    """A body through ellipses: rows of (y, half width, half depth, z, squareness)."""
    rows = sorted(rows); ys = [r[0] for r in rows]; y = P[..., 1]
    f = lambda i, d=0.0: _smooth(y, ys, [r[i] if len(r) > i else d for r in rows])
    rx, rz, cz, n = f(1), f(2), f(3), f(4, 2.0)
    u, w = np.abs(P[..., 0]) / rx, np.abs(P[..., 2] - cz) / rz
    d = ((u ** n + w ** n) ** (1 / n) - 1) * np.minimum(rx, rz)
    return smax(d, np.maximum(ys[0] - y, y - ys[-1]), 0.02)
def _smooth(x, xs, ys):
    from scipy.interpolate import PchipInterpolator
    return PchipInterpolator(xs, ys)(np.clip(x, xs[0], xs[-1])).astype(np.float32)

def four(n, *pairs):
    """The heaviest four of (bone per point, weight per point)."""
    b = np.stack([np.broadcast_to(np.asarray(k), n) for k, _ in pairs], 1); w = np.stack([np.broadcast_to(np.asarray(v, np.float32), n) for _, v in pairs], 1)
    i = np.argsort(-w, 1)[:, :4]; return np.take_along_axis(b, i, 1), np.maximum(np.take_along_axis(w, i, 1), 0) + 1e-9
def field(f, lo, hi, h):
    ax = [np.arange(lo[i], hi[i] + h, h, dtype=np.float32) for i in range(3)]; P = np.stack(np.meshgrid(*ax, indexing='ij'), -1); return f(P)
def mesh(name, f, lo, hi, h=0.006):
    """The zero surface of a field as an object."""
    v, t, *_ = marching_cubes(field(f, lo, hi, h), 0, spacing=(h,) * 3); v = v + np.array(lo); return obj(name, v, t[:, ::-1])
def obj(name, v, faces):
    """Game coordinates in, Blender object out."""
    m = bpy.data.meshes.new(name); m.from_pydata(np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1).tolist(), [], [list(map(int, f)) for f in faces]); m.update(); o = bpy.data.objects.new(name, m); bpy.context.collection.objects.link(o)
    import bmesh
    b = bmesh.new(); b.from_mesh(m); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(m); b.free(); smooth(o); return o
def smooth(o): o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
def points(o):
    """Vertices in game coordinates."""
    a = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', a); a = a.reshape(-1, 3); return np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
def put(o, v): o.data.vertices.foreach_set('co', np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1).astype(np.float32).ravel()); o.data.update()

def only(*os):
    bpy.ops.object.select_all(action='DESELECT')
    for o in os: o.select_set(True)
    bpy.context.view_layer.objects.active = os[-1]
def apply(o):
    only(o)
    for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
def remesh(o, size): o.data.remesh_voxel_size = size; only(o); bpy.ops.object.voxel_remesh(); smooth(o); return o
def copy(o, name): c = o.copy(); c.data = o.data.copy(); c.name = name; bpy.context.collection.objects.link(c); return c
def join(name, *os): only(*os); bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; o.name = name; return o
def cut(o, keep):
    """Keeps the faces whose centre passes the test: opens hems and cuffs."""
    import bmesh
    b = bmesh.new(); b.from_mesh(o.data); gone = []
    for f in b.faces:
        c = f.calc_center_median()
        if not keep(c.x, c.z, -c.y): gone.append(f)
    bmesh.ops.delete(b, geom=gone, context='FACES'); b.to_mesh(o.data); b.free(); return o
def remember(o, name='rest'):
    """Keeps where each point was before the cloth fell, so that seams and prints can be drawn on it."""
    a = o.data.attributes.new(name, 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', points(o).ravel())

def sampled(f, lo, hi, h=0.012):
    """A field looked up from a grid, with its slope: quick enough to ask thousands of times."""
    from scipy.ndimage import map_coordinates
    g = field(f, lo, hi, h); d = np.gradient(g, h); lo = np.array(lo, np.float32)
    def ask(p): c = ((p - lo) / h).T; return map_coordinates(g, c, order=1, mode='nearest'), np.stack([map_coordinates(k, c, order=1, mode='nearest') for k in d], 1)
    return ask
def drape(o, body, pin, grow, steps=150, rounds=10, bend=0.35, gravity=.22, gap=0.004, seed=1):
    """Lets the garment `o` settle on `body` (a sampled field). Position based, so it cannot blow up.
    grow(points) -> how much longer than needed the cloth is at that place: this is what makes the folds. pin(points) -> 0..1 holds it."""
    from scipy.sparse import csr_matrix
    m = o.data; x0 = points(o).astype(np.float64); n = len(x0); rnd = np.random.default_rng(seed)
    e = np.array([k.vertices[:] for k in m.edges]); quads = [f.vertices[:] for f in m.polygons]; diag = np.array([(q[0], q[2]) for q in quads if len(q) == 4] + [(q[1], q[3]) for q in quads if len(q) == 4])
    near = [[] for _ in range(n)]
    for i, j in e: near[i].append(j); near[j].append(i)
    far = []                                                                     # straight on across a point: resists sharp bends
    for i, k in enumerate(near):
        if len(k) == 4:
            d = x0[k] - x0[i]; d /= np.linalg.norm(d, axis=1)[:, None]; j = int(np.argmin(d[1:] @ d[0])) + 1; rest = [q for q in (1, 2, 3) if q != j]; far += [(k[0], k[j]), (k[rest[0]], k[rest[1]])]
    def links(pairs, stiff, k):
        pairs = np.asarray(pairs); m_ = len(pairs); r = np.arange(m_); D = csr_matrix((np.r_[-np.ones(m_), np.ones(m_)], (np.r_[r, r], np.r_[pairs[:, 0], pairs[:, 1]])), (m_, n)); l = np.linalg.norm(x0[pairs[:, 1]] - x0[pairs[:, 0]], axis=1); return D, D.T.tocsr(), l * (1 + k * grow((x0[pairs[:, 0]] + x0[pairs[:, 1]]) / 2)), stiff
    sets = [links(e, .5, 1), links(diag, .3, 1), links(far, bend * .5, .93)]; count = sum(np.asarray(abs(t[1]).sum(1)).ravel() * t[3] for t in sets)[:, None] + 1e-9
    w = pin(x0)[:, None]; free = 1 - w; waves = rnd.normal(0, 1, (40, 3)) * 62; turn = rnd.uniform(0, 7, 40); x = x0 + (np.sin(x0 @ waves.T + turn) @ rnd.normal(0, .0011, (40, 3))) * free; v = np.zeros_like(x); dt = 1 / 60
    for s in range(steps):
        last = x.copy(); v[:, 1] -= gravity * dt; x = x + v * dt * free
        for _ in range(rounds):
            move = 0
            for D, T, l, k in sets: d = D @ x; q = np.linalg.norm(d, axis=1); move = move + T @ (d * ((l - q) / np.maximum(q, 1e-9) * .5 * k)[:, None])
            x = x + move / count * 1.6 * free * 2
            d, g = body(x); inside = np.maximum(gap - d, 0)[:, None]; x = x + g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-6) * inside * free
        v = np.clip((x - last) / dt * .85, -.3, .3)
    put(o, x.astype(np.float32)); smooth(o); return o
def hem(o, ends, deep=0.03, thick=0.008):
    """Trims the open edges to clean planes and turns them in. ends: (point, direction along which the cloth ends)."""
    import bmesh
    b = bmesh.new(); b.from_mesh(o.data); b.verts.ensure_lookup_table(); rim = [k for k in b.edges if k.is_boundary]; seen = {q for k in rim for q in k.verts}; to = {}
    for q in seen:
        p = A(q.co.x, q.co.z, -q.co.y); c, d = min(ends, key=lambda t: abs((p - A(*t[0])) @ A(*t[1])) + .3 * np.linalg.norm(p - A(*t[0]))); c, d = A(*c), A(*d); d = d / np.linalg.norm(d); k = (p - c) @ d; p = p - d * k if abs(k) < .02 else p; to[q.index] = (c, d); q.co = V(*p)
    layer, was = b.verts.layers.int.new('old'), b.verts.layers.float_vector.get('rest')
    for q in b.verts: q[layer] = q.index
    for step, (inn, up) in enumerate(((thick, .002), (thick * .5, deep))):
        g = bmesh.ops.extrude_edge_only(b, edges=rim)['geom']; rim = [k for k in g if isinstance(k, bmesh.types.BMEdge) and all(q in g for q in k.verts) and k.is_boundary]
        for q in {q for k in rim for q in k.verts}:
            c, d = to[q[layer]]; p = A(q.co.x, q.co.z, -q.co.y); r = (p - c) - ((p - c) @ d) * d; p = p - r / max(np.linalg.norm(r), 1e-6) * inn - d * up; q.co = V(*p)
            if was: q[was] = q[was] - Vector(map(float, d * up))
    bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(o.data); b.free(); smooth(o); return o

# --- Colour: a material is a function of where the point was before the cloth fell --------------
class Nodes:
    """Small algebra over shader nodes: n.x * 3 + n.noise(40)."""
    def __init__(self, mat, attr='rest'):
        self.t = mat.node_tree; self.t.nodes.clear(); a = self.t.nodes.new('ShaderNodeAttribute'); a.attribute_name = attr; self.pos = a.outputs['Vector']
        s = self.t.nodes.new('ShaderNodeSeparateXYZ'); self.t.links.new(self.pos, s.inputs[0]); self.x, self.y, self.z = (Val(self, s.outputs[i]) for i in range(3))
    def math(self, op, *v):
        m = self.t.nodes.new('ShaderNodeMath'); m.operation = op
        for i, k in enumerate(v): self.t.links.new(k.s, m.inputs[i]) if isinstance(k, Val) else setattr(m.inputs[i], 'default_value', float(k))
        return Val(self, m.outputs[0])
    def noise(self, scale, stretch=(1, 1, 1), detail=3, rough=0.55):
        v = self.t.nodes.new('ShaderNodeVectorMath'); v.operation = 'MULTIPLY'; self.t.links.new(self.pos, v.inputs[0]); v.inputs[1].default_value = stretch
        n = self.t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough; self.t.links.new(v.outputs[0], n.inputs['Vector']); return Val(self, n.outputs[0])
    def step(self, v, a, b):
        m = self.t.nodes.new('ShaderNodeMapRange'); m.interpolation_type = 'SMOOTHSTEP'; self.t.links.new(v.s, m.inputs[0]); m.inputs[1].default_value = a; m.inputs[2].default_value = b
        if a > b: m.inputs[1].default_value, m.inputs[2].default_value, m.inputs[3].default_value, m.inputs[4].default_value = b, a, 1, 0
        return Val(self, m.outputs[0])
    def line(self, v, at, w): return 1 - self.step((v - at).abs(), w * 0.6, w)
    def mix(self, a, b, k):
        m = self.t.nodes.new('ShaderNodeMix'); m.data_type = 'RGBA'; self.t.links.new(k.s, m.inputs[0])
        for i, c in ((6, a), (7, b)):
            if isinstance(c, int): m.inputs[i].default_value = (*lin(c), 1)
            else: self.t.links.new(c, m.inputs[i])
        return m.outputs[2]
    def shade(self, color, k):
        """Colour times a number."""
        m = self.t.nodes.new('ShaderNodeVectorMath'); m.operation = 'SCALE'; self.t.links.new(color, m.inputs[0]); self.t.links.new(k.s, m.inputs['Scale']); return m.outputs[0]
class Val:
    def __init__(self, n, s): self.n, self.s = n, s
    def __add__(self, o): return self.n.math('ADD', self, o)
    __radd__ = __add__
    def __mul__(self, o): return self.n.math('MULTIPLY', self, o)
    __rmul__ = __mul__
    def __sub__(self, o): return self.n.math('SUBTRACT', self, o)
    def __rsub__(self, o): return self.n.math('SUBTRACT', o, self)
    def __pow__(self, o): return self.n.math('POWER', self, o)
    def abs(self): return self.n.math('ABSOLUTE', self)
    def sin(self): return self.n.math('SINE', self)
    def max(self, o): return self.n.math('MAXIMUM', self, o)
    def min(self, o): return self.n.math('MINIMUM', self, o)
def lin(h): return tuple((c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4) for c in ((h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255))

def material(name, f):
    """f(n) -> colour socket (or hex), roughness (number or Val), bump height in metres (Val or None), and for costumes which tint goes there (0 none, .5 first, 1 second)."""
    m = bpy.data.materials.new(name); m.use_nodes = True; n = Nodes(m); col, rough, bump, *tint = f(n); t = n.t; L = t.links.new
    if isinstance(col, int): c = t.nodes.new('ShaderNodeRGB'); c.outputs[0].default_value = (*lin(col), 1); col = c.outputs[0]
    if not isinstance(rough, Val): rough = n.math('ADD', rough, 0)
    b = t.nodes.new('ShaderNodeBsdfPrincipled'); L(col, b.inputs['Base Color']); L(rough.s, b.inputs['Roughness'])
    if bump is not None: u = t.nodes.new('ShaderNodeBump'); u.inputs['Distance'].default_value = 1; u.inputs['Strength'].default_value = 1; L(bump.s, u.inputs['Height']); L(u.outputs[0], b.inputs['Normal'])
    e = t.nodes.new('ShaderNodeEmission'); r = t.nodes.new('ShaderNodeEmission'); L(col, e.inputs[0]); L(rough.s, r.inputs[0]); out = t.nodes.new('ShaderNodeOutputMaterial')
    w = t.nodes.new('ShaderNodeEmission'); L((tint[0] if tint and isinstance(tint[0], Val) else n.math('ADD', tint[0] if tint else 0, 0)).s, w.inputs[0])
    for k, s in (('look', b), ('color', e), ('rough', r), ('tint', w)): s.name = k
    L(b.outputs[0], out.inputs[0]); return m
def wire(kind):
    for m in bpy.data.materials:
        if m.node_tree and kind in m.node_tree.nodes: m.node_tree.links.new(m.node_tree.nodes[kind].outputs[0], next(n for n in m.node_tree.nodes if n.type == 'OUTPUT_MATERIAL').inputs[0])
def dress(o, m): o.data.materials.clear(); o.data.materials.append(m); return o

# --- From the fine model to the game -----------------------------------------------------------
def low(o, tris):
    c = copy(o, o.name + '_low'); m = c.modifiers.new('d', 'DECIMATE'); have = sum(len(p.vertices) - 2 for p in c.data.polygons); m.ratio = min(1, tris / have); m.use_collapse_triangulate = True; apply(c); smooth(c); return c
def unwrap(os, margin=0.003, angle=72, weights=None):
    """All parts on one sheet, each as large as it deserves. Cut up as the cloth lay before it creased, or smoothed over, so that folds do not tear it to shreds."""
    real = [points(o) for o in os]
    for o in os:
        m = o.data; flat = np.empty(len(m.vertices) * 3, np.float32); m.attributes['rest'].data.foreach_get('vector', flat); e = np.array([k.vertices[:] for k in m.edges]); x = flat.reshape(-1, 3).astype(np.float64)
        for _ in range(10): t = np.zeros_like(x); c = np.zeros(len(x)); np.add.at(t, e[:, 0], x[e[:, 1]]); np.add.at(t, e[:, 1], x[e[:, 0]]); np.add.at(c, e.ravel(), 1); x = x * .4 + t / np.maximum(c, 1)[:, None] * .6
        put(o, x.astype(np.float32))
    only(*os); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=margin, area_weight=1); bpy.ops.object.mode_set(mode='OBJECT')
    for o, x in zip(os, real): put(o, x)
    only(*os); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
    for o in os:
        k = (weights or {}).get(o.name, 1); uv = o.data.uv_layers.active.data; a = np.empty(len(uv) * 2, np.float32); uv.foreach_get('uv', a); uv.foreach_set('uv', a * k)
    only(*os); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(margin=margin, rotate=True); bpy.ops.object.mode_set(mode='OBJECT')
def bake(pairs, size, out, reach=0.02, ao=24, alone=(), tint=False):
    """pairs of (fine, low). `alone`: groups of names that are modelled away from the rest and must not shade it. Writes out-color, out-normal, out-orm (shade, roughness)."""
    from scipy.ndimage import distance_transform_edt
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.render.bake.margin = 0; sc.render.bake.use_selected_to_active = True; sc.render.bake.cage_extrusion = reach; sc.render.bake.max_ray_distance = reach * 2.2
    holder = bpy.data.materials.new('holder'); holder.use_nodes = True; node = holder.node_tree.nodes.new('ShaderNodeTexImage'); holder.node_tree.nodes.active = node
    for _, l in pairs: dress(l, holder); l.hide_render = True
    got = {}
    for kind, way, samples in (('color', 'EMIT', 4), ('rough', 'EMIT', 1), ('look', 'NORMAL', 4), ('look', 'AO', ao)) + ((('tint', 'EMIT', 2),) if tint else ()):
        im = bpy.data.images.new(way + kind, size, size, float_buffer=True, is_data=True); im.colorspace_settings.name = 'Non-Color'; im.generated_color = (0, 0, 0, 0); node.image = im; sc.cycles.samples = samples; wire(kind)
        for i, (h, l) in enumerate(pairs):
            mine = next((g for g in alone if h.name in g), None)
            for k, _ in pairs: k.hide_render = (k.name not in mine) if mine else any(k.name in g for g in alone)
            l.hide_render = False; only(h, l); bpy.ops.object.bake(type=way, use_clear=False); l.hide_render = True
        a = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(size, size, 4)[::-1]
        # Empty ground takes the nearest colour, once everything is there: a margin baked part by part would be painted over the neighbours.
        near = distance_transform_edt(a[..., 3] < .5, return_distances=False, return_indices=True); got[way + kind] = a[near[0], near[1]]
    from PIL import Image
    srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - 0.055); save = lambda a, n, q: Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(f'{out}-{n}.webp', quality=q, method=6)
    save(srgb(got['EMITcolor'][..., :3]), 'color', 86); save(got['NORMALlook'][..., :3], 'normal', 74); g = got['AOlook'][..., 0]; save(np.stack([g, got['EMITrough'][..., 0], got['EMITtint'][..., 0] if tint else np.zeros_like(g)], -1), 'orm', 72)
    wire('look')

def export(path, parts):
    """parts: {name: (object, weights(points) -> (bones 4, weights 4) or None)}. A small file of whole numbers, read by src/engine/skin.ts."""
    head, blob = {}, b''
    for name, (o, w) in parts.items():
        m = o.data; m.calc_loop_triangles(); uv = np.empty(len(m.loops) * 2, np.float32); m.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
        vi = np.empty(len(m.loops), np.int32); m.loops.foreach_get('vertex_index', vi); tri = np.array([t.loops[:] for t in m.loop_triangles], np.int32); nn = np.empty(len(m.loops) * 3, np.float32); m.corner_normals.foreach_get('vector', nn); nn = nn.reshape(-1, 3); nn = np.stack([nn[:, 0], nn[:, 2], -nn[:, 1]], 1)
        key = np.concatenate([vi[:, None], np.round(uv * 65535).astype(np.int64), np.round(nn * 40).astype(np.int64)], 1); _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True); back = back.ravel()
        P = points(o)[vi[first]]; lo, hi = P.min(0), P.max(0); idx = back[tri]; n = len(first)
        arr = [np.round((P - lo) / np.maximum(hi - lo, 1e-6) * 65535).astype('<u2'), np.round(np.clip(uv[first], 0, 1) * 65535).astype('<u2'), np.round(nn[first] * 127).astype('i1')]
        if w: b, k = w(P, vi[first]) if getattr(w, 'by_point', False) else w(P); k = np.round(k / k.sum(1, keepdims=True) * 255).astype(int); k[np.arange(n), k.argmax(1)] += 255 - k.sum(1); arr += [b.astype('u1'), k.astype('u1')]
        arr.append(idx.astype('<u2').ravel()); assert n < 65536; spec = []
        for a in arr:
            blob += b'\0' * (-len(blob) % 4); spec.append([len(blob), a.size]); blob += a.tobytes()
        head[name] = {'n': n, 'lo': [round(float(x), 5) for x in lo], 'hi': [round(float(x), 5) for x in hi], 'at': spec}; print(name, n, 'points', len(idx), 'triangles')
    h = json.dumps(head).encode(); h += b' ' * (-len(h) % 4); open(path, 'wb').write(struct.pack('<I', len(h)) + h + blob); print(path, (4 + len(h) + len(blob)) // 1024, 'KB')

def photo(path, at=(0, 1, 0), eye=(1.6, 1.3, -3), size=(700, 900), lens=60, samples=24):
    """A picture of the fine model, to look at while working."""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; sc.cycles.use_denoising = False; sc.view_settings.view_transform = 'AgX'
    if 'cam' not in bpy.data.objects:
        for n, p, e, s in (('key', (-2.5, 4, -3), 260, 0.8), ('fill', (3, 2, -2), 70, 2.5), ('back', (1.5, 3, 3), 200, 1)): l = bpy.data.lights.new(n, 'AREA'); l.energy = e; l.size = s; o = bpy.data.objects.new(n, l); o.location = V(*p); o.rotation_euler = (V(0, 1, 0) - V(*p)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)
        c = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); bpy.context.collection.objects.link(c); sc.camera = c; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.66, 0.8, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.5
    c = bpy.data.objects['cam']; c.data.lens = lens; c.location = V(*eye); c.rotation_euler = (V(*at) - V(*eye)).to_track_quat('-Z', 'Y').to_euler(); sc.render.resolution_x, sc.render.resolution_y = size; sc.render.resolution_percentage = 100; sc.render.filepath = path; sc.render.image_settings.file_format = 'PNG'; bpy.ops.render.render(write_still=True)
def fresh(): bpy.ops.wm.read_factory_settings(use_empty=True)
