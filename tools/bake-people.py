"""Bakes Microsoft Rocketbox avatars (MIT, github.com/microsoft/Microsoft-Rocketbox) into the game's figure format.

  Blender -b --factory-startup --disable-autoexec -P tools/bake-people.py -- <rocketbox checkout> <out dir> [name ...]

The game never animates a skeleton of its own for people: every pose (walking, sitting, riding, ragdoll, motion capture)
is 15 bones moved by the vertex shader (lib/people-shader.js). So the adapter is here: each avatar is re-posed from its
A-pose into the game's rest pose (arms straight down, joints at the heights the code expects) and its 80 bones are folded
into those 15, at most two per vertex. Per avatar: <name>.glb with three levels of detail (_AB = bone, second bone,
weight of the second, tint region) and <name>.png, one atlas (body, head, hair cards), to be turned into WebP.
"""
import bpy, sys, os, json, struct, glob, math, base64  # Blender's own Python
import numpy as np
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:]
# --fists: the same figure with the fingers closed by its own finger bones; only the arms are written, as <name>-fists.glb
# (the player's hands in a fight, lib/fp-fight.js):  ... -- <rocketbox> <out> --fists Male_Adult_04
FISTS = '--fists' in argv
# --mouth: only what the jaw moves, for talking (lib/talk.js): <out>/mouth.json, one entry an avatar, the vertices in the
# order of the nearest level of detail; no textures are needed:  ... -- <rocketbox> <out> --mouth <names>
MOUTH = '--mouth' in argv
argv = [a for a in argv if a not in ('--fists', '--mouth')]
ROOT, OUT, NAMES = argv[0], argv[1], argv[2:]
# name -> folder under Assets/Avatars
def folder(n):
    for g in ('Adults', 'Professions', 'Children'):
        d = os.path.join(ROOT, 'Assets/Avatars', g, n)
        if os.path.isdir(d): return d
    raise SystemExit('unknown avatar ' + n)

AW, AH = 1280, 768                                    # atlas
RECT = {'body': (0, 0, 768, 768), 'head': (768, 0, 512, 512), 'opacity': (768, 512, 256, 256)}   # x, y from the top, w, h
LODS = [1.0, .34, .095]
BARE_LEGS = {'Male_Adult_01', 'Female_Adult_02', 'Female_Adult_11', 'Female_Adult_12', 'Business_Female_03', 'Female_Child_01', 'Female_Child_02'}
NO_TINT = {'Female_Adult_06'}                          # one long garment over trousers: two colours would cut it in half

# how much of the jaw's turn each bone of the face takes (the upper lip stays)
JAW = {'MJaw': 1, 'MBottomLip': 1, 'MTongue': 1, 'LMouthBottom': .9, 'RMouthBottom': .9, 'LMouthCorner': .35, 'RMouthCorner': .35}
mouth = {}
def game(v):                                          # Blender (front -y, up z) -> game (front -z, up y); a proper rotation
    return np.array([-v[0], v[2], v[1]], dtype=np.float64)

def bone_of(name):
    n = name[5:].strip() if name.startswith('Bip0') else name
    side = 0
    if n.startswith('L '): side, n = -1, n[2:]
    elif n.startswith('R '): side, n = 1, n[2:]
    if n == 'Pelvis': return 0
    if n.startswith('Spine') or n in ('Neck', 'Clavicle'): return 1
    arm = 3 if side < 0 else 6
    leg = 9 if side < 0 else 12
    if n == 'UpperArm': return arm
    if n == 'Forearm': return arm + 1
    if n == 'Hand' or n.startswith('Finger'): return arm + 2
    if n == 'Thigh': return leg
    if n == 'Calf': return leg + 1
    if n == 'Foot' or n.startswith('Toe'): return leg + 2
    return 2                                          # head, face, jaw, eyes

def make_fists(arm, mesh):
    bpy.context.view_layer.objects.active = arm
    def bone(n):
        return next((b for b in arm.pose.bones if b.name.endswith(n) and b.name.startswith('Bip')), None)
    def turn(pb, axis, angle):                        # about the bone's own head, in armature space
        h = pb.head.copy()
        pb.matrix = Matrix.Translation(h) @ Matrix.Rotation(angle, 4, axis) @ Matrix.Translation(-h) @ pb.matrix
        bpy.context.view_layer.update()
    for side in ('L', 'R'):
        hand = bone(side + ' Hand'); thumb = bone(side + ' Finger0')
        k1, k2, k4 = bone(side + ' Finger1'), bone(side + ' Finger2'), bone(side + ' Finger4')
        along = (k2.head - hand.head).normalized()
        across = (k4.head - k1.head).normalized()
        palm = along.cross(across).normalized()
        if palm.dot(thumb.head + (thumb.tail - thumb.head) - hand.head) < 0: palm = -palm       # the thumb lies on the palm's side
        hinge = along.cross(palm).normalized()        # turning about it brings the fingers towards the palm
        for f, extra in ((1, 0), (2, 3), (3, 5), (4, 7)):
            for name, a in (('%d' % f, 78 + extra), ('%d1' % f, 98), ('%d2' % f, 62)):
                pb = bone(side + ' Finger' + name)
                if pb: turn(pb, hinge, math.radians(a))
        # the thumb closes over the middle of the first two fingers
        t1, t2 = bone(side + ' Finger01'), bone(side + ' Finger02')
        i1, m1 = bone(side + ' Finger11'), bone(side + ' Finger21')
        width = (k4.head - k1.head).length
        goal = i1.head.lerp(i1.tail, .2) + palm * width * .1
        over = i1.head.lerp(m1.head, .8) + palm * width * .14
        for pb, to, share in ((thumb, goal, .95), (t1, over, 1), (t2, over + across * width * .5, 1)):
            if not pb: continue
            now = (pb.tail - pb.head) if pb is t2 else (pb.children[0].head - pb.head)
            q = now.rotation_difference(to - pb.head)
            axis, angle = q.to_axis_angle()
            turn(pb, axis, angle * share)
    ev = mesh.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me = bpy.data.meshes.new_from_object(ev)
    if 'custom_normal' in me.attributes: me.attributes.remove(me.attributes['custom_normal'])
    me.shade_smooth()
    mesh.modifiers.clear(); mesh.data = me

def pixels(path, w, h):                               # RGBA float, row 0 = top
    img = bpy.data.images.load(path)
    img.scale(w, h)
    a = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(a)
    bpy.data.images.remove(img)
    return a.reshape(h, w, 4)[::-1].copy()

def rot_between(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b)
    v = np.cross(a, b); c = float(a @ b)
    k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + k + k @ k / (1 + c)

def bake(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    d = folder(name)
    bpy.ops.import_scene.fbx(filepath=os.path.join(d, 'Export', name + '.fbx'))
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    mesh = max(meshes, key=lambda o: len(o.data.vertices))
    J = {b.name[6:] if b.name.startswith('Bip0') else b.name: game(arm.matrix_world @ b.head_local) for b in arm.data.bones}

    # ---- textures into one atlas
    atlas = np.zeros((AH, AW, 4), dtype=np.float32); atlas[..., 3] = 1
    tex = {}
    for kind, (x, y, w, h) in RECT.items():
        f = glob.glob(os.path.join(d, 'Textures', '*_%s_color.tga' % kind))
        if not f: continue
        t = pixels(f[0], w, h)
        if kind != 'opacity': t[..., 3] = 1
        atlas[y:y + h, x:x + w] = t; tex[kind] = t

    # ---- joints: uniform size first (neck pivot at 1.515), then ankle, knee and hip to the game's heights
    s0 = 1.515 / J['Neck'][1]
    for k in J: J[k] = J[k] * s0
    top_src = max(game(mesh.matrix_world @ v.co)[1] for v in mesh.data.vertices) * s0
    child = 'Child' in name
    ankle = (J['L Foot'][1] + J['R Foot'][1]) / 2; knee = (J['L Calf'][1] + J['R Calf'][1]) / 2; hip = (J['L Thigh'][1] + J['R Thigh'][1]) / 2
    ys, yt = [-1, 0, ankle, knee, hip, J['Neck'][1], 3], [-1, 0, .088, .49, .90, 1.515, 3 - J['Neck'][1] + 1.515]
    remap = lambda y: np.interp(y, ys, yt)
    head_k = min(1.0, max(.84 if not child else .90, (1.765 - 1.515) / (top_src - 1.515)))
    sh_x = float(np.clip(abs(J['L UpperArm'][0]), .165, .205))
    hip_x = float(np.clip(abs(J['L Thigh'][0]), .08, .10))

    tr = {}                                           # bone -> (R, source joint, target joint, axis, stretch)
    DOWN = np.array([0., -1., 0.])
    for side, pre, base in ((-1, 'L ', 3), (1, 'R ', 6)):
        S, E, W = J[pre + 'UpperArm'], J[pre + 'Forearm'], J[pre + 'Hand']
        S2 = np.array([side * sh_x, float(remap(S[1])) - .004, S[2] * .3])
        E2 = S2 + DOWN * .30
        W2 = E2 + DOWN * .262
        R1 = rot_between(E - S, DOWN)
        R2 = rot_between(R1 @ (W - E), DOWN) @ R1
        tr[base] = (R1, S, S2, (E - S) / np.linalg.norm(E - S), .30 / np.linalg.norm(E - S))
        tr[base + 1] = (R2, E, E2, (W - E) / np.linalg.norm(W - E), .262 / np.linalg.norm(W - E))
        tr[base + 2] = (R2, W, W2, None, 1)
    legx = {}
    for side, pre, base in ((-1, 'L ', 9), (1, 'R ', 12)):
        T, C, F = J[pre + 'Thigh'], J[pre + 'Calf'], J[pre + 'Foot']
        legx[base] = (side, [float(remap(F[1])), float(remap(C[1])), float(remap(T[1]))], [abs(F[0]) - hip_x, abs(C[0]) - hip_x, abs(T[0]) - hip_x])
        legx[base + 1] = legx[base + 2] = legx[base]

    neck = np.array([0., 1.515, J['Neck'][2]])
    def place(bone, p, nrm):
        if bone in tr:
            R, a, b, axis, stretch = tr[bone]
            q = p - a
            if axis is not None:
                t = q @ axis
                return b + R @ (q - t * axis) + DOWN * t * stretch, R @ nrm
            return b + R @ q, R @ nrm
        q = p.copy(); q[1] = remap(p[1])
        if bone in legx:
            side, h, off = legx[bone]
            q[0] -= side * float(np.interp(q[1], h, off))
        if bone == 2:
            q = np.array([p[0] * head_k, 1.515 + (p[1] - J['Neck'][1]) * head_k, neck[2] + (p[2] - neck[2]) * head_k])
        q[2] -= J['Neck'][2] * .6                     # the trunk stands on the game's axis
        return q, nrm

    groups = [g.name for g in mesh.vertex_groups]
    if FISTS: make_fists(arm, mesh)
    mats = [m.name.lower() for m in mesh.data.materials]
    kinds = ['opacity' if 'opacity' in m else 'head' if 'head' in m else 'body' for m in mats]

    skin_ref = None
    lods = []
    eye = None
    for li, ratio in enumerate(LODS[:1] if FISTS else LODS):
        o = mesh.copy(); o.data = mesh.data.copy(); bpy.context.collection.objects.link(o)
        o.modifiers.clear()
        if ratio < 1:
            m = o.modifiers.new('d', 'DECIMATE'); m.ratio = ratio; m.use_collapse_triangulate = True
        ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
        me = bpy.data.meshes.new_from_object(ev)
        me.calc_loop_triangles()
        M = mesh.matrix_world; N3 = M.to_3x3().normalized()
        uvs = me.uv_layers.active.data
        corner_n = me.corner_normals
        # bones per vertex, two at most
        vb, jaw, opens = [], [], []
        for v in me.vertices:
            w = {}
            for g in v.groups:
                if g.weight > 0: k = bone_of(groups[g.group]); w[k] = w.get(k, 0) + g.weight
            if not w: w = {1: 1}
            if MOUTH:
                total = sum(g.weight for g in v.groups) or 1
                jaw.append(min(1.0, sum(g.weight * JAW.get(groups[g.group][6:], 0) for g in v.groups) / total))
            top = sorted(w.items(), key=lambda kv: -kv[1])[:2]
            if len(top) == 1: top.append((top[0][0], 0))
            vb.append((top[0][0], top[1][0], top[1][1] / (top[0][1] + top[1][1])))
        key, P, Nn, UV, AB, idx, hair_tris = {}, [], [], [], [], [], []
        for t in me.loop_triangles:
            kind = kinds[t.material_index]
            x, y, w, h = RECT[kind]
            tri = []
            for li_, vi in zip(t.loops, t.vertices):
                uv = uvs[li_].uv
                u, v = uv[0] % 1.0 if not 0 <= uv[0] <= 1 else uv[0], uv[1] % 1.0 if not 0 <= uv[1] <= 1 else uv[1]
                au, av = (x + u * w) / AW, (y + (1 - v) * h) / AH
                n = corner_n[li_].vector
                k = (vi, round(au * 4096), round(av * 4096))
                j = key.get(k)
                if j is None:
                    j = key[k] = len(P)
                    b0, b1, wt = vb[vi]
                    p = game(M @ me.vertices[vi].co) * s0
                    nn = game(N3 @ n)
                    p0, n0 = place(b0, p, nn)
                    if wt > 0 and b1 != b0:
                        p1, n1 = place(b1, p, nn)
                        p0 = p0 * (1 - wt) + p1 * wt; n0 = n0 * (1 - wt) + n1 * wt
                    n0 = n0 / (np.linalg.norm(n0) or 1)
                    P.append(p0); Nn.append(n0); UV.append((au, av))
                    AB.append([b0, b1, int(round(wt * 255)) if b1 != b0 else 0, 0, kind])
                    if MOUTH: opens.append(jaw[vi])
                tri.append(j)
            (hair_tris if kind == 'opacity' else idx).append(tri)
        if MOUTH:
            pivot, _ = place(2, J['MJaw'], np.array([0., 0., -1.]))
            moved = [(i, int(round(w * 255))) for i, w in enumerate(opens) if w > .02]
            data = b''.join(struct.pack('<HB', i, w) for i, w in moved)
            mouth[name] = {'n': len(P), 'y': round(float(pivot[1]), 4), 'z': round(float(pivot[2]), 4), 'v': base64.b64encode(data).decode()}
            print('MOUTH', name, len(P), len(moved), mouth[name]['y'], mouth[name]['z'], flush=True)
            return
        # ---- which vertices are cloth (tinted per person) and which hair
        col = []
        for k, (au, av) in enumerate(UV):
            col.append(atlas[min(AH - 1, int(av * AH)), min(AW - 1, int(au * AW)), :3])
        col = np.array(col)
        if skin_ref is None:
            face = [col[k] for k, p in enumerate(P) if AB[k][4] == 'head' and AB[k][0] == 2 and 1.56 < p[1] < 1.66 and p[2] < -.07]
            skin_ref = np.median(np.array(face), axis=0)
            # the hands tell the body texture's own skin (the face may wear make-up and is another texture)
            hands = [col[k] for k in range(len(P)) if AB[k][4] == 'body' and AB[k][0] in (5, 8)]
            hand_ref = np.median(np.array(hands), axis=0) if hands else skin_ref
        def chroma(c): s = c.sum() + 1e-4; return np.array([c[0] / s, c[1] / s])
        sc, sl = chroma(skin_ref), skin_ref.mean()
        hc, hl = chroma(hand_ref), hand_ref.mean()
        bare = {}
        def is_skin(c, ref, lum): return np.linalg.norm(chroma(c) - ref) < .045 and .55 * lum < c.mean() < 1.5 * lum
        if li == 0:
            chest = [col[k] for k, p in enumerate(P) if AB[k][4] == 'body' and AB[k][0] == 1 and 1.12 < p[1] < 1.38 and p[2] < 0]
            shin = [col[k] for k, p in enumerate(P) if AB[k][4] == 'body' and AB[k][0] in (10, 13) and .25 < p[1] < .45]
            top_ref, leg_ref = np.median(np.array(chest), axis=0), np.median(np.array(shin), axis=0)
            # a top the colour of skin (beige) cannot be told from the neck and arms: left as it is
            tint_top = np.linalg.norm(chroma(top_ref) - sc) > .06
            tint_legs = not is_skin(leg_ref, hc, hl) and name not in BARE_LEGS
            two_tone = np.linalg.norm(top_ref - leg_ref) > .12
            if name in NO_TINT: tint_top = tint_legs = two_tone = False
        for k, p in enumerate(P):
            b0, b1, wt, _, kind = AB[k]
            c = col[k]
            skin = is_skin(c, hc, hl) if kind == 'body' else is_skin(c, sc, sl)
            region = 0
            if kind == 'body':
                if b0 in (1, 3, 4, 6, 7):
                    if tint_top and not skin: region = 2
                elif b0 in (0, 9, 10, 12, 13) and p[1] > .13:
                    # the hem of a long jacket or jumper goes with the top, not with the trousers
                    if two_tone and p[1] > .7 and np.linalg.norm(c - top_ref) < np.linalg.norm(c - leg_ref): region = 2 if tint_top else 0
                    elif tint_legs: region = 3
                if b0 in (4, 7): bare.setdefault(b0, []).append(skin)
            elif kind == 'opacity' and p[1] > 1.55: region = 1
            elif kind == 'head' and not skin and b0 == 2 and (p[1] > 1.71 or p[2] > .03 and p[1] > 1.58) and c.mean() < .8 * sl: region = 1
            AB[k][3] = region
        # a forearm that is mostly bare is left alone as a whole: a sleeve edge is not worth a tinted arm
        for b0, v in bare.items():
            if sum(v) > .45 * len(v):
                for k in range(len(P)):
                    if AB[k][0] == b0 and AB[k][4] == 'body': AB[k][3] = 0
        if li == 0:
            e = [J.get('LEye'), J.get('REye')]
            if e[0] is not None:
                q, _ = place(2, (e[0] + e[1]) / 2, np.array([0., 0., -1.]))
                eye = [float(q[1]), float(q[2])]
        # hair cards are seen from both sides
        idx = idx + hair_tris + [[a, c, b] for a, b, c in hair_tris]
        lods.append((np.array(P, np.float32), np.array(Nn, np.float32), np.array(UV, np.float32), np.array([a[:4] for a in AB], np.uint8), np.array(idx, np.uint16).ravel()))
        bpy.data.objects.remove(o)

    # linear mean brightness of what may be recoloured per person (hair, top, bottom): the tint keeps the folds around it
    lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
    P0, AB0 = lods[0][0], lods[0][3]
    img0 = np.array([atlas[min(AH - 1, int(v * AH)), min(AW - 1, int(u * AW)), :3] for u, v in lods[0][2]])
    lum = []
    for r in (1, 2, 3):
        m = AB0[:, 3] == r
        lum.append(float(max(.015, (lin(img0[m]) @ [.2126, .7152, .0722]).mean())) if m.any() else .2)
    skin = lin(hand_ref); skin = skin / (skin.sum() + 1e-4)
    if FISTS:
        P, N, UV, AB, I = lods[0]
        tri = I.reshape(-1, 3)
        tri = tri[((AB[tri, 0] >= 3) & (AB[tri, 0] <= 8)).all(1)]
        used, inv = np.unique(tri, return_inverse=True)
        write_glb(os.path.join(OUT, name + '-fists.glb'), [(P[used], N[used], UV[used], AB[used], inv.astype(np.uint16).ravel())], {'sh': round(sh_x, 4)})
        print('FISTS', name, len(used), len(tri), flush=True)
        return
    write_glb(os.path.join(OUT, name + '.glb'), lods, {'lum': lum, 'chroma': [float(skin[0]), float(skin[1])], 'sh': round(sh_x, 4), 'hip': round(hip_x, 4), 'eye': eye})
    img = bpy.data.images.new('atlas', AW, AH, alpha=True)
    img.pixels.foreach_set(atlas[::-1].astype(np.float32).ravel())
    img.filepath_raw = os.path.join(OUT, name + '.png'); img.file_format = 'PNG'; img.save()
    print('BAKED', name, [len(l[0]) for l in lods], [len(l[4]) // 3 for l in lods], 'sh %.3f hip %.3f head %.3f' % (sh_x, hip_x, head_k), flush=True)

def write_glb(path, lods, extras):
    bin_, views, accs, meshes = bytearray(), [], [], []
    def acc(arr, ctype, typ, normalized=False, stride=None, target=34962, minmax=False):
        while len(bin_) % 4: bin_.append(0)
        data = arr.tobytes()
        v = {'buffer': 0, 'byteOffset': len(bin_), 'byteLength': len(data), 'target': target}
        if stride: v['byteStride'] = stride
        views.append(v); bin_.extend(data)
        a = {'bufferView': len(views) - 1, 'componentType': ctype, 'count': len(arr) if arr.ndim > 1 else arr.size, 'type': typ}
        if normalized: a['normalized'] = True
        if minmax: a['min'] = arr[:, :3].min(0).tolist(); a['max'] = arr[:, :3].max(0).tolist()
        accs.append(a); return len(accs) - 1
    pad = lambda a, dtype: np.concatenate([a, np.zeros((len(a), 4 - a.shape[1]), dtype)], 1).astype(dtype)
    for P, N, UV, AB, I in lods:
        pos = pad(np.round(np.clip(P / 2, -1, 1) * 32767).astype(np.int16), np.int16)
        nor = pad(np.round(np.clip(N, -1, 1) * 127).astype(np.int8), np.int8)
        attrs = {'POSITION': acc(pos, 5122, 'VEC3', True, 8, minmax=True), 'NORMAL': acc(nor, 5120, 'VEC3', True, 4),
                 'TEXCOORD_0': acc(np.round(np.clip(UV, 0, 1) * 65535).astype(np.uint16), 5123, 'VEC2', True, 4), '_AB': acc(AB, 5121, 'VEC4', False, 4)}
        meshes.append({'primitives': [{'attributes': attrs, 'indices': acc(I, 5123, 'SCALAR', target=34963)}]})
    while len(bin_) % 4: bin_.append(0)
    j = {'asset': {'version': '2.0', 'generator': 'bake-people.py', 'copyright': 'Microsoft Rocketbox Avatar Library, MIT License, (c) 2020 Microsoft', 'extras': extras},
         'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'], 'scene': 0, 'scenes': [{'nodes': list(range(len(meshes)))}],
         'nodes': [{'mesh': i, 'name': 'lod%d' % i} for i in range(len(meshes))], 'meshes': meshes, 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(bin_)}]}
    s = json.dumps(j, separators=(',', ':')).encode()
    s += b' ' * (-len(s) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(s) + len(bin_)))
        f.write(struct.pack('<I4s', len(s), b'JSON') + s)
        f.write(struct.pack('<I4s', len(bin_), b'BIN\0') + bytes(bin_))

os.makedirs(OUT, exist_ok=True)
for n in NAMES: bake(n)
if MOUTH:
    with open(os.path.join(OUT, 'mouth.json'), 'w') as f: json.dump(mouth, f, separators=(',', ':'))
