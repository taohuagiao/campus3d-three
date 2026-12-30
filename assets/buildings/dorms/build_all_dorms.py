"""Blender -b -P build_all_dorms.py [-- 2 7 ...]. Plan XZ -> Blender X,-Z."""
from pathlib import Path
import json, math, random, sys
import bpy
out=Path(__file__).resolve().parent
components=out.parents[1]/'components'
sys.path[:0]=[str(components/'teaching'),str(components/'dorm')]
from kit import Dorm
from balcony import unit,balcony,grille
from classroom import railing
from structure import plumbing
from service import parapet
from instances import pack

public=out.parents[2]/'public/models/buildings'
textures=public/'dorm-textures'
textures.mkdir(exist_ok=True,parents=True)
sample=json.loads((out.parent/'dorm-13/dorm-config.json').read_text())
configs=json.loads((out/'dorm-registry.json').read_text())

def inside(rings,x,z):
    return sum(min(b,d)<=z<max(b,d) and a>x for ring in rings
               for (a,b),(c,d) in zip(ring,ring[1:]))%2

def roof(k,p,rings):
    # Orthogonal decomposition keeps the courtyard and both end rebates clear.
    b=k.box
    H=p['height']
    rows=sorted({z for r in rings for x,z in r})
    for a,d in zip(rows,rows[1:]):
        mid=(a+d)/2
        xs=sorted(x for r in rings for (x,z),(_,v) in zip(r,r[1:]) if min(z,v)<mid<max(z,v))
        for l,r in zip(xs[::2],xs[1::2]):
            b('Roof.Deck','roof',(l+r)/2,-mid,H-.42,r-l,d-a,.42)
            b('Base.Slab','stone',(l+r)/2,-mid,-.22,r-l,d-a,.50)
    xs=[x for x,z in rings[0]]
    if max(xs)-min(xs)<20:return
    for i in range(p['tankCount']):
        x=min(xs)+(max(xs)-min(xs))*(i+1)/(p['tankCount']+1)
        y=4-rows[-1]
        b('Roof.Base','tile',x,y,H,2.18,2.18,.28)
        b('Roof.Tank','steel',x,y,H+.28,1.88,1.88,1.31,sides=20)
        for dz in (.35,1.48):b('Roof.Ring','frame',x,y,H+dz,1.94,1.94,.06,sides=20)
    for x in [min(xs)+6.5,max(xs)-6.5]:
        z=rows[0]+5.6
        if not all(inside(rings,x+i,z+j) for i in [-3.5,3.5] for j in [-2.8,2.8]):continue
        b('Roof.Housing','tile',x,-z,H,6.4,4.9,2.9)
        b('Roof.Cap','roof',x,-z,H+2.9,7,5.6,.16)
        b('Roof.Access','door',x-1.5,-z-2.48,H,1.48,.1,2.3)
        for i in range(8):b('Roof.Vent','frame',x+1.55,-z-2.48,H+1.2+i*.14,1.7,.15,.085)

def recessed(k,x,w,d,z,h,rng):
    # Leave the existing 1.70 m clear passage and collision line at the room.
    b=k.box
    span=(w-1.7)/2
    for side in (-1,1):
        u=x+side*(w-span)/2
        b('Rooms.BalconySide','tile',x+side*(w/2-.06),d/2,z,.11,d,h)
        b('Rooms.Apron','tile',u,d,z,span,.12,.84)
        b('Rooms.Sill','stone',u,d,z+.84,span,.22,.07)
        b('Rooms.Pane','glass',u,d,z+.91,span,.04,1.44)
        if rng.random()<.8:b('Rooms.Curtain','curtain',u,d+.07,z+.93,span*.85,.025,1.4)
        for a in (0,span/2-.03,-span/2+.03):
            b('Rooms.Mullion','frame',u+a,d,z+.91,.05,.1,1.44)
        b('Rooms.Jamb','frame',x+side*.88,d,z,.06,.15,2.35)
    b('Rooms.Header','tile',x,d,z+2.35,w,.12,h-2.35)

def facade(k,p,length,rng,aligned):
    b=k.box
    H=p['rise']
    depth=p['balcony']
    if aligned:
        bays=aligned
    else:
        n=max(1,round(length/p['pitch']))
        bays=[((j+.5)*length/n,length/n,depth) for j in range(n)]
    for j,(x,w,d) in enumerate(bays):
        params=sample['balcony']|dict(depth=d,railHeight=p['railHeight'])
        mark=len(k.made)
        for f in range(p['levels']):
            z=.3+f*H
            h=H-.18
            finish=p['gallery'] if f in (0,p['levels']-1) else p['finish']
            b('Frame.Lintel',finish,x,.12,z+h-.28,w,.32,.46)
            b('Frame.Post',finish,x-w/2,.15,z,.32,.36,h-.28)
            if j==len(bays)-1:b('Frame.Post',finish,x+w/2,.15,z,.32,.36,h-.28)
            if not f:
                grille(k,x,.14,z,w-.32,h-.28)
                continue
            if not aligned and abs(k.core-x)<w/2:
                b('Stair.Screen','tile',x-w*.145,.06,z,w*.68,.26,H)
                b('Stair.Band','tile',x,.06,z-.18,w,.29,.94)
                b('Stair.Rail','steel',x+w*.34,.07,z+1.04,w*.31,.06,.055)
                b('Deck.Landing','floor',x,d/2,z-.18,w,d,.18)
                continue
            if p['shop'] and f==1:
                b('Retail.Sill','tile',x,.2,z-.46,w,.36,.6)
                b('Retail.Window','glass',x,.21,z+.14,w-.32,.07,h-.69)
                for i in range(1,4):b('Retail.Frame','frame',x+w*(i/4-.5),.15,z+.14,.07,.15,h-.69)
                b('Retail.Fascia','fire',x,.025,z+h-.55,w,.42,.55)
                continue
            if f+1 in p['meshFloors']:grille(k,x,.035,z,w-.34,h-.29)
            if aligned:
                recessed(k,x,w,d,z,h,rng)
                balcony(k,x,z,w,h,params,rng,False)
            else:
                unit(k,x,z,w,h,dict(balcony=params,exteriorOnly=True,wingDepth=12,corridor=2),rng,'')
                b('Deck.Balcony','floor',x,d/2,z-.18,w,d,.18)
                if j==len(bays)-1:b('Balcony.End','tile',x+w/2,d/2,z,.16,d,h)
        if j and j%4==0:plumbing(k,x-w/2,-.11,.3,H*p['levels'])
        if not aligned:
            b('Roof.Eave','tile',x,d/2,p['height']-.42,w,d,.42)
            parapet(k,x,.1,p['height'],w,.2,.72)
            b('Base.Edge','stone',x,d/2,-.18,w,d,.48)
            k.rotate(mark,0,-d,0)
    if aligned:
        parapet(k,(bays[0][0]+bays[-1][0])/2,.08,p['height'],bays[-1][0]-bays[0][0]+(bays[-1][1]+bays[0][1])/2,.18,.72)

def edge(k,p,L,style,openings,sign):
    b=k.box
    H=p['rise']
    parapet(k,L/2,.11,p['height'],L,.22,.72)
    for f in range(p['levels']):
        z=.3+f*H
        holes=sorted((max(0,x-r),min(L,x+r)) for x,r,level in openings if level in (-1,f))
        start=0
        for stop,end in holes+[(L,L)]:
            length=stop-start
            if length>.025:
                x=start+length/2
                if style=='gable':
                    b('End.Wall','tile',x,.083,z-.02,length,.2,H+.02)
                else:
                    n=max(1,round(length/4.45))
                    w=length/n
                    for j in range(n):
                        u=start+w*(j+.5)
                        b('Gallery.Header','tile',u,.12,z+H-.48,w,.3,.48)
                        b('Gallery.Pier','tile',start+j*w+.13,.13,z,min(.26,w),.3,H-.48)
                        if f:railing(k,u,.1,z,w,dict(railHeight=1.12,railWall=.86))
                        elif style!='open-court' and w>.55:grille(k,u+.12,.14,z,w-.26,H-.48)
                b('Base.Trim','stone',x,.11,-.16,length,.26,.46)
            if end>stop:b('Link.Header','tile',(stop+end)/2,.12,z+H-.31,end-stop,.3,.31)
            start=max(start,end)
    if sign is not None:k.sign(p['name'],sign,-.06,.3+H*(p['entryFloor']+1)-.37,2.35)

def shell(k,p,rings,rng):
    roof(k,p,rings)
    for index,ring in enumerate(rings):
        for (a,b),(c,d) in zip(ring,ring[1:]):
            L=math.hypot(c-a,d-b)
            u,v=(c-a)/L,(d-b)/L
            if inside(rings,(a+c)/2-v*.05,(b+d)/2+u*.05):
                a,b,u,v=c,d,-u,-v
            # u,v tangent; -v,u points outside. Keep all shared mouths clear.
            holes=[]
            for x,z,nx,nz in p['links']:
                t=(x-a)*u+(z-b)*v
                if 0<t<L and abs((x-a)*v-(z-b)*u)<.025 and nz*u-nx*v>.99:
                    shared=p['entry'] and abs(x-p['entry'][0]-3)<.02 and abs(z-p['entry'][1])<.02
                    holes.append((t,2.99 if shared else 1.72,-1))
            sign=None
            if p['n']==1 and v and a==p['parts'][-1][0][0][0] and L>10:
                sign=L/2
            if p['entry']:
                x,z,nx,nz=p['entry']
                t=(x-a)*u+(z-b)*v
                if -.02<=t<=L+.02 and abs((x-a)*v-(z-b)*u)<.025 and nz*u-nx*v>.99:
                    sign=max(1.25,min(L-1.25,t))
                    if not any(abs(t-h[0])<.02 for h in holes):holes.append((t,1.72,p['entryFloor']))
            mark=len(k.made)
            if p['n']==8 and v and a==max(x for x,z in ring) and L>10:sign=L/2
            if not index and b in p['faces'] and not v and L>20:
                bays=sorted(((x-a)*u,w,depth) for x,w,depth in p['roomBays'])
                spans=[(0,L)]
                for t,r,_ in holes:
                    spans=[s for l,h in spans for s in [(l,min(h,t-4.51)),(max(l,t+4.51),h)] if s[1]>s[0]]
                if bays:
                    facade(k,p,L,rng,bays)
                    spans=[(x-w/2,x+w/2) for x,w,depth in bays]
                else:
                    spans=[(l,h) for l,h in spans if h-l>3]
                    for l,h in spans:
                        start=len(k.made)
                        sx,sz=p['stair']['x'],p['stair']['z']
                        k.core=(sx-a)*u-l if abs(sz-b)<11 else -100
                        facade(k,p,h-l,rng,[])
                        k.rotate(start,l,0,0)
                pos=0
                for l,h in spans+[(L,L)]:
                    if l-pos>.04:
                        start=len(k.made)
                        edge(k,p,l-pos,'gallery',[(t-pos,r,f) for t,r,f in holes if pos<t<l],None)
                        k.rotate(start,pos,0,0)
                    pos=h
            else:
                style='gable' if not index and v and L>10 and (abs(a-p['x'])>p['width']/2-.1 or sign is not None) else 'gallery'
                if index and p['n']==12:style='open-court'
                edge(k,p,L,style,holes,sign)
            k.rotate(mark,a,-b,math.atan2(-v,u))

def build(p):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    scene.unit_settings.system='METRIC'
    root=bpy.data.collections.new(p['name'])
    scene.collection.children.link(root)
    k=Dorm(root,out,(p['x'],-p['z'],0),sample['palette'])
    rng=random.Random(p['seed'])
    for rings in p['parts']:shell(k,p,rings,rng)
    if p['n']==8:
        ring=p['parts'][0][0]
        x,z=ring[0]
        w=ring[1][0]-x
        for f in range(1,p['levels']):
            k.box('Link.Deck','floor',x+w/2,-(z+ring[2][1])/2,.3+f*p['rise']-.2,w,z-ring[2][1],.2)
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(out/(p['file']+'.blend')),compress=True)
    path=public/(p['file']+'.glb')
    bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_tangents=True)
    pack(path,textures)
    print('BUILT',p['file'],len(k.made),path.stat().st_size,flush=True)

ids=set(map(int,sys.argv[sys.argv.index('--')+1:])) if '--' in sys.argv else set()
assert ids<={p['n'] for p in configs}
for config in configs:
    if not ids or config['n'] in ids:build(config)
