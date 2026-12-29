"""Build independent teaching wing and detachable link in one local frame."""
import bpy
from pathlib import Path
from math import pi
import sys,json
out=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(out.parents[1]/'components/teaching'),str(out.parent/'library/scripts')]
from parts import Kit
from classroom import classroom,gallery,rear,railing
from service import stairs,drain,condenser,parapet
from export_glb import export

p=json.loads((out/'teaching-01-config.json').read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
def collection(name):
    c=bpy.data.collections.new(name)
    scene.collection.children.link(c)
    return c

root=collection('Teaching 01')
link=collection('Link 01 • optional')
W,D,H,N,B=[p[k] for k in ('width','depth','rise','levels','base')]
P,S,L=p['room'],p['stair'],p['bridge']
A=P['width']*P['count']
assert abs(A-L['start'][0])<.001
T=B+H*N
X=A+S['offset']
F=S['flightWidth']*2
Y=D-S['rearInset']-S['landing']-S['run']
R=X+F
k=Kit(root,out,(W/2,D/2,0),p['palette'])
b=k.box
span=A/p['galleryBays']
clear=H-.22
b('Base.Plinth','stone',W/2,D/2,0,W,D,B)
for i in range(2):
    b('Base.Step','stone',A/2,-.17-.34*i,0,A,.34,B*(2-i)/3)
for i in range(p['galleryBays']+1):
    b('Frame.Pier','tile',i*span,.12,B,.38,.52,T-B+.97)
for x in (A+.14,W-.14):
    b('Frame.Corner','tile',x,D-.15,B,.28,.3,T-B)
for x in p['equipment']['drains']:drain(k,x,-.035,B,T-B)
for pos in p['equipment']['ac']:condenser(k,*pos)

for f in range(N):
    z=B+H*f
    if f:
        b('Deck.Main','floor',X/2,D/2,z-.22,X,D,.22)
        b('Deck.Hall','floor',X+F/2,Y/2,z-.22,F,Y,.22)
        b('Deck.Return','floor',(R+W)/2,D/2,z-.22,W-R,D,.22)
    # White tiled slab edge and soffit, separate from the walking finish.
    if f:
        b('Frame.Fascia','tile',A/2,-.017,z-.22,A,.034,.22)
        b('Frame.EastBand','tile',W+.015,D/2,z-.22,.03,D,.22)
        b('Frame.Soffit','tile',A/2,1.8,z-.235,A,3.6,.015)

    for u in (A/3,2*A/3):
        b('Frame.Girder','tile',u,(D+P['gallery'])/2,z+clear-.4,.37,D-P['gallery']-.3,.4)
        b('Frame.Column','tile',u,D/2,z,.42,.42,clear-.4)
    if f<N-1:stairs(k,X,Y,z,H,S)
    if f>0:
        railing(k,X+F/2,D-S['rearInset']-.1,z-H/2,F,p)
    if f==N-1:railing(k,X+F/4,Y-.1,z,F/2,p)
    for i in range(P['count']):
        classroom(k,i*P['width'],z,clear,P,f,i)
        if i:b('Walls.Partition','tile',i*P['width'],(D+P['gallery'])/2,z,.2,D-P['gallery']-.27,clear)
    for i in range(p['galleryBays']):
        gallery(k,(i+.5)*span,.12,z,span,P['gallery'],clear,p,f,not p.get('grille',False) or i==p['galleryBays']-1)
    rear(k,0,D-.135,z,clear,A,P['rearBays'])
    # Side returns, eastern cross passage and glazed stair enclosure.
    for x in (.12,A-.12):
        b('Walls.End','brick',x,(D+P['gallery']-.15)/2,z,.24,D-P['gallery']-.39,clear)
    b('Frame.EndBand','tile',-.03,(D+P['gallery'])/2,z+clear-.19,.09,D-P['gallery'],.41)
    if f:railing(k,.1,1.9,z,3.2,p,pi/2)
    b('Frame.EndBeam','tile',.1,1.9,z+clear-.4,.26,3.2,.4)
    b('Stairs.Side','tile',X-.13,(D+Y-.3)/2,z,.26,D-Y-.3,clear)
    b('Stairs.Side','tile',R+.12,(D+Y-.3)/2,z,.24,D-Y-.3,clear)
    b('Stairs.Glass','glass',X+F/2,D-.1,z,F,.04,clear)
    for j in range(5):
        b('Stairs.Mullion','frame',X+F*j/4,D-.1,z,.065,.09,clear)
    for j in range(4):
        b('Stairs.Rail','frame',X+F/2,D-.1,z+.14+j*.99,F,.105,.05)
    b('Walls.RearEnd','tile',(W+R)/2,D-.135,z,W-R,.27,clear)
    b('Walls.BlindReturn','tile',W-.13,2.8,z,.26,5.6,clear)
    b('Walls.BlindFace','tile',(R+W-.26)/2,.14,z,W-R-.26,.28,clear)
    for j in range(3):
        length=(D-5.6)/3
        v=5.6+j*length
        b('Frame.SidePier','tile',W-.13,v,z,.29,.32,clear)
        b('Frame.SideBeam','tile',W-.13,v+length/2,z+clear-.45,.27,length,.45)
        if f:railing(k,W-.13,v+length/2,z,length-.32,p,pi/2)
        b('Equipment.Light','lamp',W-1.6,v+length/2,z+clear-.08,.34,.34,.08,sides=16)
    b('Frame.LinkPier','tile',R+.14,.16,z,.28,.35,clear)
    b('Frame.LinkBeam','tile',(A+R)/2,.16,z+clear-.38,R-A,.3,.38)
    # Removable safety infill when displayed alone.
    if f and p.get('standaloneGuard',False):railing(k,(A+R)/2,.14,z,R-A-.38,p)
    b('Equipment.Cabinet','fire',8.19,3.38,z+1,.45,.19,.61)
    b('Equipment.Panel','tile',8.19,3.275,z+1.025,.41,.022,.56)
    b('Equipment.Extinguisher','fire',8.19,3.28,z,.161,.161,.5,sides=12)
    b('Equipment.Nozzle','dark',8.19,3.28,z+.5,.16,.06,.07)
    b('Equipment.Box','tile',1.25,3.385,z+1.2,.44,.19,.58)
for i in range(2):
    b('Base.SideStep','stone',W+.17+.34*i,8.5,0,.34,5.75,B*(2-i)/3)
k.sign('1号教学楼',R+1.5,-.02,B+1.55,1.75)
b('Roof.Slab','roof',W/2,D/2,T-.22,W,D,.22)
for x,y,w,d in [(W/2,.12,W,.24),(W/2,D-.12,W,.24),(.12,D/2,.24,D-.48),(W-.12,D/2,.24,D-.48)]:
    parapet(k,x,y,T,w,d,p['parapet'])

k.root=link
k.groups={}
length=L['length']
pitch=length/L['bays']
for j in range(L['bays']):
    for x in (A+.18,R-.18):
        for f in range(N):
            b('Link.Pier','tile',x,-pitch*(j+.5),B+f*H,.36,.42,H-.38)
        for i in range(1,N):
            for direction in (-1,1):
                railing(k,x,-pitch*(j+.5)+direction*(pitch+.42)/4,B+i*H,(pitch-.42)/2,p,pi/2)
for i in range(N+1):
    z=B+i*H
    b('Link.Deck','tile' if i else 'stone',(A+R)/2,-length/2,z-(.38 if i else B),R-A,length,.38 if i else B)
    if i:
        for j in range(L['bays']):
            b('Link.Lamp','lamp',(A+R)/2,-pitch*(j+.5),z-.46,.35,.35,.08,sides=16)
bpy.context.view_layer.update()
bpy.ops.file.pack_all()
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(out/'teaching-01.blend'),compress=True)
export(root,out/'teaching-01.glb',k.scale)
export(link,out/'teaching-01-link.glb',k.scale)
