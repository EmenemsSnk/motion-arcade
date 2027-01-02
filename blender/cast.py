"""The ski jumper, the goalkeeper and the shooters. `python cast.py NAME` with the words of README.md after it.

They share the rest pose of rider.py and most of its shapes. The robot is made in stiff pieces, each hanging from its joint at the origin.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rider import *
import rider as R

sym = lambda q: np.stack([np.abs(q[..., 0]), q[..., 1], q[..., 2]], -1)
small = lambda n, f, lo, hi, h=.003: mesh(n, f, lo, hi, h)
def local(P, joint, tilt):
    """Into the frame of the right arm or leg: the joint at the origin, the limb hanging down."""
    q = sym(P) - A(*joint, 0); c, s = math.cos(tilt), math.sin(tilt); return np.stack([q[..., 0] * c + q[..., 1] * s, -q[..., 0] * s + q[..., 1] * c, q[..., 2]], -1)
def garment(name, f, lo, hi, keep, ends, body, pin, grow, bend=.5, res=.0095, seed=1):
    o = remesh(mesh(name, mirror(f), lo, hi), res); cut(o, keep); remember(o); drape(o, sampled(mirror(body), tuple(A(*lo) - .02), tuple(A(*hi) + .02)), pin, grow, bend=bend, seed=seed); return hem(o, ends)
cuffs = lambda at: [(arm(s, at), (s * math.sin(OPEN), -math.cos(OPEN), 0)) for s in (1, -1)]
ankles = lambda at: [(leg(s, at), (s * math.sin(SPREAD), -math.cos(SPREAD), 0)) for s in (1, -1)]
D = lambda x, y, z: down(A([x, y, z]))[0]
L_ = lambda x, y, z: along(A([x, y, z]))[0]

# --- Heads with eyes ----------------------------------------------------------------------------
EYE = (.0315, .004, -.0765)
def person_field(P, age=0.0, wide=1.0):
    q = P - A(*HEAD); q = q * A(1 / wide, 1, 1); d = face_field(q + A(*HEAD)); m = sym(q)
    d = smin(d, ellipsoid(m, (.033, .0235, -.085), (.026, .007, .0135)), .012)                                   # brows
    d = smax(d, -ellipsoid(m, (.0315, .003, -.094), (.02, .0125, .0145)), .008)                                  # sockets
    ball_ = np.linalg.norm(m - A(*EYE), axis=-1); tilt = m[..., 1] - EYE[1]
    d = smin(d, smax(ball_ - .0158, .0052 - .002 * age - tilt, .002), .003); d = smin(d, smax(ball_ - .0155, tilt + .0062, .002), .003)   # lids
    d = smin(d, ellipsoid(m, (.084, -.006, .014), (.009, .031, .02)), .008); d = smax(d, -ellipsoid(m, (.0945, -.003, .008), (.006, .02, .0115)), .004)   # ears
    if age:
        d = smin(d, ellipsoid(m, (.045, -.068, -.045), (.026, .03, .032)), .025); d = smin(d, sphere(q, (0, -.0295, -.108), .0135), .008)   # jowls and a proper nose
        d = d + .0011 * age * np.sin(m[..., 1] * 420 + np.sin(m[..., 0] * 60) * 1.5) * sstep(-m[..., 2], .05, .09) * sstep(m[..., 1], .03, .05)
        fold = np.abs(m[..., 0] - .02 - (-.03 - m[..., 1]) * .55); d = d + .0022 * age * np.exp(-(fold / .0035) ** 2) * sstep(-m[..., 1], .03, .04) * (1 - sstep(-m[..., 1], .066, .08)) * (m[..., 2] < -.06)
    return d
def eyes_field(P): return np.linalg.norm(sym(P - A(*HEAD)) - A(*EYE), axis=-1) - .0137
box_ = ((-.12, 1.55, -.15), (.12, 1.92, .15))
def strands(q, n, deep): a = np.arctan2(q[..., 0], q[..., 2]); return deep * np.sin(a * n + 3 * np.sin(q[..., 1] * 40 + a * 3)) + deep * .6 * np.sin(a * n * 2.3 + q[..., 1] * 90)

def skin_paint(hexa=0xc48d6c, red=0xb5583f, hair=0x4a3626, beard=0.0, brow=1.0):
    def f(n):
        y = n.y - HEAD[1]; x = n.x.abs(); front = n.step(n.z, -.05, -.07); lips = n.line(y, -.0685, .0125) * n.line(n.x, 0, .024) * n.step(n.z, -.085, -.0875)
        blush = n.line(x, .045, .035) * n.line(y, -.02, .03) + n.line(n.x, 0, .016) * n.line(y, -.03, .018); c = n.mix(hexa, red, blush.min(1) * .5)
        if beard: c = n.mix(c, hair, n.step(y, -.035, -.06) * n.step(n.z, .02, -.01) * (n.noise(900, detail=1) * .6 + .15) * beard)
        c = n.mix(c, 0x8a4a40, lips * .75); socket = n.line(x, .0315, .03) * n.line(y, .003, .02) * front; c = n.mix(c, 0x7b4a3c, socket * .45)
        line_ = n.line(y - .0275 + (x - .03) * (x - .03) * 6, 0, .0062) * n.line(x, .034, .024) * front; c = n.mix(c, hair, (line_ * (n.noise(700, (1, .3, 1), 1) * .7 + .5)).min(1) * brow)
        return n.shade(c, n.noise(45) * .3 + .85), .5 + n.noise(200) * .1, n.noise(700, detail=2) * .0004 + line_ * .001
    return f
def eye_paint(iris=0x3f5a68):
    def f(n):
        r = ((n.x.abs() - EYE[0]) ** 2 + (n.y - HEAD[1] - EYE[1]) ** 2) ** .5; c = n.mix(0xd8d0c6, iris, n.step(r, .0068, .006)); return n.mix(c, 0x0c0b0b, n.step(r, .0032, .0027)), .08, None
    return f
def cloth(hexa, rough=.82, s=600, b=.0003, second=None, where=None, worn=.5):
    """Plain cloth with a weave; `where(n)` puts a second colour."""
    def f(n):
        c = n.mix(hexa, second if second is not None else hexa, where(n) if where else n.noise(1)); return n.shade(c, n.noise(8, detail=5) * worn + 1 - worn * .5), rough, n.noise(s, (1, 1, 1), 1) * b + n.noise(55) * .0008
    return f
hairy = lambda hexa: lambda n: (n.shade(n.mix(hexa, hexa, n.noise(1)), n.noise(260, (1, .18, 1), 2) * .9 + .5), .6, n.noise(300, (1, .15, 1), 2) * .0015)

def hand_field(P):
    """A bare right hand hanging down, the wrist at the origin, the thumb forward."""
    d = smin(ellipsoid(P, (0, -.05, 0), (.018, .046, .04)), cone(P, (0, .05, 0), (0, -.02, 0), .0275, .0265), .03)
    for i, l in ((-1.5, .05), (-.5, .062), (.5, .057), (1.5, .042)):
        k = A(-.003, -.088, i * .0182); m = k + A(-.012, -l * .55, 0); d = smin(d, np.minimum(cone(P, k, m, .0098, .009), cone(P, m, m + A(-.026, -l * .42, 0), .009, .0078)), .005)
    return smin(d, np.minimum(cone(P, (-.006, -.035, -.03), (-.016, -.066, -.055), .0135, .011), cone(P, (-.016, -.066, -.055), (-.026, -.09, -.052), .011, .0092)), .01)
def shoe_field(P, soft_=0.0):
    """The ankle at y = .08, the sole at 0, toes towards -z."""
    x, y, z = P[..., 0], P[..., 1], P[..., 2]; d = ellipsoid(P, (0, .035, -.1), (.049, .042, .1)); d = smin(d, box(P, (0, .035, .0), (.041, .04, .075), .035), .03); d = smin(d, cone(P, (0, .05, .02), (0, .115, .015), .046, .049), .03); d = smax(d, .01 - y, .006); d = smax(d, y - .125, .008)
    d = smin(d, smax(box(P, (0, .013, -.055), (.05, .015, .142), .014), np.abs(x) - .05 + .012 * sstep(np.abs(z + .07), .05, .13), .01), .003)
    for i in range(5): d = smin(d, cone(P, (-.02, .072 + i * .0075, -.1 + i * .019), (.02, .075 + i * .0075, -.094 + i * .019), .0034, .0034), .002) if not soft_ else d
    return d
SHOE = ((-.08, -.01, -.24), (.08, .15, .11))
def shoe_paint(top, sole, mark):
    return lambda n: (n.shade(n.mix(n.mix(top, mark, n.line(n.z + n.y * .5, -.035, .009) * n.step(n.x.abs(), .03, .036) * n.step(n.y, .03, .034)), sole, n.step(n.y, .03, .027)), n.noise(14, detail=5) * .4 + .8), .6, n.noise(300) * .0004)

# --- The jumper -----------------------------------------------------------------------------------
def suit_field(P):
    t = trunk(P, [(0.78, .16, .135), (0.9, .186, .15), (1.0, .18, .142), (1.12, .172, .132), (1.26, .186, .138), (1.38, .2, .144), (1.47, .176, .122, .008), (1.54, .1, .09, .008), (1.60, .074, .078), (1.72, .076, .08)])
    a = np.minimum(cone(P, arm(1, -.03), arm(1, ELBOW), .084, .064), cone(P, arm(1, ELBOW), arm(1, ELBOW + WRIST + .08), .064, .05)); l = np.minimum(cone(P, leg(1, .02), leg(1, THIGH), .112, .086), cone(P, leg(1, THIGH), leg(1, THIGH + SHIN + .16), .086, .078)); return smin(smin(t, a, .05), l, .03)
def suit_weights(P):
    (a, p), (b, q) = jacket_weights(P), pants_weights(P); low_ = (P[:, 1] < .84)[:, None]; return np.where(low_, b, a), np.where(low_, q, p)
def jumper():
    cu, an = ELBOW + WRIST + .005, THIGH + SHIN + .05
    suit = garment('suit', suit_field, (-.8, -.25, -.26), (.8, 1.76, .26), lambda x, y, z: y < 1.615 and (D(x, y, z) < cu if y > .8 else L_(x, y, z) < an), [((0, 1.615, 0), (0, 1, 0))] + cuffs(cu) + ankles(an), lambda Q: figure(Q, .008),
        lambda P: np.clip(sstep(P[:, 1], 1.5, 1.56) + sstep(down(P), cu - .03, cu - .01) * (P[:, 1] > .8) + sstep(along(P), an - .03, an - .01) * (P[:, 1] < .5), 0, 1),
        lambda P: .03 + np.where(P[:, 1] > .8, .05 * bell(down(P), ELBOW, .09) + .05 * bell(P[:, 1], 1.03, .09), .065 * bell(along(P), THIGH - .02, .1) + .05 * sstep(along(P), THIGH + .1, an - .05)), .6)
    o = {'suit': suit, **{k: small(k, f, lo, hi, h) for k, f, lo, hi, h in (('face', face_field, *box_, .0024), ('gaiter', gaiter_field, (-.12, 1.5, -.13), (.12, 1.71, .12), .003), ('helmet', helmet_field, (-.13, 1.67, -.15), (.13, 1.95, .17), .0026), ('pads', pads_field, (-.12, 1.66, -.05), (.12, 1.81, .07), .003),
        ('goggles', goggles_field, (-.12, 1.71, -.15), (.12, 1.85, .0), .003), ('lens', lens_field, (-.12, 1.71, -.15), (.12, 1.85, .0), .0026), ('strap', strap_field, (-.14, 1.72, -.08), (.14, 1.86, .17), .0026), ('glove', glove_field, (-.09, -.2, -.11), (.08, .08, .08), .0022), ('boot', lambda P: boot_field(P * A(1, 1, 1.14)), (-.2, -.01, -.09), (.15, .33, .09), .003))}}
    def s(n):
        d = (n.x.abs() - SHOULDER[0]) * math.sin(OPEN) - (n.y - SHOULDER[1]) * math.cos(OPEN); body = n.step(n.y, .8, .84) * n.step(d, .13, .1); bib = n.step(n.y, 1.1, 1.102) * n.step(n.y, 1.44, 1.438) * n.step(n.x.abs(), .172, .17) * body
        flank = n.step((n.z + .01).abs(), .032, .029) * n.step(d, .05, .03); inner = n.step(n.x.abs() - (.91 - n.y) * .16, .075, .07) * n.step(n.y, .8, .78); yoke = n.step(n.y - n.x.abs() * .25, 1.43, 1.432) * n.step(d, .17, .168); band = n.line(n.y, 1.27, .03) * bib + (n.line(n.y, 1.115, .006) + n.line(n.y, 1.425, .006)) * bib; ring = n.line(d, .36, .018) * n.step(n.y, .8, .84)
        dark = (flank + inner).min(1) * (1 - bib); c = n.mix(0xc9ccd0, 0x1f2328, dark); c = n.mix(c, 0xe9e6df, (yoke + ring).min(1) * (1 - bib)); c = n.mix(c, 0xe9e6df, band.min(1)); off = (dark + yoke + ring + band).min(1); seam = (n.line(n.z + .01, .032, .004) + n.line(n.y, 1.1, .004) + n.line(n.y, 1.44, .004)) * -.0014
        return n.shade(c, n.noise(9, detail=5) * .25 + .87), .58 + n.noise(30) * .14, seam + n.noise(900, detail=1) * .00014 + n.noise(60) * .0007, (bib * .5 + .5) * (1 - off)
    def lens(n): return n.mix(0xc98a1c, 0x3b2a52, n.step(n.y + n.x * .25 + n.noise(9) * .012, 1.755, 1.81)), .07, None
    shell = lambda n: (n.shade(n.mix(0xdcdcd8, 0x274f92, n.line(n.x.abs() - (n.y - 1.8) * .12, .03, .012)), n.noise(9, detail=5) * .14 + .93), .3 + n.noise(25, detail=5) * .12, n.noise(300) * .0001)
    boot = lambda n: (n.shade(n.mix(n.mix(0xd9d7d0, 0x24272b, n.step(n.y, .034, .03)), 0x9a2b25, n.line(n.y - n.x * .5, .2, .016)), n.noise(12, detail=5) * .4 + .8), .55, n.noise(260) * .0005)
    return o, {'suit': s, 'face': skin_paint(), 'helmet': shell, 'goggles': cloth(0x1a1b1e, .5), 'lens': lens, 'strap': cloth(0x17191c), 'pads': cloth(0x1c1d20), 'gaiter': cloth(0xcfd3d6, .95, 420, .0012), 'glove': cloth(0x23262b, .65, 500, .0005), 'boot': boot}, dict(size=1536, tint=True, alone=(('glove',), ('boot',)),
        tris=dict(suit=9000, face=1300, gaiter=500, helmet=1500, pads=220, goggles=500, lens=260, strap=320, glove=1000, boot=900), worth=dict(face=1.5, helmet=1.2, goggles=1.2, lens=1.2, glove=1.1),
        parts=dict(suit=('suit', suit_weights), head=(('face', 'pads', 'helmet', 'goggles', 'lens', 'strap', 'gaiter'), None), glove=('glove', None), boot=('boot', None)))

# --- The goalkeeper: sold sausages in row 7 a minute ago ---------------------------------------------
def shirt_field(P):
    t = trunk(P, [(0.74, .19, .152, .004), (0.86, .19, .152, .004), (1.0, .178, .14), (1.12, .174, .136), (1.26, .188, .14), (1.38, .202, .145, .002), (1.47, .176, .122, .008), (1.54, .096, .088, .008), (1.60, .07, .074, .0), (1.72, .072, .076)])
    a = np.minimum(cone(P, arm(1, -.03), arm(1, ELBOW), .086, .066), cone(P, arm(1, ELBOW), arm(1, ELBOW + WRIST + .08), .066, .05)); return smin(t, a, .05)
def jeans_field(P):
    t = trunk(P, [(0.78, .158, .132), (0.9, .176, .142), (1.0, .168, .132), (1.12, .158, .125)]); return smin(t, np.minimum(cone(P, leg(1, .02), leg(1, THIGH), .102, .078), cone(P, leg(1, THIGH), leg(1, THIGH + SHIN + .16), .078, .068)), .035)
def top(name, f, hem_=.8, collar=1.575, cu=ELBOW + WRIST + .005, body=None, loose=1.0, seed=1):
    return garment(name, f, (-.8, hem_ - .12, -.3), (.8, 1.76, .3), lambda x, y, z: y > hem_ and y < collar and D(x, y, z) < cu, [((0, hem_, 0), (0, -1, 0)), ((0, collar, 0), (0, 1, 0))] + cuffs(cu), body or (lambda Q: np.minimum(figure(Q, .01), jeans_field(Q) - .004)),
        lambda P: np.clip(sstep(P[:, 1], collar - .09, collar - .04) + sstep(down(P), cu - .03, cu - .01), 0, 1), lambda P: loose * (.03 + .06 * bell(down(P), ELBOW, .09) + .045 * sstep(down(P), .05, .12) + .07 * bell(P[:, 1], 1.02, .1) * (down(P) < .1)), .5, seed=seed)
def bottoms(name, f, an=THIGH + SHIN + .05, loose=1.0, seed=4):
    return garment(name, f, (-.45, -.25, -.25), (.45, 1.16, .25), lambda x, y, z: y < 1.05 and L_(x, y, z) < an, [((0, 1.05, 0), (0, 1, 0))] + ankles(an), lambda Q: figure(Q, .006), lambda P: np.clip(sstep(P[:, 1], .97, 1.01) + sstep(along(P), an - .02, an), 0, 1),
        lambda P: loose * (.03 + .1 * sstep(along(P), THIGH + .12, an - .04) + .07 * bell(along(P), THIGH - .02, .1) + .055 * bell(along(P), .08, .08)), .45, seed=seed)
def apron_field(P):
    x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]; f = mirror(shirt_field)(P); shell = np.abs(f - .019) - .0045; side = np.where(y > 1.14, .105 + (1.14 - y) * .05, .165); d = smax(smax(shell, x - side, .008), np.maximum(y - 1.41, .6 - y), .006); d = smax(d, z + .0, .01)
    low_ = smax(smax(np.abs(z + .168 + (0.86 - y) * .06 - x * x * 1.6) - .0045, x - .165, .006), np.maximum(y - .87, .58 - y), .006); tie = smax(shell, np.abs(y - 1.1) - .011, .004); neck = smax(smax(np.abs(f - .012) - .005, np.abs(x - .098 + (y - 1.4) * .32) - .01, .004), np.maximum(1.395 - y, z - .07), .004); return np.minimum(np.minimum(np.minimum(d, low_), tie), neck)
def mitt_field(P):
    """A goalkeeper's right glove, fingers up, the palm towards -z, its middle at the origin."""
    d = box(P, (0, 0, 0), (.088, .088, .034), .03)
    for i in (-1.5, -.5, .5, 1.5): l = .115 - abs(i + .3) * .016; d = smin(d, cone(P, (i * .044, .07, 0), (i * .051, .09 + l, -.012), .026, .0225), .008)
    d = smin(d, cone(P, (-.075, -.02, -.01), (-.135, .075, -.03), .03, .023), .02); d = smin(d, smax(np.sqrt((P[..., 0] / 1.15) ** 2 + (P[..., 2] * 1.25) ** 2) - .058, np.abs(P[..., 1] + .115) - .04, .01), .02)
    strap = smax(np.abs(np.sqrt((P[..., 0] / 1.15) ** 2 + (P[..., 2] * 1.25) ** 2) - .062) - .005, np.abs(P[..., 1] + .118) - .017, .004); d = smin(d, strap, .003)
    for i in range(5): d = smax(d, -(np.hypot(P[..., 1] - .05 + i * .024, P[..., 2] - .036) - .0035), .003)   # ribs on the back
    return d
def hair_field(P):
    q = P - A(*HEAD); m = sym(q); d = ellipsoid(q, (0, .032, .022), (.091, .108, .11)) + strands(q, 34, .0022); edge = .062 - .11 * sstep(q[..., 2], -.07, -.015); return smax(d, edge - q[..., 1] + .012 * np.sin(m[..., 0] * 90), .006)
def hat_field(P):
    q = P - A(*HEAD) - A(0, .0, .008); y = q[..., 1] - .1; r = np.sqrt((q[..., 0] / .092) ** 2 + (q[..., 2] / .112) ** 2); d = smax((r - 1 + y * .25) * .1, np.abs(y) - .042, .006); fold = smax(np.abs((r - 1.045 + y * .1) * .1) - .004, np.abs(y + .018) - .024, .003); return np.minimum(smax(d, -ellipsoid(q, (0, .165, 0), (.075, .03, .1)), .008), fold)
def badge_field(P): return cone(P - A(*HEAD), (-.032, .088, -.121), (.032, .096, -.121), .011, .011)
def keeper():
    o = {'shirt': top('shirt', shirt_field), 'jeans': bottoms('jeans', jeans_field), 'apron': small('apron', apron_field, (-.24, .56, -.24), (.24, 1.56, .22), .0035), 'face': small('face', person_field, *box_, .0022), 'eyes': small('eyes', eyes_field, (-.06, 1.74, -.1), (.06, 1.8, -.05), .0016), 'hair': small('hair', hair_field, *box_, .0025),
        'hat': small('hat', hat_field, (-.12, 1.8, -.13), (.12, 1.94, .15), .0028), 'badge': small('badge', badge_field, (-.06, 1.83, -.15), (.06, 1.89, -.09), .002), 'mitt': small('mitt', mitt_field, (-.19, -.18, -.08), (.13, .25, .07), .0032), 'shoe': small('shoe', shoe_field, *SHOE)}
    def shirt(n):
        d = (n.x.abs() - SHOULDER[0]) * math.sin(OPEN) - (n.y - SHOULDER[1]) * math.cos(OPEN); sl = n.step(n.x.abs(), .27, .29); pad = n.line(d, ELBOW, .07) * n.step(n.z, -.01, .01) * sl; cu = n.step(d, ELBOW + WRIST - .05, ELBOW + WRIST - .046) * sl + n.step(n.y, 1.545, 1.55) * n.step(n.x.abs(), .125, .12); stripe = n.line(n.y - n.x.abs() * .2, 1.33, .014) * n.step(d, .2, .19)
        c = n.mix(0xa5791d, 0x23262b, (cu + pad * .9).min(1)); c = n.mix(c, 0xe4ddcb, stripe); return n.shade(c, n.noise(7, detail=5) * .4 + .8), .72, n.noise(700, detail=1) * .0003 + n.noise(50) * .0008 + pad * .002
    def jeans(n):
        seam = n.line(n.z, 0, .003) + n.line(n.x.abs() - (.91 - n.y) * .16, .1, .003); worn = n.line(n.y, .5, .16) * n.step(n.z, 0, -.04) * .5 + n.noise(9, detail=5) * .3; pocket = n.line(n.y - n.x.abs() * .1, .93, .004) * n.step(n.z, .03, .05); return n.shade(n.mix(0x22324f, 0x6d82a0, worn.min(1)), n.noise(500, (1, .2, 1), 1) * .5 + .75), .85, n.noise(600, (1, .3, 1), 1) * .0005 - seam * .0015 - pocket * .0015
    def apron(n):
        chk = lambda v: n.step((v * (math.pi / .034)).sin(), -.12, .12); a, b = chk(n.x + .017), chk(n.y); k = a * (1 - b) + b * (1 - a); c = n.mix(0xe2dccd, 0x96271f, k * n.step(n.z, .0, -.02)); hem_ = n.line(n.y, .595, .012) + n.line(n.y, 1.4, .01); stain = n.step(n.noise(14, detail=4), .62, .7) * .35; c = n.mix(c, 0x6b3a1c, stain); return n.shade(c, n.noise(10, detail=5) * .35 + .83), .8, n.noise(700) * .0004 - hem_ * .001
    def mitt(n):
        palm = n.step(n.z, -.012, -.018); c = n.mix(0x9c2a24, 0xe2dccd, palm); c = n.mix(c, 0x24272b, n.line(n.y, -.118, .02) * 1.0); return n.shade(c, n.noise(14, detail=5) * .45 + .78), .7, n.noise(350) * .0006 + n.noise(40) * .001
    hat = lambda n: (n.shade(n.mix(0xe9e6de, 0x9c2a24, n.line(n.y - HEAD[1], .082, .011)), n.noise(20, detail=5) * .25 + .86), .85, n.noise(90) * .001)
    return o, {'shirt': shirt, 'jeans': jeans, 'apron': apron, 'face': skin_paint(hair=0x3b2716, beard=.5), 'eyes': eye_paint(0x5a4026), 'hair': hairy(0x4a311d), 'hat': hat, 'badge': cloth(0x8f3f22, .35, 60, .001), 'mitt': mitt, 'shoe': shoe_paint(0x2a2d33, 0xd8d5cd, 0xd8d5cd)}, dict(size=1536, alone=(('mitt',), ('shoe',)),
        tris=dict(shirt=5200, jeans=4200, apron=1900, face=2400, eyes=400, hair=900, hat=700, badge=120, mitt=1500, shoe=900), worth=dict(face=1.6, eyes=1.6, mitt=1.3, apron=1.1, badge=1.5, hair=.9, jeans=.85),
        parts=dict(shirt=('shirt', jacket_weights), jeans=('jeans', pants_weights), apron=('apron', lambda P: skirted(P, jacket_weights(P))), head=(('face', 'eyes', 'hair', 'hat', 'badge'), None), glove=('mitt', None), shoe=('shoe', None)))
def skirted(P, upper, top_=.98, hang=.72):
    """Below the waist cloth in front of both legs goes with them, half and half near the middle."""
    k = sstep(top_ - P[:, 1], 0, .3); r = sstep(P[:, 0], -.11, .11); b, w = four(len(P), (PELVIS, 1 - k * hang), (THIGH_R, k * hang * r), (THIGH_L, k * hang * (1 - r)), (TORSO, np.zeros(len(P)))); m = (P[:, 1] < top_)[:, None]; return np.where(m, b, upper[0]), np.where(m, w, upper[1])

# --- The coach -----------------------------------------------------------------------------------
def coach():
    def jk(P): return smin(jacket_field(P), ellipsoid(P, (0, 1.05, -.065), (.19, .18, .15)), .07)
    def belly(P): return np.minimum(smin(figure(P, .01), ellipsoid(P, (0, 1.05, -.055), (.17, .165, .135)), .06), pants_field(P) - .004)
    def cap(P):
        q = P - A(*HEAD); d = ellipsoid(q, (0, .035, .014), (.094, .112, .116)); d = smax(d, .036 + .018 * q[..., 2] - q[..., 1], .004); brim = smax(ellipsoid(q, (0, .046, -.105), (.082, .1, .088)), np.abs(q[..., 1] - .045 - 2.2 * q[..., 0] ** 2 * -1 - (q[..., 2] + .1) * .12) - .0035, .003); return np.minimum(smin(d, smax(brim, q[..., 2] + .06, .004), .004), sphere(q, (0, .147, .014), .008))
    def tache(P): q = sym(P - A(*HEAD)); return smin(ellipsoid(q, (.014, -.053, -.1), (.019, .0085, .0095)), ellipsoid(q, (.032, -.062, -.088), (.014, .0095, .009)), .01) + .0009 * np.sin(q[..., 0] * 900 + q[..., 1] * 300)
    def sides(P): q = P - A(*HEAD); return smax(smax(ellipsoid(q, (0, .012, .022), (.089, .1, .105)) + strands(q, 40, .0016), q[..., 1] - .05, .004), np.maximum(-.05 - q[..., 1], -.012 - q[..., 2]), .006)
    def whistle(P): q = P - A(0, 1.2, -.245); return np.minimum(smin(cone(q, (-.006, 0, 0), (.006, 0, 0), .012, .012), box(q, (0, .005, -.016), (.006, .006, .016), .003), .003), smax(np.abs(mirror(jk)(P) - .006) - .0022, np.maximum(np.abs(np.abs(P[..., 0]) - (P[..., 1] - 1.2) * .26) - .003, np.maximum(1.2 - P[..., 1], P[..., 2] - .0)), .001))
    o = {'jacket': top('jacket', jk, .8, 1.6, body=belly, loose=.8), 'pants': bottoms('pants', lambda Q: pants_field(Q) + .008, loose=.9), 'face': small('face', lambda P: person_field(P, .55, 1.08), *box_, .0022), 'eyes': small('eyes', eyes_field, (-.06, 1.74, -.1), (.06, 1.8, -.05), .0016), 'cap': small('cap', cap, (-.12, 1.76, -.21), (.12, 1.94, .15), .0026), 'tache': small('tache', tache, (-.06, 1.68, -.13), (.06, 1.74, -.06), .0018),
        'sides': small('sides', sides, *box_, .0026), 'whistle': small('whistle', whistle, (-.14, 1.17, -.29), (.14, 1.6, .03), .0026), 'hand': small('hand', hand_field, (-.07, -.19, -.08), (.04, .06, .05), .002), 'shoe': small('shoe', shoe_field, *SHOE)}
    def jkt(n):
        d = (n.x.abs() - SHOULDER[0]) * math.sin(OPEN) - (n.y - SHOULDER[1]) * math.cos(OPEN); out = (n.x.abs() - SHOULDER[0]) * math.cos(OPEN) + (n.y - SHOULDER[1]) * math.sin(OPEN); st = (n.line(n.z, -.018, .007) + n.line(n.z, .006, .007) + n.line(n.z, .03, .007)) * n.step(out, .01, .02) * n.step(d, .0, .02); cu = (n.step(d, ELBOW + WRIST - .035, ELBOW + WRIST - .032) + n.step(n.y, .84, .837)).min(1); zipp = n.line(n.x, 0, .006) * n.step(n.z, 0, -.02)
        c = n.mix(0x24477c, 0xd9cfae, st.min(1)); c = n.mix(c, 0x16294a, cu); c = n.mix(c, 0xb9bcc0, zipp); rib = (d * 900).sin() * cu * .0008; return n.shade(c, n.noise(7, detail=5) * .35 + .83), .5 + n.noise(30) * .15, n.noise(800, detail=1) * .0002 + n.noise(55) * .0007 + zipp * .002 + rib
    def pnt(n): out = n.x.abs() - .1 - (.91 - n.y) * .16; st = (n.line(n.z, -.018, .007) + n.line(n.z, .006, .007) + n.line(n.z, .03, .007)) * n.step(out, .03, .04); return n.shade(n.mix(0x24477c, 0xd9cfae, st.min(1)), n.noise(7, detail=5) * .35 + .83), .5 + n.noise(30) * .15, n.noise(800, detail=1) * .0002 + n.noise(55) * .0007
    return o, {'jacket': jkt, 'pants': pnt, 'face': skin_paint(0xb9805f, 0xa84a34, 0x3a2a20, .7, 1.3), 'eyes': eye_paint(0x3b3a30), 'cap': cloth(0x8f2923, .8, 700, .0004, 0xe2dccd, lambda n: n.line(n.y - HEAD[1], .085, .02) * n.line(n.x, 0, .035) * n.step(n.z, 0, -.05)), 'tache': hairy(0x3a2a20), 'sides': hairy(0x57493e), 'whistle': cloth(0x8c9096, .25, 60, 0), 'hand': cloth(0xb9805f, .55, 500, .0003), 'shoe': shoe_paint(0xcfd0cf, 0x2a2c30, 0x24477c)}, dict(size=1024, alone=(('hand',), ('shoe',)),
        tris=dict(jacket=5200, pants=4000, face=2400, eyes=400, cap=900, tache=300, sides=600, whistle=500, hand=900, shoe=800), worth=dict(face=1.8, eyes=1.8, cap=1.2, tache=1.4, whistle=.7, hand=1.2, pants=.8),
        parts=dict(jacket=('jacket', jacket_weights), pants=('pants', pants_weights), whistle=('whistle', lambda P: four(len(P), (TORSO, 1), (TORSO, 0), (TORSO, 0), (TORSO, 0))), head=(('face', 'eyes', 'cap', 'tache', 'sides'), None), hand=('hand', None), shoe=('shoe', None)))

# --- Grandma Halina --------------------------------------------------------------------------------
def halina():
    def coat_(P):
        t = trunk(P, [(0.66, .24, .208), (0.8, .24, .205), (0.95, .226, .19), (1.1, .208, .172), (1.25, .212, .172, -.008), (1.38, .208, .158, -.006), (1.47, .18, .13, .006), (1.54, .112, .1, .008), (1.60, .084, .086), (1.72, .086, .09)]); t = smin(t, ellipsoid(sym(P), (.085, 1.27, -.1), (.095, .095, .085)), .05)
        return smin(t, np.minimum(cone(P, arm(1, -.03), arm(1, ELBOW), .092, .076), cone(P, arm(1, ELBOW), arm(1, ELBOW + WRIST + .08), .076, .06)), .055)
    def skirt_(P): return trunk(P, [(0.2, .272, .25), (0.4, .258, .235), (0.6, .24, .213), (0.7, .226, .198), (0.78, .21, .18), (0.95, .197, .164), (1.06, .185, .15)])
    def in_(P): return smin(figure(P, .02), smin(ellipsoid(sym(P), (.085, 1.27, -.09), (.085, .085, .075)), ellipsoid(P, (0, .92, 0), (.205, .2, .172)), .05), .05)
    skirt = garment('skirt', skirt_, (-.32, .16, -.3), (.32, 1.08, .3), lambda x, y, z: .32 < y < 1.0, [((0, .32, 0), (0, -1, 0)), ((0, 1.0, 0), (0, 1, 0))], in_, lambda P: sstep(P[:, 1], .9, .94), lambda P: .02 + .16 * sstep(.8 - P[:, 1], 0, .4), .5, seed=7)
    def head_(P): return person_field(P, 1.0, 1.05)
    def scarf(P):
        q = P - A(*HEAD); m = sym(q); a = np.arctan2(q[..., 0], -q[..., 2]); d = ellipsoid(q, (0, .018, .022), (.101, .127, .123)) + .0028 * np.sin(q[..., 1] * 70 + q[..., 2] * 60 + 2 * np.sin(q[..., 0] * 40)); face_ = ellipsoid(q, (0, -.012, -.12), (.07, .1, .1)); d = smax(d, -face_, .008)
        wrap = cone(m, (.088, -.035, -.02), (.008, -.122, -.066), .02, .016); knot = ellipsoid(q, (0, -.128, -.074), (.02, .016, .016)); tails = cone(m, (.008, -.135, -.078), (.05, -.185, -.1), .01, .022) ; tails = smax(tails, np.abs(q[..., 2] + .09 + (q[..., 1] + .16) * .35) - .007, .005); back = cone(q, (0, -.03, .1), (0, -.13, .115), .07, .018); back = smax(back, np.abs(q[..., 2] - .1 + q[..., 1] * .25) - .03, .01); return smin(smin(smin(d, wrap, .015), np.minimum(knot, tails), .008), back, .03)
    def hair(P): q = P - A(*HEAD); m = sym(q); return smin(ellipsoid(m, (.028, .078, -.074), (.034, .022, .026)), ellipsoid(m, (.062, .045, -.056), (.018, .03, .024)), .015) + .0018 * np.sin(q[..., 0] * 260 + q[..., 1] * 190) 
    def specs(P):
        m = sym(P - A(*HEAD)); r = np.hypot(m[..., 0] - .034, (m[..., 1] - .0) * 1.08); ring = np.hypot(r - .0265, m[..., 2] + .108 - (m[..., 0] - .03) * .25) - .0026; return np.minimum(np.minimum(ring, cone(m, (0, .006, -.116), (.01, .004, -.1125), .0022, .0022)), cone(m, (.06, .006, -.1), (.096, .004, .0), .0024, .0022))
    def bag(P):
        q = P + A(0, .28, 0); d = box(q, (0, 0, 0), (.055, .1, .14), .028); d = smax(d, -np.maximum(np.abs(q[..., 1] - .035) - .002, np.abs(q[..., 0]) * -1 + .046), .002); loop = smax(np.hypot(np.hypot(q[..., 2] / 1.05, q[..., 1] - .09) - .085, q[..., 0]) - .0075, .08 - q[..., 1], .004); return np.minimum(np.minimum(d, loop), np.minimum(sphere(q, (0, .112, -.01), .011), sphere(q, (0, .112, .01), .011)))
    def slipper(P): d = shoe_field(P, 1.0); d = smax(d, P[..., 1] - .085 + .03 * sstep(P[..., 2], -.05, .02), .01); return np.minimum(d, sphere(P, (0, .085, -.12), .026) + .004 * np.sin(P[..., 0] * 320) * np.sin(P[..., 1] * 320) * np.sin(P[..., 2] * 320))
    legs_ = lambda P: np.minimum(cone(P, leg(1, .1), leg(1, THIGH), .082, .058), cone(P, leg(1, THIGH), leg(1, THIGH + SHIN + .1), .062, .046)) - .004 * np.abs(np.sin(along(P.reshape(-1, 3)).reshape(P.shape[:-1]) * 60)) * (P[..., 1] < .3)
    o = {'coat': top('coat', coat_, .74, 1.58, ELBOW + WRIST - .005, lambda Q: np.minimum(in_(Q), skirt_(Q) - .006), .7), 'skirt': skirt, 'legs': small('legs', mirror(legs_), (-.35, -.02, -.12), (.35, .78, .12), .005), 'face': small('face', head_, *box_, .0022), 'eyes': small('eyes', eyes_field, (-.06, 1.74, -.1), (.06, 1.8, -.05), .0016), 'scarf': small('scarf', scarf, (-.14, 1.54, -.15), (.14, 1.93, .17), .0028), 'hair': small('hair', hair, (-.1, 1.78, -.12), (.1, 1.89, -.01), .0024), 'specs': small('specs', specs, (-.11, 1.73, -.13), (.11, 1.8, .02), .0017),
        'bag': small('bag', bag, (-.08, -.4, -.17), (.08, .02, .17), .0035), 'hand': small('hand', hand_field, (-.07, -.19, -.08), (.04, .06, .05), .002), 'shoe': small('shoe', slipper, *SHOE)}
    def cardigan(n):
        d = (n.x.abs() - SHOULDER[0]) * math.sin(OPEN) - (n.y - SHOULDER[1]) * math.cos(OPEN); front = n.step(n.z, 0, -.03); band = n.line(n.x, 0, .024) * front; rib = (band + n.step(d, ELBOW + WRIST - .06, ELBOW + WRIST - .055) + n.step(n.y, .79, .785)).min(1); dot = lambda at: n.step(((n.x ** 2) + (n.y - at) ** 2) ** .5, .0115, .0095) * front; buttons = dot(.86) + dot(.98) + dot(1.1) + dot(1.22) + dot(1.34) + dot(1.46)
        knit = (n.y * 620).sin() * (n.x * 420 + n.z * 420).sin() * .0011; c = n.mix(0x5b2f49, 0x432236, rib); c = n.mix(c, 0xc0a468, buttons); return n.shade(c, n.noise(9, detail=5) * .45 + .78), .92, knit + buttons * .003
    def skirt_p(n):
        grid = lambda v, p, w: n.step((v * (math.pi / p)).sin().abs(), 1 - w, 1 - w * .6); k = (grid(n.x, .06, .06) + grid(n.y, .06, .06)).min(1); c = n.mix(0x36463c, 0x6f7f5e, k * .55); return n.shade(c, n.noise(8, detail=5) * .4 + .8), .9, n.noise(600, detail=1) * .0005
    flowers = lambda n: n.step((n.x * 105 + (n.y * 38).sin() * .9).sin() * (n.y * 105 + (n.z * 41).sin()).sin() * (n.z * 105 + .6).sin().abs(), .34, .42)
    def scarf_p(n): f = flowers(n); c = n.mix(0x8a2630, 0xd9c8a0, f); c = n.mix(c, 0x3b5a3c, n.step(n.noise(75, detail=1), .62, .66) * (1 - f) * .8); return n.shade(c, n.noise(12, detail=5) * .4 + .8), .8, n.noise(700, detail=1) * .0003
    return o, {'coat': cardigan, 'skirt': skirt_p, 'legs': cloth(0x9a7a62, .6, 900, .0002), 'face': skin_paint(0xc79a80, 0xb5604a, 0xb9b3aa, 0, .6), 'eyes': eye_paint(0x4f6a72), 'scarf': scarf_p, 'hair': hairy(0xb9b4ac), 'specs': cloth(0x4a3a22, .3, 60, 0), 'bag': lambda n: (n.shade(n.mix(0x4a2418, 0xb39a5a, n.step(n.y + .28, .1, .104) * n.step(n.z.abs(), .03, .026)), n.noise(30, detail=5) * .5 + .75), .4, n.noise(160, detail=4) * .0012), 'hand': cloth(0xc79a80, .55, 300, .0006), 'shoe': lambda n: (n.shade(n.mix(n.mix(0x3d5270, 0x2a2420, n.step(n.y, .026, .022)), 0xd8cdb8, n.step(((n.x ** 2) + (n.y - .085) ** 2 + (n.z + .12) ** 2) ** .5, .036, .034)), n.noise(30, detail=4) * .5 + .75), .9, n.noise(300) * .001)},\
        dict(size=1024, alone=(('hand',), ('shoe',), ('bag',)), tris=dict(coat=5200, skirt=2600, legs=1200, face=2600, eyes=400, scarf=1700, hair=500, specs=900, bag=900, hand=900, shoe=800), worth=dict(face=1.8, eyes=1.8, scarf=1.4, hair=1.2, specs=.7, hand=1.2, legs=.6, skirt=.85),
        parts=dict(coat=('coat', lambda P: skirted(P, jacket_weights(P), .98, .55)), skirt=('skirt', lambda P: skirted(P, four(len(P), (PELVIS, 1), (TORSO, 0), (TORSO, 0), (TORSO, 0)), 1.1, .6)), legs=('legs', pants_weights), head=(('face', 'eyes', 'scarf', 'hair', 'specs'), None), bag=('bag', None), hand=('hand', None), shoe=('shoe', None)))

# --- The alien -------------------------------------------------------------------------------------
AEYES = ((.078, .035, -.108, .043), (0, .112, -.122, .046))
def alien():
    def suit(P):
        t = trunk(P, [(0.82, .118, .1), (0.95, .136, .108), (1.1, .112, .09), (1.25, .134, .1), (1.38, .168, .11), (1.46, .15, .095, .006), (1.52, .07, .066, .008), (1.56, .05, .052), (1.70, .05, .052)]); a = np.minimum(cone(P, arm(1, -.02), arm(1, ELBOW), .05, .038), cone(P, arm(1, ELBOW), arm(1, ELBOW + WRIST + .06), .04, .03)); l = np.minimum(cone(P, leg(1, .02), leg(1, THIGH), .078, .054), cone(P, leg(1, THIGH), leg(1, THIGH + SHIN + .12), .056, .042)); d = smin(smin(t, a, .05), l, .03)
        s = P.reshape(-1, 3); ribs = np.where(s[:, 1] > .84, np.where((down(s) > .1) & (np.abs(s[:, 0]) > .25), np.sin(down(s) * 210), np.sin(s[:, 1] * 150) * (s[:, 1] < 1.2)), np.sin(along(s) * 170)).reshape(P.shape[:-1]); return d + .0022 * ribs
    def gear(P):
        q = P; f = mirror(suit)(P); belt = smax(np.abs(f - .008) - .006, np.abs(q[..., 1] - 1.03) - .018, .005); ring = smax(np.abs(np.hypot(q[..., 0], q[..., 2] - .004) - .078) - .011, np.abs(q[..., 1] - 1.505) - .013, .008); plate = smax(np.abs(f - .01) - .008, np.hypot(q[..., 0], q[..., 1] - 1.33) - .055, .008); plate = np.where(q[..., 2] < 0, plate, 1.); return np.minimum(np.minimum(belt, ring), np.minimum(smax(plate, -(np.hypot(q[..., 0], q[..., 1] - 1.33) - .03), .004), box(q, (0, 1.03, -.112), (.03, .022, .012), .006)))
    def lamp(P): return ellipsoid(P, (0, 1.33, -.118), (.029, .029, .014))
    def skull(P):
        q = P - A(*HEAD); m = sym(q); d = ellipsoid(q, (0, .085, .03), (.148, .142, .158)); d = smin(d, ellipsoid(q, (0, -.045, -.035), (.068, .062, .072)), .06); d = smin(d, cone(q, (0, -.06, .02), (0, -.24, .012), .04, .044), .03)
        d = smin(d, smax(np.abs(q[..., 0]) - .008, np.hypot(q[..., 1] - .1, q[..., 2] - .03) - .165, .012), .03)
        for x, y, z, r in AEYES: s = np.linalg.norm(m - A(x, y, z), axis=-1); d = smin(d, s - r - .005, .012); d = smax(d, -(ellipsoid(m, (x, y, z - .03), (r * .93, r * .8, r * 1.1))), .004)
        d = smax(d, -ellipsoid(q, (0, -.066, -.108), (.03, .0035, .014)), .004); d = smax(d, -sphere(m, (.009, -.03, -.108), .0038), .003); return smin(d, np.minimum(cone(m, (.07, .2, .03), (.105, .29, .01), .009, .006), sphere(m, (.108, .3, .008), .0155)), .012)
    def eye(P): m = sym(P - A(*HEAD)); return np.minimum(*[np.linalg.norm(m - A(x, y, z), axis=-1) - r for x, y, z, r in AEYES])
    def hand(P):
        d = smin(ellipsoid(P, (0, -.045, 0), (.017, .042, .032)), cone(P, (0, .05, 0), (0, -.02, 0), .024, .021), .025)
        for i in (-1, 0, 1): k = A(0, -.078, i * .022); m = k + A(-.01, -.055, i * .012); e = m + A(-.022, -.048, i * .004); d = smin(d, np.minimum(cone(P, k, m, .0085, .0075), cone(P, m, e, .0075, .0065)), .005); d = smin(d, sphere(P, e, .0115), .006)
        e = A(-.03, -.08, -.062); return smin(d, smin(cone(P, (-.004, -.03, -.022), e, .0095, .0075), sphere(P, e, .0115), .006), .01)
    an = THIGH + SHIN + .08; s_ = small('suit', mirror(suit), (-.72, -.12, -.2), (.72, 1.6, .2), .0055)
    o = {'suit': s_, 'gear': small('gear', gear, (-.2, .98, -.17), (.2, 1.54, .16), .003), 'lamp': small('lamp', lamp, (-.04, 1.29, -.14), (.04, 1.37, -.1), .002), 'skull': small('skull', skull, (-.17, 1.52, -.19), (.17, 2.1, .21), .003), 'eye': small('eye', eye, (-.13, 1.74, -.18), (.13, 1.94, -.05), .0024), 'hand': small('hand', hand, (-.07, -.21, -.09), (.04, .06, .06), .002), 'shoe': small('shoe', lambda P: shoe_field(P, 1.0), *SHOE)}
    def skin(n): spots = n.step(n.noise(26, detail=3), .56, .63) * n.step(n.y, 1.84, 1.9); c = n.mix(0x6f8a62, 0x3f5a48, spots * .8); c = n.mix(c, 0xa9a878, n.step(n.y, 1.75, 1.7) * .6); c = n.mix(c, 0x8f4f6a, n.step(n.y, 2.035, 2.045)); return n.shade(c, n.noise(60, detail=5) * .5 + .75), .42 + n.noise(40) * .2, n.noise(190, detail=3) * .0016
    def eye_(n):
        y = n.y - HEAD[1]; a = ((n.x.abs() - AEYES[0][0]) ** 2 + (y - AEYES[0][1]) ** 2) ** .5; b = ((n.x) ** 2 + (y - AEYES[1][1]) ** 2) ** .5; r = a.min(b); c = n.mix(0x17140e, 0xa8802c, n.step(r, .03, .024)); return n.mix(c, 0x050505, n.step(r, .0135, .012)), .06, None
    def suit_(n): joint = n.step(n.y, .84, .86) * n.step(n.x.abs(), .235, .25) * n.step((n.x.abs() - SHOULDER[0]) * math.sin(OPEN) - (n.y - SHOULDER[1]) * math.cos(OPEN), .1, .12); c = n.mix(0x4b4560, 0x33363f, joint); return n.shade(n.mix(c, 0x25282f, n.step(n.y, .84, .8)), n.noise(10, detail=5) * .4 + .8), .42 + n.noise(30) * .2, n.noise(500) * .0003
    return o, {'suit': suit_, 'gear': cloth(0x8d9094, .3, 80, .0002), 'lamp': lambda n: (0x9fe6d8, .15, None), 'skull': skin, 'eye': eye_, 'hand': skin_hand, 'shoe': shoe_paint(0x2b2e35, 0x15171a, 0x8d9094)}, dict(size=1024, alone=(('hand',), ('shoe',)),
        tris=dict(suit=7000, gear=1200, lamp=120, skull=3000, eye=700, hand=900, shoe=700), worth=dict(skull=1.5, eye=1.5, hand=1.2, lamp=1.2), parts=dict(suit=('suit', suit_weights), gear=('gear', lambda P: four(len(P), (TORSO, sstep(P[:, 1], 1.0, 1.08)), (PELVIS, 1 - sstep(P[:, 1], 1.0, 1.08)), (TORSO, 0), (TORSO, 0))), head=(('skull', 'eye'), None), hand=('hand', None), shoe=('shoe', None), lamp=('lamp', lambda P: four(len(P), (TORSO, 1), (TORSO, 0), (TORSO, 0), (TORSO, 0)))))
skin_hand = lambda n: (n.shade(n.mix(0x6f8a62, 0x3f5a48, n.step(n.y, -.11, -.15)), n.noise(60, detail=5) * .5 + .75), .45, n.noise(190, detail=3) * .0012)

# --- Robot RX-9, in pieces --------------------------------------------------------------------------
def robot():
    groove = lambda d, v, w=.0025, deep=.005: smax(d, -np.maximum(np.abs(v) - w, -d - deep), .0015)
    bolts = lambda d, P, at, r=.0075: np.minimum(d, np.min([ellipsoid(P, c, (r, r, r * .6)) for c in at], 0))
    def torso(P):   # the hips' joint at the origin
        q = sym(P); d = box(q, (0, .36, .0), (.195, .17, .145), .045); d = smin(d, box(q, (0, .15, .0), (.13, .07, .105), .03), .02); d = smax(d, -box(q, (0, .375, -.15), (.155, .118, .012), .012), .004); d = groove(d, P[..., 1] - .235); d = groove(d, np.abs(P[..., 0]) - .172)
        pack_ = smin(box(q, (0, .37, .17), (.12, .12, .05), .025), cone(q, (.07, .28, .2), (.07, .47, .2), .038, .038), .01); d = np.minimum(d, pack_); d = np.minimum(d, smax(np.hypot(P[..., 0], P[..., 2]) - .065 - .006 * np.sin(P[..., 1] * 320), np.abs(P[..., 1] - .57) - .06, .004)); d = np.minimum(d, smax(np.hypot(P[..., 0], P[..., 2]) - .1 - .007 * np.sin(P[..., 1] * 300), np.abs(P[..., 1] - .05) - .05, .004))
        return bolts(d, q, [(.18, .505, -.14), (.18, .25, -.14), (.1, .17, -.103)])
    def head_(P):   # the neck's joint at the origin
        q = sym(P); d = box(q, (0, .15, .005), (.118, .1, .112), .045); d = smin(d, box(q, (0, .07, -.04), (.08, .04, .085), .025), .015); d = smax(d, -box(q, (0, .165, -.118), (.098, .034, .022), .016), .004); d = groove(d, P[..., 2] - .03); d = np.minimum(d, smax(np.hypot(P[..., 1] - .15, P[..., 2] - .01) - .042, np.abs(q[..., 0] - .12) - .018, .006))
        for i in range(4): d = smax(d, -box(P, ((i - 1.5) * .026, .062, -.125), (.008, .018, .02), .004), .002)
        return np.minimum(d, np.minimum(cone(P, (.085, .23, .04), (.09, .37, .05), .006, .0035), sphere(P, (.09, .378, .05), .0115)))
    def eyes_(P): q = sym(P); return ellipsoid(q, (.045, .165, -.104), (.021, .021, .014))
    def tube(l, r1, r2, cover):
        def f(P):
            d = smax(np.hypot(P[..., 0], P[..., 2]) - .03, np.abs(P[..., 1] + l / 2) - l / 2, .004); d = np.minimum(d, sphere(P, (0, 0, 0), r1)); d = np.minimum(d, smax(box(P, (0, -l * cover[0], 0), (cover[2], l * cover[1], cover[3]), .024), -box(P, (0, -l * cover[0], 0), (.5, l * cover[1] * .55, .006), .003), .003)); d = np.minimum(d, cone(P, (r2, -l * .12, .03), (r2, -l * .9, .03), .009, .009)); return smax(d, -(np.hypot(P[..., 1], P[..., 2]) - .018 + (np.abs(P[..., 0]) < r1 - .008) * 9), .003)
        return f
    def shoulder(P): d = np.minimum(tube(.31, .072, .045, (.58, .24, .052, .05))(P), smax(ellipsoid(P, (.012, .01, 0), (.105, .1, .102)), -(P[..., 1] + .035), .006)); return groove(d, P[..., 0] - .05)
    def grip(P):
        d = np.minimum(smax(np.hypot(P[..., 0], P[..., 2]) - .045, np.abs(P[..., 1] + .01) - .035, .008), box(P, (0, -.065, 0), (.028, .035, .05), .012))
        for z in (-.036, 0, .036): d = np.minimum(d, np.minimum(cone(P, (.0, -.1, z), (-.006, -.145, z * 1.15), .0135, .012), cone(P, (-.006, -.145, z * 1.15), (-.03, -.185, z * 1.1), .012, .009)))
        return np.minimum(d, np.minimum(cone(P, (-.02, -.07, -.045), (-.045, -.11, -.065), .0135, .012), cone(P, (-.045, -.11, -.065), (-.055, -.15, -.05), .012, .009)))
    def pelvis(P): q = sym(P); return groove(smin(box(q, (0, -.03, 0), (.1, .06, .09), .03), smax(np.hypot(P[..., 1] + .04, P[..., 2]) - .05, q[..., 0] - .135, .008), .01), P[..., 1] + .03)
    def foot(P): d = box(P, (0, .035, -.045), (.072, .034, .145), .022); d = smin(d, box(P, (0, .07, .01), (.045, .04, .06), .02), .01); d = groove(d, P[..., 2] + .11); d = smax(d, -box(P, (0, .0, -.045), (.1, .008, .004), .002), .002); return np.minimum(d, smax(np.hypot(P[..., 1] - .09, P[..., 2]) - .035, np.abs(P[..., 0]) - .05, .006))
    o = {'torso': small('torso', torso, (-.22, -.01, -.17), (.22, .65, .26), .0035), 'head': small('head', head_, (-.15, .01, -.15), (.15, .4, .14), .0032), 'eyes': small('eyes', eyes_, (-.07, .14, -.125), (.07, .19, -.085), .0022), 'arm': small('arm', shoulder, (-.11, -.33, -.12), (.13, .12, .12), .0032), 'fore': small('fore', tube(.29, .056, .05, (.52, .34, .06, .058)), (-.08, -.31, -.08), (.08, .07, .08), .003), 'grip': small('grip', grip, (-.08, -.21, -.09), (.06, .04, .07), .0026),
        'pelvis': small('pelvis', pelvis, (-.15, -.11, -.11), (.15, .05, .11), .0032), 'thigh': small('thigh', tube(.46, .07, .058, (.5, .32, .07, .068)), (-.09, -.49, -.09), (.09, .09, .09), .0034), 'shin': small('shin', tube(.38, .06, .055, (.5, .36, .064, .066)), (-.09, -.4, -.09), (.09, .08, .09), .0034), 'foot': small('foot', foot, (-.09, -.01, -.21), (.09, .14, .12), .003)}
    def steel(hexa, trim=None, where=None):
        def f(n):
            worn = n.step(n.noise(16, detail=6, rough=.7), .55, .66); scr = n.step(n.noise(70, (1, .12, 1), 2), .68, .74); c = n.mix(hexa, trim or hexa, where(n) if where else n.noise(1)); c = n.mix(c, 0x8f8a80, (scr * .6 + worn * .25).min(1)); rust = n.step(n.noise(9, detail=6, rough=.65), .6, .72) * .55; c = n.mix(c, 0x5a3a24, rust)
            return n.shade(c, n.noise(12, detail=5) * .45 + .78), .34 + worn * .2 + rust * .5, n.noise(300) * .0003 - scr * .0006
        return f
    scr_ = lambda n: n.line(n.y, .375, .13) * n.line(n.x, 0, .165) * n.step(n.z, -.12, -.125)
    core = lambda n: n.step((n.x ** 2 + n.z ** 2) ** .5, .036, .033)
    BODY_, TRIM_ = 0x7e8a92, 0x2c5470
    return o, {'torso': steel(BODY_, 0x12161c, scr_), 'head': steel(BODY_, 0x12161c, lambda n: n.line(n.y, .165, .038) * n.line(n.x, 0, .105) * n.step(n.z, -.09, -.095)), 'eyes': lambda n: (0xe0702c, .15, None), 'arm': steel(TRIM_, 0x3a4047, core), 'fore': steel(BODY_, 0x3a4047, core), 'grip': steel(0x3a4047, 0xb0862a, lambda n: n.step(n.y, -.14, -.145)), 'pelvis': steel(0x3a4047), 'thigh': steel(BODY_, 0x3a4047, core), 'shin': steel(TRIM_, 0x3a4047, core), 'foot': steel(0x4a5159, 0xb0862a, lambda n: n.step(n.z, -.115, -.12))}, dict(size=1024, alone=[(k,) for k in ('torso', 'arm', 'fore', 'grip', 'pelvis', 'thigh', 'shin', 'foot')] + [('head', 'eyes')],
        tris=dict(torso=2600, head=1900, eyes=200, arm=1100, fore=800, grip=800, pelvis=500, thigh=800, shin=800, foot=700), worth=dict(torso=1.1, head=1.3, eyes=1.3), parts={**{k: (k, None) for k in ('torso', 'arm', 'fore', 'pelvis', 'thigh', 'shin')}, 'hand': ('grip', None), 'shoe': ('foot', None), 'head': (('head', 'eyes'), None)})

# --- Dolores the Sheep: only a head, for the jumper's suit ---------------------------------------------
def dolores():
    def curls(q, f): return np.sin(q[..., 0] * f + 1.3 * np.sin(q[..., 1] * f * .7)) * np.sin(q[..., 1] * f + 1.1 * np.sin(q[..., 2] * f * .8)) * np.sin(q[..., 2] * f + 1.7 * np.sin(q[..., 0] * f * .6))
    def face(P):
        q = P - A(*HEAD); m = sym(q); d = smin(ellipsoid(q, (0, .02, .0), (.08, .095, .095)), cone(q, (0, .0, -.05), (0, -.058, -.155), .066, .04), .05); d = smin(d, ellipsoid(q, (0, -.055, -.168), (.036, .03, .028)), .02); d = smin(d, ellipsoid(m, (.05, .032, -.066), (.018, .012, .02)), .015); d = smax(d, -ellipsoid(m, (.056, .012, -.075), (.014, .0135, .017)), .006)
        d = smax(d, -ellipsoid(m, (.014, -.046, -.196), (.0075, .004, .01)), .004); d = smax(d, -np.maximum(np.abs(q[..., 1] + .068 + np.abs(q[..., 0]) * -.12) - .0016, q[..., 2] + .125), .003); d = smax(d, -smax(np.abs(q[..., 0]) - .0014, np.maximum(q[..., 2] + .17, np.abs(q[..., 1] + .06) - .012), .001), .003)
        ear = ellipsoid((m - A(.118, .022, .012)) @ rotz(.35), (0, 0, 0), (.055, .012, .026)); ear = smax(ear, -ellipsoid((m - A(.124, .02, -.008)) @ rotz(.35), (0, 0, 0), (.04, .009, .018)), .004); d = smin(d, ear, .012); return smin(d, cone(q, (0, -.03, .03), (0, -.2, .02), .06, .066), .03)
    def eye(P): return np.linalg.norm(sym(P - A(*HEAD)) - A(.051, .012, -.061), axis=-1) - .0165
    def wool(P):
        q = P - A(*HEAD); d = smin(ellipsoid(q, (0, .075, .018), (.09, .07, .1)), ellipsoid(q, (0, .01, .07), (.086, .1, .065)), .03); ruff = np.hypot(np.hypot(q[..., 0], q[..., 2] - .015) - .07, (q[..., 1] + .165) * .8) - .042; d = np.minimum(d, ruff); return d + .0095 * curls(q, 125) + .003 * curls(q, 310)
    o = {'face': small('face', face, (-.19, 1.55, -.22), (.19, 1.9, .13), .0026), 'eye': small('eye', eye, (-.08, 1.75, -.09), (.08, 1.8, -.03), .0018), 'wool': small('wool', wool, (-.14, 1.54, -.13), (.14, 1.94, .18), .003)}
    def eye_(n): x = (n.x.abs() - .057); y = n.y - HEAD[1] - .012; slot = n.step(y.abs(), .0032, .0026) * n.step((n.z + .066).abs(), .0095, .0085); return n.mix(0xa8803a, 0x0a0908, slot), .08, None
    def fur(n): c = n.mix(0x2b2725, 0x4a3f3a, n.step(n.z, -.13, -.17) * .8); return n.shade(c, n.noise(320, (1, .4, .4), 2) * .9 + .55), .75, n.noise(320, (1, .3, .3), 2) * .0012
    return o, {'face': fur, 'eye': eye_, 'wool': lambda n: (n.shade(n.mix(0xcfc5b0, 0x9d8f78, n.step(n.noise(7, detail=4), .5, .7) * .6), n.noise(140, detail=4) * .6 + .65), .95, n.noise(260, detail=3) * .002)}, dict(size=512, alone=(), tris=dict(face=2600, eye=300, wool=5000), worth=dict(face=1.3, eye=1.6), parts=dict(head=(('face', 'eye', 'wool'), None)))

CAST = dict(jumper=jumper, keeper=keeper, coach=coach, halina=halina, alien=alien, robot=robot, dolores=dolores)
def pack_(o, spec, folder, name):
    os.makedirs(folder, exist_ok=True); export(f'{folder}/{name}.bin', {k: (join('all_' + k, *[o[p] for p in src]) if isinstance(src, tuple) else o[src], w) for k, (src, w) in spec['parts'].items()})
if __name__ == '__main__':
    name = sys.argv[1]; words = sys.argv[2:]; fresh(); o, looks, spec = CAST[name](); folder = os.path.join(HERE, '../src/assets', name)
    for k, x in o.items():
        if 'rest' not in x.data.attributes: remember(x)
        dress(x, material(k, looks[k])); x.name = k
    if 'photo' in words:
        if name == 'robot':
            at = dict(torso=(0, .95, 0), head=(0, 1.55, 0), eyes=(0, 1.55, 0), pelvis=(0, .95, 0)); o2 = [(k, at[k], 1, 0) for k in at]
            for s in (1, -1): o2 += [('arm', (s * .2, 1.46, 0), s, .3), ('fore', (s * .29, 1.16, 0), s, .3), ('grip', (s * .375, .885, 0), s, .3), ('thigh', (s * .1, .91, 0), s, 0), ('shin', (s * .1, .45, 0), s, 0), ('foot', (s * .1, 0, 0), s, 0)]
            for k, p, s, r in o2: c = copy(o[k], 'x'); c.location = V(*p); c.scale = (s, 1, 1); c.rotation_euler = (0, -s * r, 0)
            for x in o.values(): x.hide_render = True
        else:
            for s in (1, -1):
                w = arm(s, ELBOW + WRIST + .01)
                for k in ('glove', 'hand', 'mitt', 'bag'):
                    if k in o and not (k == 'bag' and s > 0): g = copy(o[k], 'g'); g.location = V(*w); g.scale = (s, 1, 1); g.rotation_euler = (0, 0 if k == 'bag' else -s * OPEN + (math.pi if k == 'mitt' else 0), 0)
                for k in ('shoe', 'boot'):
                    if k in o: b = copy(o[k], 'b'); b.location = V(s * .24, -.06 if k == 'shoe' else -.03, 0); b.rotation_euler = (0, 0, math.radians(-90) if k == 'boot' else 0)
            for k in ('glove', 'hand', 'mitt', 'bag', 'shoe', 'boot'):
                if k in o: o[k].hide_render = True
        for i, (at_, eye_at, lens) in enumerate((((0, .97, 0), (1.3, 1.5, -3.7), 55), ((0, .97, 0), (-1.9, 1.7, 3.2), 55), ((0, 1.74, 0), (.5, 1.82, -1.25), 62))): photo(f'{OUT}/{name}{i + 1}.png', at_, eye_at, (480, 640), lens, 12)
    else:
        lows = {k: low(o[k], t) for k, t in spec['tris'].items()}; unwrap(list(lows.values()), weights={k + '_low': spec['worth'].get(k, 1) for k in lows}); os.makedirs(folder, exist_ok=True)
        bake([(o[k], lows[k]) for k in lows], spec['size'], f'{folder}/{name}', .012, 20, alone=spec['alone'], tint=spec.get('tint', False)); pack_(lows, spec, folder, name)
