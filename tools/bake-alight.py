# Run by tools/bake-alight.mjs inside Blender: the joint positions of each frame of some FBX clips, as JSON (y up, metres or
# whatever unit the file has: the game rescales by the leg). blender --background --factory-startup --python this -- out.json a.fbx ...
import bpy, sys, json
argv = sys.argv[sys.argv.index('--') + 1:]
NAMES = {'LeftUpLeg': 'L Thigh', 'LeftLeg': 'L Calf', 'LeftFoot': 'L Foot', 'RightUpLeg': 'R Thigh', 'RightLeg': 'R Calf', 'RightFoot': 'R Foot',
         'LeftArm': 'L UpperArm', 'LeftForeArm': 'L Forearm', 'LeftHand': 'L Hand', 'RightArm': 'R UpperArm', 'RightForeArm': 'R Forearm', 'RightHand': 'R Hand', 'Head': 'Head', 'HeadEnd': 'HeadNub'}
out = []
for path in argv[1:]:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=path)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    bones = {}
    for key, tail in NAMES.items():
        found = [b for b in arm.pose.bones if b.name.endswith(' ' + tail)]
        if found: bones[key] = found[0].name
    act = arm.animation_data.action
    a, b = (int(v) for v in act.frame_range)
    scene = bpy.context.scene
    frames = []
    for f in range(a, b + 1):
        scene.frame_set(f)
        row = {}
        for key, name in bones.items():
            p = arm.matrix_world @ arm.pose.bones[name].head
            row[key] = [round(p.x, 4), round(p.z, 4), round(-p.y, 4)]
        frames.append(row)
    out.append({'file': path.split('/')[-1], 'fps': scene.render.fps, 'frames': frames})
json.dump(out, open(argv[0], 'w'))
