# The Rokk (double-deck regional train, after the Hitachi ETR 421/521), modelled from scratch for this game.
#   blender -b -P tools/blender/train-rock.py -- models/trains [preview-folder]
# A car's frame, as in lib/trains.js: x along it, y = 0 its floor, the rail at -0.6. In Blender z is up and y across
# (the glTF export turns it into the game's frame). Openings (windows, doors) match openCoach() in lib/trains.js.
# Materials: flat colours; "Glass" is see-through, "Lamp*" glow. Objects named Door_* slide, Pantograph stands apart.
import bpy, sys, math, os
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['models/trains']
OUT = args[0]; PREVIEW = args[1] if len(args) > 1 else None
W, TOP, DROP, D = 1.41, 3.95, .36, .66
ROWS = [(.55, 1.5), (2.3, 3.2)]
NOSE = 4.6

def lin(c): return ((c + .055) / 1.055) ** 2.4 if c > .04045 else c / 12.92
MATS = {}
def mat(name, hex, alpha=1, glow=0, rough=.45, metal=0):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    c = [lin(int(hex[i:i + 2], 16) / 255) for i in (1, 3, 5)]
    b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if alpha < 1: b.inputs['Alpha'].default_value = alpha
    if glow: b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = glow
    m.diffuse_color = (*c, alpha); MATS[name] = m; return m
def paints():
    mat('Navy', '#333d52', metal=.25, rough=.35); mat('Grey', '#878d96', metal=.3, rough=.4); mat('Roof', '#454b57', rough=.6)
    mat('Yellow', '#f4b324'); mat('Blue', '#1d4fb4'); mat('Door', '#f0a418'); mat('Red', '#d8231f', rough=.35)
    mat('Black', '#14161a', rough=.5); mat('Steel', '#4a4d52', metal=.6, rough=.45); mat('Rim', '#77787b', metal=.8, rough=.35)
    mat('Glass', '#1b2b38', alpha=.42, rough=.06, metal=.2); mat('Screen', '#0b1118', rough=.05, metal=.5)
    mat('LampWhite', '#fff6d8', glow=3); mat('LampRed', '#ff2a20', glow=2); mat('White', '#e9ebee'); mat('Rubber', '#26282c', rough=.9)

class Mesh:
    def __init__(s, name): s.name = name; s.v = []; s.f = []; s.m = []; s.mats = []
    def face(s, pts, m):
        if m not in s.mats: s.mats.append(m)
        n = len(s.v); s.v += pts; s.f.append(list(range(n, n + len(pts)))); s.m.append(s.mats.index(m))
    def box(s, x0, x1, y0, y1, z0, z1, m):
        p = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
        for q in ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)): s.face([p[i] for i in q], m)
    def cyl(s, c, axis, r, length, m, n=16, cap=None):
        a = {'x': (1, 0, 0), 'y': (0, 1, 0), 'z': (0, 0, 1)}[axis]; u = {'x': (0, 1, 0), 'y': (0, 0, 1), 'z': (1, 0, 0)}[axis]
        a, u = Vector(a), Vector(u); w = a.cross(u); c = Vector(c); ends = []
        for e in (-.5, .5): ends.append([tuple(c + a * (e * length) + (u * math.cos(i / n * 2 * math.pi) + w * math.sin(i / n * 2 * math.pi)) * r) for i in range(n)])
        for i in range(n): j = (i + 1) % n; s.face([ends[0][i], ends[0][j], ends[1][j], ends[1][i]], m)
        s.face(ends[0][::-1], cap or m); s.face(ends[1], cap or m)
    def rod(s, a, b, r, m):
        a, b = Vector(a), Vector(b); d = (b - a).normalized(); u = d.orthogonal().normalized() * r; w = d.cross(u)
        c = [u, w, -u, -w]
        for i in range(4): j = (i + 1) % 4; s.face([tuple(a + c[i]), tuple(a + c[j]), tuple(b + c[j]), tuple(b + c[i])], m)
    def make(s):
        me = bpy.data.meshes.new(s.name); me.from_pydata(s.v, [], s.f)
        for n in s.mats: me.materials.append(MATS[n])
        for p, i in zip(me.polygons, s.m): p.material_index = i
        me.update(); o = bpy.data.objects.new(s.name, me); bpy.context.collection.objects.link(o)
        return o

def side(h):                                   # half width of the body at height h
    sh = TOP - .75
    return W if h <= sh else W * math.sqrt(max(.05, 1 - ((h - sh) / .75) ** 2 * .7))
def front(h, x1):                              # how far the nose reaches at height h
    if h < .2: return x1 - .55 + max(0, h + .1) * .9
    if h < 1.15: return x1 - .28 + .28 * math.sin((h - .2) / .95 * math.pi / 2)
    t = min(1, (h - 1.15) / (TOP - 1.15))
    return x1 - 3.5 * (.55 * t + .45 * t ** 2.4)
def taper(s): return 1 - .36 * s ** 2.6       # the nose narrows towards its tip

def car(kind, L):
    cab = kind == 'cab'
    body, glass = Mesh('Body'), Mesh('Glazing')
    x0, x1 = -L / 2 + .3, L / 2 - (0 if cab else .3)
    bend = x1 - NOSE if cab else x1
    doors = [-L / 2 + 2.1, L / 2 - 2.1]
    if cab: doors[1] = bend - 2.2
    end = L / 2 - 2.1 - .8 - 3                  # edge of the upper floor, as deckOf()
    # openings, as openCoach()
    holes = []
    for s in (-1, 1):
        for d in (-L / 2 + 2.1, L / 2 - 2.1) if not cab else doors: holes.append((s, d - D, d + D, 0, 2.12))
        e = end - .15; n = int(2 * e // 1.75); w = 2 * e / n
        for i in range(n): holes.append((s, -e + i * w + .12, -e + (i + 1) * w - .12, *ROWS[1]))
        a, b = -L / 2 + 2.1 + 1.1, L / 2 - 2.1 - 1.1
        if cab: b = doors[1] - 1.1
        n = int((b - a) // 1.75); w = (b - a) / n
        for i in range(n): holes.append((s, a + i * w + .14, a + (i + 1) * w - .14, .75, 1.5))
        for d in doors:                         # over the vestibules, the small windows of the upper landings
            holes.append((s, d - .55, d + .55, 2.5, 3.1))
    wheels_at = (x0 + 3.0, (x1 - 4.4 if cab else x1 - 3.0))
    for s in (-1, 1):
        for c in wheels_at: holes.append((s, c - 1.75, c + 1.75, -.1, .45))
    hs = {-.1, .12, .45, 2.05, 2.2, 2.3, TOP - .75, TOP - .6, TOP - .45, TOP - .28, TOP - .12, TOP}
    for h in holes: hs |= {h[3], h[4]}
    if cab: hs |= {.2, .7, .85, 1.02, 1.15, 1.35, 1.6, 1.85, 2.05, 2.65, 2.95, 3.3, 3.45, 3.65}
    hs = sorted(round(h, 3) for h in hs)
    hs = [h for i, h in enumerate(hs) if not i or h - hs[i - 1] > .019]

    def colour(x, h, nose):
        if h > TOP - .45: return 'Roof'
        if cab and x > x1 - 6.2 + h * .42: return 'Navy'
        if h < .45: return 'Navy'
        if h < 2.05: return 'Grey'
        if h < 2.2: return 'Yellow'
        if h < 2.3: return 'Blue'
        return 'Navy'

    for s in (-1, 1):
        mine = [h for h in holes if h[0] == s]
        xs = {x0, bend}
        for h in mine: xs |= {h[1], h[2]}
        x = x0
        while x < bend: xs.add(x); x += 1.2
        if cab: xs.add(x1 - 6.2); xs.add(x1 - 5.0)
        xs = sorted(round(v, 3) for v in xs if x0 - 1e-6 <= v <= bend + 1e-6)
        xs = [v for i, v in enumerate(xs) if not i or v - xs[i - 1] > .019]
        for i in range(1, len(xs)):
            a, b = xs[i - 1], xs[i]
            for j in range(1, len(hs)):
                p, q = hs[j - 1], hs[j]; mx, mh = (a + b) / 2, (p + q) / 2
                if any(h[1] < mx < h[2] and h[3] < mh < h[4] for h in mine): continue
                quad = [(a, -s * side(p), p), (b, -s * side(p), p), (b, -s * side(q), q), (a, -s * side(q), q)]
                body.face(quad if s > 0 else quad[::-1], colour(mx, mh, False))
        for h in mine:                          # the panes, set a little inside, and their rubber surrounds
            _, a, b, p, q = h
            if p == 0: continue
            if p < 0:                                  # the recess over a bogie: a dark wall behind, a lip above
                Q = [(a, -s * 1.1, p), (b, -s * 1.1, p), (b, -s * 1.1, q), (a, -s * 1.1, q)]; body.face(Q if s > 0 else Q[::-1], 'Black')
                Q = [(a, -s * 1.1, q), (b, -s * 1.1, q), (b, -s * side(q), q), (a, -s * side(q), q)]; body.face(Q if s > 0 else Q[::-1], 'Black')
                continue
            n = 3; hh = [p + (q - p) * k / n for k in range(n + 1)]
            for k in range(n):
                quad = [(a, -s * (side(hh[k]) - .025), hh[k]), (b, -s * (side(hh[k]) - .025), hh[k]), (b, -s * (side(hh[k + 1]) - .025), hh[k + 1]), (a, -s * (side(hh[k + 1]) - .025), hh[k + 1])]
                glass.face(quad if s > 0 else quad[::-1], 'Glass')
            for u, v, m, o in ((a - .05, b + .05, p - .05, p), (a - .05, b + .05, q, q + .05)):
                body.face([(u, -s * (side(m) + .006), m), (v, -s * (side(m) + .006), m), (v, -s * (side(o) + .006), o), (u, -s * (side(o) + .006), o)][::s], 'Black')
            for u, v in ((a - .05, a), (b, b + .05)):
                body.face([(u, -s * (side(p) + .006), p), (v, -s * (side(p) + .006), p), (v, -s * (side(q) + .006), q), (u, -s * (side(q) + .006), q)][::s], 'Black')

    # the nose: rows of the same heights run on to where the face is at that height
    if cab:
        ss = [0, .1, .22, .34, .46, .58, .7, .8, .88, .94, 1]
        def P(t, h, s):                          # t: 0 at the start of the nose, 1 at its tip; s: -1 or 1
            xf = front(h, x1); return (bend + t * (xf - bend), -s * side(h) * taper(t), h)
        for i in range(1, len(ss)):
            a, b = ss[i - 1], ss[i]
            for j in range(1, len(hs)):
                p, q = hs[j - 1], hs[j]; mx = bend + (a + b) / 2 * (front((p + q) / 2, x1) - bend); mh = (p + q) / 2
                for s in (-1, 1):
                    if any(h[0] == s and h[3] < 0 and h[1] < mx < h[2] and mh < h[4] for h in holes):      # the bogie under the nose
                        body.face([(P(a, q, s)[0], -s * 1.05, q), (P(b, q, s)[0], -s * 1.05, q), P(b, q, s), P(a, q, s)], 'Black'); continue
                    quad = [P(a, p, s), P(b, p, s), P(b, q, s), P(a, q, s)]
                    m = colour(mx, mh, True)
                    if a >= .46 and 2.3 <= mh < 3.45 and b <= .94: m = 'Screen'
                    body.face(quad if s > 0 else quad[::-1], m)
        # the face itself, across
        cols = [-1, -.86, -.62, -.3, 0, .3, .62, .86, 1]
        def F(c, h): return (front(h, x1) + .10 * (1 - c * c) * min(1, max(0, (h - .2) * 2)) * (1 if h < TOP - .3 else .3), c * side(h) * taper(1), h)
        for i in range(1, len(cols)):
            a, b = cols[i - 1], cols[i]; c = (a + b) / 2
            for j in range(1, len(hs)):
                p, q = hs[j - 1], hs[j]; mh = (p + q) / 2
                m = 'Navy'
                if 2.05 <= mh < 3.45 and abs(c) < .86: m = 'Screen'
                if 1.02 <= mh < 1.35 and abs(c) < .86: m = 'Red'
                if mh < .2: m = 'Black'
                body.face([F(a, p), F(b, p), F(b, q), F(a, q)], m)
        # headlamps and tail lamps, the coupler, the obstacle deflector, wipers
        lamps = Mesh('Lamps'); tail = Mesh('TailLamps')
        for c in (-1, 1):
            for c0, c1, h0, h1, mesh, m in ((.62, .84, 1.38, 1.56, lamps, 'LampWhite'), (.86, .97, 1.38, 1.56, tail, 'LampRed')):
                q = [F(c * c0, h0), F(c * c1, h0), F(c * c1, h1), F(c * c0, h1)]
                q = [(v[0] + .025, v[1], v[2]) for v in q]; mesh.face(q if c > 0 else q[::-1], m)
            body.rod((front(2.15, x1) + .16, c * .1, 2.2), (front(2.85, x1) + .14, c * .62, 2.75), .014, 'Black')
            body.box(x1 - .5, x1 - .05, c * .72 - .2, c * .72 + .2, -.1, .3, 'Black')
            for k in range(4): body.box(x1 - .06, x1 - .02, c * .72 - .18, c * .72 + .18, -.07 + k * .09, -.04 + k * .09, 'Steel')
        body.box(x1 - .45, x1 + .3, -.16, .16, .0, .26, 'Steel'); body.box(x1 + .24, x1 + .42, -.24, .24, -.04, .3, 'Red'); body.cyl((x1 + .44, 0, .13), 'x', .1, .08, 'Steel')
        lamps.make(); tail.make()
        # the stripe that turns down into an arrow on each cheek, and the cab's little window and door
        def surf(x, h, s, off):
            xf = front(h, x1); t = max(0, min(1, (x - bend) / max(.01, xf - bend)))
            return (min(x, xf), -s * (side(h) * taper(t) + off), h)
        def ribbon(pts, width, m, off):
            fine = []
            for (ax, ah), (bx, bh) in zip(pts, pts[1:]):
                n = max(2, int(math.hypot(bx - ax, bh - ah) / .12))
                fine += [(ax + (bx - ax) * k / n, ah + (bh - ah) * k / n) for k in range(n)]
            fine.append(pts[-1])
            for s in (-1, 1):
                for i in range(1, len(fine)):
                    (ax, ah), (bx, bh) = fine[i - 1], fine[i]; dx, dh = bx - ax, bh - ah; l = math.hypot(dx, dh) or 1; nx, nh = -dh / l * width / 2, dx / l * width / 2
                    q = [surf(ax - nx, ah - nh, s, off), surf(bx - nx, bh - nh, s, off), surf(bx + nx, bh + nh, s, off), surf(ax + nx, ah + nh, s, off)]
                    body.face(q if s > 0 else q[::-1], m)
        ribbon([(x1 - 6.0, 2.12), (x1 - 3.55, 2.12), (x1 - 1.35, 1.05), (x1 - 2.6, .56), (x1 - 6.0, .56)], .17, 'Yellow', .012)
        ribbon([(x1 - 6.0, 1.99), (x1 - 3.62, 1.99), (x1 - 1.66, 1.05), (x1 - 2.67, .69), (x1 - 6.0, .69)], .1, 'Blue', .014)
        ribbon([(x1 - 4.1, 2.45), (x1 - 4.1, 3.05)], .42, 'Black', .012)
        ribbon([(x1 - 4.1, 2.55), (x1 - 4.1, 2.95)], .26, 'Screen', .016)
        for s in (-1, 1):
            for u in (x1 - 4.75, x1 - 3.45): body.rod(surf(u, .45, s, .01), surf(u, 1.9, s, .01), .008, 'Black')
    # end walls
    for x, is_nose in ((x0, False), (x1, cab)):
        if is_nose: continue
        for j in range(1, len(hs)):
            p, q = hs[j - 1], hs[j]; quad = [(x, -side(p), p), (x, side(p), p), (x, side(q), q), (x, -side(q), q)]
            body.face(quad if x == x0 else quad[::-1], 'Roof' if p > TOP - .46 else 'Navy')
    # roof and floor plates
    xr = front(TOP, x1) if cab else x1
    n = 24
    for i in range(n):
        a, b = x0 + (xr - x0) * i / n, x0 + (xr - x0) * (i + 1) / n
        wa = side(TOP) * (taper(max(0, (a - bend) / (xr - bend))) if cab and a > bend else 1)
        wb = side(TOP) * (taper(max(0, (b - bend) / (xr - bend))) if cab and b > bend else 1)
        body.face([(a, -wa, TOP), (b, -wb, TOP), (b, wb, TOP), (a, wa, TOP)], 'Roof')
    body.box(x0, x1 - (.6 if cab else 0), -W + .02, W - .02, -.12, -.1, 'Black')
    # the big slanted yellow flash behind the cab
    if cab:
        for s in (-1, 1):
            for k in range(8):
                p, q = 2.3 + (3.5 - 2.3) * k / 8, 2.3 + (3.5 - 2.3) * (k + 1) / 8
                Q = [(x1 - 9.3 + (p - 2.3) * .8, -s * (side(p) + .009), p), (x1 - 7.2 + (p - 2.3) * .8, -s * (side(p) + .009), p), (x1 - 7.2 + (q - 2.3) * .8, -s * (side(q) + .009), q), (x1 - 9.3 + (q - 2.3) * .8, -s * (side(q) + .009), q)]
                body.face(Q if s > 0 else Q[::-1], 'Yellow')
    # roof equipment: housings with louvres
    for a, b in ((x0 + 1.5, x0 + 7), (x0 + 8, x0 + 12.5), (xr - 8.5, xr - 1.2)):
        body.box(a, b, -.86, .86, TOP, TOP + .2, 'Roof')
        x = a + .3
        while x < b - .3:
            for s in (-1, 1): body.box(x, x + .08, s * .865 - .012, s * .865 + .012, TOP + .03, TOP + .17, 'Black')
            x += .17
    # gangway bellows at the ends without a cab
    for x, d in ((x0, -1),) + (() if cab else ((x1, 1),)):
        for k in range(5):
            u = x + d * (.02 + k * .056); g = .0 if k % 2 else .05
            body.box(min(u, u + d * .05), max(u, u + d * .05), -.82 - g, .82 + g, .0, 2.55 + g, 'Rubber')
    # under the floor: equipment cases with their grilles
    a, b = x0 + 5.6, (x1 - NOSE - 2.4 if cab else x1 - 5.6)
    x = a
    i = 0
    while x < b - 1:
        l = min(2.6, b - x); body.box(x + .06, x + l - .06, -1.18, 1.18, -.3 if i % 3 else -.26, -.12, 'Black' if i % 2 else 'Steel')
        for k in range(6):
            for s in (-1, 1): body.box(x + .25 + k * .22, x + .33 + k * .22, s * 1.185 - .008, s * 1.185 + .008, -.26, -.15, 'Black')
        x += l; i += 1
    # bogies: side frames with springs and dampers, two wheelsets each
    bog = Mesh('Bogies')
    for c in wheels_at:
        for y in (-1.2, 1.2):
            bog.box(c - 1.55, c + 1.55, y - .07, y + .07, .02, .2, 'Black')
            bog.box(c - .55, c + .55, y - .09, y + .09, -.12, .03, 'Black')
            for dx in (-1.15, 1.15):
                bog.box(c + dx - .19, c + dx + .19, y - .11, y + .11, -.04, .18, 'Steel')
                bog.cyl((c + dx, y, .25), 'z', .09, .1, 'Steel', 10)
            bog.cyl((c - .25, y, .27), 'z', .16, .2, 'Rubber', 12); bog.cyl((c + .25, y, .27), 'z', .16, .2, 'Rubber', 12)
            bog.rod((c - 1.35, y * 1.13, .2), (c - .6, y * 1.13, -.04), .032, 'Steel'); bog.rod((c + .6, y * 1.13, -.04), (c + 1.35, y * 1.13, .2), .032, 'Steel')
        bog.box(c - .28, c + .28, -1.2, 1.2, -.2, -.06, 'Black')
        for dx in (-1.15, 1.15):
            bog.cyl((c + dx, 0, .07), 'y', .07, 1.8, 'Steel', 10)
            for y in (-.75, .75):
                bog.cyl((c + dx, y, .07), 'y', .43, .13, 'Steel', 28)
                bog.cyl((c + dx, y + .08 * (1 if y > 0 else -1), .07), 'y', .29, .03, 'Rim', 24)
                bog.cyl((c + dx, y + .11 * (1 if y > 0 else -1), .07), 'y', .11, .05, 'Black', 12)
    # sliding doors: two leaves each, each leaf its own object
    for s in (-1, 1):
        for n, d in enumerate(doors):
            for e in (-1, 1):
                leaf = Mesh('Door_%s%d_%s' % ('L' if s > 0 else 'R', n, 'a' if e < 0 else 'b'))
                a, b = (d - D, d) if e < 0 else (d, d + D)
                y = -s * (W + .012)
                gx0, gx1, gz0, gz1 = a + .14, b - .14, .8, 1.85
                for u, v, p, q in ((a, b, 0, gz0), (a, b, gz1, 2.12), (a, gx0, gz0, gz1), (gx1, b, gz0, gz1)):
                    Q = [(u, y, p), (v, y, p), (v, y, q), (u, y, q)]; leaf.face(Q if s > 0 else Q[::-1], 'Door')
                Q = [(gx0, y, gz0), (gx1, y, gz0), (gx1, y, gz1), (gx0, y, gz1)]; leaf.face(Q if s > 0 else Q[::-1], 'Glass')
                leaf.box(b - .012 if e < 0 else a, b if e < 0 else a + .012, y - .008, y + .008, 0, 2.12, 'Black')
                leaf.make()
            body.box(d - D - .05, d + D + .05, -s * (W + .02) - .02, -s * (W + .02) + .02, 2.12, 2.2, 'Black')
            body.box(d - D, d + D, -s * (W - .02) - .05, -s * (W - .02) + .05, -.1, 0, 'Steel')
    # lettering
    def text(t, x, h, size, m):
        for s in (-1, 1):
            cu = bpy.data.curves.new(t, 'FONT'); cu.body = t; cu.size = size; cu.align_x = 'CENTER'; cu.extrude = .004; cu.space_character = .95
            o = bpy.data.objects.new('Lettering', cu); bpy.context.collection.objects.link(o)
            o.location = (x, -s * (side(h) + .02), h); o.rotation_euler = (math.pi / 2, 0, 0 if s > 0 else math.pi); cu.materials.append(MATS[m])
    if cab:
        text('Rokk', x1 - 5.3, 1.35, .5, 'Yellow'); text('TPERR', x1 - 5.3, .95, .2, 'White'); text('ETR 421-007', x1 - 5.3, .76, .12, 'White')
    else:
        text('Rokk', 0, 1.72, .26, 'Yellow'); text('TPERR', -3.2, 1.74, .2, 'White')
    bog.v = [(x, y, z - .24) for x, y, z in bog.v]      # the floor stands 60 cm over the rail: the wheels show below it
    bog.v = [(x, y, min(z, -.02) if abs(y) < 1.0 else z) for x, y, z in bog.v]
    body.make(); glass.make(); bog.make()
    if not cab:                                 # the pantograph, raised to the wire (5.55 m over the rail)
        p = Mesh('Pantograph'); x = -L / 4
        for y in (-.5, .5):
            p.cyl((x - .7, y, TOP + .27), 'z', .07, .14, 'Red', 10); p.cyl((x + .7, y, TOP + .27), 'z', .07, .14, 'Red', 10)
        p.box(x - .85, x + .85, -.6, .6, TOP + .33, TOP + .4, 'Steel')
        p.rod((x - .5, 0, TOP + .4), (x + .55, 0, TOP + .82), .035, 'Steel'); p.rod((x + .55, 0, TOP + .82), (x - .15, 0, 5.14), .025, 'Steel')
        p.rod((x - .3, .08, TOP + .4), (x + .55, .08, TOP + .76), .015, 'Steel')
        p.box(x - .3, x - .02, -.8, .8, 5.14, 5.17, 'Black')
        for y in (-.8, .8): p.rod((x - .16, y, 5.16), (x - .16, y * 1.18, 5.04), .016, 'Black')
        p.make()

def build(kind, L):
    bpy.ops.wm.read_factory_settings(use_empty=True); MATS.clear(); paints(); car(kind, L)
    for o in list(bpy.context.scene.objects):   # lettering becomes mesh
        if o.type == 'FONT':
            bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.convert(target='MESH'); o.select_set(False)

os.makedirs(OUT, exist_ok=True)
for kind, L, name in (('cab', 27.8, 'rock-cab'), ('coach', 26.8, 'rock-coach')):
    build(kind, L)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + '.glb'), export_format='GLB', export_apply=True, export_yup=True)

if PREVIEW:
    build('cab', 27.8)
    scene = bpy.context.scene
    g = Mesh('Ground'); mat('Ground', '#77736b', rough=1); g.face([(-60, -60, -.6), (60, -60, -.6), (60, 60, -.6), (-60, 60, -.6)], 'Ground')
    for y in (-.75, .75): g.box(-40, 40, y - .04, y + .04, -.6, -.54, 'Steel')
    g.make()
    sun = bpy.data.lights.new('s', 'SUN'); sun.energy = 3; o = bpy.data.objects.new('s', sun); scene.collection.objects.link(o); o.rotation_euler = (.75, .2, .7)
    wd = bpy.data.worlds.new('w'); scene.world = wd; wd.use_nodes = True; bg = wd.node_tree.nodes['Background']; bg.inputs['Color'].default_value = (.45, .6, .85, 1); bg.inputs['Strength'].default_value = .75
    cam = bpy.data.cameras.new('c'); c = bpy.data.objects.new('c', cam); scene.collection.objects.link(c); scene.camera = c
    scene.render.engine = 'BLENDER_EEVEE'; scene.render.resolution_x = 1400; scene.render.resolution_y = 800
    for name, pos, aim, lens in (('three-quarter', (23, -9.5, 2.6), (8.5, 0, 1.6), 45), ('side', (7, -18, 1.7), (7, 0, 1.6), 50), ('face', (25, 0, 2.0), (12, 0, 1.9), 70)):
        c.location = pos; c.rotation_euler = (Vector(aim) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler(); cam.lens = lens
        scene.render.filepath = os.path.join(PREVIEW, name + '.png'); bpy.ops.render.render(write_still=True)
