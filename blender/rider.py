"""The snowboarder. `python rider.py photo` only looks, `python rider.py` writes the files for the game."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *

OUT = os.environ.get('OUT', '/tmp'); HERE = os.path.dirname(os.path.abspath(__file__))
# Joints of the rest pose, the same numbers as in src/games/yeti-run/body.ts.
HIP, SHOULDER, ELBOW, WRIST, OPEN = 0.95, (0.2, 1.46), 0.31, 0.27, 0.87  # OPEN: arms held this far from hanging
THIGH, SHIN, LEG, SPREAD = 0.46, 0.36, (0.1, 0.91), 0.16
def arm(s, d, z=0.0): return (s * (SHOULDER[0] + math.sin(OPEN) * d), SHOULDER[1] - math.cos(OPEN) * d, z)
def leg(s, d, z=0.0): return (s * (LEG[0] + math.sin(SPREAD) * d), LEG[1] - math.cos(SPREAD) * d, z)
both = lambda f: lambda P: np.minimum(f(P, 1), f(P, -1))
mirror = lambda f: lambda P: f(np.concatenate([np.abs(P[..., :1]), P[..., 1:]], -1))  # left = right

# --- The body under the clothes: a grown-up, padded by a mid-layer -----------------------------
def figure(P, fat=0.0):
    t = trunk(P, [(0.84, .165, .125), (0.95, .172, .13, .005), (1.08, .150, .112), (1.22, .165, .12, -.005), (1.36, .185, .125), (1.46, .165, .105, .008), (1.53, .085, .075, .012), (1.62, .06, .06, .0)])
    a = np.minimum(cone(P, arm(1, -.02), arm(1, ELBOW), .066, .048), cone(P, arm(1, ELBOW), arm(1, ELBOW + WRIST), .048, .036))
    l = np.minimum(cone(P, leg(1, .03), leg(1, THIGH), .088, .06), cone(P, leg(1, THIGH), leg(1, THIGH + SHIN + .06), .062, .05))
    return smin(smin(t, a, .05), l, .03) - fat

def jacket_field(P):
    t = trunk(P, [(0.72, .214, .168, .004, 2.2), (0.86, .212, .166, .004, 2.2), (1.0, .196, .15), (1.12, .186, .142), (1.26, .198, .15), (1.38, .212, .152, .002), (1.47, .185, .13, .008), (1.54, .118, .1, .008), (1.60, .088, .088, .0), (1.72, .092, .094, -.004)])
    a = np.minimum(cone(P, arm(1, -.03), arm(1, ELBOW), .094, .076), cone(P, arm(1, ELBOW), arm(1, ELBOW + WRIST + .08), .076, .062))
    return smin(t, a, .055)
def pants_field(P):
    t = trunk(P, [(0.78, .17, .14, .004, 2.2), (0.9, .19, .15, .004, 2.2), (1.0, .176, .138), (1.12, .165, .13)])
    a = np.minimum(cone(P, leg(1, .02), leg(1, THIGH), .118, .1), cone(P, leg(1, THIGH), leg(1, THIGH + SHIN + .16), .1, .112))
    return smin(t, a, .035)

down = lambda P: (np.abs(P[:, 0]) - SHOULDER[0]) * math.sin(OPEN) - (P[:, 1] - SHOULDER[1]) * math.cos(OPEN)  # along the sleeve
along = lambda P: (np.abs(P[:, 0]) - LEG[0]) * math.sin(SPREAD) - (P[:, 1] - LEG[1]) * math.cos(SPREAD)             # along the leg
bell = lambda x, at, w: np.exp(-((x - at) / w) ** 2)
CUFF, ANKLE, HEM, COLLAR = ELBOW + WRIST + .012, THIGH + SHIN + .07, .78, 1.615

def jacket():
    o = remesh(mesh('jacket', mirror(jacket_field), (-.8, .68, -.26), (.8, 1.76, .26)), .0095)
    cut(o, lambda x, y, z: y > HEM and y < COLLAR and down(A([x, y, z]))[0] < CUFF); remember(o)
    pin = lambda P: np.clip(sstep(P[:, 1], 1.5, 1.56) + sstep(down(P), CUFF - .04, CUFF - .02) + .03 * bell(P[:, 1], .8, .02), 0, 1)
    grow = lambda P: .035 + .05 * sstep(down(P), .05, .12) + .06 * bell(down(P), ELBOW, .09) + .05 * sstep(down(P), ELBOW + .1, CUFF - .05) + .075 * bell(P[:, 1], 1.05, .1) * (down(P) < .1) + .04 * bell(P[:, 1], .86, .05)
    f = sampled(lambda P: np.minimum(mirror(lambda Q: figure(Q, .012))(P), mirror(lambda Q: pants_field(Q) - .004)(P)), (-.8, .66, -.28), (.8, 1.76, .28))
    drape(o, f, pin, grow, bend=.55); end = [((0, HEM, 0), (0, -1, 0)), ((0, COLLAR, 0), (0, 1, 0))] + [(arm(s, CUFF), (s * math.sin(OPEN), -math.cos(OPEN), 0)) for s in (1, -1)]; return hem(o, end)
def pants():
    o = remesh(mesh('pants', mirror(pants_field), (-.45, -.25, -.25), (.45, 1.16, .25)), .0095)
    cut(o, lambda x, y, z: y < 1.07 and along(A([x, y, z]))[0] < ANKLE); remember(o)
    pin = lambda P: np.clip(sstep(P[:, 1], .98, 1.02) + sstep(along(P), ANKLE - .03, ANKLE - .01), 0, 1)
    grow = lambda P: .04 + .09 * sstep(along(P), THIGH + .08, ANKLE - .08) + .075 * bell(along(P), THIGH - .02, .1) + .06 * bell(along(P), .08, .08)
    f = sampled(mirror(lambda Q: figure(Q, .008)), (-.45, -.05, -.25), (.45, 1.2, .25)); drape(o, f, pin, grow, bend=.45, seed=4)
    return hem(o, [((0, 1.07, 0), (0, 1, 0))] + [(leg(s, ANKLE), (s * math.sin(SPREAD), -math.cos(SPREAD), 0)) for s in (1, -1)])

# --- Head --------------------------------------------------------------------------------------
HEAD = (0, 1.765, .0)
def face_field(P):
    c = A(*HEAD); q = P - c; x, y, z = abs_x(q)
    d = ellipsoid(q, (0, .015, .012), (.078, .105, .098)); d = smin(d, ellipsoid(q, (0, -.055, -.03), (.056, .062, .062)), .03)      # skull, jaw
    d = smin(d, ellipsoid(q, (0, -.103, -.066), (.022, .016, .018)), .02)                                                          # chin
    d = smin(d, ellipsoid(np.stack([x, y, z], -1), (.045, -.022, -.066), (.022, .018, .02)), .022)                                 # cheekbones
    d = smin(d, cone(q, (0, .018, -.088), (0, -.026, -.112), .009, .0125), .012); d = smin(d, sphere(np.stack([x, y, z], -1), (.0125, -.031, -.099), .0085), .006)  # nose
    d = smax(d, -sphere(np.stack([x, y, z], -1), (.0065, -.0395, -.106), .0035), .003)
    d = smin(d, ellipsoid(q, (0, -.0615, -.0905), (.021, .0065, .009)), .005); d = smin(d, ellipsoid(q, (0, -.0745, -.0885), (.0185, .0075, .0095)), .005)  # lips
    d = smax(d, -ellipsoid(q, (0, -.0675, -.1005), (.022, .0016, .008)), .003)
    return smin(d, cone(q, (0, -.05, .025), (0, -.2, .02), .052, .056), .03)
def abs_x(q): return np.abs(q[..., 0]), q[..., 1], q[..., 2]
def gaiter_field(P):
    """A fleece tube pulled up under the chin."""
    q = P - A(*HEAD); r = .012 * np.sin(q[..., 1] * 95 + 2 * np.sin(np.arctan2(q[..., 0], q[..., 2]) * 2)); y = q[..., 1]
    u = np.sqrt((q[..., 0] / .083) ** 2 + ((q[..., 2] + .012) / .09) ** 2); d = (u - 1) * .085 - r * .45
    return smax(d, np.abs(y + .165 + q[..., 2] * .28) - .055, .02)
def helmet_shell(P, r=0.0):
    q = P - A(*HEAD); return ellipsoid(q, (0, .045, .012), (.108 + r, .118 + r, .132 + r))
def helmet_field(P):
    q = P - A(*HEAD); x, y, z = abs_x(q); d = helmet_shell(P); d = smax(d, -helmet_shell(P, -.02), .004)
    brow = .052 + .02 * sstep(-z, .0, .1); low = np.where(z < -.02, brow, 0); edge = .05 - .115 * sstep(z, -.065, -.015) ; d = smax(d, edge - y, .008)  # high over the goggles, down behind the ears
    for i in (-1, 0, 1):                                                                                                                            # vents
        d = smax(d, -box(np.stack([q[..., 0], y, z], -1), (i * .04, .165 - abs(i) * .012, -.018), (.0085, .05, .034), .008), .006)
    d = smin(d, smax(helmet_shell(P, .0055), np.abs(y - (edge + .012)) - .007, .004), .004)                                                            # rim
    return d
def pads_field(P):
    q = P - A(*HEAD); x, y, z = abs_x(q); return ellipsoid(np.stack([x, y, z], -1), (.083, -.03, .012), (.02, .052, .04))
def goggles_field(P):
    q = P - A(*HEAD); x, y, z = abs_x(q); arc = np.sqrt((x / .088) ** 2 + ((z - .0) / .128) ** 2); d = (arc - 1) * .1; d = smax(d, -d - .03, .01)
    h = .038 - .012 * sstep(x, .05, .09); dip = .012 * (1 - sstep(x, .006, .024)); d = smax(d, np.abs(y - .014 - dip * .5) - h + dip * .6, .012); return smax(d, z + .03, .012)
def lens_field(P):
    q = P - A(*HEAD); x, y, z = abs_x(q); arc = np.sqrt((x / .09) ** 2 + (z / .131) ** 2); d = (arc - 1) * .1; d = smax(d, -d - .012, .004)
    h = .029 - .011 * sstep(x, .045, .085); dip = .014 * (1 - sstep(x, .006, .026)); d = smax(d, np.abs(y - .0145 - dip * .5) - h + dip * .6, .012); return smax(d, z + .048, .006)
def strap_field(P): q = P - A(*HEAD); d = helmet_shell(P, .0045); d = smax(d, -helmet_shell(P, -.004), .002); return smax(smax(d, np.abs(q[..., 1] - .035 - q[..., 2] * .12) - .018, .003), -(q[..., 2] + .05), .004)

# --- Hands, feet, rucksack ----------------------------------------------------------------------
def glove_field(P, s=1):
    """In the frame of a hanging right arm, the wrist at the origin: fingers down, thumb forward."""
    d = smin(ellipsoid(P, (0, -.055, 0), (.03, .05, .047)), cone(P, (0, .03, 0), (0, -.02, 0), .038, .033), .03)
    for i, l in ((-1.5, .058), (-.5, .07), (.5, .066), (1.5, .05)):
        k = A(-.006, -.095, i * .0215); m = k + A(-.014, -l * .55, 0); d = smin(d, np.minimum(cone(P, k, m, .0145, .0135), cone(P, m, m + A(-.03, -l * .42, 0), .0135, .0115)), .007)
    d = smin(d, np.minimum(cone(P, (-.008, -.04, -.036), (-.02, -.075, -.066), .0175, .016), cone(P, (-.02, -.075, -.066), (-.032, -.105, -.062), .016, .0135)), .012)
    cuff = smax(np.linalg.norm(P[..., [0, 2]] * A(1.08, 1), axis=-1) - .05 - .004 * np.sin(P[..., 1] * 260), np.abs(P[..., 1] - .03) - .03, .01); return smin(d, cuff, .008)
def boot_field(P):
    """One boot, the toes towards -x like the rider on the board; the sole at y = 0."""
    x, y, z = P[..., 0], P[..., 1], P[..., 2]; q = np.stack([x, y, z], -1)
    d = ellipsoid(q, (-.075, .05, 0), (.1, .062, .056)); d = smin(d, box(q, (-.015, .045, 0), (.145, .045, .052), .04), .03); d = smin(d, cone(q, (.055, .07, 0), (.045, .27, 0), .066, .07), .045)
    d = smin(d, cone(q, (-.03, .16, 0), (-.0, .3, 0), .03, .038), .03); d = smax(d, .012 - y, .006); d = smax(d, y - .3, .012)
    sole = smax(box(q, (-.01, .012, 0), (.158, .014, .057), .012), -np.maximum(np.abs(np.mod(x, .018) - .009) - .0025, y - .007), .002); d = smin(d, sole, .004)
    for i in range(5): d = smin(d, cone(q, (-.07 + i * .014, .098 + i * .034, -.022), (-.074 + i * .014, .104 + i * .034, .022), .0042, .0042), .002)
    return d
def binding_field(P):
    q = P; x, y, z = P[..., 0], P[..., 1], P[..., 2]; d = box(q, (-.005, -.008, 0), (.15, .012, .066), .01); d = np.minimum(d, box(q, (-.0, .025, .066), (.1, .03, .0045), .004)); d = np.minimum(d, box(q, (-.0, .025, -.066), (.1, .03, .0045), .004))
    back = smax(np.abs(np.linalg.norm(np.stack([x - .03, z], -1), axis=-1) - .088) - .0055, .045 - x, .006); d = np.minimum(d, smax(back, np.maximum(.0 - y, y - .27 + np.abs(z) * .5), .01))
    for cx, cy, r in ((-.085, .055, .07), (.0, .115, .082)):   # two straps across
        hoop = np.abs(np.sqrt((z) ** 2 + ((y - cy + .05) * .95) ** 2) - r) - .004; d = np.minimum(d, smax(smax(hoop, np.abs(x - cx + (y - cy) * .35) - .02, .004), .03 - y, .004)); d = np.minimum(d, box(q, (cx - .0, cy + .004, -.06), (.02, .011, .009), .004))
    return d
def pack_field(P):
    q = P - A(0, 1.24, .225); x, y, z = abs_x(q); d = box(q, (0, 0, .0), (.145, .21, .085), .06); d = smin(d, box(q, (0, -.085, .085), (.105, .085, .035), .03), .008); d = smin(d, box(q, (0, .17, -.0), (.15, .05, .095), .045), .012)
    d = smax(d, -np.maximum(np.abs(y - .118) - .003, -d - .006), .003); d = d + .0035 * np.sin(y * 70 + np.sin(x * 23) * 2.2) * sstep(z, .0, .07)
    d = np.minimum(d, box(np.stack([x, y, z], -1), (.153, -.06, .0), (.012, .05, .05), .01)); return d
def straps_field(P):
    x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]; f = mirror(jacket_field)(P); shell = np.abs(f - .012) - .0075
    s = smax(smax(shell, np.abs(x - .125 + (1.45 - y) * .03) - .024, .006), 1.08 - y, .008); s = smax(s, z - .15, .006)
    c = smax(smax(shell + .002, np.abs(y - 1.34) - .011, .004), np.maximum(x - .13, z), .004); return np.minimum(s, c)
def hood_field(P):
    """Folded back on the shoulders."""
    q = P - A(0, 1.575, .075); x, y, z = abs_x(q); a = np.arctan2(q[..., 0], q[..., 2]); ring = np.linalg.norm(np.stack([np.sqrt((x / 1.02) ** 2 + (z * 1.05 + .035) ** 2) - .098, (y - .03 * np.cos(a)) * .9], -1), axis=-1) - .036 * (.55 + .45 * np.cos(a * .55))
    bag = ellipsoid(q, (0, -.045, .045), (.1, .085, .04)); d = smin(ring, bag, .035); d = smax(d, -(z + .085), .03); return d + .004 * np.sin(x * 60 + y * 45)

def props():
    o = {}
    small = lambda n, f, lo, hi, h=.003: o.__setitem__(n, mesh(n, f, lo, hi, h))
    small('face', face_field, (-.11, 1.55, -.14), (.11, 1.9, .13), .0022); small('gaiter', gaiter_field, (-.12, 1.5, -.13), (.12, 1.71, .12)); small('helmet', helmet_field, (-.13, 1.67, -.15), (.13, 1.95, .17), .0026)
    small('pads', pads_field, (-.12, 1.66, -.05), (.12, 1.81, .07)); small('goggles', goggles_field, (-.12, 1.71, -.15), (.12, 1.85, .0)); small('lens', lens_field, (-.12, 1.71, -.15), (.12, 1.85, .0), .0026); small('strap', strap_field, (-.14, 1.72, -.08), (.14, 1.86, .17), .0026)
    small('glove', glove_field, (-.09, -.2, -.11), (.08, .08, .08), .0022); small('boot', boot_field, (-.2, -.01, -.09), (.15, .33, .09)); small('binding', binding_field, (-.17, -.03, -.1), (.15, .29, .1), .0026)
    small('pack', pack_field, (-.19, .99, .1), (.19, 1.49, .38), .004); small('straps', straps_field, (-.2, 1.05, -.22), (.2, 1.62, .2)); small('hood', hood_field, (-.17, 1.42, -.06), (.17, 1.68, .2))
    return o

def paint(o):
    W = 0x8e2a14
    def jkt(n):
        weave = n.noise(900, (1, 1, 1), 1) * .00016 + n.noise(60) * .0008; side = n.line(n.z, .0, .003) * n.step(n.y, 1.3, 1.25); yoke = n.y - n.z.abs() * .35 - 1.335; zipp = n.line(n.x, 0, .0085) * n.step(n.z, 0, -.02); teeth = (n.y * 900).sin() * .0008 * n.line(n.x, 0, .005)
        pock = n.line((n.x.abs() - .115) * .9 + (n.y - 1.0) * .42, 0, .0055) * n.line(n.y, 1.0, .078) * n.step(n.z, 0, -.02); chest = n.line(n.x, .095, .0045) * n.line(n.y, 1.27, .062) * n.step(n.z, 0, -.02)
        d = (n.x.abs() - SHOULDER[0]) * math.sin(OPEN) - (n.y - SHOULDER[1]) * math.cos(OPEN); cuff = n.step(d, ELBOW + WRIST - .035, ELBOW + WRIST - .032); hem = n.step(n.y, .802, .799)
        c = n.mix(0xc4431d, 0x343a43, n.step(yoke, .0, .002)); c = n.mix(c, 0xe9e4d8, n.line(yoke, -.012, .007)); c = n.mix(c, 0x2a2e34, (cuff + hem + zipp + pock + chest).min(1)); c = n.shade(c, n.noise(7, detail=5) * .5 + .76)
        seam = (n.line(yoke, 0, .004) + side + n.line(d, ELBOW + WRIST - .034, .004) + n.line(n.y, .801, .004)) * -.0022
        return c, .62 + n.noise(40) * .16 - zipp * .2, weave + seam + zipp * .0022 + teeth + pock * .0015 + chest * .0015
    def pnt(n):
        weave = n.noise(800, (1, .5, 1), 1) * .0002 + n.noise(50) * .0008; out = (n.x.abs() - .1) - (.91 - n.y) * .16; seam = n.line(out, .105, .004) * 0 + n.line(n.z, .0, .0035); knee = n.line(n.y, .60, .004) + n.line(n.y, .36, .004)
        gait = n.step(n.y, .20, .197); c = n.mix(0x5d635c, 0x454a4a, (n.line(n.y, .48, .12) * n.step(n.z, 0, -.03)).max(gait)); c = n.mix(c, 0x1b1d1f, n.line(n.z, -.05 , .005) * n.line(n.y, .78, .075)); return n.shade(c, n.noise(6, detail=5) * .55 + .74), .74 + n.noise(30) * .14, weave - (seam + knee * n.step(n.z, 0, -.02)) * .002
    def skin(n):
        y = n.y - HEAD[1]; lips = n.line(y, -.0685, .0125) * n.line(n.x, 0, .024) * n.step(n.z, -.085, -.0875); red = n.line(n.x.abs(), .045, .035) * n.line(y, -.02, .03) + n.line(n.x, 0, .016) * n.line(y, -.03, .018); beard = n.step(y, -.035, -.06) * n.step(n.z, .03, -.02)
        c = n.mix(0xc48d6c, 0xb5583f, red.min(1) * .42); c = n.mix(c, 0x5f4a40, beard * (n.noise(900, detail=1) * .5 + .12)); c = n.mix(c, 0x9c5347, lips * .8); return n.shade(c, n.noise(45) * .3 + .85), .5 + n.noise(200) * .1, n.noise(700, detail=2) * .0004
    shell = lambda n: (n.shade(n.mix(0x2c3036, 0xc4431d, n.line(n.x.abs() - (n.y - 1.8) * .12, .052, .0035)), n.noise(9, detail=5) * .2 + .9), .42 + n.noise(25, detail=5) * .16, n.noise(300) * .0001)
    fabric = lambda hexa, r=.85, s=500, b=.0005: lambda n: (n.shade(n.mix(hexa, hexa, n.noise(1)), n.noise(12, detail=5) * .5 + .75), r, n.noise(s, detail=2) * b)
    def lens(n): k = n.step(n.y + n.x * .25 + n.noise(9) * .012, 1.755, 1.81); return n.mix(0xd0541a, 0x2b2f74, k), .07, None
    def strap(n): return n.mix(0x17191c, 0xb9b3a6, n.line(n.y - 1.8 - (n.z * .12), 0, .006)), .8, n.noise(700, (1, 3, 1), 1) * .0004
    def glove(n): return n.shade(n.mix(0x303338, 0x6b4a33, n.step(n.x, -.012, -.022) * n.step(n.y, .0, -.02)), n.noise(14, detail=5) * .5 + .75), .6, n.noise(500) * .0004 + n.noise(40) * .001
    def boot(n): lace = n.step(n.x, -.02, -.045) * n.line(n.z, 0, .027) * n.step(n.y, .09, .1); c = n.mix(0x4d5156, 0x25272a, n.step(n.y, .03, .026)); c = n.mix(c, 0x6e6a62, lace * .7); return n.shade(c, n.noise(12, detail=5) * .5 + .75), .6, n.noise(260) * .0005 - n.line(n.x, .02, .003) * .0015
    def pack(n): zipp = n.line(n.y, 1.33, .004) + n.line(n.y, 1.205, .0045) * n.step(n.z, .25, .27); web = n.line(n.x.abs(), .075, .0125) * n.step(n.z, .2, .24); c = n.mix(0x5a6650, 0x3a4133, n.step(n.y, 1.375, 1.378)); c = n.mix(c, 0x15171a, (zipp + web).min(1)); return n.shade(c, n.noise(10, detail=5) * .5 + .75), .78, n.noise(600, detail=1) * .0006 + web * .0018 + zipp * .001
    looks = {'jacket': jkt, 'pants': pnt, 'face': skin, 'helmet': shell, 'goggles': fabric(0x1a1b1e, .5, 300, .0002), 'lens': lens, 'strap': strap, 'pads': fabric(0x1c1d20), 'gaiter': fabric(0x40505e, .95, 420, .0012), 'glove': glove, 'boot': boot, 'binding': fabric(0x2a2d31, .45, 300, .0002), 'pack': pack, 'straps': fabric(0x2b2e31, .8, 700, .0005), 'hood': fabric(0x343a43, .7, 900, .0002)}
    # Turned-in hems have no memory of their own: they take the place they ended up in.
    for n, x in o.items():
        if 'rest' not in x.data.attributes: remember(x)
        dress(x, material(n, looks[n]))

def build():
    fresh(); o = props(); o['jacket'] = jacket(); o['pants'] = pants(); paint(o); return o
def place(o):
    """Loose parts where they belong, only for a photograph."""
    for s in (1, -1):
        w = arm(s, ELBOW + WRIST + .02); g = copy(o['glove'], 'g'); g.location = V(*w); g.scale = (s, 1, 1); g.rotation_euler = (0, -s * OPEN, 0)
        for k in ('boot', 'binding'): b = copy(o[k], k + 'x'); b.rotation_euler = (0, 0, math.radians(-90)); b.location = V(s * .24, -.03, 0); 
    for k in ('glove', 'boot', 'binding'): o[k].hide_render = True
# --- For the game ------------------------------------------------------------------------------
TORSO, ARM_L, FORE_L, ARM_R, FORE_R, PELVIS, THIGH_L, SHIN_L, THIGH_R, SHIN_R = range(10)
def jacket_weights(P):
    n = len(P); right = P[:, 0] > 0; d = down(P); off = np.hypot((np.abs(P[:, 0]) - SHOULDER[0]) * math.cos(OPEN) + (P[:, 1] - SHOULDER[1]) * math.sin(OPEN), P[:, 2])
    arm_ = sstep(d, -.05, .1) * (1 - sstep(off, .11, .17)); fore = arm_ * sstep(d, ELBOW - .06, ELBOW + .06); low = (1 - arm_) * (1 - sstep(P[:, 1], .84, 1.06)); hip, tr, tl = thighs(P)
    # Below the belt the jacket goes where the trousers go, so that a raised knee lifts it instead of coming through.
    return four(n, (TORSO, 1 - arm_ - low), (np.where(right, ARM_R, ARM_L), arm_ - fore), (np.where(right, FORE_R, FORE_L), fore), (PELVIS, low * hip), (THIGH_R, low * tr), (THIGH_L, low * tl))
def thighs(P): right = sstep(P[:, 0], -.02, .02); leg_ = sstep(along(P), -.06, .11); return 1 - leg_, leg_ * right, leg_ * (1 - right)
def pants_weights(P):
    n = len(P); right = sstep(P[:, 0], -.02, .02); d = along(P); leg_ = sstep(d, -.06, .11); sh = leg_ * sstep(d, THIGH - .07, THIGH + .07)
    return four(n, (PELVIS, 1 - leg_), (THIGH_R, (leg_ - sh) * right), (SHIN_R, sh * right), (THIGH_L, (leg_ - sh) * (1 - right)), (SHIN_L, sh * (1 - right)))
TRIS = {'jacket': 5600, 'pants': 4600, 'face': 1500, 'gaiter': 500, 'helmet': 1700, 'pads': 220, 'goggles': 600, 'lens': 260, 'strap': 320, 'glove': 1000, 'boot': 1000, 'binding': 900, 'pack': 1500, 'straps': 700, 'hood': 700}
WORTH = {'face': 1.7, 'helmet': 1.2, 'goggles': 1.3, 'lens': 1.3, 'gaiter': 1.1, 'binding': .75, 'boot': .9, 'glove': 1.2}
def game(o, folder):
    fine = list(o); lows = {k: low(o[k], TRIS[k]) for k in fine}; unwrap([lows[k] for k in fine], weights={k + '_low': WORTH.get(k, 1) for k in fine})
    bake([(o[k], lows[k]) for k in fine], 2048, folder + '/rider', .016, 24, alone=(('glove',), ('boot', 'binding')))
    bpy.ops.wm.save_as_mainfile(filepath=OUT + '/rider-low.blend'); pack(lows, folder)
def pack(lows, folder):
    P = points(lows['pants']); k = .1 * sstep(P[:, 1], .74, .86); put(lows['pants'], P * np.stack([1 - k, k * 0 + 1, 1 - k], 1))  # tucked in where the jacket hides it
    rigid = lambda P: four(len(P), (TORSO, 1), (TORSO, 0), (TORSO, 0), (TORSO, 0))
    export(folder + '/rider.bin', {'jacket': (lows['jacket'], jacket_weights), 'pants': (lows['pants'], pants_weights), 'pack': (join('packs', *[lows[k] for k in ('pack', 'straps', 'hood', 'gaiter')]), rigid),
        'head': (join('heads', *[lows[k] for k in ('face', 'pads', 'helmet', 'goggles', 'lens', 'strap')]), None), 'glove': (lows['glove'], None), 'boot': (join('boots', lows['boot'], lows['binding']), None)})

if __name__ == '__main__':
    saved = OUT + '/rider.blend'
    if 'export' in sys.argv: bpy.ops.wm.open_mainfile(filepath=OUT + '/rider-low.blend'); pack({k: bpy.data.objects[k + '_low'] for k in TRIS}, os.path.join(HERE, '../src/assets/rider')); sys.exit()
    if 'again' in sys.argv: bpy.ops.wm.open_mainfile(filepath=saved); o = {x.name: x for x in bpy.data.objects if x.name in TRIS}
    else: o = build(); bpy.ops.wm.save_as_mainfile(filepath=saved)
    if 'photo' in sys.argv:
        place(o)
        for i, (at, eye, lens) in enumerate((((0, .95, 0), (1.3, 1.5, -3.4), 55), ((0, .95, 0), (-1.9, 1.7, 3), 55), ((0, 1.66, 0), (.5, 1.75, -1.25), 62))): photo(f'{OUT}/ph{i + 1}.png', at, eye, (640, 860), lens, 20)
    else: game(o, os.path.join(HERE, '../src/assets/rider'))
