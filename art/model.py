"""Build the original six-lobed Codex desk companion and render its reusable parts.
Blender 5.2, Cycles. The phone composes the parts at runtime and animates the joints.
Run: /Applications/Blender.app/Contents/MacOS/Blender -b -t 5 --factory-startup -P art/model.py -- all
"""
import bpy,sys,math,os
from math import pi,sin,cos,sqrt
from pathlib import Path
from mathutils import Vector
root=Path(__file__).resolve().parents[1]
dest=root/'web/pet'
dest.mkdir(exist_ok=True,parents=True)
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['all']
def wanted(x):return x in args or 'all' in args
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene
S.render.engine='CYCLES'
S.render.film_transparent=True
S.cycles.samples=24
S.cycles.use_denoising=True
S.cycles.use_adaptive_sampling=True
S.cycles.max_bounces=4
S.cycles.diffuse_bounces=2
S.cycles.glossy_bounces=2
S.cycles.transparent_max_bounces=2
S.cycles.sample_clamp_indirect=2
S.render.resolution_percentage=100
S.render.image_settings.file_format='PNG'
S.render.image_settings.color_mode='RGBA'
S.render.image_settings.color_depth='8'
S.render.image_settings.compression=70
S.view_settings.view_transform='Khronos PBR Neutral'
S.view_settings.look='None'
S.view_settings.exposure=0
S.render.use_file_extension=True
S.world=bpy.data.worlds.new('Bounce')
S.world.use_nodes=True
bg=S.world.node_tree.nodes.get('Background')
bg.inputs['Color'].default_value=(.41,.48,.62,1)
bg.inputs['Strength'].default_value=.36
bpy.ops.object.camera_add(location=(0,-12,0))
camera=bpy.context.object
camera.rotation_euler=(pi/2,0,0)
camera.data.type='ORTHO'
S.camera=camera
def area(name,location,radius,power,col=(1,1,1)):
    d=bpy.data.lights.new(name,type='AREA')
    d.shape='DISK';d.size=radius;d.energy=power;d.color=col
    ob=bpy.data.objects.new(name,d);S.collection.objects.link(ob)
    ob.location=location;ob.rotation_euler=(Vector((0,0,0))-ob.location).to_track_quat('-Z','Y').to_euler()
    return ob
area('Warm softbox',(-3.8,-4.6,5.7),5,600,(1,.951,.923))
area('Soft fill',(4.3,-3.1,1.9),4,240,(.92,.96,1))
area('Edge softbox',(-.4,2.8,3.2),3.2,670,(1,.97,1))
area('Left rim',(-4.1,1,-.8),3.8,260,(.7,.83,1))
area('Forward lift',(0,-4,-.9),5.5,80)
area('Floor bounce',(2,1,-4),4.5,120,(.79,.78,1))
def col(h):
    h=h.lstrip('#')
    def srgb(x):
        v=x/255
        return v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4
    return tuple(srgb(int(h[i:i+2],16)) for i in (0,2,4))+(1,)
def material(name,base,rough=.4,coat=0.09,metal=.0,dark=None,light=None,fuzz=False):
    m=bpy.data.materials.new(name);m.use_nodes=True
    tree=m.node_tree;nodes=tree.nodes
    p=nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=col(base)
    p.inputs['Metallic'].default_value=metal
    p.inputs['Roughness'].default_value=rough
    p.inputs['Coat Weight'].default_value=coat
    p.inputs['Coat Roughness'].default_value=.3
    p.inputs['Specular IOR Level'].default_value=.26
    if dark:
        tc=nodes.new('ShaderNodeTexCoord');tc.location=(-810,200)
        xyz=nodes.new('ShaderNodeSeparateXYZ');xyz.location=(-615,200)
        tree.links.new(tc.outputs['Generated'],xyz.inputs[0])
        ramp=nodes.new('ShaderNodeValToRGB');ramp.location=(-380,210)
        ramp.color_ramp.interpolation='EASE'
        stops=ramp.color_ramp.elements
        stops[0].position=.04;stops[0].color=col(dark)
        stops[1].position=.97;stops[1].color=col(light)
        stops.new(.545).color=col(base)
        tree.links.new(xyz.outputs['Z'],ramp.inputs[0]);tree.links.new(ramp.outputs[0],p.inputs['Base Color'])
    if fuzz:
        p.inputs['Sheen Weight'].default_value=.075
        p.inputs['Sheen Roughness'].default_value=.5
        p.inputs['Subsurface Weight'].default_value=.032
        p.inputs['Subsurface Scale'].default_value=.054
        ns=nodes.new('ShaderNodeTexNoise');ns.inputs['Scale'].default_value=163;ns.inputs['Detail'].default_value=2
        bump=nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.14;bump.inputs['Distance'].default_value=.0032
        tree.links.new(ns.outputs['Fac'],bump.inputs['Height']);tree.links.new(bump.outputs['Normal'],p.inputs['Normal'])
    return m
def group(name):
    ob=bpy.data.objects.new(name,None);S.collection.objects.link(ob);return ob
def sphere(parent,name,location,scale,mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64,ring_count=36,location=location)
    ob=bpy.context.object;ob.parent=parent;ob.name=name;ob.scale=scale
    for f in ob.data.polygons:f.use_smooth=True
    ob.data.materials.append(mat);return ob
def box(parent,name,loc,dims,radius,mat):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc)
    ob=bpy.context.object;ob.name=name;ob.dimensions=dims
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    ob.parent=parent
    b=ob.modifiers.new('Fillet','BEVEL');b.width=radius;b.segments=7;b.harden_normals=True
    normal=ob.modifiers.new('Weighted','WEIGHTED_NORMAL')
    ob.data.materials.append(mat);return ob
def stroke(parent,name,coords,r,mat):
    c=bpy.data.curves.new(name,'CURVE');c.dimensions='3D';c.bevel_depth=r;c.bevel_resolution=7;c.resolution_u=18
    line=c.splines.new('POLY');line.points.add(len(coords)-1)
    for p,location in zip(line.points,coords):p.co=(*location,1)
    ob=bpy.data.objects.new(name,c);S.collection.objects.link(ob);ob.parent=parent;c.materials.append(mat)
    for loc in (coords if len(coords)<6 else [coords[0],coords[-1]]):sphere(parent,name+' end',loc,(r,r,r),mat)
def draw(parent,name,width,ratio=1.0,scale=3.60,samples=24,accessory=None):
    S.cycles.samples=samples
    S.render.resolution_x=width;S.render.resolution_y=round(width*ratio)
    camera.data.ortho_scale=scale
    for ob in S.objects:
        if ob.type not in ('CAMERA','LIGHT','EMPTY'):ob.hide_render=ob.parent!=parent and ob.parent!=accessory
    if wanted(name):
        S.render.filepath=str(dest/(name+'.png'))
        bpy.ops.render.render(write_still=True)
        print('rendered',name,flush=True)
# Parametric cloud. Each round lobe blends continuously into the face.
def cloud():
    count=288;steps=118;verts=[];faces=[]
    for i in range(steps+1):
        angle=-pi/2+.0001+(pi-.0002)*i/steps
        ring=cos(angle)
        for j in range(count):
            theta=j*2*pi/count
            u=cos(6*(theta+.24))
            lobe=(sqrt(.035+.5+.5*u)-.67)*.190
            r=ring*(1+lobe*(ring**4.6))
            verts.append((1.43*r*cos(theta),-1.025*sin(angle),1.245*r*sin(theta)))
            if i>0:
                a=(i-1)*count+j;b=(i-1)*count+(j+1)%count
                faces.append((a,b,b+count,a+count))
    mesh=bpy.data.meshes.new("Continuous cloud surface")
    mesh.from_pydata(verts,[],faces);mesh.update()
    for f in mesh.polygons:f.use_smooth=True
    parent=group('Cloud');obj=bpy.data.objects.new('Cloud head',mesh);obj.parent=parent;S.collection.objects.link(obj)
    return obj,parent
head,cloudRoot=cloud()
palmRoot=group('Paw')
paw=sphere(palmRoot,'Mochi paw',(0,0,0),(.50,.42,.46),material('Temp','ffffff'))
tones={
 'idle': ('7e85ff','3921d5','b5adff'),
 'remote':('b679ff','6922cb','e5c2ff'),
 'running':('ffbf06','ee7500','ffe242'),
 'approval':('ff3f3b','be0e32','ff7966'),
 'done':('28e692','00956c','78ffbc'),
 'offline':('8993aa','3b4159','b8c7da')
}
for state,(body,base,top) in tones.items():
    mat=material(state,body,.42,.11,dark=base,light=top,fuzz=True)
    head.data.materials.clear();head.data.materials.append(mat)
    paw.data.materials[0]=mat
    if state!='remote':draw(cloudRoot,'head-'+state,960,1,3.32,24)
    draw(palmRoot,'paw-'+state,256,1,1.08,22)
ink=material("Graphite",'181a2d',.28,.25,.07)
outer=material("Volcanic navy",'414762',.32,.24,.24)
cream=material("Ivory",'f5f8ff',.33)
lilac=material("Blue gray",'b9c1dd',.41)
pale=material("Warm gray",'d6ddf5',.43)
gold=material("Amber",'ffb21f',.34)
red=material('Coral','ef233f',.34)
mint=material('Fern','00ac66',.32)
# A single light pass keeps the headset's contact shadows on the cloud as it nods.
if wanted('head-remote'):
    gear=group('Headphones')
    head.data.materials[0]=bpy.data.materials['remote']
    violet=material('Violet trim','9560fc',.28,.30,.13)
    pad=material('Memory foam','292338',.63,.01,fuzz=True)
    def band(z,depth):
        return [(1.555*cos(pi*i/96),depth,z+1.384*sin(pi*i/96)) for i in range(97)]
    stroke(gear,'Inner band',band(.045,.018),.096,pad)
    stroke(gear,'Aluminium band',band(.093,-.012),.090,outer)
    stroke(gear,'Inset trim',band(.110,-.091),.023,lilac)
    for side in (-1,1):
        def cup(name,x,y,z,dims,r,mat):
            part=box(gear,name,(side*x,y,z),dims,r,mat)
            part.rotation_euler[1]=side*.083
            return part
        cup('Slider',1.52,-.075,.34,(.153,.37,.44),.075,lilac)
        cup('Cushion',1.401,-.23,.018,(.34,.93,.86),.168,pad)
        cup('Inner ring',1.559,-.226,.015,(.153,.868,.791),.071,ink)
        cup('Violet gasket',1.60,-.226,.010,(.118,.859,.787),.055,violet)
        cup('Enclosure',1.686,-.203,.003,(.259,.821,.762),.126,outer)
        cup('Face plate',1.76,-.16,.001,(.193,.688,.632),.096,ink)
        cup('LED',1.691,-.61,.046,(.037,.023,.205),.011,cream)
    draw(cloudRoot,'head-remote',1080,1,3.96,32,accessory=gear)
# The terminal eye on the pet's hair clip.
tag=group('Terminal clip')
box(tag,'Rounded back',(0,0,0),(2.0,.82,1.30),.40,ink)
stroke(tag,'Prompt',[(-.47,-.408,.28),(-.245,-.408,.005),(-.47,-.408,-.27)],.087,cream)
stroke(tag,'Cursor',[(.028,-.408,-.27),(.50,-.408,-.27)],.087,cream)
tag.rotation_euler[2]=-.18
draw(tag,'pin',320,.725,2.29,28)
# Cream-coloured floating acknowledgement and approval tokens.
for kind in ['done','approval']:
    badge=group(kind+' token')
    sphere(badge,'Polished enamel disc',(0,0,0),(1,.36,1),cream)
    if kind=='approval':
        stroke(badge,'Attention',[(0,-.345,.485),(0,-.37,-.088)],.128,red)
        sphere(badge,'Attention dot',(0,-.34,-.456),(.146,.10,.146),red)
    else:
        stroke(badge,'Complete',[(-.49,-.33,.01),(-.15,-.385,-.335),(.46,-.33,.35)],.128,mint)
    badge.rotation_euler[2]=.12
    draw(badge,'token-'+kind,330,1,2.17,28)
keyboard=group('Keyboard')
box(keyboard,'Base',(0,0,-.06),(3.32,1.25,.35),.145,ink)
box(keyboard,'Bezel',(0,0,.067),(3.27,1.205,.18),.08,outer)
box(keyboard,'Tray',(0,0,.147),(3.177,1.097,.08),.04,ink)
for row in range(3):
    for i in range(9):
        wide=(row==2 and i==2)
        if row==2 and 2<i<7:continue
        x=(i-4)*.345
        if wide:x=0
        cap=gold if (wide or (i==8 and row==1)) else ((lilac if (i+row)%4==0 else pale) if 0<i<8 else outer)
        pos=(x,(1-row)*.342,.255)
        box(keyboard,'Key %d %d'%(row,i),pos,(1.694 if wide else .311,.302,.201),.065,cap)
        if i in [1,3,5,7] and row==1:
            box(keyboard,'Tactile mark',(x,-.03,.356),(.077,.025,.007),.002,outer)
# Small glowing indicators; front panel has a softened highlight.
for n in range(3):
    sphere(keyboard,'Light',(-1.29+.097*n,-.619,-.059),(.03,.015,.028),[mint,cream,gold][n])
box(keyboard,'Accent strip',(.98,-.619,-.060),(.75,.009,.029),.003,outer)
keyboard.rotation_euler[0]=.58
draw(keyboard,'keyboard',864,.365,3.52,36)
# Theatre props share the pet's studio lights. All dimensions are local to each prop.
def panel(parent,name,points,depth,y,r,mat):
    count=len(points)
    verts=[(x,y+side*depth/2,z) for side in (-1,1) for x,z in points]
    faces=[list(range(count)),list(reversed(range(count,2*count)))]
    for i in range(count):
        j=(i+1)%count
        faces.append((i,i+count,j+count,j))
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces);mesh.update()
    obj=bpy.data.objects.new(name,mesh);S.collection.objects.link(obj)
    obj.parent=parent;mesh.materials.append(mat)
    b=obj.modifiers.new('Soft seams','BEVEL');b.width=r;b.segments=6;b.harden_normals=True
    obj.modifiers.new('Soft normals','WEIGHTED_NORMAL')
def lathe(parent,name,x,profile,mat):
    n=96
    verts=[(x+rad*cos(i*2*pi/n),rad*sin(i*2*pi/n),height) for rad,height in profile for i in range(n)]
    faces=[]
    for j in range(len(profile)-1):
        for i in range(n):
            a=n*j+i;b=n*j+(i+1)%n
            faces.append((a,b,b+n,a+n))
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces);mesh.update()
    obj=bpy.data.objects.new(name,mesh);S.collection.objects.link(obj)
    obj.parent=parent;mesh.materials.append(mat)
    for f in mesh.polygons:f.use_smooth=True
    b=obj.modifiers.new('Wheel polish','SUBSURF');b.levels=2;b.render_levels=2
if wanted('coffee'):
    mug=group('Break time')
    porcelain=material('Vanilla','fff1de',.22,.24)
    espresso=material('Espresso','703217',.66,.0)
    espresso.node_tree.nodes.get('Principled BSDF').inputs['Specular IOR Level'].default_value=.03
    glaze=material('Honey','ff912e',.31,.19)
    profile=[(.001,-.63),(.45,-.63),(.51,-.6),(.60,-.51),(.635,-.30),(.645,.49),(.64,.54),(.6,.57),(.55,.55),(.54,.48),(.51,-.33),(.42,-.51),(.04,-.51),(.001,-.51)]
    lathe(mug,'Wheel thrown mug',-.166,profile,porcelain)
    sphere(mug,'Coffee',(-.166,0,.48),(.553,.553,.04),espresso)
    crema=material('Crema','eeb979',.72,.00)
    for side in (-1,1):
        drop=sphere(mug,'Milk heart',(-.166+side*.095,-.03,.528),(.129,.22,.014),crema)
        drop.rotation_euler[2]=-side*.62
    stroke(mug,'Loop handle',[(.47+.39*cos(i*pi/49-pi/2),.01,.34*sin(i*pi/49-pi/2)+.002) for i in range(50)],.107,glaze)
    sphere(mug,'Seal',(-.166,-.621,.01),(.282,.055,.282),glaze)
    stroke(mug,'Prompt',[(-.306,-.68,.11),(-.212,-.68,.015),(-.306,-.68,-.09)],.032,porcelain)
    stroke(mug,'Underline',[(-.149,-.68,-.09),(-.021,-.68,-.09)],.032,porcelain)
    mug.rotation_euler[0]=.46
    draw(mug,'coffee',320,.90,2.02,36)
if wanted('letter'):
    letter=group('Good news')
    paper=material('Mint cardstock','33d38f',.40)
    fold=material('Mint fold','60e7ac',.41)
    flap=material('Mint flap','a2f9ca',.34)
    edge=material('Deep mint','108061',.41)
    box(letter,'Envelope',(0,0,0),(2.3,.30,1.48),.145,paper)
    panel(letter,'Inset',[(-1.08,.54),(-1.08,-.58),(-1.01,-.66),(1.01,-.66),(1.08,-.58),(1.08,.54)],.04,-.15,.014,edge)
    for side in (-1,1):
        points=[(1.091,.591),(.035,-.082),(1.09,-.595)]
        if side<0:points=[(-x,z) for x,z in reversed(points)]
        panel(letter,'Side flap',points,.058,-.178,.021,paper)
    panel(letter,'Lower fold',[(-1.055,-.616),(-1.00,-.675),(1.0,-.675),(1.055,-.616),(.11,.009),(-.11,.009)],.064,-.201,.028,fold)
    panel(letter,'Top flap',[(-1.089,.614),(-.095,-.129),(0,-.142),(.095,-.129),(1.089,.614),(1.03,.68),(-1.03,.68)],.089,-.223,.038,flap)
    sphere(letter,'Ivory seal',(0,-.27,-.118),(.298,.087,.298),cream)
    stroke(letter,'Delivered',[(-.137,-.35,-.118),(-.04,-.36,-.211),(.137,-.35,-.030)],.039,edge)
    letter.rotation_euler[0]=.08
    draw(letter,'letter',560,.69,2.47,38)
if wanted('fish'):
    fish=group('Little tangerine')
    orange=material('Tangerine','ff6a22',.29,.20,dark='ea3a1c',light='ffb83d')
    fin=material('Fins','ff4d31',.29,.2)
    stripe=material('Fish stripes','fff5dc',.32)
    for side in (-1,1):
        ob=sphere(fish,'Tail lobe',(.795,.016,side*.189),(.2,.112,.383),fin)
        ob.rotation_euler[1]=side*.69
    sphere(fish,'Dorsal fin',(-.03,.013,.423),(.312,.136,.187),fin).rotation_euler[1]=-.27
    sphere(fish,'Body',(-.18,0,0),(.712,.448,.521),orange)
    sphere(fish,'Band',(-.038,0,0),(.177,.46,.52),stripe)
    sphere(fish,'Band',(.285,0,0),(.083,.351,.409),stripe)
    sphere(fish,'Fin',(.014,-.419,-.097),(.223,.117,.123),fin).rotation_euler[1]=.43
    sphere(fish,'Eye',(-.514,-.412,.082),(.124,.062,.141),ink)
    sphere(fish,'Spark',(-.55,-.475,.136),(.04,.016,.039),cream)
    sphere(fish,'Cheek',(-.447,-.4,-.107),(.089,.028,.044),red)
    sphere(fish,'Lips',(-.871,-.023,-.063),(.081,.093,.098),fin)
    fish.location.x=-.059
    draw(fish,'fish',300,.67,2.20,30)
if wanted('glasses'):
    specs=group('Thinking')
    frame=material('Blue tortoise','24203a',.22,.24,.17)
    for side in (-1,1):
        rim=[(side*.55+.39*cos(2*pi*i/72),0,.359*sin(2*pi*i/72)) for i in range(73)]
        stroke(specs,'Rim',rim,.042,frame)
        box(specs,'Hinge',(side*.976,.014,.074),(.158,.111,.104),.04,frame)
        sphere(specs,'Rivet',(side*.981,-.048,.075),(.031,.019,.03),gold)
    stroke(specs,'Bridge',[(-.16,.01,.067),(-.074,.01,.102),(.074,.01,.102),(.16,.01,.067)],.04,frame)
    draw(specs,'glasses',512,.425,2.19,30)

if 'all' in args:
    for ob in S.objects:
        if ob.type not in ('CAMERA','LIGHT','EMPTY'):ob.hide_render=False
    head.data.materials[0]=bpy.data.materials['idle'];paw.data.materials[0]=bpy.data.materials['idle']
    for o in S.objects:
        if o.type=='EMPTY' and o!=cloudRoot:o.hide_render=True;o.hide_viewport=True
    (root/'.build'/'render').mkdir(exist_ok=True,parents=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(root/'.build'/'render'/'Cloud.blend'))
