# Makes the clay characters in web/public/blobs/ (shown by components/Blob.js).
#   pip install bpy      (Blender as a Python package, free)
#   python web/art/blobs.py
# To add a character: write one more function like gemini() and add it to ALL.
from pathlib import Path
OUT = Path(__file__).resolve().parent.parent / "public" / "blobs"
import bpy, math, sys
from mathutils import Vector, Euler

def srgb(h):
    c=[int(h[i:i+2],16)/255 for i in (1,3,5)]
    return tuple(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c)+(1,)

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.device='CPU'; s.cycles.use_denoising=True
    try: s.cycles.denoiser='OPENIMAGEDENOISE'
    except Exception: s.cycles.use_denoising=False
    s.view_settings.view_transform='Standard'; s.view_settings.look='None'
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True
    w.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1); w.node_tree.nodes['Background'].inputs[1].default_value=.28
    return s

def clay(name,hexc):
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree; b=n.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=srgb(hexc); b.inputs['Roughness'].default_value=.78
    b.inputs['Subsurface Weight'].default_value=.18; b.inputs['Subsurface Radius'].default_value=(.12,.07,.05)
    b.inputs['Sheen Weight'].default_value=.04
    t=n.nodes.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=34; t.inputs['Detail'].default_value=5
    bump=n.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value=.16; bump.inputs['Distance'].default_value=.02
    n.links.new(t.outputs[0],bump.inputs['Height']); n.links.new(bump.outputs[0],b.inputs['Normal'])
    return m
def gloss(hexc,r=.12):
    m=bpy.data.materials.new('g'); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=srgb(hexc); b.inputs['Roughness'].default_value=r; return m

def ball(loc,size,rot=(0,0,0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=32,location=loc,rotation=[math.radians(a) for a in rot])
    o=bpy.context.object; o.scale=size; return o

def chain(a,b,ra,rb,n=14,bend=0):
    out=[]
    for i in range(n+1):
        t=i/n; r=ra+(rb-ra)*t**.8
        out.append(((a[0]+(b[0]-a[0])*t,0,a[2]+(b[2]-a[2])*t+bend*math.sin(math.pi*t)),(r,r*.95,r)))
    return out
def melt(parts,mat,soft=14,voxel=.022):
    """Join balls into one lump and smooth the seams, like pressing clay together."""
    obs=[ball(*p) for p in parts]; bpy.ops.object.select_all(action='DESELECT')
    for o in obs:o.select_set(True)
    bpy.context.view_layer.objects.active=obs[0]
    if len(obs)>1: bpy.ops.object.join()
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    o=bpy.context.object
    r=o.modifiers.new('r','REMESH'); r.mode='VOXEL'; r.voxel_size=voxel
    s=o.modifiers.new('s','SMOOTH'); s.factor=.5; s.iterations=soft
    for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.ops.object.shade_smooth(); o.data.materials.clear(); o.data.materials.append(mat); return o

def face(body,cx,cz,gap=.2,size=.05,mood='ok',turn=0,tilt=0,mouth=False):
    made=[]; black=gloss('#0b0b0d')
    def hit(x,z):
        ok,loc,nor,_=body.ray_cast(Vector((x,-6,z)),Vector((0,1,0))); return (loc,nor) if ok else (None,None)
    for s in (-1,1):
        x=cx+s*gap/2+turn; z=cz+s*tilt; loc,nor=hit(x,z)
        if loc is None: print('eye missed',x,z); continue
        if mood=='off':                      # asleep: a small curved line
            c=bpy.data.curves.new('e','CURVE'); c.dimensions='3D'; c.bevel_depth=size*.26; c.bevel_resolution=4
            sp=c.splines.new('BEZIER'); sp.bezier_points.add(2)
            for i,t in enumerate((-1,0,1)):
                l,_n=hit(x+t*size*1.15,z-(1-abs(t))*size*.75); p=sp.bezier_points[i]; p.co=(l if l else loc)+Vector((0,-.004,0)); p.handle_left_type=p.handle_right_type='AUTO'
            o=bpy.data.objects.new('e',c); bpy.context.collection.objects.link(o); c.materials.append(black); c.use_fill_caps=True
        else:
            h=.52 if mood=='slow' else 1.25
            o=ball(loc+nor*.004,(size,size*.45,size*h)); o.rotation_euler=(nor.to_track_quat('-Y','Z')).to_euler(); bpy.ops.object.shade_smooth(); o.data.materials.append(black)
            if mood=='ok':
                g=ball(loc+nor*(size*.42)+Vector((-size*.3,-size*.16,size*.45)),(size*.24,size*.12,size*.28)); w=bpy.data.materials.new('w'); w.use_nodes=True
                e=w.node_tree.nodes['Principled BSDF']; e.inputs['Emission Color'].default_value=(1,1,1,1); e.inputs['Emission Strength'].default_value=.9; g.data.materials.append(w); made.append(g)
        made.append(o)
    if mouth:
        loc,nor=hit(cx+turn,cz-size*1.5)
        if loc: o=ball(loc,(size*.34,size*.16,size*.16)); o.data.materials.append(black); made.append(o)
    return made

def group(obs,x=0,y=0,rz=0,tip=0,sink=0):
    e=bpy.data.objects.new('p',None); bpy.context.collection.objects.link(e)
    for o in obs:o.parent=e
    e.location=(x,y,sink); e.rotation_euler=(0,math.radians(tip),math.radians(rz)); return e
def area(loc,size,power,col=(1,1,1),at=(0,0,.5)):
    l=bpy.data.lights.new('l','AREA'); l.size=size; l.energy=power; l.color=col; o=bpy.data.objects.new('l',l); o.location=loc
    o.rotation_euler=(Vector(at)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); bpy.context.collection.objects.link(o); o.visible_glossy=False
def lights(w=1,back=1):
    area((-2.6*w,-3,3.6),2.6,150*w*w); area((3*w,-2,1.8),3,22*w*w,(1,.93,.86)); area((1.2*w,2.6,3),2,max(120*w*w*back,.01),(.95,.97,1))
def cam(target,dist,width,height=1.3):
    c=bpy.data.cameras.new('c'); c.type='PERSP'; c.lens=85; o=bpy.data.objects.new('c',c); bpy.context.collection.objects.link(o)
    o.location=(target[0],-dist,height); o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
    c.sensor_width=width/dist*85; bpy.context.scene.camera=o
def shoot(path,w,h,samples,alpha):
    s=bpy.context.scene; s.render.resolution_x=w; s.render.resolution_y=h; s.cycles.samples=samples; s.render.film_transparent=alpha
    s.render.image_settings.file_format='WEBP'; s.render.image_settings.quality=84; s.render.image_settings.color_mode='RGBA' if alpha else 'RGB'; s.render.filepath=path; bpy.ops.render.render(write_still=True)

from bpy_extras.object_utils import world_to_camera_view as w2c
def feet(w=.2,y=-.08,r=.19): return [((-w,y,.08),(r,r*1.15,.11)),((w,y,.08),(r,r*1.15,.11))]
def arm(side,sx,sz,mat,l=.21,r=.135,y=-.05,out=17):
    # A soft drop shape: narrow at the shoulder, round at the hand.
    a=math.radians(out); dx,dz=side*math.sin(a),-math.cos(a)
    o=melt([((side*(sx+.045*math.sin(math.pi*t))+dx*l*1.5*t,y-.07*t,sz+dz*l*1.5*t),(r*(.62+.5*t)*.92,r*(.62+.5*t),r*(.62+.5*t))) for t in [i/12 for i in range(13)]],mat,16,.014)
    return o,Vector((side*sx,y,sz))
def gemini(m):
    c=clay('a','#37b8a5'); b=melt([((0,0,.46),(.5,.42,.42)),((0,0,.8),(.42,.36,.42)),((-.17,0,1.08),(.24,.25,.28)),((.2,0,1.0),(.21,.23,.24))]+feet(),c,44)
    return [b]+face(b,0,.9,.3,.047,m), c,(.44,.72)
def gpt(m):
    c=clay('a','#93b18c'); g=clay('g','#4f8a5b')
    b=melt([((0,0,.42),(.45,.38,.38))]+feet(),c,16); h=melt([((0,-.02,1.03),(.41,.37,.36))],c,4)
    st=melt([((0,0,1.4),(.022,.022,.08)),((-.1,0,1.5),(.12,.045,.05),(0,24,0)),((.1,0,1.5),(.12,.045,.05),(0,-24,0))],g,3,.011)
    return [b,h,st]+face(h,0,1.04,.3,.047,m),c,(.4,.6)
def claude(m):
    c=clay('a','#b85a84'); b=melt([((0,0,.55),(.58,.46,.46)),((0,0,.78),(.54,.42,.4)),((-.36,0,1.13),(.13,.12,.15),(0,-20,0)),((.36,0,1.13),(.13,.12,.15),(0,20,0))]+feet(.25,-.1,.21),c,16)
    return [b]+face(b,0,.84,.38,.05,m,mouth=True),c,(.56,.68)
def groq(m):
    c=clay('a','#f7be2c'); b=melt([((0,0,.44),(.46,.4,.4)),((0,0,.72),(.4,.36,.38))]+feet()+chain((0,0,.85),(.46,0,1.38),.35,.085,20,-.06),c,24)
    return [b]+face(b,-.05,.82,.28,.048,m),c,(.43,.64)
def other(m):
    c=clay('a','#aeb2b8'); g=clay('g','#ff6a2b')
    b=melt([((x,y,z),(.25,.25,.25)) for x in(-.2,-.1,0,.1,.2) for y in(-.08,.08) for z in [.34+.058*i for i in range(11)]]+feet(),c,26)
    st=melt([((0,0,1.2),(.026,.026,.12)),((0,0,1.35),(.08,.08,.08))],g,3,.012)
    return [b,st]+face(b,0,.82,.26,.046,m),c,(.42,.64)
ALL=dict(gemini=gemini,gpt=gpt,claude=claude,groq=groq,other=other)
if __name__=='__main__':
    N, S, piv = 360, 72, {}
    for n,f in ALL.items():
        for part in ('ok','off','left','right'):
            reset(); obs,mat,(sx,sz)=f('off' if part=='off' else 'ok'); arms=[arm(-1,sx,sz,mat),arm(1,sx,sz,mat)]
            e=group(obs+[a[0] for a in arms],0,0,-5)
            bpy.context.scene.view_settings.exposure=.5; lights(1,.12 if part in('left','right') else .6); cam((0,0,.8),9,1.9,1.25); bpy.context.view_layer.update()
            if part=='ok':
                piv[n]=[[round(v*100,1) for v in (p.x,1-p.y)] for p in (w2c(bpy.context.scene,bpy.context.scene.camera,e.matrix_world@a[1]) for a in arms)]
            for o in obs: o.hide_render=part in('left','right')
            arms[0][0].hide_render=part!='left'; arms[1][0].hide_render=part!='right'
            shoot(f'{OUT}/{n}-{part}.webp',N,N,S,True)
    print('Shoulders for Blob.js:', piv)
