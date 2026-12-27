"""Bakes Microsoft Rocketbox talking and listening gestures (MIT, github.com/microsoft/Microsoft-Rocketbox,
Assets/Animations/all_animations_max_motextr_static) into the game's pose angles: lib/talk-data.js.

  Blender -b --factory-startup --disable-autoexec -P tools/bake-talk.py -- <folder with the .max.fbx clips> <out.js>

People are 15 bones turned by the angles of lib/people-shader.js, so each recorded frame is solved for those angles:
upper arm (pitch, out), elbow and the plane it bends in, forearm twist, head and trunk. Arms that gesture are brought a
little higher (shoulder and elbow), to be seen above the dialogue box. Legs are left to the pose one
stands in. Of each clip only the liveliest stretch is kept (the calmest for listening), 15 frames a second.
"""
import bpy, sys, os, math, base64
import numpy as np
from mathutils import Vector, Matrix

SRC, OUT = sys.argv[sys.argv.index('--') + 1:]
FPS, SECONDS = 15, 10
CLIPS = {'talk': ['gestic_talk_relaxed_01', 'gestic_talk_neutral_01', 'gestic_talk_relaxed_02'], 'listen': ['gestic_listen_neutral_01']}
# the order of the values in each frame: the names of K in lib/people-pose.js
NAMES = ['pitch', 'roll', 'twist', 'nod', 'turn', 'tip', 'aLp', 'aLo', 'aLt', 'aLe', 'aRp', 'aRo', 'aRt', 'aRe', 'hLt', 'hRt']
G = Matrix(((-1, 0, 0), (0, 0, 1), (0, 1, 0)))        # Blender (front -y, up z) -> game (front -z, up y), as bake-people.py
DOWN = Vector((0, -1, 0))
clamp = lambda x, a, b: max(a, min(b, x))

def solve(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=path)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    scene = bpy.context.scene
    start, end = (int(v) for v in arm.animation_data.action.frame_range)
    world = arm.matrix_world
    P = arm.pose.bones
    head_of = lambda n: G @ (world @ P['Bip01 ' + n].head)
    rest = lambda n: (world @ arm.data.bones['Bip01 ' + n].matrix_local).to_3x3().normalized()
    def turned(n):                                     # how far a bone has turned from its rest, in game axes
        now = (world @ P['Bip01 ' + n].matrix).to_3x3().normalized()
        return G @ (now @ rest(n).inverted()) @ G.transposed()
    rows = []
    sign = {}
    step = scene.render.fps / FPS
    f = float(start)
    while f <= end:
        scene.frame_set(int(f), subframe=f % 1)
        T = turned('Spine2'); Ti = T.transposed()
        e = T.to_euler('YXZ'); H = (Ti @ turned('Head')).to_euler('XYZ')
        v = dict(pitch=-e.x, roll=e.z, twist=e.y, nod=-H.x, turn=H.y, tip=H.z)
        up = []                                       # how high each hand is under its shoulder (metres of the game's arm)
        for side, s, S in (('L', -1, 'L '), ('R', 1, 'R ')):
            u = Ti @ (head_of(S + 'Forearm') - head_of(S + 'UpperArm')).normalized()
            fa = Ti @ (head_of(S + 'Hand') - head_of(S + 'Forearm')).normalized()
            # the camera cuts at the waist and the dialogue box covers it: whatever hand is in play is brought up a little
            # (a resting arm, elbow nearly straight, stays where it is)
            lift = clamp((math.acos(clamp(u.dot(fa), -1, 1)) - .35) / .8, 0, 1)
            raised = dict(pitch=.22 * lift, elbow=.45 * lift)
            up.append(.30 * u.y + .262 * fa.y + .15 * lift)
            out = math.asin(clamp(s * u.x, -1, 1)); pitch = math.atan2(-u.z, -u.y)
            M = Matrix.Rotation(pitch, 3, 'X') @ Matrix.Rotation(s * out, 3, 'Z')
            l = M.transposed() @ fa
            elbow = math.acos(clamp(-l.y, -1, 1))
            rest_twist = -.12 * -s
            k = clamp((math.sin(elbow) - .12) / .25, 0, 1)        # a straight arm has no elbow plane to speak of
            twist = rest_twist + (math.atan2(-l.x, -l.z) - rest_twist) * k
            # the palm: across the knuckles, towards the side the thumb is on
            along = head_of(S + 'Finger2') - head_of(S + 'Hand'); across = head_of(S + 'Finger4') - head_of(S + 'Finger1')
            n = along.cross(across).normalized()
            if side not in sign:
                sign[side] = 1 if n.dot(head_of(S + 'Finger01') - head_of(S + 'Hand')) > 0 else -1
            n = Ti @ (n * sign[side])
            n0 = M @ Matrix.Rotation(twist, 3, 'Y') @ Matrix.Rotation(elbow, 3, 'X') @ Vector((-s, 0, 0))
            axis = -fa
            a, b = n0 - axis * n0.dot(axis), n - axis * n.dot(axis)
            hand = math.atan2(a.cross(b).dot(axis), a.dot(b)) if a.length > .1 and b.length > .1 else 0
            v.update({'a%sp' % side: pitch + raised['pitch'], 'a%so' % side: max(.07, out), 'a%st' % side: clamp(twist, -1.9, 1.9), 'a%se' % side: min(2.45, elbow + raised['elbow']), 'h%st' % side: clamp(hand, -1.5, 1.5)})
        rows.append([v[n] for n in NAMES] + up)
        f += step
    a = np.array(rows)
    a[:, :6] -= np.median(a[:, :6], axis=0)            # trunk and head move about straight ahead
    a[:, :3] *= .6
    return a

def stretch(a, lively):
    n = min(len(a), SECONDS * FPS)
    arms = a[:, 6:14]
    move = np.concatenate([[0], np.abs(np.diff(arms, axis=0)).sum(1)])
    score = .5 * move + np.maximum(a[:, 16], a[:, 17]) + .4 * np.minimum(a[:, 16], a[:, 17])          # moving, with the hands up where the camera sees them
    best, at = None, 0
    for i in range(0, len(a) - n + 1, 3):
        s = score[i:i + n].mean() * (1 if lively else -1) - .02 * np.abs(a[i] - a[i + n - 1])[6:14].sum()      # and ends near where it began
        if best is None or s > best: best, at = s, i
    print('HANDS %.2f %.2f' % tuple(a[at:at + n, 16:].mean(0)))
    return a[at:at + n, :len(NAMES)], at / FPS

lines = []
for sex, pre in ((0, 'm_'), (1, 'f_')):
    for kind, names in CLIPS.items():
        for name in names:
            a = solve(os.path.join(SRC, pre + name + '.max.fbx'))
            clip, at = stretch(a, kind == 'talk')
            data = np.round(clip * 1000).astype('<i2').tobytes()
            lines.append((kind, sex, pre + name, at, base64.b64encode(data).decode()))
            print('CLIP', pre + name, len(clip), 'from %.1f s' % at, 'elbows %.2f %.2f' % (clip[:, 9].mean(), clip[:, 13].mean()), 'range', np.round(clip.min(0), 1).tolist(), np.round(clip.max(0), 1).tolist())
with open(OUT, 'w') as f:
    f.write('// Written by tools/bake-talk.py from the Microsoft Rocketbox animations (MIT, (c) 2020 Microsoft; CREDITS.md). Do not edit.\n')
    f.write('export const FPS = %d;\nexport const NAMES = %s;\n' % (FPS, NAMES))
    f.write('// [what, sex (0 man, 1 woman), clip, pose angles x 1000 as int16]\nexport const CLIPS = [\n')
    for kind, sex, name, at, data in lines:
        f.write("  ['%s', %d, '%s', '%s'],\n" % (kind, sex, name, data))
    f.write('];\n')
