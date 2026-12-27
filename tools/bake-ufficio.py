# Builds models/ufficio.glb from the Poly Haven glTF 1k downloads (one folder per model, see models/CREDITS.txt):
# blender -b --factory-startup --python tools/bake-ufficio.py -- <downloads folder> models/ufficio.glb
import bpy,sys,os,mathutils
src,out=sys.argv[sys.argv.index('--')+1:][:2]
# id: (triangles, texture px)
A={'metal_office_desk':(4000,512),'GreenChair_01':(2600,256),'steel_frame_shelves_01':(2600,512),'steel_frame_shelves_02':(1800,256),'worn_metal_rack':(2400,512),
 'cardboard_box_01':(500,512),'cement_bag':(700,0),'plastic_crate_02':(3600,256),'plastic_crate_03':(3600,256),'wine_bottles_01':(2200,256),'plastic_broom':(1200,256),
 'wooden_bucket_02':(1500,256),'desk_lamp_arm_01':(3000,256),'barrel_03':(1000,256),'industrial_pastic_container':(1800,256),
 'pot_enamel_01':(1200,256),'brass_pot_01':(1000,256),'drawer_cabinet':(2500,512),'trashbag':(900,256)}
bpy.ops.wm.read_factory_settings(use_empty=True)
done=[]
for name,(tris,px) in A.items():
    before=set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(src,name,name+'.gltf'))
    new=[o for o in bpy.data.objects if o not in before]
    meshes=[o for o in new if o.type=='MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes: o.select_set(True)
    bpy.context.view_layer.objects.active=meshes[0]
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.make_single_user(object=True,obdata=True)
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    names=[x.name for x in new]
    if len(meshes)>1: bpy.ops.object.join()
    o=bpy.context.view_layer.objects.active
    for x in names:
        if x in bpy.data.objects and bpy.data.objects[x]!=o: bpy.data.objects.remove(bpy.data.objects[x])
    o.name=name
    n=sum(len(p.vertices)-2 for p in o.data.polygons)
    if n>tris:
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.00005); bpy.ops.object.mode_set(mode='OBJECT')
        m=o.modifiers.new('d','DECIMATE'); m.ratio=tris/n; bpy.ops.object.modifier_apply(modifier='d')
    co=[v.co for v in o.data.vertices]
    lo=[min(c[i] for c in co) for i in range(3)]; hi=[max(c[i] for c in co) for i in range(3)]
    o.data.transform(mathutils.Matrix.Translation((-(lo[0]+hi[0])/2,-(lo[1]+hi[1])/2,-lo[2])))
    if hi[2]-lo[2]>5: o.data.transform(mathutils.Matrix.Scale(.1,4)); lo=[v*.1 for v in lo]; hi=[v*.1 for v in hi]
    if name=='wine_bottles_01':      # twelve materials would be twelve draws: their colours go into the vertices
        me=o.data; uv=me.uv_layers.active.data; C=me.color_attributes.new('Color','BYTE_COLOR','CORNER'); px_={}
        for poly in me.polygons:
            mat=me.materials[poly.material_index]; k=next((n for n in mat.node_tree.nodes if n.type=='TEX_IMAGE' and any(l.to_socket.name=='Base Color' for l in n.outputs['Color'].links)),None)
            if k and k.image not in px_: px_[k.image]=(k.image.size[0],k.image.size[1],list(k.image.pixels))
            for li in poly.loop_indices:
                if k:
                    w,h,p=px_[k.image]; u,v=uv[li].uv; i=(int((v%1)*(h-1))*w+int((u%1)*(w-1)))*4
                    C.data[li].color_srgb=(p[i],p[i+1],p[i+2],1)
                else:
                    c=mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value; C.data[li].color=(c[0],c[1],c[2],1)
        me.color_attributes.active_color=C; me.materials.clear()
        m=bpy.data.materials.new('bottles'); m.use_nodes=True; nt=m.node_tree; a=nt.nodes.new('ShaderNodeVertexColor'); a.layer_name='Color'; nt.links.new(a.outputs['Color'],nt.nodes['Principled BSDF'].inputs['Base Color'])
        nt.nodes['Principled BSDF'].inputs['Roughness'].default_value=.3; me.materials.append(m)
        for p in me.polygons: p.material_index=0
    for slot in o.material_slots:
        if name=='wine_bottles_01': break
        mat=slot.material; nt=mat.node_tree
        bsdf=next(k for k in nt.nodes if k.type=='BSDF_PRINCIPLED')
        col=bsdf.inputs['Base Color']; img=None
        if col.is_linked:
            node=col.links[0].from_node
            stack=[node]
            while stack and img is None:
                k=stack.pop()
                if k.type=='TEX_IMAGE': img=k.image
                for i in k.inputs:
                    for l in i.links: stack.append(l.from_node)
        for k in ['Metallic','Roughness','Normal','Alpha']:
            for l in list(bsdf.inputs[k].links): nt.links.remove(l)
        bsdf.inputs['Metallic'].default_value=0; bsdf.inputs['Roughness'].default_value=.65; bsdf.inputs['Alpha'].default_value=1
        if img:
            for l in list(col.links): nt.links.remove(l)
            if px:
                if img.size[0]>px: img.scale(px,px)
                img.pack()
                t=nt.nodes.new('ShaderNodeTexImage'); t.image=img; nt.links.new(t.outputs['Color'],col)
            else: col.default_value=(1,1,1,1)
    d=[hi[i]-lo[i] for i in range(3)]
    print('ASSET',name,sum(len(p.vertices)-2 for p in o.data.polygons),len(o.material_slots),'w %.3f d %.3f h %.3f'%(d[0],d[1],d[2]))
    done.append(o)
bpy.ops.export_scene.gltf(filepath=out,export_format='GLB',export_image_format='WEBP',export_image_quality=80,export_yup=True,export_apply=True,export_normals=True,export_materials='EXPORT')
