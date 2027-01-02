"""The Yeti: skin, face, horns, napkin and hair. `photo` looks at the fine model, `again` starts from the last one, no word writes the files for the game."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *

OUT = os.environ.get('OUT', '/tmp'); HERE = os.path.dirname(os.path.abspath(__file__)); DEST = os.path.join(HERE, '../src/assets/yeti')
# Joints of the rest pose, the same numbers as in src/games/yeti-run/yeti.ts.
CHEST, SHOULDER, UPPER, FORE, OPEN = 1.62, (0.86, 2.12), 0.66, 0.66, 0.62
HIP, THIGH, SHIN = (0.4, 1.02), 0.44, 0.46
HEAD = (0, 2.62, -0.34); JAW = (0, -0.16, -0.08)   # the jaw's hinge, from the head's
def arm(s, d, x=0.0, z=0.0): c, n = math.cos(OPEN), math.sin(OPEN); return (s * (SHOULDER[0] + n * d + c * x), SHOULDER[1] - c * d + n * x, -.05 + z)
mirror = lambda f: lambda P: f(np.concatenate([np.abs(P[..., :1]), P[..., 1:]], -1))
def own(P):
    """Points in the frame of the hanging right arm, the shoulder at the origin."""
    c, n = math.cos(OPEN), math.sin(OPEN); x, y = P[..., 0] - SHOULDER[0], P[..., 1] - SHOULDER[1]; return np.stack([x * c + y * n, y * c - x * n, P[..., 2] + .05], -1)

def torso_field(P):
    """Built like an old gorilla: shoulders and hump above, a heavy belly below."""
    d = ellipsoid(P, (0, 1.95, .02), (.78, .56, .56)); d = smin(d, ellipsoid(P, (0, 1.42, -.05), (.72, .56, .62)), .25); d = smin(d, ellipsoid(P, (0, 2.28, .22), (.56, .34, .42)), .2)   # chest, belly, hump
    d = smin(d, ellipsoid(P, (.26, 2.02, -.38), (.33, .25, .2)), .1); d = smin(d, sphere(P, (.74, 2.14, -.03), .33), .16); return smin(d, cone(P, (0, 2.3, -.05), (0, 2.5, -.25), .34, .3), .15)
def limb_field(P):
    q = own(P); d = cone(q, (0, .02, 0), (0, -UPPER, 0), .3, .2); d = smin(d, ellipsoid(q, (.03, -.25, -.06), (.2, .3, .23)), .08); f = cone(q, (0, -UPPER, 0), (0, -UPPER - FORE, 0), .21, .15); f = smin(f, ellipsoid(q, (.02, -UPPER - .2, .01), (.2, .3, .22)), .08); return smin(d, f, .07)
def hand_field(P):
    """A heavy hand, palm to the thigh, the fingers closing round whatever he holds along z."""
    q = own(P) - A(0, -UPPER - FORE, 0); d = smin(cone(q, (0, .1, 0), (.02, -.08, 0), .14, .14), ellipsoid(q, (.045, -.17, 0), (.1, .17, .2)), .07)
    for i in range(4):
        z = (i - 1.5) * .112; r = .062 - .004 * abs(i - 1.3); a, b, c, e = A(.075, -.26, z), A(.08, -.4, z * 1.06), A(-.03, -.485, z * 1.08), A(-.125, -.425, z * 1.06)
        d = smin(d, cone(q, a, b, r * 1.08, r), .03); d = smin(d, cone(q, b, c, r * 1.04, r * .95), .016); d = smin(d, cone(q, c, e, r * .98, r * .8), .016)
        for k in (b, c): d = smin(d, sphere(q, k + A(.012, -.008, 0), r * .97), .02)
    d = smin(d, cone(q, (.02, -.1, -.15), (-.05, -.22, -.26), .075, .066), .04); return smin(d, cone(q, (-.05, -.22, -.26), (-.13, -.31, -.25), .066, .052), .015)
def leg_field(P):
    d = cone(P, (HIP[0], HIP[1], 0), (HIP[0] + .02, HIP[1] - THIGH, -.02), .33, .23); return smin(d, cone(P, (HIP[0] + .02, HIP[1] - THIGH, -.02), (HIP[0] + .02, .17, .02), .23, .16), .07)
def foot_field(P):
    q = P - A(HIP[0] + .02, .12, 0); d = smin(ellipsoid(q, (0, -.01, .07), (.15, .12, .17)), ellipsoid(q, (.0, -.015, -.16), (.2, .1, .26)), .08)
    for i in range(4): x = (i - 1.5) * .105; r = .066 - .006 * i; d = smin(d, smin(cone(q, (x * .9, -.03, -.3), (x * 1.06, -.045, -.47 + abs(i - .5) * .03), r * 1.05, r * .92), sphere(q, (x, -.01, -.4 + abs(i - .5) * .025), r * .9), .02), .025)
    return smax(d, -(q[..., 1] + .115), .02)
def claws_field(P):
    q = own(P) - A(0, -UPPER - FORE, 0); d = 9
    for i in range(4): z = (i - 1.5) * .112 * 1.06; d = np.minimum(d, cone(q, (-.13, -.43, z), (-.2, -.36, z), .032, .007))
    d = np.minimum(d, cone(q, (-.135, -.315, -.25), (-.2, -.345, -.235), .03, .007)); q = P - A(HIP[0] + .02, .12, 0)
    for i in range(4): x = (i - 1.5) * .105 * 1.06; z = -.5 + abs(i - .5) * .03; d = np.minimum(d, cone(q, (x, -.03, z), (x * 1.03, -.075, z - .1), .034, .008))
    return d

# --- Face, measured from the head's joint --------------------------------------------------------
EYE, EYE_R = (.148, .085, -.292), .07
slit = lambda x, z: -.232 - .03 * np.cos(np.clip(np.abs(x) / .24, 0, 1) * 3.14) * -.5 - .012                        # where the lips meet
def head_field(P):
    q = P - A(*HEAD); x = np.abs(q[..., 0]); y, z = q[..., 1], q[..., 2]; m = np.stack([x, y, z], -1)
    d = ellipsoid(q, (0, .12, .06), (.36, .4, .42)); d = smin(d, ellipsoid(q, (0, .42, .12), (.15, .16, .3)), .14)   # skull and its crest
    d = smin(d, cone(m, (.03, .172, -.375), (.25, .2, -.27), .072, .06), .055)                                      # brow
    d = smin(d, ellipsoid(m, (.235, -.01, -.24), (.12, .085, .12)), .06); d = smin(d, ellipsoid(q, (0, -.14, -.3), (.235, .17, .2)), .09)  # cheeks, muzzle
    d = smin(d, ellipsoid(q, (0, -.325, -.24), (.2, .115, .2)), .05); d = smin(d, cone(q, (0, .13, -.36), (0, .0, -.455), .04, .055), .05)   # jaw, bridge of the nose
    d = smax(d, -ellipsoid(m, (EYE[0], EYE[1] - .004, -.4), (.08, .05, .1)), .03); d = smin(d, ellipsoid(m, (EYE[0] + .005, EYE[1] - .07, -.335), (.085, .024, .045)), .025)  # sockets, bags under the eyes
    n = smin(ellipsoid(q, (0, -.022, -.495), (.062, .05, .05)), ellipsoid(m, (.066, -.04, -.47), (.052, .044, .05)), .025); n = smax(n, -ellipsoid(m, (.048, -.058, -.527), (.026, .02, .05)), .014); d = smin(d, n, .022)
    d = smin(d, smax(ellipsoid(q, (0, -.15, -.34), (.215, .1, .19)), slit(x, z) + .01 - y, .025), .03)               # upper lip
    d = smin(d, smax(ellipsoid(q, (0, -.305, -.31), (.175, .085, .185)), y - slit(x, z) + .012, .025), .03)          # lower lip
    for i, (a, w) in enumerate(((.255, .008), (.292, .007), (.33, .006))): d = d + w * np.exp(-((y - a - .05 * np.cos(x * 9 + i)) / .011) ** 2) * (z < -.1) * (x < .24)   # furrows
    for i in range(3): r = np.hypot(x - .02, y + .03); d = d + .006 * np.exp(-((r - .17 - i * .032) / .009) ** 2) * sstep(-y, -.06, .06) * sstep(x, .1, .16) * (z < -.15)   # folds beside the nose
    d = d + .004 * np.sin(q[..., 0] * 41 + np.sin(y * 23) * 1.5) * np.sin(y * 37 + np.sin(q[..., 0] * 19)) * (z < .0)
    gap = np.abs(y - slit(x, z)) - .0125; d = smax(d, -smax(smax(gap, x - .205, .01), z + .1, .01), .008); d = smax(d, -ellipsoid(q, (0, -.245, -.24), (.165, .05, .17)), .012)   # mouth
    return smin(d, ellipsoid(m, (.375, .07, .04), (.03, .1, .075)), .03)                                              # ears
def teeth_field(P, low):
    q = P - A(*HEAD); x = np.abs(q[..., 0]); d = np.full(x.shape, 9, np.float32); m = np.stack([x, q[..., 1], q[..., 2]], -1); arc = lambda t: (.135 * math.sin(t), -.395 + .15 * (1 - math.cos(t)) + (.02 if low else 0))
    for i in range(6):
        a, z = arc(.12 + i * .235); k = i == 2; l = (.075 if k else .03) * (.85 if low else 1); y = -.262 if low else -.222; s = 1 if low else -1
        d = np.minimum(d, cone(m, (a, y - s * .012, z), (a * .99, y + s * l, z - (.008 if k else 0)), .0185 if k else .0155, .0045 if k else .0115))
    gum = smax(np.abs(np.hypot(x / .135, (q[..., 2] + .245) / .15) - 1) * .14 - .02, np.maximum(np.abs(q[..., 1] - (-.285 if low else -.2)) - .024, q[..., 2] + .25), .01); return smin(d, gum, .006)
def tongue_field(P): q = P - A(*HEAD); return ellipsoid(q, (0, -.278, -.26), (.088, .022, .13)) + .005 * np.exp(-(q[..., 0] / .012) ** 2)
def horns_field(P):
    q = P - A(*HEAD); x = np.abs(q[..., 0]); m = np.stack([x, q[..., 1], q[..., 2]], -1); d = np.full(x.shape, 9, np.float32); last = None; N = 15
    for i in range(N + 1):
        t = i / N; a = t * 2.15; c = A(.27 + .25 * math.sin(a * .92) + .02 * t, .33 + .3 * (1 - math.cos(a)) * .95 + .04 * t, .05 - .2 * t * t); r = .088 * (1 - t) ** .75 + .006
        if last is not None: d = smin(d, cone(m, last[0], c, last[1], r), .006)
        if i < N - 2: d = smin(d, sphere(m, c, r * 1.07), .01)                                                            # growth rings
        last = (c, r)
    return d

def skin_weights(P):
    """Bones: torso, arm, forearm (left, right), thigh, shin, foot (left, right), head, jaw, brows, corners of the mouth."""
    n = len(P); right = P[:, 0] > 0; M = np.concatenate([np.abs(P[:, :1]), P[:, 1:]], 1); q = own(M); d, off = -q[:, 1], np.hypot(q[:, 0], q[:, 2])
    a = sstep(d, -.12, .22) * (1 - sstep(off, .33, .5)); f = a * sstep(d, UPPER - .13, UPPER + .13); y = P[:, 1]; l = (1 - a) * (1 - sstep(y, HIP[1] - .2, HIP[1] + .16)) * (M[:, 0] < .95); s = l * (1 - sstep(y, HIP[1] - THIGH - .12, HIP[1] - THIGH + .12)); t = l * (1 - sstep(y, .14, .27)); s = s - t; side = sstep(P[:, 0], -.07, .07)
    h = (1 - a) * sstep(y + P[:, 2] * -.35, 2.42, 2.62) * (M[:, 0] < .62); r = P - A(*HEAD); x, yy, z = np.abs(r[:, 0]), r[:, 1], r[:, 2]; cut_ = slit(x, z); soft_ = .004 + .17 * np.maximum(sstep(x, .15, .3), sstep(z, -.3, -.05)); face = h * sstep(-z, -.02, .14)
    j = face * sstep(cut_ - yy, -soft_, soft_) * (1 - sstep(x, .3, .42)); b = face * np.exp(-((yy - .21) / .075) ** 2) * sstep(-z, .12, .22) * (x < .4); side_b = sstep(r[:, 0], -.03, .03); c = face * np.exp(-(((x - .2) / .07) ** 2 + ((yy - cut_) / .09) ** 2)) * sstep(-z, .1, .2) * .8
    j = j * (1 - c * .55); rest = np.maximum(h - j - b - c, 0); cols = [(TORSO, np.maximum(1 - a - l - h, 0)), (np.where(right, ARM_R, ARM_L), a - f), (np.where(right, FORE_R, FORE_L), f), (THIGH_R, (l - s - t) * side), (THIGH_L, (l - s - t) * (1 - side)), (np.where(right, SHIN_R, SHIN_L), s), (np.where(right, FOOT_R, FOOT_L), t), (HEAD_B, rest), (JAW_B, j), (BROW_R, b * side_b), (BROW_L, b * (1 - side_b)), (np.where(right, LIP_R, LIP_L), c)]
    return four(n, *cols)
TORSO, ARM_L, FORE_L, ARM_R, FORE_R, THIGH_L, SHIN_L, FOOT_L, THIGH_R, SHIN_R, FOOT_R, HEAD_B, JAW_B, BROW_L, BROW_R, LIP_L, LIP_R = range(17)

def body_field(P): d = smin(torso_field(P), limb_field(P), .12); d = smin(d, leg_field(P), .14); return d
def full(P): return smin(mirror(body_field)(P), head_field(P), .07)
def build():
    fresh(); o = {}; put_ = lambda n, f, lo, hi, h: o.__setitem__(n, mesh(n, f, lo, hi, h))
    put_('body', lambda P: smin(smin(mirror(body_field)(P), mirror(hand_field)(P), .03), mirror(foot_field)(P), .05), (-2.05, -.03, -.85), (2.05, 2.75, .85), .017)
    put_('head', lambda P: smax(head_field(P), 2.27 - P[..., 1] + (P[..., 2] + .3) * .25, .02), (-.5, 2.1, -.95), (.5, 3.25, .25), .0068); put_('claws', mirror(claws_field), (-2.05, -.05, -.75), (2.05, 1.5, .4), .011)
    put_('horns', horns_field, (-.75, 2.8, -.72), (.75, 3.6, -.1), .008); put_('teethup', lambda P: teeth_field(P, False), (-.2, 2.25, -.82), (.2, 2.5, -.5), .0045); put_('teethlow', lambda P: teeth_field(P, True), (-.2, 2.25, -.82), (.2, 2.5, -.5), .0045); put_('tongue', tongue_field, (-.12, 2.28, -.8), (.12, 2.4, -.4), .006)
    o['bib'] = napkin(); paint(o); return o
def napkin():
    """A gingham napkin tied round his neck: a flat cloth let fall over the chest."""
    nx, ny = 64, 74; u, v = np.meshgrid(np.linspace(-1, 1, nx), np.linspace(0, 1, ny)); w, h = .46, .9; f = sampled(lambda P: full(P) - .11, (-.95, .7, -1.25), (.95, 2.75, .1), .025)
    half = w * (.52 + .48 * sstep(v, 0, .3)); P = np.stack([u * half, 2.2 - v * h, np.full(u.shape, -1.05)], -1).reshape(-1, 3).astype(np.float64)
    for _ in range(400):                                                                                           # laid against him
        d, g = f(P.astype(np.float32)); P[:, 2] += np.clip(d, -.02, .02) * .6
    idx = np.arange(nx * ny).reshape(ny, nx); q = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1).reshape(-1, 4); o = obj('bib', P.astype(np.float32), q); flat = np.stack([u * w, -v * h, 0 * u], -1).reshape(-1, 3).astype(np.float32)
    pin = lambda X: np.r_[np.ones(nx * 2), np.zeros(len(X) - nx * 2)]; drape(o, f, pin, lambda X: .03 + .03 * sstep(2.15 - X[:, 1], 0, .5), steps=130, bend=.8, gravity=1.2, gap=.01); a = o.data.attributes.new('rest', 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', flat.ravel()); return o

def paint(o):
    def hide(n):
        x, y, z = n.x.abs(), n.y - HEAD[1], n.z - HEAD[2]; big = n.noise(3.5, detail=6); red = n.line(y, -.24, .03) * n.line(x, 0, .22) * n.step(z, -.2, -.3); hole = (x * 5.6) ** 2 + ((y + .245).abs() * 17) ** 2 + ((z + .24).abs() * 5.4) ** 2; inside = n.step(hole, 1.1, .9)
        pale = (n.line(y, -.16, .2) * n.line(x, 0, .3) * n.step(z, -.1, -.25)).max(0); c = n.mix(0x5d524d, 0x8d7c70, pale * (big * .8 + .15)); c = n.mix(c, 0x2b2422, n.line(y, -.03, .07) * n.line(x, 0, .125) * n.step(z, -.4, -.46) * .8); c = n.mix(c, 0x6e4540, red * .5); c = n.mix(c, 0x35110f, inside)
        pores = n.noise(95, detail=2); crease = (n.noise(38, (1, 2, 1), 3) - .5).abs(); return n.shade(c, big * .55 + .7 - n.step(crease, .035, .0) * .1), .52 + big * .25 - pale * .08, pores * .004 - n.step(crease, .05, .0) * .0013 + n.noise(9) * .01
    horn = lambda n: (n.shade(n.mix(0x3a2f27, 0xa89578, n.step(n.y, 3.02, 3.32) * (n.noise(12) * .6 + .6)), n.noise(30, (1, .3, 1), 5) * .7 + .6), .42 + n.noise(30) * .2, n.noise(40, (1, .25, 1), 4) * .004)
    claw = lambda n: (n.shade(n.mix(0x231d1a, 0x4b4038, n.noise(25)), n.noise(50) * .4 + .8), .35, n.noise(60) * .001)
    def tooth(n): q = n.y - HEAD[1]; gum = n.step((q + .2425).abs(), .012, .03); return n.shade(n.mix(0xe2d5b4, 0x8a3f3c, gum), n.noise(40) * .4 + .8), .3, n.noise(90) * .0006
    def check(n):
        k = lambda v: n.step((v * 26.5).sin(), -.25, .25); weave = ((n.x * 1500).sin() * (n.y * 1500).sin()) * .0006; c = n.mix(0xe4dccb, 0xa3231f, (k(n.x) + k(n.y + .03)) * .5); spots = n.step(n.noise(5.5, detail=2), .64, .68); c = n.mix(c, 0x8a5a2a, spots * .45); return n.shade(c, n.noise(6) * .3 + .85), .88, weave - n.line(n.x.abs(), .475, .006) * .002
    looks = {'body': hide, 'head': hide, 'claws': claw, 'horns': horn, 'teethup': tooth, 'teethlow': tooth, 'tongue': lambda n: (n.shade(n.mix(0xa04a4a, 0x7c3438, n.noise(20)), n.noise(60) * .4 + .8), .3, n.noise(120) * .002), 'bib': check}
    for k, x in o.items():
        if 'rest' not in x.data.attributes: remember(x)
        dress(x, material(k, looks[k]))

# --- Hair ----------------------------------------------------------------------------------------
def strands(path, W=1024, H=512, cols=8):
    """Eight locks side by side, root at the top: fine hairs that draw together into a few points."""
    from PIL import Image, ImageDraw
    rnd = np.random.default_rng(5); K = 3; im = Image.new('RGBA', (W * K, H * K), (190, 182, 172, 0)); d = ImageDraw.Draw(im); w = W * K / cols; t = np.linspace(0, 1, 26)
    for c in range(cols):
        tips = np.sort(rnd.uniform(.08, .92, 7)); grey = rnd.uniform(.94, 1.03); warm = rnd.uniform(-.01, .03); bend = rnd.uniform(-.16, .16)
        for i in range(120):
            u = rnd.uniform(.16, .84); far = i / 120; l = H * K * (.98 - .62 * rnd.random() ** 1.4) * (1 - .3 * (abs(u - .5) * 2) ** 2); to = tips[np.argmin(np.abs(tips - u + rnd.normal(0, .1)))]; pull = rnd.uniform(.2, .9)
            x = (u + (to - u) * pull * t ** 1.3 + bend * t ** 2 + .012 * np.sin(t * 9 + i)) * w + c * w; y = t * l; tone = (.5 + .5 * far) * rnd.uniform(.86, 1.06) * grey
            for k in range(len(t) - 1):
                a = A(118, 107, 98) * (1 - sstep(np.float32(t[k]), 0, .5)) + A(232, 224, 212) * sstep(np.float32(t[k]), 0, .5); col = a * tone * A(1 + warm, 1, 1 - warm); d.line([x[k], y[k], x[k + 1], y[k + 1]], fill=(*[int(v) for v in np.clip(col, 0, 255)], 255), width=max(1, int((1 - t[k] * .75) * 2.6 * K)))
    a = np.asarray(im).astype(np.float32).reshape(H, K, W, K, 4); al = a[..., 3:4] / 255; m = al.mean((1, 3)); rgb = (a[..., :3] * al).sum((1, 3)) / np.maximum(al.sum((1, 3)), 1e-3); under = A(150, 141, 132) + (A(228, 220, 208) - A(150, 141, 132)) * np.linspace(0, 1, H)[:, None, None]
    rgb = np.where(m > .02, rgb, under); Image.fromarray(np.concatenate([rgb, m * 255], -1).clip(0, 255).astype(np.uint8)).save(path, quality=84, method=6, exact=True)
def coat(skins, many=5600):
    """Locks set into the skin, lying the way hair falls. Each moves with the spot it grows from."""
    rnd = np.random.default_rng(3); V, N, C = [], [], []
    for o in skins:
        m = o.data; m.calc_loop_triangles(); P = points(o); n = np.empty(len(P) * 3, np.float32); m.vertices.foreach_get('normal', n); n = n.reshape(-1, 3); n = np.stack([n[:, 0], n[:, 2], -n[:, 1]], 1); t = np.array([k.vertices[:] for k in m.loop_triangles]); V.append(P[t]); N.append(n[t])
    V, N = np.concatenate(V), np.concatenate(N); area = np.linalg.norm(np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0]), axis=1); pick = rnd.choice(len(V), 60000, p=area / area.sum()); b = rnd.dirichlet((1, 1, 1), 60000)[..., None]; P, n = (V[pick] * b).sum(1), (N[pick] * b).sum(1); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
    M = np.concatenate([np.abs(P[:, :1]), P[:, 1:]], 1); q = own(M); down_, off = -q[:, 1], np.hypot(q[:, 0], q[:, 2]); on_arm = (down_ > -.05) & (off < .42) & (M[:, 0] > .8); r = P - A(*HEAD); x, y, z = np.abs(r[:, 0]), r[:, 1], r[:, 2]; head = (r[:, 1] > -.42) & (x < .5) & (P[:, 1] > 2.3) & ~((z > .2) & (y < .1))
    face = head & (z < -.1) & (y < .3 - .2 * sstep(x, .22, .36)) & (y > -.4) & (x < .36); under = (M[:, 0] < .24 + .14 * sstep(2.1 - P[:, 1], 0, .5)) & (P[:, 1] > 1.35) & (P[:, 1] < 2.1) & (P[:, 2] < -.2); horn = np.linalg.norm(M - A(.27, 2.95, -.29), axis=1) < .1
    ok = ~face & ~under & ~horn & ~(on_arm & (down_ > UPPER + FORE - .02)) & (P[:, 1] > .2)
    L = np.full(len(P), .34); L = np.where(on_arm, .33 + .08 * sstep(down_, .5, .8) - .25 * sstep(down_, UPPER + FORE - .36, UPPER + FORE - .05), L); L = np.where(P[:, 1] < 1, .27 - .13 * sstep(-P[:, 1], -.5, -.25), L); L = np.where((P[:, 1] > 2) & (M[:, 0] < .5) & (P[:, 2] < -.2) & ~on_arm, .17, L); L = np.where(head, .19 + .09 * sstep(z, -.1, .25), L); beard = (y < -.3) & (y > -.6) & (P[:, 2] < -.3) & (M[:, 0] < .42); L = np.where(beard, .15, L); L = np.where(head & (z < -.02), .12, L)
    want = np.where(head, 3, 1) * np.where(beard, 2, 1); order = rnd.permutation(np.flatnonzero(ok)); order = order[rnd.random(len(order)) < want[order] / 3]
    from scipy.spatial import cKDTree
    gap = .043 / np.sqrt(want); taken = np.zeros(len(P), bool); gone = np.zeros(len(P), bool); tree = cKDTree(P); count = 0                                # no two closer than the length asks
    for i in order:
        if gone[i]: continue
        taken[i] = True; gone[tree.query_ball_point(P[i], gap[i])] = True; count += 1
    roots = rnd.permutation(np.flatnonzero(taken))[:many]; print('locks', count, len(roots)); P, n, L, x, z, head, on_arm, down_, beard = (k[roots] for k in (P, n, L, x, z, head, on_arm, down_, beard)); side = np.sign(P[:, 0]); k = len(P)
    c, s = math.cos(OPEN), math.sin(OPEN); D = np.stack([side * .55 * sstep(P[:, 1], 1.7, 2.3), np.full(k, -1.), np.sign(P[:, 2]) * .25 * sstep(P[:, 1], 1.8, 2.3)], 1); D[on_arm] = np.stack([side * (s - .25), np.full(k, -c), np.full(k, .12)], 1)[on_arm]
    hd = head & ~beard; D[hd] = np.stack([np.clip(P[:, 0] / .16, -1, 1) * .25 + side * x * 1.3, -.5 - .9 * sstep(x, .15, .4), .9 + 0 * x], 1)[hd]; fr = hd & (z < .08) & (P[:, 1] > HEAD[1] + .2); D[fr] = np.stack([P[:, 0] * 2.2, -.5 + 0 * x, -1 + 0 * x], 1)[fr]; D += rnd.normal(0, .2, D.shape); T = D - (D * n).sum(1, keepdims=True) * n; T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9
    l = (L * 1.3 * rnd.uniform(.75, 1.25, k))[:, None]; W_ = np.cross(n, T); W_ += n * rnd.uniform(-.45, .45, k)[:, None]; W_ *= l * np.where(head, .6, .44)[:, None] * rnd.uniform(.85, 1.2, k)[:, None] * .5; v, nn, uv = [], [], []; col = rnd.integers(0, 8, k); flip = rnd.random(k) < .5
    for t in (0, .5, 1):
        mid = P - n * .012 + l * (T * t + n * (.34 * math.sin(t * 2.1)) * .62) + np.stack([0 * x, -l[:, 0] * .16 * t * t, 0 * x], 1); m = n * 1. + T * .25 * t + rnd.normal(0, .07, n.shape); m /= np.linalg.norm(m, axis=1, keepdims=True)
        for sd in (-1, 1): v.append(mid + W_ * sd - n * l * .05); nn.append(m); u = (sd * np.where(flip, -1, 1) + 1) / 2; uv.append(np.stack([(col + .03 + .94 * u) / 8, np.full(k, .998 - t * .99)], 1))
    v, nn, uv = (np.stack(a, 1).reshape(-1, a[0].shape[1]).astype(np.float32) for a in (v, nn, uv)); base = np.arange(k)[:, None, None] * 6; f = (base + np.array([[0, 1, 3, 2], [2, 3, 5, 4]])[None]).reshape(-1, 4); o = obj('fur', v, f); layer = o.data.uv_layers.new(); li = np.empty(len(o.data.loops), np.int32); o.data.loops.foreach_get('vertex_index', li); layer.data.foreach_set('uv', uv[li].ravel())
    o.data.normals_split_custom_set_from_vertices([(a, -c_, b_) for a, b_, c_ in nn.tolist()]); bones, ws = skin_weights(P.astype(np.float32))
    def w(_, at): return bones[at // 6], ws[at // 6]
    w.by_point = True; return o, w

# --- For the game --------------------------------------------------------------------------------
TRIS = {'body': 5600, 'head': 5200, 'claws': 700, 'horns': 900, 'teethup': 560, 'teethlow': 560, 'tongue': 120, 'bib': 900}
WORTH = {'body': .42, 'head': 1.35, 'claws': .6, 'horns': .9, 'bib': .75}
def game(o):
    lows = {k: low(o[k], t) for k, t in TRIS.items()}; unwrap(list(lows.values()), weights={k + '_low': WORTH.get(k, 1) for k in TRIS})
    bake([(o[k], lows[k]) for k in TRIS], 1536, DEST + '/yeti', .016, 20, alone=(('bib',), ('teethup', 'teethlow', 'tongue'))); bpy.ops.wm.save_as_mainfile(filepath=OUT + '/yeti-low.blend'); pack(lows)
def pack(lows):
    strands(DEST + '/yeti-fur.webp'); fur, hang = coat([lows['body'], lows['head']])
    export(DEST + '/yeti.bin', {'body': (join('skin', lows['body'], lows['head'], lows['claws']), skin_weights), 'head': (join('heads', lows['horns'], lows['teethup']), None), 'jaw': (join('jaws', lows['teethlow'], lows['tongue']), None), 'bib': (lows['bib'], None), 'fur': (fur, hang)})

def ball_(s, n=24):
    t, f = np.meshgrid(np.linspace(0, math.pi, n), np.linspace(0, 2 * math.pi, n)); v = np.stack([np.sin(t) * np.cos(f), np.cos(t), np.sin(t) * np.sin(f)], -1).reshape(-1, 3) * EYE_R + A(s * EYE[0], EYE[1], EYE[2]) + A(*HEAD); i = np.arange(n * n).reshape(n, n); return v, np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
if __name__ == '__main__':
    saved = OUT + '/yeti.blend'
    if 'export' in sys.argv: bpy.ops.wm.open_mainfile(filepath=OUT + '/yeti-low.blend'); pack({k: bpy.data.objects[k + '_low'] for k in TRIS}); sys.exit()
    if 'again' in sys.argv: bpy.ops.wm.open_mainfile(filepath=saved); o = {x.name: x for x in bpy.data.objects if x.type == 'MESH'}
    else: o = build(); bpy.ops.wm.save_as_mainfile(filepath=saved)
    if 'photo' in sys.argv:
        for s in (1, -1): e = obj('eye', *ball_(s)); dress(e, material('eye', lambda n: (0xcfc2a8, .1, None)))
        for i, (at, eye, lens) in enumerate((((0, 1.55, 0), (2.2, 2.3, -7.5), 50), ((0, 2.6, -.4), (.7, 2.7, -2.9), 62), ((0, 2.58, -.4), (-2, 2.5, -1.9), 62))): photo(f'{OUT}/ph{i + 1}.png', at, eye, (640, 860) if i == 0 else (640, 860), lens, 16)
    else: os.makedirs(DEST, exist_ok=True); game(o)
